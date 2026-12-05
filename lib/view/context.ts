import type { MemberDeviceRow } from "@/lib/db/load-trip";

// Người đang xem trang kèo. viewerLink = dòng member_devices của thiết bị này trong kèo (null = chưa chọn tên).
export type ViewContext = {
  viewerMemberId: string | null;
  viewerLink: MemberDeviceRow | null;
  now: Date;
};
