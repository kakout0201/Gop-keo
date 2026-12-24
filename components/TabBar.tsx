"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Dots = { keo: boolean; chiTieu: boolean; traTien: boolean; lichTrinh?: never };

// Màn đẩy lên (S1, S2, S5, S7, S9, tin nhắc) không có thanh tab.
const PUSH_SCREEN = /\/(chia-se|chot|sua|them|tai-khoan|nhac)$|\/chi-tieu\/[0-9a-f-]{36}$/;

const ICONS = {
  keo: <path d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" />,
  lichTrinh: <path d="M5 4v16M5 6h14l-3 4 3 4H5" />,
  chiTieu: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  traTien: <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3M21 14v7h-7" />,
};

// Thanh tab cố định dưới cùng (tokens: cao 68). Chấm đỏ chỉ hiện ở tab KHÁC tab đang mở (E3).
export function TabBar({ slug, dots }: { slug: string; dots: Dots }) {
  const pathname = usePathname();
  if (PUSH_SCREEN.test(pathname)) return null;
  const base = `/k/${slug}`;
  const tabs = [
    { key: "keo" as const, href: base, label: "Kèo", active: pathname === base },
    {
      key: "lichTrinh" as const,
      href: `${base}/lich-trinh`,
      label: "Lịch trình",
      active: pathname === `${base}/lich-trinh`,
    },
    {
      key: "chiTieu" as const,
      href: `${base}/chi-tieu`,
      label: "Chi tiêu",
      active: pathname.startsWith(`${base}/chi-tieu`),
    },
    {
      key: "traTien" as const,
      href: `${base}/tra-tien`,
      label: "Trả tiền",
      active: pathname.startsWith(`${base}/tra-tien`),
    },
  ];
  return (
    <nav
      aria-label="Trang kèo"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto grid h-[68px] w-full max-w-[430px] grid-cols-4 border-t border-border bg-surface"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-caption ${
            tab.active ? "font-extrabold text-primary-text" : "font-bold text-text-muted"
          }`}
        >
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ICONS[tab.key]}
          </svg>
          <span>{tab.label}</span>
          {dots[tab.key] && !tab.active ? (
            <span
              aria-label="có việc cần làm"
              className="absolute top-2.5 right-[calc(50%-18px)] size-2.5 rounded-full bg-notify-dot"
            />
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
