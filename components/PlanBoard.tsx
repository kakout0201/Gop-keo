"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";
import { deletePlanItem, savePlanItem, setPlanItemDone } from "@/lib/actions/plan";
import type { ActionResult } from "@/lib/actions/result";
import { MAX_PLAN_TITLE, planText, type PlanDay, type PlanItem } from "@/lib/domain/plan";
import { safeHost } from "@/lib/view/safe-host";
import { BottomSheet } from "@/components/BottomSheet";
import { Chip } from "@/components/Chip";
import { copyText } from "@/components/CopyButton";
import { PlanBulkForm } from "@/components/PlanBulkForm";
import { PlanLink } from "@/components/PlanLink";
import { Toast } from "@/components/Toast";
import { useHydrated } from "@/components/useHydrated";

type Member = { id: string; name: string };
const OFFLINE = "Mất kết nối, chưa lưu được. Bạn thử lại nhé.";

// S12 Lịch trình (US-30, PRD R18): "Chuẩn bị" có ô tích, rồi từng ngày xếp theo giờ. Bấm "+ Thêm" ở ngày nào thì thêm vào
// ngày đó; sửa ngày hoặc giờ là mục tự về đúng chỗ.
export function PlanBoard({
  slug,
  tripTitle,
  days,
  planUrl,
  members,
  canEdit,
}: {
  slug: string;
  tripTitle: string;
  days: PlanDay[];
  planUrl: string | null;
  members: Member[];
  canEdit: boolean;
}) {
  const ready = useHydrated();
  const uid = useId();
  const [editing, setEditing] = useState<{
    dayNo: number;
    itemId: string | null;
    bulk?: string; // đang ghi nhiều việc một lúc: chữ đã gõ ở form một việc
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Đang lưu thì không cho đóng: chạm đúp không thêm mục nữa, lỗi lưu không bị giấu, form mở sau không bị đóng theo.
  const busyRef = useRef(false);
  // Chữ đang ghi dở ở form nhiều việc: lỡ chạm ra ngoài hay bấm Back thì mở lại vẫn còn.
  const draftRef = useRef("");
  const close = () => {
    if (!busyRef.current) setEditing(null);
  };
  // Next giữ trang đã rời cùng state: đóng form để lần sau mở lại với nội dung mới nhất.
  useEffect(() => () => setEditing(null), []);

  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Ai đó";
  const items = days.flatMap((d) => d.items);
  const item = items.find((i) => i.id === editing?.itemId) ?? null;

  const copy = async () => {
    const link = `${window.location.origin}/k/${slug}/lich-trinh`;
    const ok = await copyText(planText(tripTitle, days, nameOf, link));
    setToast(
      ok ? "Đã copy. Mở Zalo và dán vào nhóm." : "Máy không cho copy, bạn chụp màn hình nhé.",
    );
  };

  return (
    <>
      <PlanLink slug={slug} url={planUrl} canEdit={canEdit} />
      {items.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong px-4 py-4 text-text-muted">
          Chưa có gì trong lịch trình. Mỗi người thêm một việc: mấy giờ đi, ăn ở đâu, ai mang loa.
        </p>
      ) : null}
      {days.map((day) => (
        <section
          key={day.dayNo}
          aria-labelledby={`${uid}day${day.dayNo}`}
          className={`flex flex-col gap-1 rounded-card border bg-surface px-4 py-3 ${day.isToday ? "border-2 border-primary-line" : "border-border"}`}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id={`${uid}day${day.dayNo}`} className="font-extrabold">
              {day.label}
              {day.isToday ? <span className="text-primary-text"> · Hôm nay</span> : null}
            </h2>
            {canEdit ? (
              <button
                type="button"
                disabled={!ready}
                aria-label={`Thêm vào ${day.label}`}
                onClick={() =>
                  setEditing({
                    dayNo: day.dayNo,
                    itemId: null,
                    bulk: draftRef.current || undefined,
                  })
                }
                className="min-h-11 shrink-0 font-bold whitespace-nowrap text-primary-text underline"
              >
                + Thêm
              </button>
            ) : null}
          </div>
          {day.items.length ? (
            <ul className="flex flex-col divide-y divide-border">
              {day.items.map((i) => (
                <PlanRow
                  key={i.id}
                  slug={slug}
                  item={i}
                  assignee={i.assigneeId ? nameOf(i.assigneeId) : null}
                  canEdit={canEdit && ready}
                  onEdit={() => setEditing({ dayNo: i.dayNo, itemId: i.id })}
                  onError={setToast}
                />
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      {items.length ? (
        <button
          type="button"
          disabled={!ready}
          onClick={copy}
          className="flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface font-bold"
        >
          Copy lịch trình gửi Zalo
        </button>
      ) : null}
      <BottomSheet open={editing !== null} onClose={close} labelledBy={`${uid}form`}>
        <h2 id={`${uid}form`} className="text-title font-extrabold">
          {editing?.itemId ? "Sửa lịch trình" : "Thêm vào lịch trình"}
        </h2>
        {editing?.bulk !== undefined ? (
          <PlanBulkForm
            slug={slug}
            dayNo={editing.dayNo}
            text={editing.bulk}
            days={days}
            busyRef={busyRef}
            draftRef={draftRef}
            onClose={close}
          />
        ) : editing ? (
          <PlanForm
            key={editing.itemId ?? "new"}
            slug={slug}
            item={item}
            itemId={editing.itemId}
            dayNo={editing.dayNo}
            days={days}
            members={members}
            busyRef={busyRef}
            onBulk={(dayNo, bulk) => {
              draftRef.current = bulk;
              setEditing({ dayNo, itemId: null, bulk });
            }}
            onClose={close}
          />
        ) : null}
      </BottomSheet>
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  );
}

function PlanRow({
  slug,
  item,
  assignee,
  canEdit,
  onEdit,
  onError,
}: {
  slug: string;
  item: PlanItem;
  assignee: string | null;
  canEdit: boolean;
  onEdit: () => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const [done, setDone] = useOptimistic(item.done);
  const [, startTransition] = useTransition();
  const prep = item.dayNo === 0;
  const toggle = () =>
    startTransition(async () => {
      setDone(!done);
      const result = await setPlanItemDone({ slug, itemId: item.id, done: !done }).catch(
        () => null,
      );
      if (result?.ok) return;
      onError(result ? result.error.message : OFFLINE);
      if (result) router.refresh(); // vd mục vừa bị người khác xóa
    });
  return (
    <li className="flex items-start gap-3 py-2">
      {prep ? (
        <label className="-my-1 -ml-2 flex size-11 shrink-0 items-center justify-center">
          <input
            type="checkbox"
            checked={done}
            disabled={!canEdit}
            onChange={toggle}
            aria-label={`Đã xong: ${item.title}`}
            className="size-6 accent-primary"
          />
        </label>
      ) : (
        <span className="w-12 shrink-0 pt-2 font-extrabold tabular-nums">{item.time ?? "–"}</span>
      )}
      <div className="flex min-w-0 flex-1 flex-col pt-2">
        <p className={`font-bold ${prep && done ? "text-text-muted line-through" : ""}`}>
          {item.title}
        </p>
        {assignee ? <p className="text-caption text-text-muted">{assignee} lo</p> : null}
        {item.note ? (
          <p className="text-caption whitespace-pre-line text-text-muted">{item.note}</p>
        ) : null}
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="flex min-h-11 items-center self-start text-caption font-bold text-primary-text underline"
          >
            Mở link ({safeHost(item.url)})
          </a>
        ) : null}
      </div>
      {canEdit ? (
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Sửa ${item.title}`}
          className="min-h-11 min-w-11 shrink-0 text-right font-bold text-primary-text underline"
        >
          Sửa
        </button>
      ) : null}
    </li>
  );
}

function PlanForm({
  slug,
  item,
  itemId,
  dayNo: initialDay,
  days,
  members,
  busyRef,
  onBulk,
  onClose,
}: {
  slug: string;
  item: PlanItem | null; // bản mới nhất từ server; null khi thêm mới hoặc mục vừa bị xóa
  itemId: string | null;
  dayNo: number;
  days: PlanDay[];
  members: Member[];
  busyRef: RefObject<boolean>;
  onBulk: (dayNo: number, text: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const uid = useId();
  const [dayNo, setDayNo] = useState(initialDay);
  const [time, setTime] = useState(item?.time ?? "");
  const [title, setTitle] = useState(item?.title ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [url, setUrl] = useState(item?.url ?? "");
  const [assigneeId, setAssigneeId] = useState(item?.assigneeId ?? null);
  // Bản mà form đang dựa vào. Server báo STALE thì lần bấm sau dùng bản mới nhất: người dùng đã biết và chọn ghi đè.
  const [version, setVersion] = useState(item?.version ?? null);
  const [stale, setStale] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, startTransition] = useTransition();
  const gone = itemId !== null && item === null; // người khác vừa xóa mục đang mở: không còn gì để lưu
  if (stale && item && item.version !== version) {
    setVersion(item.version);
    setStale(false);
  }

  const submit = (action: () => Promise<ActionResult<{ ok: true }>>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setErrors({});
    startTransition(async () => {
      const result = await action().catch(() => null);
      busyRef.current = false;
      if (result?.ok) {
        onClose();
        return;
      }
      if (result?.error.code === "STALE") setStale(true);
      else setConfirming(false);
      // Lấy bản người khác vừa sửa hoặc xóa. Mất mạng thì không: refresh lỗi là Next tải lại cả trang, mất chữ đang gõ.
      if (result) router.refresh();
      const fields = (result?.error.details?.fieldErrors ?? {}) as Record<string, string[]>;
      const shown = { title: fields.title?.[0], note: fields.note?.[0], url: fields.url?.[0] };
      setErrors({
        ...shown,
        form: Object.values(shown).some(Boolean) ? undefined : (result?.error.message ?? OFFLINE),
      });
    });
  };

  const inputClass = (error?: string) =>
    `w-full rounded-input border-[1.5px] bg-surface px-4 ${error ? "border-danger" : "border-border-strong"}`;
  const field = (name: string) => ({
    id: `${uid}${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${uid}${name}-error` : undefined,
  });
  const errorText = (name: string) =>
    errors[name] ? (
      <p id={`${uid}${name}-error`} role="alert" className="text-caption font-bold text-danger">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (gone) return;
        setConfirming(false);
        submit(() =>
          savePlanItem({
            slug,
            itemId,
            expectedVersion: version,
            dayNo,
            time: time || null,
            title,
            note,
            url,
            assigneeId: members.some((m) => m.id === assigneeId) ? assigneeId : null, // tên vừa bị xóa khỏi kèo
          }),
        );
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}title`} className="font-extrabold">
          Làm gì, ở đâu
        </label>
        <input
          {...field("title")}
          value={title}
          maxLength={MAX_PLAN_TITLE}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={dayNo === 0 ? "VD: Mang loa, thuê xe máy" : "VD: Ăn bánh căn Nhà Chung"}
          className={`${inputClass(errors.title)} h-[52px]`}
        />
        {errorText("title")}
        {itemId || note || url || assigneeId ? null : ( // form kia không có các ô này, sang đó là mất chữ
          <button
            type="button"
            disabled={pending}
            onClick={() => onBulk(dayNo, `${dayNo === 0 ? "" : time} ${title}`.trim())}
            className="min-h-11 self-start text-left font-bold text-primary-text underline"
          >
            Có nhiều việc? Ghi một lúc
          </button>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-extrabold">Ngày nào</legend>
        <div className="flex flex-wrap gap-2">
          {days.map((d) => (
            <Chip
              key={d.dayNo}
              type="radio"
              name={`${uid}day`}
              on={dayNo === d.dayNo}
              onChange={() => setDayNo(d.dayNo)}
            >
              {d.dayNo === 0 ? "Chuẩn bị" : `Ngày ${d.dayNo}`}
            </Chip>
          ))}
        </div>
      </fieldset>
      {dayNo === 0 ? null : (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}time`} className="font-extrabold">
            Mấy giờ <span className="font-normal text-text-muted">(không bắt buộc)</span>
          </label>
          <input
            id={`${uid}time`}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`${inputClass()} h-[52px]`}
          />
        </div>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-extrabold">Ai lo</legend>
        <div className="flex flex-wrap gap-2">
          {[{ id: null, name: "Chưa phân" }, ...members].map((m) => (
            <Chip
              key={m.id ?? ""}
              type="radio"
              name={`${uid}who`}
              on={assigneeId === m.id}
              onChange={() => setAssigneeId(m.id)}
            >
              {m.name}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}url`} className="font-extrabold">
          Link bản đồ <span className="font-normal text-text-muted">(không bắt buộc)</span>
        </label>
        <input
          {...field("url")}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://maps.app.goo.gl/…"
          className={`${inputClass(errors.url)} h-[52px]`}
        />
        {errorText("url")}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}note`} className="font-extrabold">
          Ghi chú <span className="font-normal text-text-muted">(không bắt buộc)</span>
        </label>
        <textarea
          {...field("note")}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${inputClass(errors.note)} py-3`}
        />
        {errorText("note")}
      </div>
      {gone || errors.form ? (
        <p role="alert" className="text-caption font-bold text-danger">
          {gone ? "Mục này vừa bị người khác xóa." : errors.form}
        </p>
      ) : null}
      {gone ? null : (
        <button
          type="submit"
          disabled={pending}
          className="flex h-14 shrink-0 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary disabled:opacity-70"
        >
          {pending ? "Đang lưu…" : "Lưu"}
        </button>
      )}
      {itemId && !gone ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            confirming
              ? submit(() => deletePlanItem({ slug, itemId, expectedVersion: version }))
              : setConfirming(true)
          }
          className="flex h-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold text-danger"
        >
          {confirming ? "Bấm lần nữa để xóa" : "Xóa mục này"}
        </button>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={onClose}
        className="flex h-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong font-bold"
      >
        {gone ? "Đóng" : "Thôi"}
      </button>
    </form>
  );
}
