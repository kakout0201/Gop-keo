import "server-only";
import { db } from "@/lib/db/client";

// Đọc mọi bảng của một kèo (các truy vấn chạy song song, luôn lọc trip_id). Chỉ dùng ở server: có device id
// và số TK; lib/view/* quyết định phần nào được đưa xuống client.

type TripRow = {
  id: string;
  slug: string;
  title: string;
  status: "voting" | "closed";
  creator_member_id: string;
  closed_date_option_id: string | null;
  closed_place_option_id: string | null;
  closed_at: string | null;
  pinned_note: string | null;
  photo_album_url: string | null;
  plan_url: string | null;
  money_version: number;
  created_at: string;
};
type MemberRow = {
  id: string;
  display_name: string;
  join_order: number;
  created_at: string;
  created_by_device_id: string | null; // máy gốc của tên (R12)
};
export type MemberDeviceRow = {
  member_id: string;
  device_id: string;
  claimed_via: "created" | "claimed";
  created_at: string;
};
type DateOptionRow = {
  id: string;
  destination: string | null;
  start_date: string;
  end_date: string;
  position: number; // thứ tự người tạo nhập; 0 = kèo tạo trước v1.5
};
type PlaceOptionRow = {
  id: string;
  destination: string | null;
  name: string;
  price_per_night_vnd: number | null;
  url: string | null;
  position: number;
};
type VoteRow = { option_id: string; member_id: string };
type ExpenseRow = {
  id: string;
  title: string;
  amount_vnd: number;
  payer_member_id: string;
  category: string | null;
  created_by_member_id: string;
  version: number;
  created_at: string;
  updated_at: string;
};
type ShareRow = {
  expense_id: string;
  member_id: string;
  amount_vnd: number;
  fixed: boolean;
};
type PaymentRow = {
  id: string;
  from_member_id: string;
  to_member_id: string;
  amount_vnd: number;
  method: "sent" | "received";
  recorded_by_member_id: string;
  created_at: string;
  voided_at: string | null;
  voided_by_member_id: string | null;
  void_reason: "undo" | "disputed" | null;
};
export type PayoutAccountRow = {
  member_id: string;
  bank_bin: string;
  account_number: string;
  account_name: string;
  updated_at: string;
  changed_at: string | null;
  saved_from_claimed_device: boolean;
};
export type EventRow = {
  id: number;
  kind: string;
  actor_member_id: string | null;
  expense_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
};

type PlanItemRow = {
  id: string;
  day_no: number;
  start_time: string | null; // "HH:MM:SS"
  title: string;
  note: string | null;
  url: string | null;
  assignee_member_id: string | null;
  done: boolean;
  version: number;
};

export type TripBundle = {
  trip: TripRow;
  members: MemberRow[];
  memberDevices: MemberDeviceRow[];
  dateOptions: DateOptionRow[];
  placeOptions: PlaceOptionRow[];
  dateVotes: VoteRow[];
  placeVotes: VoteRow[];
  expenses: ExpenseRow[];
  shares: ShareRow[];
  payments: PaymentRow[];
  payoutAccounts: PayoutAccountRow[];
  events: EventRow[]; // mới trước: 200 sự kiện gần nhất, 200 sự kiện khoản chi gần nhất, lần ghim ghi chú cuối
  reads: { member_id: string; expense_events_seen_id: number }[];
  planItems: PlanItemRow[]; // theo thứ tự thêm vào
};

const EVENT_LIMIT = 200;

export async function loadTripBundle(slug: string): Promise<TripBundle | null> {
  const client = db();
  const { data: trip, error } = await client
    .from("trips")
    .select(
      "id, slug, title, status, creator_member_id, closed_date_option_id, closed_place_option_id, closed_at, pinned_note, photo_album_url, plan_url, money_version, created_at",
    )
    .eq("slug", slug)
    .maybeSingle<TripRow>();
  if (error) throw error;
  if (!trip) return null;

  const byTrip = <T>(table: string, columns: string, order?: [string, boolean]) => {
    let query = client.from(table).select(columns).eq("trip_id", trip.id);
    if (order) query = query.order(order[0], { ascending: order[1] });
    return query.returns<T[]>();
  };

  const events = () =>
    client
      .from("trip_events")
      .select("id, kind, actor_member_id, expense_id, payload, created_at")
      .eq("trip_id", trip.id)
      .order("id", { ascending: false });

  const results = await Promise.all([
    byTrip<MemberRow>("members", "id, display_name, join_order, created_at, created_by_device_id", [
      "join_order",
      true,
    ]),
    byTrip<MemberDeviceRow>("member_devices", "member_id, device_id, claimed_via, created_at"),
    byTrip<DateOptionRow>("date_options", "id, destination, start_date, end_date, position", [
      "start_date",
      true,
    ]),
    byTrip<PlaceOptionRow>(
      "place_options",
      "id, destination, name, price_per_night_vnd, url, position",
      ["position", true],
    ),
    byTrip<{ date_option_id: string; member_id: string }>(
      "date_votes",
      "date_option_id, member_id",
    ),
    byTrip<{ place_option_id: string; member_id: string }>(
      "place_votes",
      "place_option_id, member_id",
    ),
    client
      .from("expenses")
      .select(
        "id, title, amount_vnd, payer_member_id, category, created_by_member_id, version, created_at, updated_at",
      )
      .eq("trip_id", trip.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .returns<ExpenseRow[]>(),
    byTrip<ShareRow>("expense_shares", "expense_id, member_id, amount_vnd, fixed"),
    byTrip<PaymentRow>(
      "payments",
      "id, from_member_id, to_member_id, amount_vnd, method, recorded_by_member_id, created_at, voided_at, voided_by_member_id, void_reason",
      ["created_at", true],
    ),
    byTrip<PayoutAccountRow>(
      "payout_accounts",
      "member_id, bank_bin, account_number, account_name, updated_at, changed_at, saved_from_claimed_device",
    ),
    events().limit(EVENT_LIMIT).returns<EventRow[]>(),
    // Đọc riêng để sự kiện khác (sửa ghim, trả tiền…) không đẩy khoản chi khỏi banner R10, và ghi chú luôn có tên người ghim.
    events().like("kind", "expense_%").limit(EVENT_LIMIT).returns<EventRow[]>(),
    events()
      .eq("kind", "trip_pin_updated")
      .eq("payload->>note", "true")
      .limit(1)
      .returns<EventRow[]>(),
    // Tên đã xóa (US-37) và tên đã đổi: lịch sử vẫn ghi đúng tên, và nhận ra tên bị xóa rồi lập lại (R12). Đọc riêng hai
    // loại để đổi tên qua lại nhiều lần không đẩy lần xóa ra ngoài.
    events().eq("kind", "member_removed").limit(EVENT_LIMIT).returns<EventRow[]>(),
    events().eq("kind", "member_renamed").limit(EVENT_LIMIT).returns<EventRow[]>(),
    byTrip<{ member_id: string; expense_events_seen_id: number }>(
      "member_reads",
      "member_id, expense_events_seen_id",
    ),
    byTrip<PlanItemRow>(
      "plan_items",
      "id, day_no, start_time, title, note, url, assignee_member_id, done, version",
      ["created_at", true],
    ),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const [
    members,
    memberDevices,
    dateOptions,
    placeOptions,
    dateVotes,
    placeVotes,
    expenses,
    shares,
    payments,
    payoutAccounts,
    recentEvents,
    expenseEvents,
    notePins,
    removals,
    renames,
    reads,
    planItems,
  ] = results.map((r) => r.data ?? []);

  // Bỏ phần chia của khoản đã xóa (expense_shares không có cột deleted_at).
  const liveExpenseIds = new Set((expenses as ExpenseRow[]).map((e) => e.id));
  return {
    trip,
    members: members as MemberRow[],
    memberDevices: memberDevices as MemberDeviceRow[],
    dateOptions: dateOptions as DateOptionRow[],
    placeOptions: placeOptions as PlaceOptionRow[],
    dateVotes: (dateVotes as { date_option_id: string; member_id: string }[]).map((v) => ({
      option_id: v.date_option_id,
      member_id: v.member_id,
    })),
    placeVotes: (placeVotes as { place_option_id: string; member_id: string }[]).map((v) => ({
      option_id: v.place_option_id,
      member_id: v.member_id,
    })),
    expenses: expenses as ExpenseRow[],
    shares: (shares as ShareRow[]).filter((s) => liveExpenseIds.has(s.expense_id)),
    payments: payments as PaymentRow[],
    payoutAccounts: payoutAccounts as PayoutAccountRow[],
    events: mergeEvents(
      recentEvents as EventRow[],
      expenseEvents as EventRow[],
      notePins as EventRow[],
      removals as EventRow[],
      renames as EventRow[],
    ),
    reads: reads as { member_id: string; expense_events_seen_id: number }[],
    planItems: planItems as PlanItemRow[],
  };
}

function mergeEvents(...lists: EventRow[][]): EventRow[] {
  const byId = new Map(lists.flat().map((e) => [e.id, e]));
  return [...byId.values()].sort((a, b) => b.id - a.id);
}
