import { TripSkeleton } from "@/components/Skeleton";

// Next 16 + cacheComponents: mỗi đoạn có trang cần Suspense ngay tại đoạn đó, nếu không chuyển trang sẽ đứng màn cũ
// chờ server (Suspense ở layout không phủ khi chuyển trong kèo). Các trang con dùng lại file này.
export default function Loading() {
  return <TripSkeleton />;
}
