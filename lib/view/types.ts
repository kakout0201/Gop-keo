import type { Category } from "@/lib/domain/categories";
import type { ExpenseChangesBanner } from "@/lib/domain/changes";
import type { PlanDay } from "@/lib/domain/plan";
import type { MyBreakdown, Progress, TransferLine } from "@/lib/domain/types";
import type { RecentWarning } from "@/lib/domain/warnings";

// Dữ liệu trang kèo đưa xuống client (04-contracts §2). KHÔNG BAO GIỜ chứa token, device id, IP,
// hay số TK của người không nằm trong me.toPay (trừ của chính mình).

export type PayoutAccountView = {
  memberId: string;
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  recentWarning: RecentWarning;
};

export type TripView = {
  trip: {
    slug: string;
    title: string;
    status: "voting" | "closed";
    createdAt: string;
    closed?: { dateOptionId: string; placeOptionId: string | null; closedAt: string };
    pinnedNote: string | null;
    pinnedNoteBy: string | null; // tên người ghim ghi chú gần nhất
    photoAlbumUrl: string | null;
    canAddExpense: boolean; // đã chốt, hoặc đã có khoản chi (R2)
    tabsOpen: boolean; // chưa chốt và chưa có gì thì chỉ có màn chọn ngày, không có thanh tab
    countdown: string | null; // "Còn 5 ngày", "Ngày 2/3"; null = chưa chốt hoặc đã đi xong
  };
  // suggestedName (slice 08): máy chưa chọn tên ở kèo này → tên máy đã dùng ở kèo khác, để điền sẵn ô "Tên của bạn".
  // isOriginDevice: tên đang dùng là tên đầu tiên máy này tạo trong kèo → "đổi" rồi chọn lại không bị khóa 24 giờ (R12).
  viewer: {
    memberId: string | null;
    isCreator: boolean;
    isOriginDevice: boolean;
    suggestedName?: string;
  };
  moneyVersion: number;
  creatorMemberId: string;
  members: {
    id: string;
    name: string;
    joinOrder: number;
    initials: string;
    colorIndex: number; // 0..6, lặp lại từ người thứ 8 (Q10)
    hasVoted: boolean;
    hasPayoutAccount: boolean;
    isNew: boolean;
  }[];
  removedMembers: { id: string; name: string }[]; // tên đã xóa khỏi kèo (US-37), để lịch sử khoản chi vẫn ghi đúng tên
  dateOptions: {
    id: string;
    destination: string | null; // null = kèo chỉ chọn ngày
    start: string;
    end: string;
    label: string;
    voterIds: string[];
    leading: boolean;
  }[];
  placeOptions: {
    id: string;
    destination: string | null; // kèo nhiều nơi: thuộc nơi đi nào; null ở kèo nhiều nơi = kèo cũ, chưa rõ
    name: string;
    pricePerNightVnd: number | null;
    url: string | null;
    voterIds: string[];
    leading: boolean;
  }[];
  voteSummary: { votedCount: number; memberCount: number; notVotedIds: string[] };
  expenses: {
    id: string;
    title: string;
    amountVnd: number;
    payerId: string;
    category: Category | null;
    version: number;
    shares: { memberId: string; amountVnd: number; fixed?: boolean }[];
    excludedIds: string[];
    edited: boolean;
    canEdit: boolean;
    createdAt: string;
  }[];
  totals: { expenseCount: number; expenseSumVnd: number };
  balances: { memberId: string; balanceVnd: number }[];
  transfers: TransferLine[];
  progress: Progress;
  me: null | {
    toPay: TransferLine[];
    toReceive: TransferLine[];
    receivingTotalVnd: number;
    receivedVnd: number;
    payoutAccount: PayoutAccountView | null;
    breakdown: MyBreakdown | null;
    canEditPayoutAccount: { ok: true } | { ok: false; allowedAt: string };
    unseenChanges: ExpenseChangesBanner | null;
    dots: { keo: boolean; chiTieu: boolean; traTien: boolean };
  };
  plan: PlanDay[]; // R18: "Chuẩn bị" rồi từng ngày
  planUrl: string | null; // link lịch trình tham khảo cả nhóm ghim
  accounts: Record<string, PayoutAccountView>;
  activity: { id: number; kind: string; actorId: string | null; text: string; createdAt: string }[];
};
