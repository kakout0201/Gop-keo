"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { copyText } from "@/components/CopyButton";
import { MemberAvatar, type AvatarMember } from "@/components/MemberAvatar";
import { groupReminder, individualReminders, type DebtReminder } from "@/lib/domain/reminders";
import { formatVnd } from "@/lib/domain/money";

export type Debtor = AvatarMember & { id: string; amountVnd: number };

// P20 (gửi cả nhóm), P21 (nhắn riêng), P16 (đã copy) — US-16, PRD R11. Tin sửa được trước khi copy; sửa không lưu lại.
// Góp Kèo không tự gửi tin.
export function ReminderComposer({
  slug,
  tripTitle,
  senderName,
  link,
  kind,
  debtors,
  initialPicked,
}: {
  slug: string;
  tripTitle: string;
  senderName: string;
  link: string;
  kind: DebtReminder["kind"];
  debtors: Debtor[];
  initialPicked: string[];
}) {
  const [mode, setMode] = useState<"group" | "single">("group");
  const [style, setStyle] = useState<DebtReminder["style"]>("gentle");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initialPicked));
  const [edited, setEdited] = useState<string | null>(null);
  const [copiedGroup, setCopiedGroup] = useState<string | null>(null);
  const [copiedFor, setCopiedFor] = useState<Set<string>>(() => new Set());

  // Next giữ trang này (ẩn) khi rời đi: bỏ màn "đã copy" và tin đã sửa để lần mở sau thấy số tiền mới.
  useEffect(
    () => () => {
      setCopiedGroup(null);
      setEdited(null);
      setCopiedFor(new Set());
    },
    [],
  );

  const base = { tripTitle, senderName, link, kind, style };
  const chosen = debtors.filter((d) => picked.has(d.id));
  const generated = chosen.length
    ? groupReminder({
        ...base,
        debtors: chosen.map((d) => ({ name: d.name, amountVnd: d.amountVnd })),
      })
    : "";
  const groupText = edited ?? generated;
  const singles = individualReminders({
    ...base,
    debtors: debtors.map((d) => ({ name: d.name, amountVnd: d.amountVnd })),
  });

  const back = `/k/${slug}/tra-tien`;

  if (copiedGroup !== null) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <Header back={back} title="Tin nhắc đã copy" subtitle={tripTitle} />
        <p
          role="status"
          className="flex items-center gap-2 rounded-card bg-text px-4 py-3 font-extrabold text-on-primary"
        >
          ✓ Đã copy. Mở Zalo và dán vào nhóm.
        </p>
        <section className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
          <h2 className="text-caption text-text-muted">Nội dung đã copy</h2>
          <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{copiedGroup}</p>
        </section>
        <p className="text-caption text-text-muted">
          Góp Kèo không tự gửi tin. Bạn chọn gửi vào nhóm hoặc nhắn riêng từng người.
        </p>
        <div className="mt-auto flex flex-col gap-3">
          <button
            type="button"
            onClick={() => void copyText(copiedGroup)}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-extrabold"
          >
            Copy lại
          </button>
          <Link
            href={back}
            className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary"
          >
            Xong
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <Header
        back={back}
        title="Xem trước tin nhắc"
        subtitle={
          mode === "group"
            ? "Sửa câu chữ tùy ý rồi mới copy"
            : "Mỗi người một tin, chỉ có phần của họ"
        }
      />
      <div
        role="radiogroup"
        aria-label="Cách gửi"
        className="grid grid-cols-2 gap-1 rounded-full bg-surface-muted p-1"
      >
        {(
          [
            ["group", "Gửi cả nhóm"],
            ["single", "Nhắn riêng từng người"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => setMode(value)}
            className={`min-h-11 rounded-full px-2 text-caption font-extrabold ${
              mode === value ? "bg-surface text-primary-text shadow-sm" : "text-text-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "group" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-extrabold">Nhắc ai</legend>
          <div className="flex flex-wrap gap-2">
            {debtors.map((d) => {
              const on = picked.has(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => {
                    const next = new Set(picked);
                    if (on) next.delete(d.id);
                    else next.add(d.id);
                    setPicked(next);
                    setEdited(null);
                  }}
                  className={`flex min-h-11 max-w-full items-center gap-2 rounded-full border-[1.5px] px-3 text-left font-extrabold ${
                    on
                      ? "border-primary bg-primary-soft text-primary-text"
                      : "border-border-strong bg-surface"
                  }`}
                >
                  <span aria-hidden="true" className="inline-flex">
                    <MemberAvatar member={d} size={26} />
                  </span>
                  <span className="min-w-0 break-words">
                    {d.name} · <span className="whitespace-nowrap">{formatVnd(d.amountVnd)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div role="radiogroup" aria-label="Kiểu câu" className="flex flex-col gap-2">
        {mode === "group" ? <span className="font-extrabold">Kiểu câu</span> : null}
        <div className="flex gap-2">
          {(
            [
              ["gentle", "Nhẹ nhàng"],
              ["short", "Ngắn gọn"],
            ] as const
          ).map(([value, label]) => (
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
      </div>

      {mode === "group" ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reminder-text" className="font-extrabold">
              Tin gửi vào nhóm (sửa được)
            </label>
            <textarea
              id="reminder-text"
              rows={6}
              value={groupText}
              onChange={(e) => setEdited(e.target.value)}
              className="w-full rounded-input border-[1.5px] border-primary-line bg-surface px-4 py-3"
            />
          </div>
          <p className="text-caption text-text-muted">
            Góp Kèo không tự gửi tin. Sau khi copy, bạn mở Zalo và dán vào nhóm.
          </p>
          <button
            type="button"
            disabled={!groupText.trim()}
            onClick={async () => {
              if (await copyText(groupText)) setCopiedGroup(groupText);
            }}
            className="mt-auto flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary disabled:opacity-60"
          >
            Copy tin nhắc
          </button>
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {singles.map((s, i) => {
              const d = debtors[i];
              const done = copiedFor.has(d.id);
              return (
                <li
                  key={d.id}
                  className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-3 [overflow-wrap:anywhere]"
                >
                  <p className="flex items-center gap-2 font-extrabold">
                    <span aria-hidden="true" className="inline-flex">
                      <MemberAvatar member={d} size={26} />
                    </span>
                    {d.name} · <span className="whitespace-nowrap">{formatVnd(d.amountVnd)}</span>
                  </p>
                  <p className="rounded-input border border-border bg-background px-3 py-2">
                    {s.text}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      if (await copyText(s.text)) setCopiedFor(new Set(copiedFor).add(d.id));
                    }}
                    className={`flex min-h-12 items-center justify-center rounded-full border-[1.5px] px-3 font-extrabold ${
                      done
                        ? "border-primary-line bg-primary-soft text-primary-text"
                        : "border-border-strong"
                    }`}
                  >
                    {done ? `✓ Đã copy tin cho ${d.name} · dán vào Zalo` : `Copy tin cho ${d.name}`}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-caption text-text-muted">
            Góp Kèo không tự gửi tin. Copy từng tin rồi nhắn riêng trong Zalo.
          </p>
          <Link
            href={back}
            className="mt-auto flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary"
          >
            Xong
          </Link>
        </>
      )}
    </div>
  );
}

function Header({ back, title, subtitle }: { back: string; title: string; subtitle: string }) {
  return (
    <header className="flex items-start gap-2">
      <Link
        href={back}
        aria-label="Quay lại Trả tiền"
        className="-ml-2 flex size-11 shrink-0 items-center justify-center"
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      <div className="flex flex-col">
        <h1 className="text-title font-extrabold">{title}</h1>
        <p className="text-caption text-text-muted">{subtitle}</p>
      </div>
    </header>
  );
}
