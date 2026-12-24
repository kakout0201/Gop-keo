import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PushHeader } from "@/components/PushHeader";
import { ReminderComposer } from "@/components/ReminderComposer";
import { requestOrigin } from "@/lib/origin";
import { getTripView } from "@/lib/view/get-trip-view";

export const metadata: Metadata = { title: "Nhắc trả tiền · Góp Kèo" };

// P20/P21/P16 Xem trước tin nhắc (US-16, PRD R11). Link trong tin mở thẳng tab Trả tiền (AC-16.7).
// Chưa nhập TK → mời nhập trước (AC-16.6). ?ai=<memberId>: chỉ chọn sẵn người đó (nút "Xem tin nhắc" ở S11).
export default async function RemindPage({
  params,
  searchParams,
}: PageProps<"/k/[slug]/tra-tien/nhac">) {
  const { slug } = await params;
  const view = await getTripView(slug);
  if (!view) notFound();
  const me = view.me;
  if (!me) redirect(`/k/${slug}/tra-tien`);

  const open = me.toReceive.filter((l) => l.remainingVnd > 0);
  const pays = open.filter((l) => l.kind === "pay");
  const lines = pays.length ? pays : open;
  if (lines.length === 0) redirect(`/k/${slug}/tra-tien`);

  if (!me.payoutAccount) {
    return (
      <main className="flex flex-col gap-4 px-4 py-5">
        <PushHeader
          backHref={`/k/${slug}/tra-tien`}
          title="Nhắc mọi người trả tiền"
          subtitle={view.trip.title}
        />
        <p className="rounded-card border-2 border-primary-line bg-surface px-4 py-3">
          Nhập tài khoản trước để mọi người quét mã.
        </p>
        <Link
          href={`/k/${slug}/tra-tien/tai-khoan`}
          className="flex h-14 items-center justify-center rounded-full bg-primary text-body font-extrabold text-on-primary"
        >
          Nhập tài khoản nhận tiền
        </Link>
      </main>
    );
  }

  const ai = (await searchParams).ai;
  const only = typeof ai === "string" && lines.some((l) => l.fromId === ai) ? ai : null;
  const debtors = lines.map((l) => {
    const m = view.members.find((x) => x.id === l.fromId)!;
    return { ...m, amountVnd: l.remainingVnd };
  });
  const senderName = view.members.find((m) => m.id === view.viewer.memberId)!.name;
  return (
    <main className="flex flex-1 flex-col px-4 py-5">
      <ReminderComposer
        slug={slug}
        tripTitle={view.trip.title}
        senderName={senderName}
        link={`${await requestOrigin()}/k/${slug}/tra-tien`}
        kind={lines[0].kind}
        debtors={debtors}
        initialPicked={only ? [only] : debtors.map((d) => d.id)}
      />
    </main>
  );
}
