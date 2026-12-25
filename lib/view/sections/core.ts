import type { ActivityEvent } from "@/lib/domain/activity";
import { activityText } from "@/lib/domain/activity";
import { initials } from "@/lib/domain/text";
import { isNewMember } from "@/lib/domain/warnings";
import type { EventRow, TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

const AVATAR_COLORS = 7;

// Phần chung: kèo, người xem, thành viên, hoạt động. Các phần còn lại để mặc định cho sections khác điền.
export function buildCore(bundle: TripBundle, ctx: ViewContext): TripView {
  const { trip } = bundle;
  const marks = initials(
    bundle.members.map((m) => ({ id: m.id, name: m.display_name, joinOrder: m.join_order })),
  );
  const removedMembers = bundle.events.flatMap(({ kind, payload: { memberId: id, name } }) =>
    kind === "member_removed" && typeof id === "string" && typeof name === "string"
      ? [{ id, name }]
      : [],
  );
  const nameOf = (id: string) =>
    bundle.members.find((m) => m.id === id)?.display_name ??
    removedMembers.find((m) => m.id === id)?.name ??
    "Ai đó";

  const notePin = bundle.events.find(
    (e) => e.kind === "trip_pin_updated" && e.payload.note === true,
  );
  const notePinner = notePin && actorOf(notePin);
  const closed = trip.status === "closed";

  return {
    trip: {
      slug: trip.slug,
      title: trip.title,
      status: trip.status,
      createdAt: trip.created_at,
      ...(trip.status === "closed" && trip.closed_date_option_id && trip.closed_at
        ? {
            closed: {
              dateOptionId: trip.closed_date_option_id,
              placeOptionId: trip.closed_place_option_id,
              closedAt: trip.closed_at,
            },
          }
        : {}),
      // R17: mở lại vote thì ẩn hẳn, không gửi xuống máy.
      pinnedNote: closed ? trip.pinned_note : null,
      pinnedNoteBy: closed && trip.pinned_note && notePinner ? nameOf(notePinner) : null,
      photoAlbumUrl: closed ? trip.photo_album_url : null,
      canAddExpense: false,
      tabsOpen: false,
      countdown: null,
    },
    viewer: {
      memberId: ctx.viewerMemberId,
      isCreator: ctx.viewerMemberId !== null && ctx.viewerMemberId === trip.creator_member_id,
      isOriginDevice: bundle.members.some(
        (m) => m.id === ctx.viewerMemberId && m.created_by_device_id === ctx.viewerLink?.device_id,
      ),
    },
    moneyVersion: trip.money_version,
    creatorMemberId: trip.creator_member_id,
    members: bundle.members.map((m) => ({
      id: m.id,
      name: m.display_name,
      joinOrder: m.join_order,
      initials: marks.get(m.id) ?? "?",
      colorIndex: (m.join_order - 1) % AVATAR_COLORS,
      hasVoted: false,
      hasPayoutAccount: false,
      isNew: isNewMember(
        {
          joinedAt: m.created_at,
          // Tên có sẵn từ lúc tạo kèo (chép từ nhóm cũ, R13) không phải tên lạ mới vào.
          isCreator: m.id === trip.creator_member_id || m.created_at === trip.created_at,
        },
        ctx.now,
      ),
    })),
    removedMembers,
    dateOptions: [],
    placeOptions: [],
    voteSummary: { votedCount: 0, memberCount: bundle.members.length, notVotedIds: [] },
    expenses: [],
    totals: { expenseCount: 0, expenseSumVnd: 0 },
    balances: [],
    transfers: [],
    progress: { doneLines: 0, totalLines: 0, paidVnd: 0, totalVnd: 0 },
    me: ctx.viewerMemberId
      ? {
          toPay: [],
          toReceive: [],
          receivingTotalVnd: 0,
          receivedVnd: 0,
          payoutAccount: null,
          breakdown: null,
          canEditPayoutAccount: { ok: true },
          unseenChanges: null,
          dots: { keo: false, chiTieu: false, traTien: false },
        }
      : null,
    accounts: {},
    plan: [],
    planUrl: trip.plan_url,
    activity: bundle.events
      .map((e) => {
        const event = toActivityEvent(e);
        return event
          ? {
              id: e.id,
              kind: e.kind,
              actorId: e.actor_member_id,
              text: activityText(event, nameOf),
              createdAt: e.created_at,
            }
          : null;
      })
      .filter((x) => x !== null)
      .slice(0, 100),
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

// Người đã bị xóa tên (US-37): id nằm trong payload.
const actorOf = (e: EventRow) =>
  e.actor_member_id ?? (typeof e.payload.actorId === "string" ? e.payload.actorId : null);

// Đổi một dòng trip_events thành sự kiện có kiểu; payload lạ hoặc thiếu → bỏ qua dòng đó.
function toActivityEvent(e: EventRow): ActivityEvent | null {
  const p = e.payload;
  const actorId = actorOf(e);
  if (e.kind === "member_removed")
    return typeof p.name === "string" ? { kind: e.kind, actorId, payload: { name: p.name } } : null;
  if (!actorId) return null;
  switch (e.kind) {
    case "trip_created":
    case "trip_updated":
    case "trip_closed":
    case "trip_reopened":
    case "member_joined":
    case "member_new_device":
    case "account_deleted":
      return { kind: e.kind, actorId };
    case "trip_pin_updated": {
      const [note, album, plan] = [p.note === true, p.album === true, p.plan === true];
      return note || album || plan
        ? { kind: e.kind, actorId, payload: { note, album, plan } }
        : null;
    }
    case "expense_created":
    case "expense_updated":
    case "expense_deleted": {
      const snap = isRecord(p.after) ? p.after : isRecord(p.before) ? p.before : null;
      if (!snap || typeof snap.title !== "string" || typeof snap.amountVnd !== "number")
        return null;
      const before = isRecord(p.before) ? p.before.amountVnd : undefined;
      return {
        kind: e.kind,
        actorId,
        payload: {
          title: snap.title,
          amountVnd: snap.amountVnd,
          ...(typeof before === "number" ? { beforeVnd: before } : {}),
        },
      };
    }
    case "payment_recorded":
    case "payment_voided":
    case "payment_disputed": {
      const { fromId, toId, amountVnd, method } = p;
      if (
        typeof fromId !== "string" ||
        typeof toId !== "string" ||
        typeof amountVnd !== "number" ||
        (method !== "sent" && method !== "received")
      ) {
        return null;
      }
      return { kind: e.kind, actorId, payload: { fromId, toId, amountVnd, method } };
    }
    case "account_saved":
      return typeof p.bankName === "string"
        ? { kind: e.kind, actorId, payload: { bankName: p.bankName } }
        : null;
    case "member_renamed":
      return typeof p.from === "string" && typeof p.to === "string"
        ? { kind: e.kind, actorId, payload: { from: p.from, to: p.to } }
        : null;
    case "plan_item_deleted":
      return typeof p.title === "string"
        ? { kind: e.kind, actorId, payload: { title: p.title } }
        : null;
    default:
      return null;
  }
}
