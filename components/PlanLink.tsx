"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { setPlanUrl } from "@/lib/actions/plan";
import { firstLink } from "@/lib/domain/plan";
import { safeHost } from "@/lib/view/safe-host";
import { BottomSheet } from "@/components/BottomSheet";
import { useHydrated } from "@/components/useHydrated";

// Link lịch trình tham khảo ở đầu tab (US-34): ai cũng mở được, đã chọn tên thì dán, đổi, bỏ được.
export function PlanLink({
  slug,
  url,
  canEdit,
}: {
  slug: string;
  url: string | null;
  canEdit: boolean;
}) {
  const ready = useHydrated();
  const uid = useId();
  const [value, setValue] = useState<string | null>(null); // null = form đang đóng
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false); // đang lưu thì không đóng, chạm đúp không gửi hai lần
  const close = () => {
    if (!busy.current) setValue(null);
  };
  // Next giữ trang đã rời cùng state: đóng form để lần sau mở lại với link mới nhất.
  useEffect(() => () => setValue(null), []);

  const save = () => {
    if (busy.current || value === null) return;
    busy.current = true;
    setError(null);
    startTransition(async () => {
      const result = await setPlanUrl({ slug, url: firstLink(value) }).catch(() => null);
      busy.current = false;
      if (result?.ok) return close();
      const fields = result?.error.details?.fieldErrors as { url?: string[] } | undefined;
      setError(
        fields?.url?.[0] ?? result?.error.message ?? "Mất kết nối, chưa lưu được. Bạn thử lại nhé.",
      );
    });
  };

  if (!url && !canEdit) return null;
  const open = () => {
    setError(null);
    setValue(url ?? "");
  };
  return (
    <>
      {url ? (
        <section
          aria-label="Lịch trình tham khảo"
          className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2"
        >
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="flex min-h-11 min-w-0 flex-col justify-center"
          >
            <span className="font-extrabold">Lịch trình tham khảo</span>
            <span className="text-caption font-bold text-primary-text underline">
              Mở link ({safeHost(url)})
            </span>
          </a>
          {canEdit ? (
            <button
              type="button"
              disabled={!ready}
              onClick={open}
              aria-label="Sửa link tham khảo"
              className="min-h-11 min-w-11 shrink-0 text-right font-bold text-primary-text underline"
            >
              Sửa
            </button>
          ) : null}
        </section>
      ) : (
        <button
          type="button"
          disabled={!ready}
          onClick={open}
          className="min-h-12 rounded-card border border-dashed border-border-strong px-4 py-2 text-left font-bold"
        >
          + Dán link tham khảo (TikTok, Facebook…)
        </button>
      )}
      <BottomSheet open={value !== null} onClose={close} labelledBy={`${uid}title`}>
        <h2 id={`${uid}title`} className="text-title font-extrabold">
          Lịch trình tham khảo
        </h2>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}url`}>
              Thấy lịch trình hay ở đâu thì dán link vào đây cho cả nhóm xem.
            </label>
            <input
              id={`${uid}url`}
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              value={value ?? ""}
              onChange={(e) => setValue(e.target.value)}
              placeholder="https://…"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${uid}error` : undefined}
              className={`h-[52px] w-full rounded-input border-[1.5px] bg-surface px-4 ${error ? "border-danger" : "border-border-strong"}`}
            />
            {error ? (
              <p id={`${uid}error`} role="alert" className="text-caption font-bold text-danger">
                {error}
              </p>
            ) : null}
            {url ? (
              <p className="text-caption text-text-muted">
                Muốn bỏ link thì xóa trắng rồi bấm Lưu.
              </p>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
          >
            {pending ? "Đang lưu…" : "Lưu"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={close}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
          >
            Thôi
          </button>
        </form>
      </BottomSheet>
    </>
  );
}
