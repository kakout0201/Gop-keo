import Link from "next/link";

// Đầu màn đẩy lên (S7): nút quay lại, tiêu đề, tên kèo.
export function PushHeader({
  backHref,
  title,
  subtitle,
}: {
  backHref: string;
  title: string;
  subtitle: string;
}) {
  return (
    <header className="flex items-center gap-2">
      <Link
        href={backHref}
        aria-label="Quay lại"
        className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      <div>
        <h1 className="text-title font-extrabold">{title}</h1>
        <p className="text-caption text-text-muted">{subtitle}</p>
      </div>
    </header>
  );
}
