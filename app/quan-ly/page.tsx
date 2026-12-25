import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TripSkeleton } from "@/components/Skeleton";
import { openAdmin } from "@/lib/actions/admin";
import { adminOverview, type AdminOverview } from "@/lib/admin";
import { adminKey } from "@/lib/env";

export const metadata: Metadata = {
  title: "Góp Kèo",
  robots: { index: false, follow: false },
};

const STAGES: Record<AdminOverview["trips"][number]["stage"], string> = {
  voting: "Đang chọn ngày",
  closed: "Đã chốt",
  expense: "Đã ghi chi tiêu",
  payment: "Đã trả tiền",
};

// Trang quản lý của chủ dự án (US-38): chỉ xem, không số tiền, không số tài khoản, không link kèo.
export default function AdminPage() {
  return (
    <main className="flex flex-col gap-5 px-4 py-5">
      <Suspense fallback={<TripSkeleton label="Đang tải" />}>
        <Admin />
      </Suspense>
    </main>
  );
}

async function Admin() {
  const data = await adminOverview();
  if (!adminKey()) notFound();
  if (!data)
    return (
      <form action={openAdmin} className="flex flex-col gap-3">
        <label htmlFor="admin-key" className="font-bold">
          Mã quản trị
        </label>
        <input
          id="admin-key"
          name="key"
          type="password"
          autoComplete="current-password"
          required
          className="h-12 w-full rounded-input border-[1.5px] border-border-strong bg-surface px-4 text-body outline-none focus:border-primary"
        />
        <button
          type="submit"
          className="flex h-14 items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Mở
        </button>
      </form>
    );

  const { totals, weeks, trips } = data;
  const rows = [
    ["Kèo đã tạo", totals.trips],
    ["Đã chốt", totals.closed],
    ["Có khoản chi", totals.withExpense],
    ["Đã có người trả tiền", totals.withPayment],
    ["Máy tạo từ 2 kèo trở lên", totals.returningCreators],
  ] as const;
  return (
    <>
      <h1 className="text-title font-extrabold">Quản lý Góp Kèo</h1>
      <Numbers title="Tổng quan" rows={rows} />
      <p className="text-caption text-text-muted">
        Không tính {totals.testTrips} kèo có tên bắt đầu bằng “Test”. Một người mở bằng Zalo rồi mở
        bằng Safari hay Chrome là hai máy.
      </p>
      <Numbers
        title="Kèo mới theo tuần"
        rows={weeks.map((w, i) => [i === 0 ? "Tuần này" : `Tuần từ ${w.start}`, w.trips] as const)}
      />
      <section aria-labelledby="trips-title" className="flex flex-col gap-2">
        <h2 id="trips-title" className="text-heading font-extrabold">
          {trips.length === 100 ? "100 kèo mới nhất" : "Các kèo"}
        </h2>
        <p className="text-caption text-text-muted">Chạm vào một kèo để xem từng người.</p>
        <ul className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface">
          {trips.map((t, i) => (
            <li key={i}>
              <details>
                <summary className="flex min-h-14 cursor-pointer flex-col justify-center px-4 py-2">
                  <span className="font-extrabold">{t.title}</span>
                  <span className="text-caption text-text-muted">
                    {t.createdOn} · {STAGES[t.stage]} ·{" "}
                    <span className="whitespace-nowrap">{t.members.length} người</span> ·{" "}
                    <span className="whitespace-nowrap">
                      {t.members.reduce((n, m) => n + m.devices, 0)} máy
                    </span>
                    {t.isTest ? " · kèo thử" : ""}
                  </span>
                </summary>
                <ul className="flex flex-col gap-1 px-4 pb-3">
                  {t.members.map((m) => (
                    <li key={m.name}>
                      {m.name} · {m.devices ? `${m.devices} máy` : "chưa mở bằng tên này"}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Numbers({ title, rows }: { title: string; rows: readonly (readonly [string, number])[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-heading font-extrabold">{title}</h2>
      <dl className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface px-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2">
            <dt>{label}</dt>
            <dd className="font-extrabold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
