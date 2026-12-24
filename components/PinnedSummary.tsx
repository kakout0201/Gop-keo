import { AvatarStack } from "@/components/MemberAvatar";
import { PinEditor } from "@/components/PinEditor";
import { formatVnd } from "@/lib/domain/money";
import { pinnedSummary } from "@/lib/view/sections/closing";
import type { TripView } from "@/lib/view/types";
import { safeHost } from "@/lib/view/safe-host";

// S6 thẻ ghim (P08, AC-06.2): "Đã chốt", ngày, chỗ · giá, avatar mọi thành viên, "N người đi", ghi chú và album ảnh (US-29).
export function PinnedSummary({ view }: { view: TripView }) {
  const pinned = pinnedSummary(view);
  if (!pinned) return null;
  const goers = view.members.filter((m) => pinned.memberIds.includes(m.id));
  const { slug, pinnedNote, pinnedNoteBy, photoAlbumUrl } = view.trip;
  return (
    <section
      aria-label="Kèo đã chốt"
      className="flex flex-col gap-2 rounded-card border-2 border-primary-line bg-surface p-4"
    >
      <span className="flex w-fit items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-caption font-extrabold text-primary-text">
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <path d="M5 12l5 5L20 7" />
        </svg>
        Đã chốt
      </span>
      {pinned.destination ? (
        <p className="-mb-2 text-title font-extrabold">{pinned.destination}</p>
      ) : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-title font-extrabold">{pinned.dateLabel}</p>
        {view.trip.countdown ? (
          <p className="font-extrabold whitespace-nowrap text-primary-text">
            {view.trip.countdown}
          </p>
        ) : null}
      </div>
      {pinned.place ? (
        <p className="text-body">
          {pinned.place.name}
          {pinned.place.pricePerNightVnd !== null
            ? ` · ${formatVnd(pinned.place.pricePerNightVnd)}/đêm`
            : ""}
        </p>
      ) : null}
      {pinned.place?.url ? (
        <a
          href={pinned.place.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex min-h-11 items-center self-start font-bold text-primary-text underline"
        >
          Xem chỗ ở ({safeHost(pinned.place.url)})
        </a>
      ) : null}
      <div className="flex items-center gap-2">
        <AvatarStack members={goers} size={30} />
        <span className="shrink-0 text-caption text-text-muted">{goers.length} người đi</span>
      </div>
      {pinnedNote ? (
        <div className="flex flex-col gap-1 rounded-input bg-surface-muted px-3 py-2 [overflow-wrap:anywhere]">
          {pinnedNoteBy ? (
            <p className="text-caption text-text-muted-strong">{pinnedNoteBy} ghim</p>
          ) : null}
          <p className="whitespace-pre-line">{pinnedNote}</p>
        </div>
      ) : null}
      {photoAlbumUrl ? (
        <a
          href={photoAlbumUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex min-h-12 items-center justify-center rounded-full border-[1.5px] border-primary px-4 py-2 text-center font-extrabold [overflow-wrap:anywhere] text-primary-text"
        >
          Album ảnh cả nhóm ({safeHost(photoAlbumUrl)})
        </a>
      ) : null}
      {view.viewer.memberId ? <PinEditor slug={slug} pin={{ pinnedNote, photoAlbumUrl }} /> : null}
    </section>
  );
}
