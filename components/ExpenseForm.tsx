"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { createExpense, deleteExpense, updateExpense } from "@/lib/actions/expenses";
import { CATEGORIES, CATEGORY_LABEL, toCategory, type Category } from "@/lib/domain/categories";
import { formatVnd, groupDigits, parseVndText } from "@/lib/domain/money";
import { splitWithFixed } from "@/lib/domain/split";
import { joinNames } from "@/lib/view/expense-text";
import { AmountSuggestions } from "@/components/AmountSuggestions";
import { BottomSheet } from "@/components/BottomSheet";
import { Chip } from "@/components/Chip";
import { ErrorBanner } from "@/components/ErrorBanner";
import { setFlashToast } from "@/components/FlashToast";
import type { AvatarMember } from "@/components/MemberAvatar";

type Member = AvatarMember & { id: string };
export type ExpenseDraft = {
  id: string;
  title: string;
  amountVnd: number;
  payerId: string;
  category: Category | null;
  splitMemberIds: string[];
  fixedShares: { memberId: string; amountVnd: number }[]; // R3a: số riêng
  version: number;
};
type FieldErrors = { amount?: string; title?: string; split?: string };

const MIN_VND = 1_000;
const MAX_VND = 500_000_000;

// Ô số tiền: chữ số, dấu chấm nghìn, hoặc gõ tắt "150k" (parseVndText).
function parseAmount(text: string): { value: number | null; error?: string } {
  const trimmed = text.replace(/\s/g, "");
  if (trimmed === "") return { value: null, error: "Nhập số tiền" };
  const value = parseVndText(trimmed);
  if (value === null) return { value: null, error: "Nhập số nguyên đồng, ví dụ 150.000" };
  if (value < MIN_VND) return { value, error: `Số tiền tối thiểu ${formatVnd(MIN_VND)}` };
  if (value > MAX_VND) return { value, error: `Số tiền tối đa ${formatVnd(MAX_VND)}` };
  return { value };
}

// Ô số riêng (R3a): như ô số tiền nhưng chỉ cần > 0.
function parseFixed(text: string): { value: number | null; error?: string } {
  const p = parseAmount(text);
  if (p.value === 0)
    return {
      value: null,
      error: "Phải lớn hơn 0 (không tính người này thì chạm bỏ tên ở mục Chia cho ai?)",
    };
  return p.value !== null && p.value >= 1 && p.value <= MAX_VND ? { value: p.value } : p;
}

// Đang gõ: chỉ chữ số/dấu chấm → tự chấm nghìn. Giữ nguyên chữ khi có ký tự khác ("150k"), hoặc khi vừa gõ thêm mà sau dấu
// chấm chỉ có 1–2 số ("1.5"). Xóa bớt thì luôn định dạng lại, trừ khi đang xóa trong một số gõ tắt ("1.5k" → "1.5").
function typedAmount(before: string, text: string): string {
  const plain = /^[\d.\s]*$/;
  const deleting = text.length < before.length && plain.test(before);
  const shortGroup = text
    .split(".")
    .slice(1)
    .some((g) => g.length < 3);
  if (!plain.test(text) || (shortGroup && !deleting)) return text;
  const digits = text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return digits ? groupDigits(digits) : "";
}

// S7 Thêm / sửa khoản chi (US-09, US-11). Xem trước phần chia bằng CÙNG splitWithFixed với server (R3, R3a).
export function ExpenseForm({
  slug,
  members,
  viewerId,
  initial,
}: {
  slug: string;
  members: Member[];
  viewerId: string;
  initial: ExpenseDraft | null; // null = thêm mới
}) {
  const router = useRouter();
  const [amountText, setAmountText] = useState(
    initial ? groupDigits(String(initial.amountVnd)) : "",
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? null);
  const [payerId, setPayerId] = useState(initial?.payerId ?? viewerId);
  const [chosen, setChosen] = useState<Set<string>>(
    new Set(initial?.splitMemberIds ?? members.map((m) => m.id)),
  );
  // R3a "Chia không đều": mở khi bấm, hoặc khi khoản đang sửa đã có số riêng. Ô trống = chia đều.
  const [fixedText, setFixedText] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (initial?.fixedShares ?? []).map((f) => [f.memberId, groupDigits(String(f.amountVnd))]),
    ),
  );
  const [showFixed, setShowFixed] = useState((initial?.fixedShares.length ?? 0) > 0);
  // Tên vừa bị xóa khỏi kèo (US-37) trong lúc form còn mở: bỏ khỏi phần chia, số đang gõ giữ nguyên.
  const [known, setKnown] = useState(members);
  if (known !== members) {
    setKnown(members);
    const gone = known.filter((k) => !members.some((m) => m.id === k.id)).map((k) => k.id);
    if (gone.length > 0) setChosen(new Set([...chosen].filter((id) => !gone.includes(id))));
    if (gone.includes(payerId)) setPayerId(viewerId);
  }
  // Bản khoản chi mà form đang dựa vào: số trong form khác base tức là người dùng đang sửa dở.
  const [base, setBase] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // id riêng mỗi form: Next giữ trang trước (ẩn) trong DOM, id cố định làm nhãn trỏ nhầm sang form ẩn.
  const uid = useId();
  const [pending, startTransition] = useTransition();
  const busy = useRef(false); // chạm đúp: lần hai không được ghi thêm một khoản

  const amount = parseAmount(amountText);
  const split = members.filter((m) => chosen.has(m.id));
  const excluded = members.filter((m) => !chosen.has(m.id));
  const everyone = excluded.length === 0;
  const fixedEntries = showFixed
    ? split.flatMap((m) =>
        (fixedText[m.id] ?? "").trim() === "" ? [] : [{ m, ...parseFixed(fixedText[m.id]) }],
      )
    : [];
  const fixedError = fixedEntries.find((f) => f.error);
  const fixedShares = fixedEntries.map((f) => ({ memberId: f.m.id, amountVnd: f.value ?? 0 }));
  const computed =
    amount.value !== null && !amount.error && split.length > 0 && !fixedError
      ? splitWithFixed(
          amount.value,
          split,
          payerId,
          new Map(fixedShares.map((f) => [f.memberId, f.amountVnd])),
        )
      : null;
  const preview = computed && !("error" in computed) ? computed : null;
  const splitError = fixedError
    ? `Phần của ${fixedError.m.name}: ${fixedError.error![0].toLowerCase()}${fixedError.error!.slice(1)}`
    : computed && "error" in computed
      ? computed.error
      : null;
  const toS8 = `/k/${slug}/chi-tieu`;

  const onAmount = (text: string) => {
    setErrors((e) => ({ ...e, amount: undefined }));
    setAmountText(typedAmount(amountText, text));
  };

  const toggle = (id: string) => {
    setErrors((e) => ({ ...e, split: undefined }));
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const loadCurrent = (current: unknown) => {
    if (typeof current !== "object" || current === null) return;
    const c = current as Partial<ExpenseDraft>;
    if (typeof c.amountVnd === "number") setAmountText(groupDigits(String(c.amountVnd)));
    if (typeof c.title === "string") setTitle(c.title);
    if (typeof c.payerId === "string") setPayerId(c.payerId);
    if (c.category !== undefined) setCategory(toCategory(c.category));
    if (Array.isArray(c.splitMemberIds)) setChosen(new Set(c.splitMemberIds));
    if (Array.isArray(c.fixedShares)) {
      setFixedText(
        Object.fromEntries(
          c.fixedShares.map((f) => [f.memberId, groupDigits(String(f.amountVnd))]),
        ),
      );
      setShowFixed(c.fixedShares.length > 0);
    }
    setBase((b) => (b ? { ...b, ...c } : b));
    setErrors({});
  };
  const dirty =
    base !== null &&
    (amountText !== groupDigits(String(base.amountVnd)) ||
      title !== base.title ||
      payerId !== base.payerId ||
      category !== base.category ||
      chosen.size !== base.splitMemberIds.length ||
      base.splitMemberIds.some((id) => !chosen.has(id)) ||
      fixedEntries.length !== base.fixedShares.length ||
      base.fixedShares.some((f) => fixedText[f.memberId] !== groupDigits(String(f.amountVnd))));
  // Trang tải lại mang về bản mới hơn (khoản vừa được sửa ở nơi khác). Đang sửa dở hoặc đang hỏi xóa thì giữ nguyên cả
  // version cũ, để server báo STALE thay vì âm thầm thay số dưới tay người dùng.
  if (initial && base && initial.version > base.version && !dirty && !confirmDelete) {
    loadCurrent(initial);
  }

  // Người khác vừa xóa khoản đang sửa: về danh sách, ở lại thì không còn gì để lưu.
  const leaveIfGone = (error: { message: string; details?: Record<string, unknown> }) => {
    if (!error.details?.expenseGone) return false;
    setFlashToast(error.message);
    router.replace(toS8);
    return true;
  };

  const save = () => {
    if (busy.current) return;
    const next: FieldErrors = {};
    if (amount.error) next.amount = amount.error;
    if (title.trim() === "") next.title = "Nhập khoản này cho việc gì";
    if (split.length === 0) next.split = "Chọn ít nhất 1 người để chia";
    else if (splitError) next.split = splitError;
    setErrors(next);
    setBanner(null);
    if (Object.keys(next).length > 0 || amount.value === null) return;
    const input = {
      slug,
      title,
      amountVnd: amount.value,
      payerId,
      category,
      splitMemberIds: [...chosen], // không lọc theo members: sau STALE có thể có người vừa vào kèo, chưa có chip
      fixedShares: [
        ...fixedShares,
        // số riêng của người chưa có chip (như trên)
        ...(base?.fixedShares ?? []).filter(
          (f) => chosen.has(f.memberId) && !members.some((m) => m.id === f.memberId),
        ),
      ],
    };
    busy.current = true;
    startTransition(async () => {
      let result;
      try {
        result = initial
          ? await updateExpense({ ...input, expenseId: initial.id, expectedVersion: base!.version })
          : await createExpense(input);
      } catch {
        setBanner("Mất kết nối, chưa lưu được. Bạn thử lại nhé.");
        return;
      } finally {
        busy.current = false;
      }
      if (!result.ok) {
        if (leaveIfGone(result.error)) return;
        if (result.error.code === "STALE") loadCurrent(result.error.details?.current);
        const fields = result.error.details?.fieldErrors as Record<string, string[]> | undefined;
        if (fields) {
          setErrors({
            amount: fields.amountVnd?.[0],
            title: fields.title?.[0],
            split: fields.splitMemberIds?.[0] ?? fields.fixedShares?.[0],
          });
        }
        setBanner(result.error.message);
        // STALE: form đã nạp số mới; tải lại để có thành viên, lịch sử và quyền mới.
        if (result.error.code === "STALE" || result.error.code === "TRIP_NOT_FOUND")
          router.refresh();
        return;
      }
      // Next giữ trang này (ẩn) cùng state: ghi nhận bản vừa lưu để lần mở lại không bị coi là đang sửa dở.
      if ("version" in result.data) loadCurrent({ ...input, version: result.data.version });
      setFlashToast(`Đã lưu khoản ${title.trim()}. App đã tính lại phần mỗi người.`);
      router.push(toS8);
    });
  };

  const remove = () => {
    if (!initial) return;
    startTransition(async () => {
      let result;
      try {
        result = await deleteExpense({
          slug,
          expenseId: initial.id,
          expectedVersion: base!.version,
        });
      } catch {
        setConfirmDelete(false);
        setBanner("Mất kết nối, chưa xóa được. Bạn thử lại nhé.");
        return;
      }
      setConfirmDelete(false);
      if (!result.ok) {
        if (leaveIfGone(result.error)) return;
        if (result.error.code === "STALE") loadCurrent(result.error.details?.current);
        setBanner(result.error.message);
        router.refresh();
        return;
      }
      setFlashToast(
        `Đã xóa khoản ${title.trim() || initial.title}. App đã tính lại phần mỗi người.`,
      );
      router.replace(toS8); // trang khoản đã xóa tự chuyển về S8: không để lại trong lịch sử Back
    });
  };

  const inputClass = (error?: string) =>
    `w-full rounded-input border-[1.5px] bg-surface px-4 ${error ? "border-danger" : "border-border-strong"}`;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-1 flex-col gap-4"
    >
      {banner ? <ErrorBanner message={banner} /> : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}expense-amount`} className="font-extrabold">
          Số tiền
        </label>
        <div className="relative">
          <input
            id={`${uid}expense-amount`}
            inputMode="numeric"
            autoComplete="off"
            value={amountText}
            onChange={(e) => onAmount(e.target.value)}
            onBlur={() => {
              if (amount.value) setAmountText(groupDigits(String(amount.value))); // "150k" → 150.000
            }}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? `${uid}expense-amount-error` : undefined}
            placeholder="0"
            className={`${inputClass(errors.amount)} h-16 pr-12 text-[30px] font-extrabold tabular-nums`}
          />
          <span
            aria-hidden="true"
            className="absolute top-1/2 right-4 -translate-y-1/2 text-[30px] font-extrabold underline"
          >
            ₫
          </span>
        </div>
        <AmountSuggestions
          text={amountText}
          max={MAX_VND}
          onPick={(value) => {
            setAmountText(groupDigits(String(value)));
            setErrors((x) => ({ ...x, amount: undefined }));
          }}
        />
        {errors.amount ? (
          <p id={`${uid}expense-amount-error`} className="text-caption font-bold text-danger">
            {errors.amount}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}expense-title`} className="font-extrabold">
          Cho việc gì
        </label>
        <input
          id={`${uid}expense-title`}
          value={title}
          maxLength={60}
          onChange={(e) => {
            setTitle(e.target.value);
            setErrors((x) => ({ ...x, title: undefined }));
          }}
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? `${uid}expense-title-error` : undefined}
          placeholder="VD: Bia, Homestay"
          className={`${inputClass(errors.title)} h-[52px]`}
        />
        {errors.title ? (
          <p id={`${uid}expense-title-error`} className="text-caption font-bold text-danger">
            {errors.title}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <span id={`${uid}expense-category`} className="font-extrabold">
          Phân loại <span className="font-normal text-text-muted">(không bắt buộc)</span>
        </span>
        <div
          role="group"
          aria-labelledby={`${uid}expense-category`}
          className="flex flex-wrap gap-2"
        >
          {CATEGORIES.map((c) => (
            // checkbox chứ không radio: chạm lại chip đang chọn là bỏ chọn
            <Chip
              key={c}
              type="checkbox"
              on={category === c}
              onChange={() => setCategory(category === c ? null : c)}
            >
              {CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span id={`${uid}expense-payer`} className="font-extrabold">
          Ai đã trả?
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${uid}expense-payer`}
          className="flex flex-wrap gap-2"
        >
          {members.map((m) => (
            <Chip
              key={m.id}
              type="radio"
              name={`${uid}payer`}
              on={payerId === m.id}
              onChange={() => setPayerId(m.id)}
            >
              {m.name}
            </Chip>
          ))}
        </div>
      </div>

      <fieldset
        className="flex min-w-0 flex-col gap-2"
        aria-labelledby={`${uid}expense-split-label`}
        aria-describedby={errors.split ? `${uid}expense-split-error` : undefined}
      >
        <div className="flex items-center justify-between">
          <span id={`${uid}expense-split-label`} className="font-extrabold">
            Chia cho ai?
          </span>
          <button
            type="button"
            onClick={() => {
              setChosen(new Set(everyone ? [] : members.map((m) => m.id)));
              setErrors((x) => ({ ...x, split: undefined }));
            }}
            className="min-h-11 font-extrabold text-primary-text underline"
          >
            {everyone ? "Bỏ chọn hết" : "Chọn cả nhóm"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => {
            const on = chosen.has(m.id);
            return (
              <Chip key={m.id} type="checkbox" on={on} onChange={() => toggle(m.id)}>
                {m.name}
              </Chip>
            );
          })}
        </div>
        <div
          role="radiogroup"
          aria-labelledby={`${uid}expense-how-label`}
          className="mt-2 flex flex-col gap-2"
        >
          <span id={`${uid}expense-how-label`} className="font-extrabold">
            Chia thế nào?
          </span>
          <div className="flex flex-wrap gap-2">
            {[false, true].map((uneven) => (
              <Chip
                key={String(uneven)}
                type="radio"
                name={`${uid}how`}
                on={showFixed === uneven}
                onChange={() => {
                  setShowFixed(uneven);
                  setErrors((x) => ({ ...x, split: undefined }));
                }}
              >
                {uneven ? "Chia không đều" : "Chia đều"}
              </Chip>
            ))}
          </div>
          {showFixed ? null : (
            <p className="text-caption text-text-muted">
              Chia không đều: ví dụ Lan chỉ uống nước 10.000&nbsp;₫, còn lại chia đều.
            </p>
          )}
        </div>
        {showFixed ? (
          <div className="flex flex-col gap-2 rounded-card border border-border bg-surface px-3 py-3">
            <p className="text-caption text-text-muted">
              Ví dụ Lan chỉ uống nước 10.000&nbsp;₫ thì nhập 10.000 cạnh tên Lan. Ô để trống thì
              chia đều phần còn lại.
            </p>
            {split.map((m) => (
              <div key={m.id} className="flex flex-col items-end gap-2">
                <label className="flex w-full items-center justify-between gap-3">
                  <span className="min-w-0 font-bold break-words">{m.name}</span>
                  <span className="relative w-40 shrink-0">
                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="chia đều"
                      aria-label={`Phần của ${m.name}`}
                      aria-invalid={errors.split ? true : undefined}
                      aria-describedby={errors.split ? `${uid}expense-split-error` : undefined}
                      value={fixedText[m.id] ?? ""}
                      onChange={(e) => {
                        const text = e.target.value;
                        setFixedText((t) => ({ ...t, [m.id]: typedAmount(t[m.id] ?? "", text) }));
                        setErrors((x) => ({ ...x, split: undefined }));
                      }}
                      onBlur={() => {
                        const { value } = parseFixed(fixedText[m.id] ?? "");
                        if (value)
                          setFixedText((t) => ({ ...t, [m.id]: groupDigits(String(value)) }));
                      }}
                      className="h-12 w-full rounded-input border-[1.5px] border-border-strong bg-surface px-3 pr-8 text-right font-extrabold tabular-nums"
                    />
                    <span aria-hidden="true" className="absolute top-1/2 right-3 -translate-y-1/2">
                      ₫
                    </span>
                  </span>
                </label>
                <AmountSuggestions
                  text={fixedText[m.id] ?? ""}
                  max={amount.value !== null && !amount.error ? amount.value : MAX_VND}
                  onPick={(value) => {
                    setFixedText((t) => ({ ...t, [m.id]: groupDigits(String(value)) }));
                    setErrors((x) => ({ ...x, split: undefined }));
                  }}
                />
              </div>
            ))}
          </div>
        ) : null}
        {errors.split ? (
          <p id={`${uid}expense-split-error`} className="text-caption font-bold text-danger">
            {errors.split}
          </p>
        ) : null}
      </fieldset>

      {preview ? (
        <div
          className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3"
          aria-live="polite"
        >
          {fixedShares.length > 0 ? (
            <p>
              {joinNames(fixedEntries.map((f) => `${f.m.name} trả ${formatVnd(f.value ?? 0)}`))}.
            </p>
          ) : null}
          {preview.roundingNote ? (
            <p>{preview.roundingNote}</p>
          ) : preview.shares.some((s) => !s.fixed) ? (
            <p>
              {fixedShares.length > 0
                ? `${split.length - fixedShares.length} người còn lại`
                : `Chia đều ${split.length} người`}
              , mỗi người{" "}
              <strong className="whitespace-nowrap tabular-nums">
                {formatVnd(preview.shares.find((s) => !s.fixed)!.amountVnd)}
              </strong>
            </p>
          ) : null}
          {excluded.length > 0 ? (
            <p className="text-caption text-text-muted">
              {joinNames(excluded.map((m) => m.name))} không bị tính khoản này.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        <button
          type="submit"
          disabled={pending}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary disabled:opacity-60"
        >
          {pending ? "Đang lưu…" : "Lưu khoản chi"}
        </button>
        {initial ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold text-danger"
          >
            Xóa khoản chi
          </button>
        ) : null}
      </div>

      {initial ? (
        <BottomSheet
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          labelledBy={`${uid}delete-title`}
        >
          <h2 id={`${uid}delete-title`} className="text-heading font-extrabold">
            Xóa khoản {title.trim() || initial.title}?
          </h2>
          <p className="text-text-muted">
            Khoản {title.trim() || initial.title} {formatVnd(amount.value ?? initial.amountVnd)} sẽ
            không còn tính cho ai nữa. Cả nhóm vẫn thấy lần xóa này trong hoạt động.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={remove}
            className="flex h-14 items-center justify-center rounded-full bg-danger text-body font-extrabold text-on-primary disabled:opacity-60"
          >
            Xóa khoản này
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(false)}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
          >
            Không xóa
          </button>
        </BottomSheet>
      ) : null}
    </form>
  );
}
