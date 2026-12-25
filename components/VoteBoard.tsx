"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { setVote } from "@/lib/actions/votes";
import { formatVnd } from "@/lib/domain/money";
import { voteReminder } from "@/lib/domain/reminders";
import { pickCount } from "@/lib/view/vote-text";
import { safeHost } from "@/lib/view/safe-host";
import { withMyVotes, type VoteView } from "@/lib/view/optimistic-votes";
import { AvatarStack } from "@/components/MemberAvatar";
import { copyText } from "@/components/CopyButton";
import { PickNameLine } from "@/components/PickNameButton";
import { Toast } from "@/components/Toast";
import { useHydrated } from "@/components/useHydrated";
import { ViewerName } from "@/components/ViewerName";
import { WhoAreYouSheet } from "@/components/WhoAreYouSheet";

type Kind = "date" | "place";
type Pending = { kind: Kind; optionId: string } | null;

// S3 Tab Kèo đang vote (US-03, US-04, US-05). Chạm là lưu; lần đầu hỏi "Bạn là ai?"; cập nhật lạc quan, lỗi thì quay lại.
export function VoteBoard({ slug, view }: { slug: string; view: VoteView }) {
  const router = useRouter();
  const viewerId = view.viewer.memberId;
  const me = view.members.find((m) => m.id === viewerId);
  // Tên vừa chọn ở "Bạn là ai?" khi dữ liệu server chưa tải lại xong: chạm tiếp thì vote luôn, không hỏi lại tên.
  const [claimedName, setClaimedName] = useState<string | null>(null);
  // Người mới chọn tên: server chưa trả viewerId thì tìm theo tên; tên mới hẳn thì chưa có id.
  const meId = viewerId ?? view.members.find((m) => m.name === claimedName)?.id ?? null;
  // Lựa chọn của mình = dữ liệu server + thay đổi lạc quan chưa được server xác nhận.
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  const [seenView, setSeenView] = useState(view);
  if (seenView !== view) {
    // Dữ liệu server mới → chỉ bỏ thay đổi lạc quan mà server đã khớp (mẫu "điều chỉnh state theo props" của React).
    // Dữ liệu cũ hơn lần chạm (vd trả về cùng lúc với "Bạn là ai?") không được xóa lựa chọn vừa chạm.
    setSeenView(view);
    if (viewerId) setClaimedName(null); // server đã biết tên; giữ lại thì tab khác bấm "đổi" vẫn tưởng còn tên
    const server = myVotes(view, meId);
    setOverrides((prev) => new Map([...prev].filter(([id, on]) => server.has(id) !== on)));
  }
  const mine = withOverrides(myVotes(view, meId), overrides);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingVote, setPendingVote] = useState<Pending>(null);
  useEffect(() => () => setSheetOpen(false), []); // Next giữ trang đã rời cùng state
  const [toast, setToast] = useState<string | null>(null);
  const [saving, startTransition] = useTransition();

  const { dateOptions, placeOptions, voteSummary } =
    viewerId || claimedName ? withMyVotes(view, meId, mine) : view;

  const closeToast = () => setToast(null);

  // Lần chạm chưa gửi của từng lựa chọn, và lần chạm mới nhất (kể cả đang gửi).
  const queue = useRef(new Map<string, (send: boolean) => void>());
  const latest = useRef(new Map<string, symbol>());
  useEffect(() => {
    // Rời trang, ẩn app hay khóa máy khi chưa hết thời gian gộp: gửi luôn, không để mất phiếu.
    const flush = () => queue.current.forEach((settle) => settle(true));
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, []);

  // Giao diện đổi ngay; chạm liên tiếp một lựa chọn trong 250ms chỉ gửi trạng thái cuối.
  // joinedAs: phiếu đầu ngay sau khi chọn tên, gửi luôn và có toast báo đã lưu cho ai (AC-04.2).
  const vote = (kind: Kind, optionId: string, on: boolean, joinedAs?: string) => {
    queue.current.get(optionId)?.(false);
    const token = Symbol();
    latest.current.set(optionId, token);
    // Đặt lựa chọn tạm NGOÀI transition: cập nhật trong startTransition(async) chỉ hiện khi cả action
    // (kể cả router.refresh) xong, nên chạm lần hai ngay sau đó sẽ đọc nhầm trạng thái cũ.
    setOverrides((prev) => new Map(prev).set(optionId, on));
    const send = new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => settle(true), joinedAs ? 0 : 250);
      const settle = (value: boolean) => {
        window.clearTimeout(timer);
        queue.current.delete(optionId);
        resolve(value);
      };
      queue.current.set(optionId, settle);
    });
    const undo = () => {
      if (latest.current.get(optionId) !== token) return; // đã chạm tiếp: để lần chạm mới quyết định
      // Bỏ thay đổi lạc quan để hiện đúng theo server, không đoán trạng thái cũ.
      setOverrides((prev) => new Map([...prev].filter(([id]) => id !== optionId)));
    };
    startTransition(async () => {
      if (!(await send)) return;
      const result = await setVote({ slug, kind, optionId, on }).catch(() => null);
      if (!result) {
        // Mất mạng: quay lại lựa chọn cũ và báo (AC-04.5).
        undo();
        setToast("Mất kết nối, chưa lưu được. Bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        undo();
        if (result.error.code === "NOT_MEMBER") {
          setClaimedName(null);
          setPendingVote(on ? { kind, optionId } : null); // cú chạm bỏ phiếu không được thành phiếu mới của tên khác
          setSheetOpen(true);
          return;
        }
        setToast(result.error.message);
        router.refresh(); // vd kèo vừa được chốt ở máy khác
        return;
      }
      if (joinedAs) setToast(`Đã lưu lựa chọn của ${joinedAs}!`);
      router.refresh();
    });
  };

  const tap = (kind: Kind, optionId: string) => {
    if (view.trip.status !== "voting") return;
    if (!viewerId && !claimedName) {
      setPendingVote({ kind, optionId });
      setSheetOpen(true);
      return;
    }
    vote(kind, optionId, !mine.has(optionId));
  };

  const voted = mine.size > 0;
  const multi = dateOptions.some((o) => o.destination); // chọn giữa nhiều nơi đi
  const notVotedNames = voteSummary.notVotedIds
    .filter((id) => id !== viewerId)
    .map((id) => view.members.find((m) => m.id === id)?.name ?? "");
  const creator = view.members.find((m) => m.id === view.creatorMemberId);
  const { votedCount, memberCount } = voteSummary;
  const subline = view.viewer.isCreator
    ? `Bạn rủ · ${votedCount}/${memberCount} đã chọn${notVotedNames.length && notVotedNames.length <= 2 ? ` · còn ${notVotedNames.join(", ")}` : ""}`
    : viewerId
      ? `${votedCount}/${memberCount} người đã chọn · `
      : `${votedCount}/${memberCount} người đã chọn`;

  // Kèo nhiều nơi: mỗi nơi một nhóm gồm ngày và chỗ ở của nó, đúng thứ tự người tạo nhập (R2).
  const places = [...new Set(dateOptions.flatMap((o) => o.destination ?? []))];
  const otherStays = placeOptions.filter((o) => !o.destination); // kèo một nơi, hoặc kèo cũ chưa rõ nơi
  const dateCard = (o: (typeof dateOptions)[number]) => (
    <OptionCard
      key={o.id}
      title={
        <>
          {o.destination ? <span className="sr-only">{o.destination} </span> : null}
          {o.label}
        </>
      }
      voters={o.voterIds}
      leading={o.leading}
      selected={mine.has(o.id)}
      view={view}
      onTap={() => tap("date", o.id)}
    />
  );
  const placeCard = (o: (typeof placeOptions)[number]) => (
    <OptionCard
      key={o.id}
      title={o.name}
      detail={o.pricePerNightVnd !== null ? `${formatVnd(o.pricePerNightVnd)}/đêm` : undefined}
      url={o.url}
      voters={o.voterIds}
      leading={o.leading}
      selected={mine.has(o.id)}
      view={view}
      onTap={() => tap("place", o.id)}
    />
  );

  return (
    <>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          {subline}
          {viewerId && !view.viewer.isCreator ? (
            <b className="text-primary-text">{voted ? "bạn đã chọn" : "bạn chưa chọn"}</b>
          ) : null}
        </p>
        {me ? (
          <ViewerName
            slug={slug}
            name={me.name}
            hasPayoutAccount={me.hasPayoutAccount}
            isOriginDevice={view.viewer.isOriginDevice}
            removableId={view.viewer.isCreator ? null : me.id}
            disabled={saving}
            onReleased={() => {
              setClaimedName(null);
              setOverrides(new Map());
              setPendingVote(null);
              setSheetOpen(true); // đổi tên trong một bước (AC-04.10)
            }}
          />
        ) : claimedName ? null : (
          <>
            <p className="py-1">
              {creator?.name} rủ bạn đi chơi. Chạm vào{" "}
              <b>
                {multi ? "những chuyến" : dateOptions.length > 1 ? "những ngày" : "ngày"} bạn đi
                được
              </b>
              .
            </p>
            <PickNameLine
              slug={slug}
              members={view.members}
              suggestedName={view.viewer.suggestedName}
              onDone={setClaimedName}
            />
          </>
        )}
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-heading font-extrabold">
          {multi ? "Bạn muốn đi đâu nè?" : "Bạn đi được hôm nào nè?"}
        </h2>
        <div className="flex items-start justify-between gap-2 text-caption text-text-muted">
          <p>Chọn nhiều cũng được, chạm là lưu</p>
          {/* Luôn chiếm chỗ để bảng chọn không nhảy. */}
          <span role="status" className={`shrink-0 ${saving ? "" : "invisible"}`}>
            Đang lưu…
          </span>
        </div>
        {multi ? null : dateOptions.map(dateCard)}
      </section>

      {places.map((where) => {
        const stays = placeOptions.filter((o) => o.destination === where);
        return (
          <section key={where} aria-label={where} className="flex flex-col gap-2">
            <h3 className="text-heading font-extrabold">{where}</h3>
            {dateOptions.filter((o) => o.destination === where).map(dateCard)}
            {stays.length ? (
              <>
                <h4 className="font-extrabold">Chỗ ở tại {where}</h4>
                {stays.map(placeCard)}
              </>
            ) : null}
          </section>
        );
      })}

      {otherStays.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-heading font-extrabold">Bạn thích chỗ ở nào?</h2>
          {otherStays.map(placeCard)}
        </section>
      ) : null}

      {viewerId && voted ? (
        <p className={`-mb-3 text-center font-bold text-primary-text ${saving ? "invisible" : ""}`}>
          ✓ Đã lưu lựa chọn của bạn.
        </p>
      ) : null}
      {!viewerId ? (
        <p className="text-center text-caption text-text-muted">
          Lần đầu chạm sẽ hỏi tên bạn. Không cần mật khẩu.
        </p>
      ) : view.viewer.isCreator ? null : (
        <p className="text-center text-caption text-text-muted">
          Cả nhóm chọn xong, {creator?.name} sẽ chốt {multi ? "nơi đi và ngày" : "ngày đi"}.
        </p>
      )}

      {viewerId && notVotedNames.length ? (
        <button
          type="button"
          onClick={async () => {
            const link = `${window.location.origin}/k/${slug}`;
            if (
              await copyText(
                voteReminder(notVotedNames, view.trip.title, link, multi ? "places" : "dates"),
              )
            ) {
              setToast("Đã copy tin nhắc. Dán vào nhóm Zalo nhé.");
            }
          }}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
        >
          Nhắc người chưa chọn
        </button>
      ) : null}

      <WhoAreYouSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        slug={slug}
        members={view.members}
        suggestedName={view.viewer.suggestedName}
        purpose={pendingVote ? "vote" : "identity"}
        onDone={(name) => {
          setSheetOpen(false);
          setClaimedName(name);
          if (pendingVote) vote(pendingVote.kind, pendingVote.optionId, true, name);
          else router.refresh();
          setPendingVote(null);
        }}
      />
      <Toast message={toast} onDone={closeToast} />
    </>
  );
}

function myVotes(view: VoteView, id: string | null): Set<string> {
  if (!id) return new Set();
  return new Set(
    [...view.dateOptions, ...view.placeOptions]
      .filter((o) => o.voterIds.includes(id))
      .map((o) => o.id),
  );
}

function withOverrides(base: Set<string>, overrides: Map<string, boolean>): Set<string> {
  const next = new Set(base);
  for (const [id, on] of overrides) {
    if (on) next.add(id);
    else next.delete(id);
  }
  return next;
}

function OptionCard({
  title,
  detail,
  url,
  voters,
  leading,
  selected,
  view,
  onTap,
}: {
  title: ReactNode;
  detail?: string;
  url?: string | null;
  voters: string[];
  leading: boolean;
  selected: boolean;
  view: VoteView;
  onTap: () => void;
}) {
  // Chạm trước khi JS tải xong thì cú chạm mất hẳn: khóa ô tới lúc đó thay vì để trông như bấm được.
  const ready = useHydrated();
  const voterMembers = voters
    .map((id) => view.members.find((m) => m.id === id))
    .filter((m) => m !== undefined);
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-card border px-3 py-3 ${
        selected ? "border-primary-line bg-primary-soft" : "border-border bg-surface"
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        onClick={onTap}
        disabled={!ready || view.trip.status !== "voting"}
        className="flex min-h-11 w-full items-center gap-3 text-left disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-[1.5px] ${
            selected
              ? "border-primary bg-primary text-on-primary"
              : "border-border-strong bg-surface"
          }`}
        >
          {selected ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            >
              <path d="M5 12l5 5L20 7" />
            </svg>
          ) : null}
        </span>
        <span className={`flex-1 ${selected ? "font-extrabold" : ""}`}>{title}</span>
        <span className="shrink-0 text-caption text-text-muted">{pickCount(voters.length)}</span>
      </button>
      {detail ? <span className="pl-9 text-caption text-text-muted">{detail}</span> : null}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="min-h-6 pl-9 text-caption font-bold text-primary-text underline"
        >
          Xem chỗ ở ({safeHost(url)})
        </a>
      ) : null}
      {leading ? (
        <span className="pl-9 text-caption font-extrabold text-primary-text">
          ★ Nhiều người chọn nhất
        </span>
      ) : null}
      {voterMembers.length ? (
        <span className="pl-9">
          <AvatarStack members={voterMembers} size={26} />
        </span>
      ) : null}
    </div>
  );
}
