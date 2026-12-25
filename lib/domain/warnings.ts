// Cảnh báo tài khoản vừa đổi (PRD R12.2) và nhãn "mới" (PRD R1). Mốc 48 giờ: đúng 48 giờ là hết.

const WINDOW_MS = 48 * 60 * 60 * 1000;

const within48h = (iso: string, now: Date) => {
  const at = Date.parse(iso);
  return !Number.isNaN(at) && now.getTime() - at < WINDOW_MS;
};

export type RecentWarning = { reason: "changed" | "new_device" | "name_reused"; at: string } | null;

export function recentWarning(
  account: {
    changedAt: string | null;
    savedFromClaimedDevice: boolean;
    updatedAt: string;
    nameReusedAt?: string | null; // tên này từng bị xóa rồi lập lại (US-37): lúc xóa, hoặc lúc đổi sang tên này
  },
  now: Date,
): RecentWarning {
  if (account.changedAt && within48h(account.changedAt, now)) {
    return { reason: "changed", at: account.changedAt };
  }
  if (account.savedFromClaimedDevice && within48h(account.updatedAt, now)) {
    return { reason: "new_device", at: account.updatedAt };
  }
  for (const at of [account.updatedAt, account.nameReusedAt]) {
    if (account.nameReusedAt && at && within48h(at, now)) return { reason: "name_reused", at };
  }
  return null;
}

export function isNewMember(member: { joinedAt: string; isCreator: boolean }, now: Date): boolean {
  return !member.isCreator && within48h(member.joinedAt, now);
}
