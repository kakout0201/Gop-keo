import { notFound } from "next/navigation";
import { ExpenseForm } from "@/components/ExpenseForm";
import { NotClosedYet } from "@/components/NotClosedYet";
import { PickNameFirst } from "@/components/PickNameFirst";
import { PushHeader } from "@/components/PushHeader";
import { getTripView } from "@/lib/view/get-trip-view";

// S7 Thêm khoản chi (US-09, P09). Mặc định: người trả = tôi, chia cho cả nhóm (AC-09.5).
export default async function AddExpensePage({ params }: PageProps<"/k/[slug]/chi-tieu/them">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  if (!view.trip.canAddExpense)
    return <NotClosedYet view={view} title="Thêm khoản chi" then="ghi chi tiêu" />;
  const viewerId = view.viewer.memberId;
  return (
    <main className="flex flex-1 flex-col gap-4 px-4 py-4">
      <PushHeader
        backHref={`/k/${slug}/chi-tieu`}
        title="Thêm khoản chi"
        subtitle={view.trip.title}
      />
      {viewerId ? (
        // key: Next giữ trang đã mở (ẩn) cùng state; số liệu tiền đổi (vừa lưu khoản này) thì form mới trống.
        <ExpenseForm
          key={view.moneyVersion}
          slug={slug}
          members={view.members}
          viewerId={viewerId}
          initial={null}
        />
      ) : (
        <PickNameFirst
          slug={slug}
          members={view.members}
          suggestedName={view.viewer.suggestedName}
        />
      )}
    </main>
  );
}
