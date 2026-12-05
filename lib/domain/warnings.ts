// Cảnh báo tài khoản vừa đổi (PRD R12.2) và nhãn "mới" (PRD R1). Mốc 48 giờ: đúng 48 giờ là hết.

const WINDOW_MS = 48 * 60 * 60 * 1000;

const within48h = (iso: string, now: Date) => {
  const at = Date.parse(iso);
  return !Number.isNaN(at) && now.getTime() - at < WINDOW_MS;
};

export type RecentWarning = { reason: "changed" | "new_device"; at: string } | null;

export function recentWarning(
  account: { changedAt: string | null; savedFromClaimedDevice: boolean; updatedAt: string },
  now: Date,
): RecentWarning {
  if (account.changedAt && within48h(account.changedAt, now)) {
    return { reason: "changed", at: account.changedAt };
  }
  if (account.savedFromClaimedDevice && within48h(account.updatedAt, now)) {
    return { reason: "new_device", at: account.updatedAt };
  }
  return null;
}

export function isNewMember(member: { joinedAt: string; isCreator: boolean }, now: Date): boolean {
  return !member.isCreator && within48h(member.joinedAt, now);
}
