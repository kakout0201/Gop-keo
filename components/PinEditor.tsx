"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { updateTripPin } from "@/lib/actions/trip";
import { BottomSheet } from "@/components/BottomSheet";
import { useHydrated } from "@/components/useHydrated";

type Pin = { pinnedNote: string | null; photoAlbumUrl: string | null };

// S6 (US-29): mọi thành viên thêm, sửa, xóa ghi chú và link album ảnh của kèo.
export function PinEditor({ slug, pin }: { slug: string; pin: Pin }) {
  const ready = useHydrated();
  const uid = useId();
  const [open, setOpen] = useState(false);
  // Next giữ trang đã rời cùng state: đóng sheet để lần sau mở lại với nội dung mới nhất.
  useEffect(() => () => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        disabled={!ready}
        onClick={() => setOpen(true)}
        className="min-h-11 self-start font-bold text-primary-text underline"
      >
        {pin.pinnedNote || pin.photoAlbumUrl ? "Sửa ghi chú / ảnh" : "+ Ghi chú / Link ảnh"}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy={`${uid}title`}>
        <h2 id={`${uid}title`} className="text-title font-extrabold">
          Ghi chú và ảnh của kèo
        </h2>
        <PinForm slug={slug} pin={pin} onDone={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

// Tách riêng để mỗi lần mở sheet là một form mới, và trang tự tải lại không xóa chữ đang gõ.
function PinForm({ slug, pin, onDone }: { slug: string; pin: Pin; onDone: () => void }) {
  const uid = useId();
  const [base] = useState({ note: pin.pinnedNote ?? "", album: pin.photoAlbumUrl ?? "" });
  const [note, setNote] = useState(base.note);
  const [album, setAlbum] = useState(base.album);
  const [errors, setErrors] = useState<{ note?: string; album?: string; form?: string }>({});
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      setErrors({});
      // Chỉ gửi ô đã sửa: không ghi đè ô kia nếu người khác vừa đổi.
      const result = await updateTripPin({
        slug,
        ...(note !== base.note ? { pinnedNote: note } : {}),
        ...(album !== base.album ? { photoAlbumUrl: album } : {}),
      }).catch(() => null);
      if (!result) {
        setErrors({ form: "Mất kết nối, chưa lưu được. Bạn thử lại nhé." });
        return;
      }
      if (!result.ok) {
        const fields = result.error.details?.fieldErrors as Record<string, string[]> | undefined;
        const [noteError, albumError] = [fields?.pinnedNote?.[0], fields?.photoAlbumUrl?.[0]];
        setErrors({
          note: noteError,
          album: albumError,
          form: noteError || albumError ? undefined : result.error.message,
        });
        return;
      }
      onDone();
    });

  const inputClass = (error?: string) =>
    `w-full rounded-input border-[1.5px] bg-surface px-4 ${error ? "border-danger" : "border-border-strong"}`;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}note`} className="font-extrabold">
          Ghi chú
        </label>
        <textarea
          id={`${uid}note`}
          rows={4}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={errors.note ? `${uid}note-error` : undefined}
          placeholder="VD: 6 giờ sáng tập trung, nhớ mang CCCD"
          className={`${inputClass(errors.note)} py-3`}
        />
        {errors.note ? (
          <p id={`${uid}note-error`} role="alert" className="text-caption font-bold text-danger">
            {errors.note}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}album`} className="font-extrabold">
          Link album ảnh
        </label>
        <input
          id={`${uid}album`}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          value={album}
          onChange={(e) => setAlbum(e.target.value)}
          aria-invalid={errors.album ? true : undefined}
          aria-describedby={errors.album ? `${uid}album-error` : undefined}
          placeholder="https://photos.app.goo.gl/…"
          className={`${inputClass(errors.album)} h-[52px]`}
        />
        {errors.album ? (
          <p id={`${uid}album-error`} role="alert" className="text-caption font-bold text-danger">
            {errors.album}
          </p>
        ) : null}
      </div>
      <p className="text-caption text-text-muted">
        Ai có link kèo cũng xem được. Muốn xóa thì để trống rồi lưu.
      </p>
      {errors.form ? (
        <p role="alert" className="text-caption text-danger">
          {errors.form}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
      >
        {pending ? "Đang lưu…" : "Lưu"}
      </button>
      <button
        type="button"
        onClick={onDone}
        className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
      >
        Thôi
      </button>
    </form>
  );
}
