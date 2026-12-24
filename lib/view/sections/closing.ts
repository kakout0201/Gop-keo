import type { TripBundle } from "@/lib/db/load-trip";
import type { ViewContext } from "@/lib/view/context";
import type { TripView } from "@/lib/view/types";

// Slice 03 (US-06, PRD R2): ngày/chỗ đã chốt nằm sẵn ở view.trip.closed (core). Kèo đã chốt thì không còn
// "★ Đang dẫn" và không còn chấm đỏ "chưa vote" ở tab Kèo (vote đã đóng).
// Giữ chữ ký hàm để các slice chạy song song không phải sửa build-trip-view.ts.
export function applyClosing(view: TripView, bundle: TripBundle, ctx: ViewContext): void {
  void bundle;
  void ctx;
  if (view.trip.status !== "closed") return;
  for (const option of [...view.dateOptions, ...view.placeOptions]) option.leading = false;
  if (view.me) view.me.dots.keo = false;
}

type Option = { id: string; voterIds: string[] };

// Nhiều phiếu nhất; hòa thì lựa chọn đứng trước (ngày sớm hơn / chỗ thêm trước — view đã sắp theo thứ tự đó).
function topOption<T extends Option>(options: T[]): T | undefined {
  return options.reduce<T | undefined>(
    (best, o) => (!best || o.voterIds.length > best.voterIds.length ? o : best),
    undefined,
  );
}

// S5: lựa chọn chọn sẵn khi chốt (R2).
export function defaultClosingChoice(view: TripView): {
  dateOptionId: string;
  placeOptionId: string | null;
} {
  const date = topOption(view.dateOptions)!;
  return {
    dateOptionId: date.id,
    // Chọn giữa nhiều nơi: chỗ ở nhiều phiếu nhất có thể thuộc nơi khác, để người chốt tự chọn.
    placeOptionId: date.destination ? null : (topOption(view.placeOptions)?.id ?? null),
  };
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`;
}

// S5 (AC-06.1): "Còn Khoa chưa chọn. Chốt luôn cũng được, Khoa vẫn xem được kết quả." Không nhắc chính người xem.
export function closingNote(view: TripView): string | null {
  const names = view.voteSummary.notVotedIds
    .filter((id) => id !== view.viewer.memberId)
    .map((id) => view.members.find((m) => m.id === id)?.name)
    .filter((name): name is string => !!name);
  if (!names.length) return null;
  const who = names.length === 1 ? names[0] : "mọi người";
  return `Còn ${joinNames(names)} chưa chọn. Chốt luôn cũng được, ${who} vẫn xem được kết quả.`;
}

// S6 thẻ ghim (AC-06.2): ngày, chỗ (kèm giá), ai đi = mọi thành viên (kể cả người vào sau khi chốt).
export function pinnedSummary(view: TripView): {
  destination: string | null;
  dateLabel: string;
  place: { name: string; pricePerNightVnd: number | null; url: string | null } | null;
  memberIds: string[];
} | null {
  const closed = view.trip.closed;
  if (view.trip.status !== "closed" || !closed) return null;
  const date = view.dateOptions.find((o) => o.id === closed.dateOptionId);
  const place = view.placeOptions.find((o) => o.id === closed.placeOptionId);
  return {
    destination: date?.destination ?? null,
    dateLabel: date?.label ?? "",
    place: place
      ? { name: place.name, pricePerNightVnd: place.pricePerNightVnd, url: place.url }
      : null,
    memberIds: view.members.map((m) => m.id),
  };
}
