// Banner lỗi (danger / danger-soft). Có nút thử lại khi truyền onRetry.
export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-card bg-danger-soft px-4 py-3 text-danger"
    >
      <span className="flex-1">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 shrink-0 font-extrabold underline"
        >
          Thử lại
        </button>
      ) : null}
    </div>
  );
}
