import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

// false tới khi JS của trang chạy: nút bấm sớm hơn sẽ mất cú chạm, nên khóa nút trong lúc đó.
export const useHydrated = () =>
  useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
