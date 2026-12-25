"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { INVITE_TO, inviteText, type InviteKind, type InviteStyle } from "@/lib/domain/reminders";
import { AvatarStack, type AvatarMember } from "@/components/MemberAvatar";
import { copyText } from "@/components/CopyButton";
import { Toast } from "@/components/Toast";

const STYLES: [InviteStyle, string][] = [
  ["fun", "Vui vẻ"],
  ["polite", "Lịch sự"],
  ["short", "Ngắn gọn"],
];
const noSubscribe = () => () => {};

// S2 Chia sẻ link (US-02): 3 mẫu tin mời sửa được, copy link, gửi vào Zalo (chia sẻ của hệ điều hành; không có thì copy).
export function ShareInvite({
  origin,
  slug,
  title,
  creatorName,
  joined,
  kind,
}: {
  origin: string;
  slug: string;
  title: string;
  creatorName: string;
  joined: AvatarMember[];
  kind: InviteKind;
}) {
  const [toast, setToast] = useState<string | null>(null);
  const link = `${origin}/k/${slug}`;
  const [style, setStyle] = useState<InviteStyle>("fun");
  const [edited, setEdited] = useState<string | null>(null);
  // Bản vừa bị thay khi đổi mẫu, để lấy lại (AC-02.6).
  const [replaced, setReplaced] = useState<{ style: InviteStyle; text: string } | null>(null);
  const template = inviteText(style, creatorName, title, link, kind);
  const message = edited ?? template;
  // Chữ dính liền sau link ("…/k/abcxyz") cũng làm hỏng link.
  const hasLink = message
    .split(link)
    .slice(1)
    .some((rest) => !/^[\p{L}\p{M}\p{N}_-]/u.test(rest));
  const withLink = hasLink ? message : `${message.trimEnd()}\n${link}`;
  const switchTo = (next: InviteStyle, text: string | null) => {
    const mine = edited !== null && edited !== template && edited.trim() !== "";
    // Chạm thử thêm mẫu khác thì vẫn giữ bản sửa gần nhất; chỉ bỏ khi đã lấy lại.
    if (mine) setReplaced({ style, text: edited });
    else if (text !== null) setReplaced(null);
    setStyle(next);
    setEdited(text);
  };
  // null = JS chưa chạy: khóa nút chính, cú chạm lúc này sẽ mất.
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === "function",
    () => null,
  );

  const share = async () => {
    if (!hasLink) setEdited(withLink); // không gửi tin mời cụt link (AC-02.5); ô hiện đúng chữ đã gửi
    if (canShare) {
      try {
        await navigator.share({ text: withLink });
        return;
      } catch {
        // Người dùng hủy hoặc webview không cho: chuyển sang copy.
      }
    }
    if (await copyText(withLink)) setToast("Đã copy tin mời. Mở Zalo và dán vào nhóm.");
  };

  return (
    <>
      <section className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
        <div role="radiogroup" aria-label="Kiểu tin mời" className="flex flex-wrap gap-2">
          {STYLES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={style === value}
              onClick={() => switchTo(value, null)}
              className={`min-h-11 rounded-full border-[1.5px] px-3 font-extrabold ${
                style === value
                  ? "border-primary bg-primary-soft text-primary-text"
                  : "border-border-strong bg-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-extrabold text-text-muted">Tin mời (sửa được)</span>
          <textarea
            rows={5}
            value={message}
            onChange={(e) => {
              setEdited(e.target.value);
              setReplaced(null); // "Lấy lại tin đã sửa" lúc này sẽ ghi đè chữ vừa gõ
            }}
            className="w-full rounded-input border-[1.5px] border-primary-line bg-surface px-4 py-3"
          />
        </label>
        {replaced ? (
          <Notice
            text="Đã thay tin bạn vừa sửa."
            action="Lấy lại tin đã sửa"
            onClick={() => switchTo(replaced.style, replaced.text)}
          />
        ) : null}
        {!hasLink && message.trim() ? (
          <Notice
            text="Tin mời chưa có link kèo. Khi gửi, link sẽ tự được thêm vào cuối."
            action="Chèn lại link kèo"
            onClick={() => setEdited(withLink)}
          />
        ) : null}
        <div className="flex items-center gap-2 rounded-input bg-background px-3 py-2">
          <span className="flex-1 truncate text-caption text-text-muted">{link}</span>
          <button
            type="button"
            onClick={async () => {
              if (await copyText(link)) setToast("Đã copy link kèo.");
            }}
            className="min-h-11 shrink-0 rounded-full border-[1.5px] border-border-strong bg-surface px-4 font-bold"
          >
            Copy link
          </button>
        </div>
      </section>
      <section className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {joined.length ? (
          <>
            <AvatarStack members={joined} />
            <span className="text-body">
              <b>Trong kèo đã có thêm {joined.length} người</b>
              <br />
              <span className="text-caption text-text-muted">
                {joined.map((m) => m.name).join(", ")}
              </span>
            </span>
          </>
        ) : (
          <span className="text-body text-text-muted">
            Đã có bạn ({creatorName}) · Gửi link để mọi người vào {INVITE_TO[kind]} nhé!
          </span>
        )}
      </section>
      <div className="mt-auto flex flex-col gap-2">
        <button
          type="button"
          onClick={share}
          disabled={canShare === null || !message.trim()}
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-60"
        >
          {canShare === false ? "Copy tin mời gửi Zalo" : "Gửi vào Zalo"}
        </button>
        <Link
          href={`/k/${slug}`}
          className="flex h-12 items-center justify-center font-bold text-primary-text"
        >
          Xem trang kèo
        </Link>
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Notice({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-x-3 text-caption text-text-muted"
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={onClick}
        className="min-h-11 font-extrabold text-primary-text underline"
      >
        {action}
      </button>
    </div>
  );
}
