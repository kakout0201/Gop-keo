"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { AccountForm as Form } from "@/components/AccountForm";

// AccountForm đọc localStorage khi khởi tạo: chỉ dựng ở máy để không lệch HTML với server.
const AccountForm = dynamic(() => import("@/components/AccountForm").then((m) => m.AccountForm), {
  ssr: false,
  loading: () => <p className="text-text-muted">Đang tải…</p>,
});

export function AccountFormLoader(props: ComponentProps<typeof Form>) {
  return <AccountForm {...props} />;
}
