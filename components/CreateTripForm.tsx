"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createTrip, updateTrip } from "@/lib/actions/trip";
import { monthOf, summarizeRanges, type Month } from "@/components/Calendar";
import { Chip } from "@/components/Chip";
import { DateOptionPicker } from "@/components/DateOptionPicker";
import { ErrorBanner } from "@/components/ErrorBanner";
import { FieldError, PlaceFields, placeError, type PlaceDraft } from "@/components/PlaceFields";
import { useHydrated } from "@/components/useHydrated";
import { parseVndText } from "@/lib/domain/money";
import {
  MAX_PLACES,
  MAX_PLACES_EACH,
  titleFromPlaces,
  type DateRange,
} from "@/lib/domain/trip-options";

// Một nơi đi: tên, các lựa chọn ngày, chỗ ở. Kèo "Đã biết đi đâu" = nơi đầu tiên, không gửi tên.
// `old`: lựa chọn đang có (sửa kèo), gửi lại id để giữ lượt chọn khi đổi tên nơi đi.
type DestDraft = {
  key: number; // bỏ một nơi thì lịch của nơi khác không nhận nhầm trạng thái
  name: string;
  ranges: DateRange[];
  old: { id: string; start: string }[];
  places: PlaceDraft[];
  month: Month; // tháng đang xem
  singleDays: boolean; // "Đi trong ngày"
};

// Chế độ sửa (S1, US-08): dữ liệu kèo hiện tại; không có ô "Tên của bạn".
type EditTrip = {
  slug: string;
  title: string;
  multi: boolean; // chọn giữa nhiều nơi đi
  dests: {
    name: string;
    options: { id: string; start: string; end: string }[];
    places: { id: string; name: string; pricePerNightVnd: number | null; url: string | null }[];
  }[];
};
let lastKey = 0;
const emptyDest = (month: Month): DestDraft => ({
  key: ++lastKey,
  name: "",
  ranges: [],
  old: [],
  places: [],
  month,
  singleDays: false,
});
const input =
  "h-12 w-full rounded-input border-[1.5px] border-border-strong bg-surface px-4 text-body outline-none focus:border-primary aria-invalid:border-danger";
const label = "text-caption font-extrabold";
const CHECK = "Kiểm tra lại các ô được đánh dấu nhé.";

// S1 Tạo kèo (US-01, US-33, US-36): biết đi đâu chưa, tên, ngày, chỗ ở. Lỗi giữ nguyên dữ liệu đã nhập.
// Có `edit` → chế độ sửa kèo (US-08): bỏ nơi, ngày hay chỗ ở thì lượt chọn của nó mất.
// `myName`: tên gần nhất máy này đã dùng. `oldGroup`: những người còn lại của kèo cũ (R13), chỉ là tên.
type Props = { minDate: string; edit?: EditTrip; myName?: string; oldGroup?: string[] };

// Next giữ form cùng state khi rời trang. Sửa dở rồi bỏ, hoặc đã tạo xong: lần sau phải là form mới, không thì lưu nhầm bản
// thiếu nơi đi hay ngày. Đang tạo dở mà lỡ rời trang thì vẫn giữ những gì đã nhập.
export function CreateTripForm(props: Props) {
  const [round, setRound] = useState(0);
  const created = useRef(false);
  const editing = !!props.edit;
  useEffect(
    () => () => {
      if (!editing && !created.current) return;
      created.current = false;
      setRound((n) => n + 1);
    },
    [editing],
  );
  return <Form key={round} {...props} onCreated={() => (created.current = true)} />;
}

function Form({
  minDate,
  edit,
  myName = "",
  oldGroup = [],
  onCreated,
}: Props & { onCreated: () => void }) {
  const router = useRouter();
  const [multi, setMulti] = useState(edit?.multi ?? false);
  const [title, setTitle] = useState(edit?.title ?? "");
  const [groupTitle, setGroupTitle] = useState(edit?.title ?? ""); // "Tên chung của kèo" khi nhiều nơi
  const [name, setName] = useState(myName);
  const [staying, setStaying] = useState<ReadonlySet<string>>(new Set()); // người nhóm cũ không đi chuyến này
  const [fixed, setFixed] = useState(false); // "Đã chốt ngày đi rồi"
  const [dests, setDests] = useState<DestDraft[]>(
    () =>
      edit?.dests.map((d) => ({
        ...emptyDest(monthOf(d.options[0]?.start ?? minDate)),
        name: d.name,
        ranges: d.options.map(({ start, end }) => ({ start, end })),
        old: d.options,
        singleDays: d.options.length > 1 && d.options.every((o) => o.start === o.end),
        places: d.places.map((p) => ({
          id: p.id,
          name: p.name,
          price: p.pricePerNightVnd === null ? "" : String(p.pricePerNightVnd),
          url: p.url ?? "",
        })),
      })) ?? [emptyDest(monthOf(minDate))],
  );
  const [openDest, setOpenDest] = useState(0); // mỗi lúc chỉ mở một nơi cho đỡ dài
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [badDest, setBadDest] = useState<number | null>(null); // key của nơi đi có lỗi; null = lỗi chung
  const form = useRef<HTMLFormElement>(null);
  const showError = useRef(false); // vừa bấm lưu mà có lỗi: cuộn tới một lần, không cuộn lại khi Next hiện lại trang ẩn
  useEffect(() => {
    if (!showError.current) return;
    showError.current = false;
    const first = form.current?.querySelector<HTMLElement>(
      "[aria-invalid=true], [data-field-error]",
    );
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "center" });
  }, [fieldErrors]);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false); // chạm đúp: lần hai không được tạo thêm kèo
  const ready = useHydrated();

  const closed = fixed && !multi && !edit;
  const editDest = (i: number, change: Partial<DestDraft>) =>
    setDests((ds) => ds.map((d, j) => (j === i ? { ...d, ...change } : d)));
  const isUsed = (d: DestDraft) =>
    !!d.name.trim() ||
    d.ranges.length > 0 ||
    d.places.some((p) => p.name.trim() || p.price.trim() || p.url.trim());
  const autoTitle = titleFromPlaces(dests.map((d) => d.name.trim()).filter(Boolean));

  const pickMulti = (next: boolean) => {
    setMulti(next);
    setFieldErrors({});
    setError(null);
    setOpenDest(0);
    // Tên đã gõ ở ô "Đi đâu?" thường chính là nơi đi: khỏi gõ lại.
    if (next && !dests[0].name.trim()) editDest(0, { name: title.trim().slice(0, 40) });
  };

  // Lỗi kiểm được ngay ở máy, kèm nơi đi cần mở ra để sửa.
  const findProblem = (
    used: DestDraft[],
  ): { field: string; message: string; at?: DestDraft } | null => {
    for (const d of used) {
      const message = placeError(d.places);
      if (message) return { field: "places", message, at: d };
    }
    if (!multi) return null;
    // Mở lại kèo thì các ngày cùng tên gộp về một nơi: ghi hai lần là mất lượt chọn.
    const nameOf = (d: DestDraft) => d.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
    for (const [i, d] of used.entries()) {
      const where = d.name.trim();
      if (!where)
        return { field: "destName", message: "Có nơi chưa ghi tên, bạn ghi giúp nhé", at: d };
      if (!d.ranges.length)
        return { field: "dateRanges", message: `Chọn ngày cho ${where} nhé`, at: d };
      if (used.slice(0, i).some((o) => nameOf(o) === nameOf(d)))
        return {
          field: "destName",
          message: `${where} bị ghi hai lần, bạn gộp ngày vào một chỗ nhé`,
          at: d,
        };
    }
    if (!edit && used.length < 2)
      return {
        field: "dateRanges",
        message: "Ghi ít nhất 2 nơi. Chỉ đi một nơi thì chọn “Đã biết đi đâu” ở trên",
      };
    return null;
  };

  const submit = () => {
    if (busy.current) return;
    setError(null);
    setFieldErrors({});
    const used = multi ? dests.filter(isUsed) : dests.slice(0, 1);
    const problem = findProblem(used);
    if (problem) {
      showError.current = true;
      // Hai ô này thường do server kiểm; đang có lỗi khác thì báo luôn một lần (AC-01.12).
      setFieldErrors({
        [problem.field]: [problem.message],
        ...(!multi && !title.trim() ? { title: ["Tên chuyến đi không được để trống"] } : {}),
        ...(!edit && !name.trim() ? { creatorName: ["Tên của bạn không được để trống"] } : {}),
      });
      setBadDest(problem.at && multi ? problem.at.key : null);
      if (problem.at) setOpenDest(dests.indexOf(problem.at));
      setError(CHECK);
      return;
    }
    const trip = {
      title: multi ? groupTitle.trim() || autoTitle : title,
      dateRanges: used.flatMap((d) =>
        d.ranges.map((r) => ({
          ...r,
          id: d.old.find((o) => o.start === r.start)?.id,
          destination: multi ? d.name : null,
        })),
      ),
      places: used.flatMap((d) =>
        d.places
          .filter((p) => p.name.trim())
          .map((p) => ({
            ...(p.id ? { id: p.id } : {}),
            destination: multi ? d.name : null,
            name: p.name,
            pricePerNightVnd: parseVndText(p.price) || null, // bỏ trống hoặc toàn số 0 = chưa có giá
            url: p.url.trim() || null,
          })),
      ),
    };
    busy.current = true;
    startTransition(async () => {
      const result = await (
        edit
          ? updateTrip({ slug: edit.slug, ...trip })
          : createTrip({
              ...trip,
              creatorName: name,
              closed,
              members: oldGroup.filter((n) => !staying.has(n)),
            })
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
        onCreated();
        router.push(
          edit ? `/k/${edit.slug}` : `/k/${(result.data as { slug: string }).slug}/chia-se`,
        );
        return;
      }
      showError.current = true;
      setBadDest(null);
      setFieldErrors((result.error.details?.fieldErrors ?? {}) as Record<string, string[]>);
      setError(result.error.code === "VALIDATION" ? CHECK : result.error.message);
    });
  };

  const fieldError = (key: string) =>
    fieldErrors[key]?.length ? <FieldError message={fieldErrors[key][0]} /> : null;
  const invalid = (key: string) => (fieldErrors[key]?.length ? true : undefined);
  const clearError = (key: string) => {
    if (invalid(key)) setFieldErrors((all) => ({ ...all, [key]: [] }));
  };

  const datePicker = (i: number) => (
    <DateOptionPicker
      key={`dates-${dests[i].key}`}
      ranges={dests[i].ranges}
      onChange={(ranges) => {
        editDest(i, { ranges });
        clearError("dateRanges");
      }}
      one={closed}
      singleDays={dests[i].singleDays}
      onSingleDays={(singleDays) => editDest(i, { singleDays })}
      minDate={minDate}
      month={dests[i].month}
      onMonth={(month) => editDest(i, { month })}
    />
  );
  const placeFields = (i: number) => {
    const others = multi ? dests.reduce((n, d, j) => (j === i ? n : n + d.places.length), 0) : 0;
    return (
      <PlaceFields
        key={`places-${dests[i].key}`}
        places={dests[i].places}
        onChange={(places) => {
          editDest(i, { places });
          if (!placeError(places)) clearError("places");
        }}
        max={closed ? 1 : Math.min(MAX_PLACES_EACH, MAX_PLACES - others)}
        where={multi ? dests[i].name.trim() || undefined : undefined}
        error={badDest === null || badDest === dests[i].key ? fieldErrors.places?.[0] : undefined}
      />
    );
  };
  const dropped = multi
    ? []
    : dests.slice(1).flatMap((d, i) => (isUsed(d) ? [d.name.trim() || `Nơi đi ${i + 2}`] : []));

  return (
    <form
      ref={form}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset className="flex flex-wrap gap-2">
        <legend className={`${label} mb-1.5`}>Nhóm biết đi đâu chưa?</legend>
        <Chip type="radio" name="situation" on={!multi} onChange={() => pickMulti(false)}>
          Đã biết đi đâu
        </Chip>
        <Chip type="radio" name="situation" on={multi} onChange={() => pickMulti(true)}>
          Đang phân vân nhiều nơi
        </Chip>
      </fieldset>
      {multi ? null : (
        <label className="flex flex-col gap-1.5">
          <span className={label}>Đi đâu? / Tên chuyến đi</span>
          <input
            className={input}
            value={title}
            aria-invalid={invalid("title")}
            onChange={(e) => {
              setTitle(e.target.value);
              clearError("title");
            }}
            placeholder="VD: Đà Lạt 3N2Đ, Nhậu ốc thứ 7"
            maxLength={60}
          />
          {fieldError("title")}
        </label>
      )}
      {edit ? null : (
        <label className="flex flex-col gap-1.5">
          <span className={label}>Tên của bạn</span>
          <input
            className={input}
            value={name}
            aria-invalid={invalid("creatorName")}
            onChange={(e) => {
              setName(e.target.value);
              clearError("creatorName");
            }}
            placeholder="VD: Hùng"
            maxLength={30}
            autoComplete="given-name"
          />
          {myName ? (
            <span className="text-caption text-text-muted">Sửa nếu không phải bạn</span>
          ) : null}
          {fieldError("creatorName")}
        </label>
      )}
      {oldGroup.length > 0 ? (
        <fieldset className="flex flex-wrap gap-2 rounded-card border border-border bg-surface px-4 pt-1 pb-3">
          <legend className={`${label} px-1`}>Rủ lại nhóm cũ</legend>
          <p className="w-full text-caption text-text-muted">
            Ai không đi chuyến này thì chạm để bỏ. Người còn lại có tên sẵn trong kèo, mở link là
            chạm vào tên mình.
          </p>
          {oldGroup.map((n) => (
            <Chip
              key={n}
              type="checkbox"
              on={!staying.has(n)}
              onChange={() =>
                setStaying((prev) => {
                  const next = new Set(prev);
                  if (!next.delete(n)) next.add(n);
                  return next;
                })
              }
            >
              {n}
            </Chip>
          ))}
          {fieldError("members")}
        </fieldset>
      ) : null}
      {multi ? (
        <>
          <fieldset className="flex flex-col gap-3">
            <legend className={`${label} mb-1.5`}>
              Các nơi đang phân vân, mỗi nơi có ngày và chỗ ở riêng
            </legend>
            {dests.map((dest, i) =>
              i === openDest ? (
                <div
                  key={dest.key}
                  className="flex flex-col gap-3 rounded-card border border-primary-line bg-surface p-3"
                >
                  <input
                    className={input}
                    aria-label={`Nơi đi ${i + 1}`}
                    placeholder="VD: Đà Lạt"
                    value={dest.name}
                    maxLength={40}
                    aria-invalid={badDest === dest.key ? invalid("destName") : undefined}
                    onChange={(e) => {
                      editDest(i, { name: e.target.value });
                      clearError("destName");
                    }}
                  />
                  {badDest === dest.key ? fieldError("destName") : null}
                  {datePicker(i)}
                  {badDest === dest.key ? fieldError("dateRanges") : null}
                  {placeFields(i)}
                  {dests.length > 1 ? (
                    <button
                      type="button"
                      className="min-h-11 self-start font-bold text-primary-text underline"
                      onClick={() => {
                        setDests((ds) => ds.filter((_, j) => j !== i));
                        setOpenDest(0);
                      }}
                    >
                      Bỏ nơi này
                    </button>
                  ) : null}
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
                      {summarizeRanges(dest.ranges) || "Chưa chọn ngày nào"}
                      {dest.places.some((p) => p.name.trim())
                        ? ` · ${dest.places.filter((p) => p.name.trim()).length} chỗ ở`
                        : ""}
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
                  setDests((ds) => [...ds, emptyDest(ds[openDest].month)]);
                  setOpenDest(dests.length);
                }}
              >
                + Thêm nơi khác
              </button>
            ) : null}
            {badDest === null ? fieldError("dateRanges") : null}
          </fieldset>
          <label className="flex flex-col gap-1.5">
            <span className={label}>Tên chung của kèo</span>
            <input
              className={input}
              value={groupTitle}
              aria-invalid={invalid("title")}
              onChange={(e) => {
                setGroupTitle(e.target.value);
                clearError("title");
              }}
              placeholder="VD: Du lịch Tết Dương"
              maxLength={60}
            />
            {groupTitle.trim() || !autoTitle ? null : (
              <span className="text-caption text-text-muted">
                Để trống thì kèo tên là “{autoTitle}”.
              </span>
            )}
            {fieldErrors.title?.length ? (
              <FieldError
                message={fieldErrors.title[0].replace("Tên chuyến đi", "Tên chung của kèo")}
              />
            ) : null}
          </label>
        </>
      ) : (
        <>
          <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3">
            <legend className={`${label} px-1`}>Ngày đi</legend>
            {edit ? null : (
              <div role="radiogroup" aria-label="Ngày đi" className="flex flex-wrap gap-2">
                <Chip type="radio" name="fixed" on={!fixed} onChange={() => setFixed(false)}>
                  Đưa ngày cho nhóm chọn
                </Chip>
                <Chip type="radio" name="fixed" on={fixed} onChange={() => setFixed(true)}>
                  Đã chốt ngày đi rồi
                </Chip>
              </div>
            )}
            {closed ? (
              <p className="text-caption text-text-muted">
                Tạo xong là lên lịch trình và ghi chi tiêu được luôn, không cần bình chọn.
              </p>
            ) : null}
            {datePicker(0)}
            {fieldError("dateRanges")}
          </fieldset>
          {placeFields(0)}
          {dropped.length ? (
            <p className="text-caption text-text-muted">
              {edit ? "Lưu xong thì" : "Kèo này"} không có {dropped.join(", ")}. Muốn giữ thì chọn
              lại “Đang phân vân nhiều nơi”.
            </p>
          ) : null}
        </>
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
