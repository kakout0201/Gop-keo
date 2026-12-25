"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CopyField } from "@/components/CopyField";
import { copyText } from "@/components/CopyButton";
import {
  downloadImage,
  ShareImageButton,
  useCanShareImages,
  useIsIos,
} from "@/components/ShareImageButton";
import { markSent } from "@/lib/actions/payments";
import { formatVnd } from "@/lib/domain/money";
import { accountReminder } from "@/lib/domain/reminders";

export type DebtCardData = {
  toId: string;
  toName: string;
  kind: "pay" | "refund";
  amountVnd: number; // còn phải chuyển
  paidVnd: number; // > 0: đã chuyển một phần trước đó (AC-14.6)
  index: number; // 1-based
  total: number;
  note: string; // nội dung chuyển khoản
  account: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    warning: string | null; // R12.2
  } | null;
  qrSrc: string | null;
  disputeNote: string | null; // US-21 (slice 06)
};

const groupDigits = (s: string) => s.replace(/(\d{4})(?=\d)/g, "$1 ");

// Thẻ "Trả tiền cho Hùng" ở S10 (US-13, US-14, P13): QR, lưu ảnh QR, 3 bước, bảng copy, nút đánh dấu đã chuyển.
// Nhiều thẻ: thẻ đầu mở, các thẻ sau thu gọn (G7); đánh dấu xong, trang tải lại và thẻ kế tiếp thành thẻ đầu.
export function DebtCard({
  slug,
  tripTitle,
  data,
  defaultOpen,
}: {
  slug: string;
  tripTitle: string;
  data: DebtCardData;
  defaultOpen: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ios = useIsIos();
  const canShare = useCanShareImages();
  const [reminded, setReminded] = useState(false);
  const verb = data.kind === "refund" ? "Hoàn lại cho" : "Trả tiền cho";
  const title = `${verb} ${data.toName}`;
  const headingId = `debt-${data.toId}-${data.kind}`;
  const buttonLabel =
    data.kind === "refund"
      ? `Mình đã hoàn ${formatVnd(data.amountVnd)} cho ${data.toName}`
      : `Mình đã chuyển ${formatVnd(data.amountVnd)} cho ${data.toName}`;

  const paidBefore =
    data.paidVnd > 0
      ? `Đã ${data.kind === "refund" ? "hoàn" : "chuyển"} ${formatVnd(data.paidVnd)} trước đó · còn thiếu`
      : null;

  const mark = () =>
    startTransition(async () => {
      setError(null);
      const result = await markSent({
        slug,
        toMemberId: data.toId,
        kind: data.kind,
        expectedAmountVnd: data.amountVnd,
      }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (!result.ok) setError(result.error.message);
      router.refresh();
    });

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded="false"
        className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-left"
      >
        <span className="flex flex-col">
          <span className="font-extrabold">{title}</span>
          <span className="text-caption text-text-muted">
            lần {data.index}/{data.total}
            {paidBefore ? <span className="block">{paidBefore}</span> : null}
          </span>
        </span>
        <span className="font-extrabold whitespace-nowrap tabular-nums">
          {formatVnd(data.amountVnd)}
        </span>
      </button>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-4"
    >
      <header className="flex flex-col">
        <h2 id={headingId} className="text-title font-extrabold">
          {title}
        </h2>
        <p className="text-caption text-text-muted">
          {tripTitle} · lần {data.index}/{data.total}
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {paidBefore ? <p className="text-caption text-text-muted">{paidBefore}</p> : null}
          <p className="text-money font-extrabold whitespace-nowrap tabular-nums">
            {formatVnd(data.amountVnd)}
          </p>
        </div>
        <span className="rounded-full bg-primary-soft px-3 py-1 text-caption font-extrabold whitespace-nowrap text-primary-text">
          {paidBefore ? "Chưa chuyển đủ" : "Chưa chuyển"}
        </span>
      </div>

      {data.disputeNote ? (
        <p role="note" className="rounded-input bg-danger-soft px-3 py-2 text-danger">
          {data.disputeNote}
        </p>
      ) : null}

      {data.account ? (
        <>
          {data.account.warning ? (
            <p
              role="alert"
              className="rounded-input bg-danger-soft px-3 py-2 font-bold text-danger"
            >
              {data.account.warning}
            </p>
          ) : null}
          {data.qrSrc ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL; <img> để chạm giữ lưu ảnh (AC-13.3) */}
              <img
                src={data.qrSrc}
                alt={`Mã QR chuyển ${formatVnd(data.amountVnd)} cho ${data.toName}`}
                width={220}
                height={220}
                className="mx-auto size-[220px] rounded-input border border-border"
              />
              {/* Máy không gửi được ảnh thì chỉ còn một nút, tự rộng hết hàng. */}
              <div className="flex gap-2">
                {ios ? null : (
                  <button
                    type="button"
                    onClick={async () => {
                      const image = await qrImage(data);
                      if (image) downloadImage(image, qrFileName(data));
                    }}
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-border-strong font-extrabold whitespace-nowrap"
                  >
                    <svg
                      aria-hidden="true"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
                    </svg>
                    Lưu ảnh QR
                  </button>
                )}
                <ShareImageButton
                  getImage={() => qrImage(data)}
                  fileName={qrFileName(data)}
                  className="flex h-12 flex-1 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
                />
              </div>
              <ol className="flex list-decimal flex-col gap-1 pl-6">
                <li>
                  {!ios ? (
                    <>
                      Bấm <strong>Lưu ảnh QR</strong> (hoặc chạm giữ vào mã).
                    </>
                  ) : canShare ? (
                    <>
                      Bấm <strong>Lưu / Gửi ảnh</strong> → <strong>Lưu hình ảnh</strong> (hoặc chụp
                      màn hình).
                    </>
                  ) : (
                    "Chạm giữ vào mã để lưu, hoặc chụp màn hình."
                  )}
                </li>
                <li>
                  Mở app ngân hàng → <strong>Quét mã</strong> → chọn ảnh vừa lưu.
                </li>
                <li>
                  Chuyển xong, bấm nút bên dưới.
                  <span className="block text-caption text-text-muted">
                    Có máy thứ hai thì quét thẳng mã này.
                  </span>
                </li>
              </ol>
            </>
          ) : null}
          <dl className="divide-y divide-border border-y border-border">
            <CopyField label="Ngân hàng" display={data.account.bankName} />
            <CopyField label="Chủ TK" display={data.account.accountName} />
            <CopyField
              label="Số TK"
              display={groupDigits(data.account.accountNumber)}
              value={data.account.accountNumber}
            />
            <CopyField
              label="Số tiền"
              display={formatVnd(data.amountVnd)}
              value={String(data.amountVnd)}
            />
            <CopyField label="Nội dung" display={data.note} value={data.note} />
          </dl>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <p>
            {data.toName} chưa nhập tài khoản nên chưa có mã để quét. Nhắc {data.toName} nhập, rồi
            quay lại đây.
          </p>
          <button
            type="button"
            onClick={async () => {
              const link = `${window.location.origin}/k/${slug}/tra-tien/tai-khoan`;
              setReminded(
                await copyText(accountReminder(data.toName, tripTitle, data.amountVnd, link)),
              );
            }}
            className="flex min-h-14 items-center justify-center rounded-full bg-primary px-4 text-center text-body font-extrabold text-on-primary"
          >
            {reminded ? "✓ Đã copy, dán vào Zalo" : `Nhắc ${data.toName} nhập tài khoản`}
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={mark}
        disabled={pending}
        className={`flex min-h-14 items-center justify-center rounded-full px-4 text-center text-body font-extrabold disabled:opacity-60 ${
          data.account ? "bg-primary text-on-primary" : "border-[1.5px] border-border-strong"
        }`}
      >
        {pending ? "Đang lưu…" : buttonLabel}
      </button>
      <p className="text-center text-caption text-text-muted">
        Bấm khi bạn đã trả tiền mặt hoặc đã chuyển khoản. App không tự chuyển tiền.
      </p>
    </section>
  );
}

// Ảnh PNG để lưu: mã QR + số tiền + người nhận (AC-13.3). Dựng bằng canvas từ ảnh QR có sẵn, không gọi mạng.
async function qrImage(data: DebtCardData): Promise<Blob | null> {
  if (!data.qrSrc || !data.account) return null;
  const qr = new Image();
  qr.src = data.qrSrc;
  await qr.decode();
  const width = 600;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = 760;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#2a1d14";
  ctx.textAlign = "center";
  ctx.font = "800 44px Nunito, system-ui, sans-serif";
  ctx.fillText(formatVnd(data.amountVnd), width / 2, 70);
  ctx.font = "700 26px Nunito, system-ui, sans-serif";
  ctx.fillText(`${data.account.accountName} · ${data.account.bankName}`, width / 2, 112);
  ctx.drawImage(qr, 60, 140, 480, 480);
  ctx.font = "600 24px Nunito, system-ui, sans-serif";
  ctx.fillText(data.note, width / 2, 668);
  ctx.fillStyle = "#6b5546";
  ctx.font = "600 20px Nunito, system-ui, sans-serif";
  ctx.fillText("Góp Kèo · quét bằng app ngân hàng", width / 2, 716);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

const qrFileName = (data: DebtCardData) =>
  `gopkeo-qr-${data.note.toLowerCase().replace(/\s+/g, "-")}.png`;
