import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountFormLoader } from "@/components/AccountFormLoader";
import { PickNameFirst } from "@/components/PickNameFirst";
import { formatVnd } from "@/lib/domain/money";
import { formatTime, transferNote } from "@/lib/domain/text";
import { getTripView } from "@/lib/view/get-trip-view";

// S9 Tài khoản nhận tiền (US-12, US-23, P17). Máy gắn vào tên có sẵn < 24 giờ: không lưu/xóa được (R12a).
export default async function AccountPage({ params }: PageProps<"/k/[slug]/tra-tien/tai-khoan">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  const me = view.me;

  const receivingLeft = me ? me.receivingTotalVnd - me.receivedVnd : 0;
  const firstLine = me?.toReceive.find((l) => l.remainingVnd > 0);
  const edit = me?.canEditPayoutAccount;
  return (
    <main className="flex flex-col gap-4 px-4 py-5">
      <header className="flex items-start gap-2">
        <Link
          href={`/k/${slug}/tra-tien`}
          aria-label="Quay lại Trả tiền"
          className="-ml-2 flex size-11 shrink-0 items-center justify-center"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <div className="flex flex-col">
          <h1 className="text-title font-extrabold">Tài khoản nhận tiền</h1>
          <p className="text-caption text-text-muted">{view.trip.title}</p>
        </div>
      </header>
      {me ? (
        <AccountFormLoader
          key={view.viewer.memberId} // đổi sang tên khác trên cùng máy: không giữ tài khoản của người trước
          slug={slug}
          intro={
            receivingLeft > 0
              ? `Bạn được nhận ${formatVnd(receivingLeft)}. Nhập tài khoản để mọi người quét mã QR chuyển cho bạn.`
              : null
          }
          current={
            me.payoutAccount
              ? {
                  bankBin: me.payoutAccount.bankBin,
                  accountNumber: me.payoutAccount.accountNumber,
                  accountName: me.payoutAccount.accountName,
                }
              : null
          }
          blockedMessage={
            edit && !edit.ok
              ? `Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền. Bạn dùng máy cũ, hoặc quay lại sau ${formatTime(edit.allowedAt)}.`
              : null
          }
          previewAmountVnd={firstLine?.remainingVnd ?? 100_000}
          previewNote={transferNote(view.trip.title, "")}
        />
      ) : (
        <PickNameFirst
          slug={slug}
          members={view.members}
          suggestedName={view.viewer.suggestedName}
          purpose="debt"
          text="Chọn tên của bạn trước để nhập tài khoản nhận tiền. Không cần mật khẩu."
        />
      )}
    </main>
  );
}
