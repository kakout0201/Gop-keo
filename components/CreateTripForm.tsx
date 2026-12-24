"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createTrip, updateTrip } from "@/lib/actions/trip";
import { AmountSuggestions } from "@/components/AmountSuggestions";
import { groupDigits, parseVndText } from "@/lib/domain/money";
import { Calendar, summarizeRanges, toRanges } from "@/components/Calendar";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useHydrated } from "@/components/useHydrated";

// Một nơi đi và các ngày của nó. Kèo chỉ chọn ngày = đúng một DestDraft, không gửi tên.
// `old`: lựa chọn đang có (sửa kèo), gửi lại id để giữ lượt chọn khi đổi tên nơi đi.
type DestDraft = {
  key: number; // bỏ một nơi thì lịch của nơi khác không nhận nhầm tháng đang mở
  name: string;
  days: Set<string>;
  old: { id: string; start: string }[];
};
type PlaceDraft = { id?: string; name: string; price: string; url: string };

// Chế độ sửa (S1, US-08): dữ liệu kèo hiện tại; không có ô "Tên của bạn".
export type EditTrip = {
  slug: string;
  title: string;
  multi: boolean; // chọn giữa nhiều nơi đi
  dests: { name: string; days: string[]; old: { id: string; start: string }[] }[];
  places: { id: string; name: string; pricePerNightVnd: number | null; url: string | null }[];
};
let lastKey = 0;
const emptyDest = (): DestDraft => ({ key: ++lastKey, name: "", days: new Set(), old: [] });
const emptyPlace = (): PlaceDraft => ({ name: "", price: "", url: "" });
const input =
  "h-12 w-full rounded-input border-[1.5px] border-border-strong bg-surface px-4 text-body outline-none focus:border-primary";
const label = "text-caption font-extrabold";

// S1 Tạo kèo (US-01): tên kèo, tên mình, ngày (lịch nhiều ngày), 0–6 chỗ. Lỗi giữ nguyên dữ liệu đã nhập.
// Có `edit` → chế độ sửa kèo (US-08): bỏ ngày/chỗ thì lựa chọn và lượt chọn của nó mất.
// `from` (slice 08, "Tạo kèo mới với nhóm này"): tên của tôi ở kèo cũ để điền sẵn, và tên những người còn lại.
export function CreateTripForm({
  minDate,
  edit,
  from,
}: {
  minDate: string;
  edit?: EditTrip;
  from?: { myName: string; others: string[] };
}) {
  const router = useRouter();
  const [title, setTitle] = useState(edit?.title ?? "");
  const [name, setName] = useState(from?.myName ?? "");
  const [multi, setMulti] = useState(edit?.multi ?? false);
  const [dests, setDests] = useState<DestDraft[]>(
    () =>
      edit?.dests.map((d) => ({ ...emptyDest(), ...d, days: new Set(d.days) })) ?? [emptyDest()],
  );
  const [openDest, setOpenDest] = useState(0); // mỗi lúc chỉ mở lịch của một nơi cho đỡ dài
  const [places, setPlaces] = useState<PlaceDraft[]>(
    edit?.places.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.pricePerNightVnd === null ? "" : String(p.pricePerNightVnd),
      url: p.url ?? "",
    })) ?? [],
  );
  const [editingPlaces, setEditingPlaces] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();
  const busy = useRef(false); // chạm đúp: lần hai không được tạo thêm kèo
  const ready = useHydrated();

  const editDest = (i: number, change: (d: DestDraft) => DestDraft) =>
    setDests((ds) => ds.map((d, j) => (j === i ? change(d) : d)));
  const toggle = (i: number, day: string) =>
    editDest(i, (d) => {
      const days = new Set(d.days);
      if (!days.delete(day)) days.add(day);
      return { ...d, days };
    });

  const submit = () => {
    if (busy.current) return;
    setError(null);
    setFieldErrors({});
    const unnamed = places.some((p) => !p.name.trim() && (p.price.trim() || p.url.trim()));
    const badPrice = places.some((p) => p.price.trim() && parseVndText(p.price) === null);
    if (unnamed || badPrice) {
      setFieldErrors({
        places: [
          unnamed
            ? "Có chỗ ở đã nhập giá hoặc link mà chưa có tên"
            : "Giá mỗi đêm chưa đúng, nhập như 2.800.000",
        ],
      });
      setEditingPlaces(true);
      setError("Kiểm tra lại các ô được đánh dấu nhé.");
      return;
    }
    const used = multi ? dests.filter((d) => d.name.trim() || d.days.size) : dests.slice(0, 1);
    const half = multi ? used.find((d) => !d.name.trim() || !d.days.size) : undefined;
    if (half) {
      setFieldErrors({
        dateRanges: [
          half.name.trim()
            ? `Chọn ngày cho ${half.name.trim()} nhé`
            : "Có nơi đã chọn ngày mà chưa ghi tên",
        ],
      });
      setOpenDest(dests.indexOf(half));
      setError("Kiểm tra lại các ô được đánh dấu nhé.");
      return;
    }
    // Mở lại kèo thì các ngày cùng tên gộp về một nơi: ghi hai lần sẽ bị nối ngày và mất lượt chọn.
    const nameOf = (d: DestDraft) => d.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
    const twice = multi
      ? used.find((d, i) => used.findIndex((o) => nameOf(o) === nameOf(d)) < i)
      : undefined;
    if (twice) {
      setFieldErrors({
        dateRanges: [`${twice.name.trim()} bị ghi hai lần, bạn gộp ngày vào một chỗ nhé`],
      });
      setOpenDest(dests.indexOf(twice));
      setError("Kiểm tra lại các ô được đánh dấu nhé.");
      return;
    }
    const dateRanges = used.flatMap((d) =>
      toRanges(d.days).map((r) => ({
        ...r,
        id: d.old.find((o) => o.start === r.start)?.id,
        destination: multi ? d.name : null,
      })),
    );
    const filled = places.filter((p) => p.name.trim());
    const placeInput = filled.map((p) => ({
      ...(p.id ? { id: p.id } : {}),
      name: p.name,
      pricePerNightVnd: parseVndText(p.price) || null, // bỏ trống hoặc toàn số 0 = chưa có giá
      url: p.url.trim() ? p.url.trim() : null,
    }));
    busy.current = true;
    startTransition(async () => {
      const result = await (
        edit
          ? updateTrip({ slug: edit.slug, title, dateRanges, places: placeInput })
          : createTrip({ title, creatorName: name, dateRanges, places: placeInput })
      ).catch(() => null);
      busy.current = false;
      if (!result) {
        setError(
          edit
            ? "Mất kết nối, chưa lưu được. Bạn thử lại nhé."
            : "Mất kết nối, chưa tạo được kèo. Bạn thử lại nhé.",
        );
        return;
      }
      if (result.ok) {
        router.push(
          edit ? `/k/${edit.slug}` : `/k/${(result.data as { slug: string }).slug}/chia-se`,
        );
        return;
      }
      const fields = (result.error.details?.fieldErrors ?? {}) as Record<string, string[]>;
      setFieldErrors(fields);
      if (fields.places) setEditingPlaces(true); // câu lỗi của chỗ nằm trong khung đang thu gọn
      setError(
        result.error.code === "VALIDATION"
          ? "Kiểm tra lại các ô được đánh dấu nhé."
          : result.error.message,
      );
    });
  };

  const fieldError = (key: string) =>
    fieldErrors[key]?.length ? (
      <p className="text-caption text-danger">{fieldErrors[key][0]}</p>
    ) : null;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className={label}>Tên chuyến đi</span>
        <input
          className={input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="VD: Vũng Tàu 2N1Đ"
          maxLength={60}
        />
        {fieldError("title")}
      </label>
      {from && from.others.length > 0 ? (
        <div className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
          <p className="font-extrabold">Rủ lại nhóm cũ: {from.others.join(", ")}</p>
          <p className="text-caption text-text-muted">
            Tạo xong, gửi link vào đúng nhóm Zalo cũ. Ai đã chọn tên ở kèo trước thì mở link sẽ thấy
            tên mình điền sẵn.
          </p>
        </div>
      ) : null}
      {edit ? null : (
        <label className="flex flex-col gap-1.5">
          <span className={label}>Tên của bạn</span>
          <input
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Hùng"
            maxLength={30}
            autoComplete="given-name"
          />
          {fieldError("creatorName")}
        </label>
      )}
      {multi ? (
        <fieldset className="flex flex-col gap-3">
          <legend className={`${label} mb-1.5`}>
            Các nơi đang phân vân, mỗi nơi có ngày riêng
          </legend>
          {dests.map((dest, i) =>
            i === openDest ? (
              <div
                key={dest.key}
                className="flex flex-col gap-2 rounded-card border border-primary-line bg-surface p-3"
              >
                <input
                  className={input}
                  aria-label={`Nơi đi ${i + 1}`}
                  placeholder="VD: Đà Lạt"
                  value={dest.name}
                  maxLength={40}
                  onChange={(e) => editDest(i, (d) => ({ ...d, name: e.target.value }))}
                />
                <DatePicker days={dest.days} onToggle={(day) => toggle(i, day)} minDate={minDate} />
                <button
                  type="button"
                  className="min-h-11 self-start font-bold text-primary-text underline"
                  onClick={() => {
                    // Còn một nơi thì quay về chỉ chọn ngày, giữ ngày đã chọn.
                    if (dests.length === 1) setMulti(false);
                    else setDests((ds) => ds.filter((_, j) => j !== i));
                    setOpenDest(0);
                  }}
                >
                  {dests.length === 1 ? "Không ghi nơi đi" : "Bỏ nơi này"}
                </button>
              </div>
            ) : (
              <button
                key={dest.key}
                type="button"
                onClick={() => setOpenDest(i)}
                className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2 text-left"
              >
                <span>
                  <b>{dest.name.trim() || `Nơi đi ${i + 1}`}</b>
                  <span className="block text-caption text-text-muted">
                    {summarizeRanges(toRanges(dest.days)) || "Chưa chọn ngày nào"}
                  </span>
                </span>
                <span className="shrink-0 font-extrabold text-primary-text">Sửa</span>
              </button>
            ),
          )}
          {dests.length < 6 ? (
            <button
              type="button"
              className="min-h-12 rounded-full border-[1.5px] border-border-strong font-bold"
              onClick={() => {
                setDests((ds) => [...ds, emptyDest()]);
                setOpenDest(dests.length);
              }}
            >
              + Thêm nơi khác
            </button>
          ) : null}
          {fieldError("dateRanges")}
        </fieldset>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className={label}>Ngày đề xuất · chạm để chọn, chọn nhiều cũng được</span>
          <DatePicker days={dests[0].days} onToggle={(day) => toggle(0, day)} minDate={minDate} />
          {fieldError("dateRanges")}
          <button
            type="button"
            onClick={() => setMulti(true)}
            className="min-h-11 self-start text-left font-bold text-primary-text underline"
          >
            Nhóm đang phân vân nhiều nơi?
          </button>
        </div>
      )}

      {editingPlaces ? (
        <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3">
          <legend className={`${label} px-1`}>Chỗ ở (không bắt buộc)</legend>
          {multi ? (
            <p className="text-caption text-text-muted">
              Chỗ ở thuộc nơi nào thì ghi kèm tên nơi đó. Chưa rõ thì để trống, chốt nơi đi rồi
              tính.
            </p>
          ) : null}
          {places.map((place, i) => (
            <div
              key={i}
              className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0"
            >
              <input
                className={input}
                aria-label={`Tên chỗ ở ${i + 1}`}
                placeholder="VD: Homestay Biển Xanh"
                value={place.name}
                maxLength={80}
                onChange={(e) =>
                  setPlaces((ps) =>
                    ps.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)),
                  )
                }
              />
              <span aria-hidden="true" className="text-caption text-text-muted">
                Giá mỗi đêm
              </span>
              <input
                className={input}
                aria-label={`Giá mỗi đêm chỗ ở ${i + 1}`}
                placeholder="VD: 2.800.000 (không bắt buộc)"
                inputMode="numeric"
                value={place.price}
                onChange={(e) =>
                  setPlaces((ps) =>
                    ps.map((p, j) => (j === i ? { ...p, price: e.target.value } : p)),
                  )
                }
                onBlur={() => {
                  // Hiện đúng số sẽ lưu ("2800k" → 2.800.000). Toàn số 0 = chưa có giá: xóa trắng cho khỏi tưởng đã nhập.
                  const value = parseVndText(place.price);
                  if (value !== null)
                    setPlaces((ps) =>
                      ps.map((p, j) =>
                        j === i ? { ...p, price: value ? groupDigits(String(value)) : "" } : p,
                      ),
                    );
                }}
              />
              <AmountSuggestions
                text={place.price}
                max={1_000_000_000}
                onPick={(value) =>
                  setPlaces((ps) =>
                    ps.map((p, j) => (j === i ? { ...p, price: groupDigits(String(value)) } : p)),
                  )
                }
              />
              <input
                className={input}
                aria-label={`Link chỗ ở ${i + 1}`}
                placeholder="https://... (không bắt buộc)"
                inputMode="url"
                value={place.url}
                onChange={(e) =>
                  setPlaces((ps) => ps.map((p, j) => (j === i ? { ...p, url: e.target.value } : p)))
                }
              />
              <button
                type="button"
                className="min-h-11 self-start font-bold text-primary-text underline"
                onClick={() => setPlaces((ps) => ps.filter((_, j) => j !== i))}
              >
                Bỏ chỗ ở này
              </button>
            </div>
          ))}
          {places.length < 6 ? (
            <button
              type="button"
              className="min-h-11 rounded-full border-[1.5px] border-border-strong font-bold"
              onClick={() => setPlaces((ps) => [...ps, emptyPlace()])}
            >
              + Thêm chỗ ở
            </button>
          ) : null}
          {fieldError("places")}
        </fieldset>
      ) : (
        <button
          type="button"
          onClick={() => {
            setEditingPlaces(true);
            if (places.length === 0) setPlaces([emptyPlace()]);
          }}
          className="flex min-h-14 items-center justify-between rounded-card border border-dashed border-border-strong px-4 text-left"
        >
          {places.length ? (
            <>
              <span>
                <b>Chỗ ở:</b> {places.length} chỗ
              </span>
              <span className="font-extrabold text-primary-text">Sửa</span>
            </>
          ) : (
            <span className="font-bold">+ Thêm chỗ ở (không bắt buộc)</span>
          )}
        </button>
      )}

      {error ? <ErrorBanner message={error} /> : null}
      <button
        type="submit"
        disabled={pending || !ready}
        className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
      >
        {edit ? (pending ? "Đang lưu…" : "Lưu thay đổi") : pending ? "Đang tạo…" : "Tạo chuyến đi"}
      </button>
    </form>
  );
}

function DatePicker({
  days,
  onToggle,
  minDate,
}: {
  days: ReadonlySet<string>;
  onToggle: (day: string) => void;
  minDate: string;
}) {
  const ranges = toRanges(days);
  return (
    <>
      <Calendar selected={days} onToggle={onToggle} minDate={minDate} />
      <p className="text-body">
        {ranges.length ? (
          <>
            Đã chọn: <b>{summarizeRanges(ranges)}</b>
          </>
        ) : (
          <span className="text-text-muted">Chưa chọn ngày nào</span>
        )}
      </p>
    </>
  );
}
