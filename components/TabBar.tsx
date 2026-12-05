"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Dots = { keo: boolean; chiTieu: boolean; traTien: boolean };

// Thanh tab cố định dưới cùng (tokens: cao 68). Chấm đỏ chỉ hiện ở tab KHÁC tab đang mở (E3).
export function TabBar({ slug, dots }: { slug: string; dots: Dots }) {
  const pathname = usePathname();
  const base = `/k/${slug}`;
  const tabs = [
    { href: base, label: "Kèo", dot: dots.keo, active: pathname === base },
    {
      href: `${base}/chi-tieu`,
      label: "Chi tiêu",
      dot: dots.chiTieu,
      active: pathname.startsWith(`${base}/chi-tieu`),
    },
    {
      href: `${base}/tra-tien`,
      label: "Trả tiền",
      dot: dots.traTien,
      active: pathname.startsWith(`${base}/tra-tien`),
    },
  ];
  return (
    <nav
      aria-label="Trang kèo"
      className="fixed inset-x-0 bottom-0 mx-auto grid h-[68px] w-full max-w-[430px] grid-cols-3 border-t border-border bg-surface"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`relative flex items-center justify-center text-caption ${
            tab.active ? "font-extrabold text-primary-text" : "font-bold text-text-muted"
          }`}
        >
          {tab.label}
          {tab.dot && !tab.active ? (
            <span
              aria-label="có việc cần làm"
              className="absolute top-4 right-[calc(50%-34px)] size-2.5 rounded-full bg-notify-dot"
            />
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
