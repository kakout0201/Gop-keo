"use client";

import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useMemo, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { setFlashToast } from "@/components/FlashToast";
import { deletePayoutAccount, savePayoutAccount } from "@/lib/actions/accounts";
import { BANKS } from "@/lib/domain/banks";
import { toBankName } from "@/lib/domain/text";
import { buildVietQrPayload } from "@/lib/domain/vietqr";

export type AccountFields = { bankBin: string; accountNumber: string; accountName: string };

// Nhớ TK trên máy này để điền sẵn ở kèo khác (AC-12.5). Trình duyệt chặn localStorage thì bỏ qua.
const STORAGE_KEY = "gk_payout_account";
function remembered(): AccountFields | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<AccountFields>;
    return typeof v.bankBin === "string" &&
      typeof v.accountNumber === "string" &&
      typeof v.accountName === "string"
      ? { bankBin: v.bankBin, accountNumber: v.accountNumber, accountName: v.accountName }
      : null;
  } catch {
    return null;
  }
}
function forget() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // bỏ qua
  }
}
function remember(fields: AccountFields) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fields));
  } catch {
    // bỏ qua
  }
}

const SORTED_BANKS = [...BANKS].sort((a, b) => a.shortName.localeCompare(b.shortName));

// S9 (US-12, US-23, P17). Chỉ chạy ở máy (dynamic, ssr: false) vì đọc localStorage để điền sẵn.
export function AccountForm({
  slug,
  intro,
  current,
  blockedMessage,
  previewAmountVnd,
  previewNote,
}: {
  slug: string;
  intro: string | null;
  current: AccountFields | null;
  blockedMessage: string | null;
  previewAmountVnd: number;
  previewNote: string;
}) {
  const router = useRouter();
  const [initial] = useState(() => current ?? remembered());
  const [bankBin, setBankBin] = useState(initial?.bankBin ?? "");
  const [accountNumber, setAccountNumber] = useState(initial?.accountNumber ?? "");
  const [accountName, setAccountName] = useState(initial?.accountName ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const blocked = blockedMessage !== null;

  const digits = accountNumber.replace(/[\s.-]/g, "");
  const preview = useMemo(() => {
    if (!/^\d{6}$/.test(bankBin) || !/^\d{4,19}$/.test(digits)) return null;
    const payload = buildVietQrPayload({
      bin: bankBin,
      accountNumber: digits,
      amountVnd: previewAmountVnd,
      note: previewNote,
    });
    const { size, data } = QRCode.create(payload, { errorCorrectionLevel: "M" }).modules;
    let path = "";
    for (let r = 0; r < size; r += 1)
      for (let c = 0; c < size; c += 1) if (data[r * size + c]) path += `M${c} ${r}h1v1h-1z`;
    return { size, path };
  }, [bankBin, digits, previewAmountVnd, previewNote]);

  const save = () =>
    startTransition(async () => {
      setError(null);
      setErrors({});
      const name = toBankName(accountName);
      setAccountName(name);
      const result = await savePayoutAccount({
        slug,
        bankBin,
        accountNumber,
        accountName: name,
      }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (!result.ok) {
        const fields = result.error.details?.fieldErrors as Record<string, string[]> | undefined;
        if (fields) {
          setErrors(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v[0]])));
        } else {
          setError(result.error.message);
        }
        return;
      }
      remember({ bankBin, accountNumber: digits, accountName: name });
      setFlashToast("Đã lưu tài khoản nhận tiền.");
      router.push(`/k/${slug}/tra-tien`);
    });

  const remove = () =>
    startTransition(async () => {
      setError(null);
      const result = await deletePayoutAccount({ slug }).catch(() => null);
      if (!result || !result.ok) {
        setError(result ? result.error.message : "Mất kết nối, bạn thử lại nhé.");
        return;
      }
      // Máy dùng chung: xóa luôn TK nhớ trên máy (Bước 17, security LOW 8).
      forget();
      setConfirmDelete(false);
      setFlashToast("Đã xóa tài khoản nhận tiền.");
      router.push(`/k/${slug}/tra-tien`);
    });

  const inputClass = (err?: string) =>
    `h-[52px] w-full rounded-input border-[1.5px] bg-surface px-4 ${err ? "border-danger" : "border-border-strong"} disabled:bg-surface-muted`;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!blocked) save();
      }}
    >
      {intro ? (
        <p className="rounded-card border-2 border-primary-line bg-surface px-4 py-3">{intro}</p>
      ) : null}
      {blockedMessage ? (
        <p role="alert" className="rounded-card bg-danger-soft px-4 py-3 font-bold text-danger">
          {blockedMessage}
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-bank" className="font-extrabold">
          Ngân hàng
        </label>
        <select
          id="account-bank"
          value={bankBin}
          disabled={blocked}
          onChange={(e) => setBankBin(e.target.value)}
          className={`${inputClass(errors.bankBin)} select-chevron pr-12 font-bold`}
        >
          <option value="">Chọn ngân hàng</option>
          {SORTED_BANKS.map((b) => (
            <option key={b.bin} value={b.bin}>
              {b.shortName}
            </option>
          ))}
        </select>
        {errors.bankBin ? <p className="text-danger">{errors.bankBin}</p> : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-number" className="font-extrabold">
          Số tài khoản
        </label>
        <input
          id="account-number"
          inputMode="numeric"
          autoComplete="off"
          value={accountNumber}
          disabled={blocked}
          onChange={(e) => setAccountNumber(e.target.value)}
          placeholder="VD: 0123456789"
          className={`${inputClass(errors.accountNumber)} tabular-nums`}
        />
        {errors.accountNumber ? <p className="text-danger">{errors.accountNumber}</p> : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="account-name" className="font-extrabold">
          Tên chủ tài khoản
        </label>
        <input
          id="account-name"
          autoComplete="off"
          value={accountName}
          disabled={blocked}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="VD: NGUYEN VAN HUNG"
          onBlur={() => setAccountName(toBankName(accountName))}
          aria-describedby="account-name-hint"
          className={`${inputClass(errors.accountName)} font-bold`}
        />
        {errors.accountName ? <p className="text-danger">{errors.accountName}</p> : null}
        <p id="account-name-hint" className="text-caption text-text-muted">
          Gõ có dấu cũng được. App tự đổi sang chữ in hoa không dấu cho khớp mã QR.
        </p>
      </div>

      {preview ? (
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
          <svg
            role="img"
            aria-label="Mã QR xem trước"
            viewBox={`-2 -2 ${preview.size + 4} ${preview.size + 4}`}
            className="size-24 shrink-0 rounded-input border border-border bg-white"
          >
            <path d={preview.path} fill="#2a1d14" />
          </svg>
          <p className="text-caption text-text-muted">
            Mọi người sẽ thấy mã như thế này, đã điền sẵn số tiền từng người cần chuyển.
          </p>
        </div>
      ) : null}

      <p className="text-caption text-text-muted">
        Chỉ người trong nhóm đã chọn tên mới thấy số tài khoản này. Bạn xóa được bất cứ lúc nào.
      </p>

      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={blocked || pending}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary disabled:opacity-60"
      >
        {pending ? "Đang lưu…" : "Lưu tài khoản"}
      </button>
      {current ? (
        <button
          type="button"
          disabled={blocked || pending}
          onClick={() => setConfirmDelete(true)}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-extrabold text-danger disabled:opacity-60"
        >
          Xóa tài khoản
        </button>
      ) : null}
      <ConfirmDialog
        open={confirmDelete}
        title="Xóa tài khoản nhận tiền?"
        body="Người nợ bạn sẽ không thấy mã QR nữa cho đến khi bạn nhập lại."
        confirmLabel="Xóa"
        pending={pending}
        error={error}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </form>
  );
}
