"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { inviteText, type InviteStyle } from "@/lib/domain/reminders";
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
}: {
  origin: string;
  slug: string;
  title: string;
  creatorName: string;
  joined: AvatarMember[];
}) {
  const [toast, setToast] = useState<string | null>(null);
  const link = `${origin}/k/${slug}`;
  const [style, setStyle] = useState<InviteStyle>("fun");
  const [edited, setEdited] = useState<string | null>(null);
  const message = edited ?? inviteText(style, creatorName, title, link);
  // null = JS chưa chạy: khóa nút chính, cú chạm lúc này sẽ mất.
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === "function",
    () => null,
  );

  const share = async () => {
    if (canShare) {
      try {
        await navigator.share({ text: message });
        return;
      } catch {
        // Người dùng hủy hoặc webview không cho: chuyển sang copy.
      }
    }
    if (await copyText(message)) setToast("Đã copy tin mời. Mở Zalo và dán vào nhóm.");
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
              onClick={() => {
                setStyle(value);
                setEdited(null);
              }}
              className={`min-h-11 rounded-full border-[1.5px] px-4 font-extrabold ${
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
            onChange={(e) => setEdited(e.target.value)}
            className="w-full rounded-input border-[1.5px] border-primary-line bg-surface px-4 py-3"
          />
        </label>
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
      <section className="flex items-center gap-3">
        {joined.length ? (
          <>
            <AvatarStack members={joined} />
            <span className="text-body">
              <b>{joined.length} người đã vào kèo</b>
              <br />
              <span className="text-caption text-text-muted">
                {joined.map((m) => m.name).join(", ")}
              </span>
            </span>
          </>
        ) : (
          <span className="text-body text-text-muted">
            Đã có bạn ({creatorName}) · Gửi link để mọi người cùng vào vote nhé!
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
