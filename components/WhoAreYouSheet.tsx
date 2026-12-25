"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { claimMember, joinAsNewMember } from "@/lib/actions/members";
import { BottomSheet } from "@/components/BottomSheet";
import { MemberAvatar, type AvatarMember } from "@/components/MemberAvatar";

type Member = AvatarMember & { id: string };
// taken: gõ tên trùng → "Bạn là X này à?"; otherDevice: tên đã có máy khác → "Đây là bạn trên máy mới?".
type Confirm = {
  kind: "taken" | "otherDevice";
  memberId: string;
  name: string;
  message: string;
} | null;

// S4 "Bạn là ai trong nhóm?" (US-04, US-20, PRD R1, Q5). Chạm tên có sẵn hoặc gõ tên mới.
// Tên đã có máy khác → hỏi xác nhận "máy mới"; tên gõ trùng → gợi ý "Bạn là X này à?".
export function WhoAreYouSheet({
  open,
  onClose,
  slug,
  members,
  purpose,
  onDone,
  suggestedName = "",
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  members: Member[];
  purpose: "vote" | "debt" | "expense" | "identity";
  onDone: (name: string) => void;
  suggestedName?: string; // slice 08: tên máy này đã dùng ở kèo khác, sửa được
}) {
  const [newName, setNewName] = useState(suggestedName);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Đóng khi đang ở câu "Bạn là X này à?" thì lần mở sau vẫn bắt đầu từ danh sách tên (Q5, R12).
  const close = () => {
    setConfirm(null);
    setError(null);
    onClose();
  };

  const claim = (memberId: string, name: string, confirmOtherDevice = false) =>
    startTransition(async () => {
      setError(null);
      const result = await claimMember({ slug, memberId, confirmOtherDevice }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (result.ok) {
        setConfirm(null);
        setNewName(suggestedName);
        onDone(name);
        return;
      }
      if (result.error.code === "NAME_IN_USE_ELSEWHERE") {
        setConfirm({ kind: "otherDevice", memberId, name, message: result.error.message });
        return;
      }
      if (result.error.code === "TRIP_NOT_FOUND") router.refresh(); // tên vừa bị xóa: bỏ khỏi bảng
      setError(result.error.message);
    });

  const join = () =>
    startTransition(async () => {
      setError(null);
      const result = await joinAsNewMember({ slug, displayName: newName }).catch(() => null);
      if (!result) {
        setError("Mất kết nối, bạn thử lại nhé.");
        return;
      }
      if (result.ok) {
        // Sheet vẫn gắn trên trang sau khi đóng: xóa tên để lần mở sau (bấm "Không phải bạn?") không còn tên cũ.
        setNewName(suggestedName);
        onDone(newName.trim());
        return;
      }
      if (result.error.code === "NAME_TAKEN") {
        const memberId = String(result.error.details?.memberId ?? "");
        const existing = members.find((m) => m.id === memberId);
        setConfirm({
          kind: "taken",
          memberId,
          name: existing?.name ?? newName.trim(),
          message: result.error.message,
        });
        return;
      }
      const field = (result.error.details?.fieldErrors as Record<string, string[]> | undefined)
        ?.displayName?.[0];
      setError(field ?? result.error.message);
    });

  return (
    <BottomSheet open={open} onClose={close} labelledBy="who-are-you-title">
      <h2 id="who-are-you-title" className="text-title font-extrabold">
        Bạn là ai trong nhóm?
      </h2>
      {confirm ? (
        <div className="flex flex-col gap-3">
          <p className="text-body">{confirm.message}</p>
          <button
            type="button"
            disabled={pending}
            onClick={() => claim(confirm.memberId, confirm.name, confirm.kind === "otherDevice")}
            className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
          >
            Đúng, mình là {confirm.name}
          </button>
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
          >
            Không phải, chọn lại
          </button>
        </div>
      ) : (
        <>
          <p className="text-body text-text-muted">
            {purpose === "vote"
              ? "Chạm tên mình để lưu lựa chọn nha. Không cần mật khẩu."
              : purpose === "expense"
                ? "Chạm tên mình để ghi khoản chi. Không cần mật khẩu."
                : purpose === "identity"
                  ? "Chạm tên mình trong nhóm. Không cần mật khẩu."
                  : "Chạm tên mình để xem bạn cần trả bao nhiêu. Không cần mật khẩu."}
          </p>
          {members.length ? (
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={pending}
                  onClick={() => claim(m.id, m.name)}
                  className="flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-border-strong bg-surface py-1 pr-4 pl-1.5 font-bold"
                >
                  <MemberAvatar member={m} size={32} showNew />
                  {m.name}
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex items-center gap-3 text-caption text-text-muted">
            <span className="h-px flex-1 bg-border" />
            Chưa thấy tên mình?
            <span className="h-px flex-1 bg-border" />
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-extrabold">Tên của bạn</span>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={30}
                autoComplete="given-name"
                placeholder="VD: Tuấn"
                className="h-12 rounded-input border-[1.5px] border-border-strong px-4 text-body outline-none focus:border-primary"
              />
              {suggestedName && newName === suggestedName ? (
                <span className="text-caption text-text-muted">
                  Gợi ý từ máy này, sửa nếu không phải bạn.
                </span>
              ) : null}
            </label>
            <button
              type="submit"
              disabled={pending || !newName.trim()}
              className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-60"
            >
              Vào kèo
            </button>
          </form>
        </>
      )}
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </BottomSheet>
  );
}
