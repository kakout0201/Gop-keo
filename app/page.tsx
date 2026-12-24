import Link from "next/link";
import { Suspense } from "react";
import { myTrips } from "@/lib/db/my-trips";

const STEPS = [
  {
    title: "Cùng chọn",
    text: "Đi đâu, ngày nào",
    icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  },
  {
    title: "Ghi ai trả tiền gì",
    text: "Tiền phòng, tiền ăn, tiền xe",
    icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  },
  {
    title: "Quét mã trả nhau",
    text: "App tính sẵn ai trả ai bao nhiêu",
    icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z",
  },
];

// Trang chủ: 3 bước dùng app, nút "Tạo chuyến đi", và những kèo máy này đang tham gia (đọc cookie nên nằm trong Suspense).
export default function Home() {
  return (
    <main className="flex flex-1 flex-col gap-6 px-4 pt-[8vh] pb-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-display font-extrabold">Góp Kèo</h1>
        <p className="text-body">Rủ nhóm đi chơi, xong chia tiền không cần tính tay.</p>
      </div>
      <ol className="flex flex-col gap-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              >
                <path d={s.icon} />
              </svg>
            </span>
            <span className="flex flex-col">
              <b>
                {i + 1}. {s.title}
              </b>
              <span className="text-text-muted">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <Link
          href="/tao"
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Tạo chuyến đi
        </Link>
        <p className="text-center text-caption text-text-muted">Miễn phí, không cần đăng ký.</p>
      </div>
      <Suspense>
        <MyTrips />
      </Suspense>
    </main>
  );
}

// US-32: mất link trong Zalo vẫn quay lại được kèo.
async function MyTrips() {
  const trips = await myTrips();
  if (trips.length === 0) return null;
  return (
    <section aria-labelledby="my-trips" className="flex flex-col gap-2">
      <h2 id="my-trips" className="text-heading font-extrabold">
        Kèo của bạn
      </h2>
      <ul className="flex flex-col gap-2">
        {trips.map((t) => (
          <li key={t.slug}>
            <Link
              href={`/k/${t.slug}`}
              className="flex min-h-14 flex-col justify-center rounded-card border border-border bg-surface px-4 py-2"
            >
              <span className="font-extrabold">{t.title}</span>
              <span className="text-caption text-text-muted">{t.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
