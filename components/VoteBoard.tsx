"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setVote } from "@/lib/actions/votes";
import { formatVnd } from "@/lib/domain/money";
import { voteReminder } from "@/lib/domain/reminders";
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
  const [toast, setToast] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const { dateOptions, placeOptions, voteSummary } =
    viewerId || claimedName ? withMyVotes(view, meId, mine) : view;

  const closeToast = () => setToast(null);

  const vote = (kind: Kind, optionId: string, on: boolean, name = me?.name ?? claimedName) => {
    // Đặt lựa chọn tạm NGOÀI transition: cập nhật trong startTransition(async) chỉ hiện khi cả action
    // (kể cả router.refresh) xong, nên chạm lần hai ngay sau đó sẽ đọc nhầm trạng thái cũ.
    setOverrides((prev) => new Map(prev).set(optionId, on));
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof setVote>>;
      try {
        result = await setVote({ slug, kind, optionId, on });
      } catch {
        // Mất mạng: quay lại lựa chọn cũ và báo (AC-04.5).
        setOverrides((prev) => new Map(prev).set(optionId, !on));
        setToast("Mất kết nối, chưa lưu được. Bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        setOverrides((prev) => new Map(prev).set(optionId, !on));
        if (result.error.code === "NOT_MEMBER") {
          setClaimedName(null);
          setPendingVote(on ? { kind, optionId } : null); // cú chạm bỏ phiếu không được thành phiếu mới của tên khác
          setSheetOpen(true);
          return;
        }
        setToast(result.error.message);
        return;
      }
      if (on && name) setToast(`Đã lưu vote của ${name}!`);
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
  const notVotedNames = voteSummary.notVotedIds
    .filter((id) => id !== viewerId)
    .map((id) => view.members.find((m) => m.id === id)?.name ?? "");
  const creator = view.members.find((m) => m.id === view.creatorMemberId);
  const { votedCount, memberCount } = voteSummary;
  const subline = view.viewer.isCreator
    ? `Bạn rủ · ${votedCount}/${memberCount} đã vote${notVotedNames.length && notVotedNames.length <= 2 ? ` · còn ${notVotedNames.join(", ")}` : ""}`
    : viewerId
      ? `${votedCount}/${memberCount} người đã vote · `
      : `${creator?.name ?? ""} rủ · ${votedCount}/${memberCount} người đã vote`;

  return (
    <>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold">{view.trip.title}</h1>
        <p className="text-caption text-text-muted">
          {subline}
          {viewerId && !view.viewer.isCreator ? (
            <b className="text-primary-text">{voted ? "bạn đã vote" : "bạn chưa vote"}</b>
          ) : null}
        </p>
        {viewerId || claimedName ? null : (
          <PickNameLine
            slug={slug}
            members={view.members}
            suggestedName={view.viewer.suggestedName}
            onDone={setClaimedName}
          />
        )}
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-heading font-extrabold">Bạn đi được hôm nào nè?</h2>
        {me ? (
          <ViewerName
            slug={slug}
            label="Bạn đang vote với tên"
            name={me.name}
            hasPayoutAccount={me.hasPayoutAccount}
            isOriginDevice={view.viewer.isOriginDevice}
            onReleased={() => {
              setClaimedName(null);
              setOverrides(new Map());
            }}
          />
        ) : (
          <p className="text-caption text-text-muted">Chọn nhiều cũng được, chạm là lưu</p>
        )}
        {dateOptions.map((o) => (
          <OptionCard
            key={o.id}
            title={o.label}
            voters={o.voterIds}
            leading={o.leading}
            selected={mine.has(o.id)}
            view={view}
            onTap={() => tap("date", o.id)}
          />
        ))}
      </section>

      {placeOptions.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-heading font-extrabold">Ở đâu đây?</h2>
          {placeOptions.map((o) => (
            <OptionCard
              key={o.id}
              title={o.name}
              detail={
                o.pricePerNightVnd !== null ? `${formatVnd(o.pricePerNightVnd)}/đêm` : undefined
              }
              url={o.url}
              voters={o.voterIds}
              leading={o.leading}
              selected={mine.has(o.id)}
              view={view}
              onTap={() => tap("place", o.id)}
            />
          ))}
        </section>
      ) : null}

      {!viewerId ? (
        <p className="text-center text-caption text-text-muted">
          Lần đầu chạm sẽ hỏi tên bạn. Không cần mật khẩu.
        </p>
      ) : notVotedNames.length ? (
        <button
          type="button"
          onClick={async () => {
            const link = `${window.location.origin}/k/${slug}`;
            if (await copyText(voteReminder(notVotedNames, view.trip.title, link))) {
              setToast("Đã copy tin nhắc. Dán vào nhóm Zalo nhé.");
            }
          }}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
        >
          Nhắc khéo người chưa vote
        </button>
      ) : null}

      <WhoAreYouSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        slug={slug}
        members={view.members}
        suggestedName={view.viewer.suggestedName}
        purpose="vote"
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
  title: string;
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
        <span className="shrink-0 text-caption text-text-muted">{voters.length} phiếu</span>
      </button>
      {detail ? <span className="pl-9 text-caption text-text-muted">{detail}</span> : null}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="min-h-6 pl-9 text-caption font-bold text-primary-text underline"
        >
          Xem chỗ ({safeHost(url)})
        </a>
      ) : null}
      {leading ? (
        <span className="pl-9 text-caption font-extrabold text-primary-text">★ Đang dẫn</span>
      ) : null}
      {voterMembers.length ? (
        <span className="pl-9">
          <AvatarStack members={voterMembers} size={26} />
        </span>
      ) : null}
    </div>
  );
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
