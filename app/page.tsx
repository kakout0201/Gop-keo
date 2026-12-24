import Link from "next/link";
import { Suspense } from "react";
import { myTrips } from "@/lib/db/my-trips";

// Trang chủ: giới thiệu 1 câu, nút "Tạo kèo", và những kèo máy này đang tham gia (đọc cookie nên nằm trong Suspense).
export default function Home() {
  return (
    <main className="flex flex-1 flex-col justify-center gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-display font-extrabold">Góp Kèo</h1>
        <p className="text-body">
          Rủ cả nhóm đi chơi: vote ngày và chỗ, lên lịch trình, ghi chi tiêu, trả tiền bằng mã QR.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Link
          href="/tao"
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[18px] font-extrabold text-on-primary"
        >
          Tạo kèo
        </Link>
        <p className="text-center text-caption text-text-muted">
          Không cần đăng ký. Tạo xong gửi link vào Zalo.
        </p>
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
