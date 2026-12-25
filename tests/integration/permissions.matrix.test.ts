import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  claimMember,
  joinAsNewMember,
  releaseClaim,
  removeMember,
  renameMember,
} from "@/lib/actions/members";
import { closeTrip, createTrip, reopenVoting, updateTrip, updateTripPin } from "@/lib/actions/trip";
import {
  addPlanItems,
  deletePlanItem,
  savePlanItem,
  setPlanItemDone,
  setPlanUrl,
} from "@/lib/actions/plan";
import { setVote } from "@/lib/actions/votes";
import { deletePayoutAccount, savePayoutAccount } from "@/lib/actions/accounts";
import { disputePayment, markReceived, markSent, voidPayment } from "@/lib/actions/payments";
import {
  createExpense,
  deleteExpense,
  markChangesSeen,
  updateExpense,
} from "@/lib/actions/expenses";
import { connectLocalDb, createTrip as createTripSql, deleteTrip, type Sql } from "./helpers/db";
import { actAs, matrixExpense, prepareMatrixExpense } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { newDevice } from "./helpers/request";
import { asCreator, cleanupTrip, futureDate, tripByAction, type TestTrip } from "./helpers/trips";

// Ma trận quyền (05-test-plan §3b): mỗi action × vai N (ngoài / chưa chọn tên) / K (không đủ quyền) / Đ (đủ quyền).
// Mỗi dòng: setup dựng trạng thái, rồi act gọi đúng Server Action với "máy" của vai đó. Lỗi → dấu vân DB không đổi.
// Mỗi slice NỐI dòng của action mình vào cuối MATRIX. Slice 06 bật kiểm đủ 26 action.
type Role = "N" | "K" | "Đ";
type Result = { ok: boolean; error?: { code: string } };
type Row = {
  action: string;
  role: Role;
  expect: string; // "ok" hoặc mã lỗi
  act: (trip: TestTrip) => Promise<Result>;
  setup?: (trip: TestTrip) => Promise<void> | void;
};

// Action tạo cookie: máy mới được cấp thiết bị trước khi biết action có thành công không (xem fingerprint).
const COOKIE_ACTIONS = new Set(["createTrip", "claimMember", "joinAsNewMember"]);

let sql: Sql;
const trips: string[] = [];

const MATRIX: Row[] = [
  // createTrip: ai cũng tạo được (không cần là thành viên).
  {
    action: "createTrip",
    role: "N",
    expect: "ok",
    setup: () => newDevice(),
    act: () =>
      createTrip({
        title: "Kèo mới",
        creatorName: "An",
        dateRanges: [{ start: futureDate(20), end: futureDate(21) }],
        places: [],
      }),
  },
  // claimMember: tên chưa có máy → ok; tên đã có máy, chưa xác nhận → NAME_IN_USE_ELSEWHERE; xác nhận → ok.
  {
    action: "claimMember",
    role: "N",
    expect: "ok",
    setup: async (t) => {
      await sql`insert into members (trip_id, display_name, name_key, join_order) values (${t.tripId}, 'Linh', 'linh', 2)`;
      newDevice();
    },
    act: async (t) => {
      const [linh] = await sql<
        { id: string }[]
      >`select id from members where trip_id = ${t.tripId} and name_key = 'linh'`;
      return claimMember({ slug: t.slug, memberId: linh.id });
    },
  },
  {
    action: "claimMember",
    role: "N",
    expect: "NAME_IN_USE_ELSEWHERE",
    setup: () => newDevice(),
    act: (t) => claimMember({ slug: t.slug, memberId: t.creatorId }),
  },
  {
    action: "claimMember",
    role: "Đ",
    expect: "ok",
    setup: () => newDevice(),
    act: (t) => claimMember({ slug: t.slug, memberId: t.creatorId, confirmOtherDevice: true }),
  },
  // joinAsNewMember: ai có link cũng vào được; tên trùng → NAME_TAKEN.
  {
    action: "joinAsNewMember",
    role: "N",
    expect: "ok",
    setup: () => newDevice(),
    act: (t) => joinAsNewMember({ slug: t.slug, displayName: "Mai" }),
  },
  {
    action: "joinAsNewMember",
    role: "N",
    expect: "NAME_TAKEN",
    setup: () => newDevice(),
    act: (t) => joinAsNewMember({ slug: t.slug, displayName: "hùng" }),
  },
  // releaseClaim: chưa chọn tên → NOT_MEMBER; đã chọn → ok.
  {
    action: "releaseClaim",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => releaseClaim({ slug: t.slug }),
  },
  {
    action: "releaseClaim",
    role: "Đ",
    expect: "ok",
    setup: (t) => asCreator(t),
    act: (t) => releaseClaim({ slug: t.slug }),
  },
  // setVote: chưa chọn tên → NOT_MEMBER; kèo đã chốt → TRIP_CLOSED; thành viên khi đang vote → ok.
  {
    action: "setVote",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true }),
  },
  {
    action: "setVote",
    role: "K",
    expect: "TRIP_CLOSED",
    setup: async (t) => {
      await sql`update trips set status = 'closed', closed_date_option_id = ${t.dateOptionIds[0]}, closed_at = now() where id = ${t.tripId}`;
      asCreator(t);
    },
    act: (t) => setVote({ slug: t.slug, kind: "place", optionId: t.placeOptionIds[0], on: true }),
  },
  {
    action: "setVote",
    role: "Đ",
    expect: "ok",
    setup: (t) => asCreator(t),
    act: (t) => setVote({ slug: t.slug, kind: "date", optionId: t.dateOptionIds[0], on: true }),
  },
  // --- slice 04: chi tiêu ---
  // createExpense: chưa chọn tên / thành viên kèo khác → NOT_MEMBER; mọi thành viên → ok.
  {
    action: "createExpense",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) =>
      createExpense({
        slug: t.slug,
        title: "Bia",
        amountVnd: 600_000,
        payerId: t.creatorId,
        splitMemberIds: [t.creatorId],
      }),
  },
  {
    action: "createExpense",
    role: "N",
    expect: "NOT_MEMBER",
    // Cookie của người tạo một kèo khác (tripByAction để request giả ở máy người tạo kèo mới).
    setup: async () => {
      const other = await tripByAction(sql, { creatorName: "Khoa" });
      trips.push(other.tripId);
    },
    act: (t) =>
      createExpense({
        slug: t.slug,
        title: "Bia",
        amountVnd: 600_000,
        payerId: t.creatorId,
        splitMemberIds: [t.creatorId],
      }),
  },
  {
    action: "createExpense",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      const crew = await prepareMatrixExpense(sql, t);
      actAs(crew, "Khoa");
    },
    act: (t) => {
      const { crew } = matrixExpense(t);
      return createExpense({
        slug: t.slug,
        title: "Cà phê",
        amountVnd: 140_000,
        payerId: crew.id["Khoa"],
        splitMemberIds: [crew.id["Hùng"], crew.id["Khoa"]],
      });
    },
  },
  // updateExpense: khoản "Bia" do Linh ghi, Tuấn trả; Hùng là người tạo kèo; Khoa là thành viên khác (R9, Q3).
  ...(["Linh", "Tuấn", "Hùng", "Khoa", null] as const).map((who): Row => ({
    action: "updateExpense",
    role: who === null ? "N" : who === "Khoa" ? "K" : "Đ",
    expect: who === null ? "NOT_MEMBER" : who === "Khoa" ? "FORBIDDEN" : "ok",
    setup: async (t) => {
      const crew = await prepareMatrixExpense(sql, t);
      if (who === null) newDevice();
      else actAs(crew, who);
    },
    act: (t) => {
      const { crew, expenseId } = matrixExpense(t);
      return updateExpense({
        slug: t.slug,
        expenseId,
        expectedVersion: 1,
        title: "Bia",
        amountVnd: 600_000,
        payerId: crew.id["Tuấn"],
        splitMemberIds: [crew.id["Linh"], crew.id["Tuấn"]],
      });
    },
  })),
  // deleteExpense: như updateExpense.
  ...(["Linh", "Tuấn", "Hùng", "Khoa", null] as const).map((who): Row => ({
    action: "deleteExpense",
    role: who === null ? "N" : who === "Khoa" ? "K" : "Đ",
    expect: who === null ? "NOT_MEMBER" : who === "Khoa" ? "FORBIDDEN" : "ok",
    setup: async (t) => {
      const crew = await prepareMatrixExpense(sql, t);
      if (who === null) newDevice();
      else actAs(crew, who);
    },
    act: (t) =>
      deleteExpense({ slug: t.slug, expenseId: matrixExpense(t).expenseId, expectedVersion: 1 }),
  })),
  // markChangesSeen: chưa chọn tên → NOT_MEMBER; thành viên → ok.
  {
    action: "markChangesSeen",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => markChangesSeen({ slug: t.slug, upToEventId: 0 }),
  },
  {
    action: "markChangesSeen",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      const crew = await prepareMatrixExpense(sql, t);
      actAs(crew, "Khoa");
    },
    act: async (t) => {
      const [last] = await sql<{ id: number }[]>`
        select max(id)::int as id from trip_events where trip_id = ${t.tripId}`;
      return markChangesSeen({ slug: t.slug, upToEventId: last.id });
    },
  },
  // Slice 03 — updateTrip, closeTrip, reopenVoting: chỉ người tạo (R9).
  {
    action: "updateTrip",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => updateTrip(editInput(t)),
  },
  {
    action: "updateTrip",
    role: "K",
    expect: "FORBIDDEN",
    setup: (t) => asPlainMember(t),
    act: (t) => updateTrip(editInput(t)),
  },
  {
    action: "updateTrip",
    role: "K",
    expect: "TRIP_CLOSED",
    setup: (t) => closeBySql(t),
    act: (t) => updateTrip(editInput(t)),
  },
  {
    action: "updateTrip",
    role: "Đ",
    expect: "ok",
    setup: (t) => asCreator(t),
    act: (t) => updateTrip(editInput(t)),
  },
  {
    action: "closeTrip",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => closeTrip(closeInput(t)),
  },
  {
    action: "closeTrip",
    role: "K",
    expect: "FORBIDDEN",
    setup: (t) => asPlainMember(t),
    act: (t) => closeTrip(closeInput(t)),
  },
  {
    action: "closeTrip",
    role: "Đ",
    expect: "ok",
    setup: (t) => asCreator(t),
    act: (t) => closeTrip(closeInput(t)),
  },
  {
    action: "reopenVoting",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await closeBySql(t);
      newDevice();
    },
    act: (t) => reopenVoting({ slug: t.slug }),
  },
  {
    action: "reopenVoting",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => {
      await asPlainMember(t);
      await closeBySql(t, false);
    },
    act: (t) => reopenVoting({ slug: t.slug }),
  },
  {
    action: "reopenVoting",
    role: "Đ",
    expect: "ok",
    setup: (t) => closeBySql(t),
    act: (t) => reopenVoting({ slug: t.slug }),
  },
  // Slice 05 — tài khoản nhận tiền (R12a: máy mới < 24 giờ → FORBIDDEN) và trả tiền.
  // Dữ liệu: Bia 600.000 do Tuấn trả, chia Hùng/Linh/Tuấn/Khoa → Khoa nợ Tuấn 150.000.
  {
    action: "savePayoutAccount",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => savePayoutAccount(accountInput(t)),
  },
  {
    action: "savePayoutAccount",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => {
      await prepareMatrixExpense(sql, t);
      await claimOnNewDevice(t, "Tuấn");
    },
    act: (t) => savePayoutAccount(accountInput(t)),
  },
  {
    action: "savePayoutAccount",
    role: "Đ",
    expect: "ok",
    setup: async (t) => actAs(await prepareMatrixExpense(sql, t), "Tuấn"),
    act: (t) => savePayoutAccount(accountInput(t)),
  },
  {
    action: "deletePayoutAccount",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => deletePayoutAccount({ slug: t.slug }),
  },
  {
    action: "deletePayoutAccount",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => {
      const crew = await prepareMatrixExpense(sql, t);
      actAs(crew, "Tuấn");
      await savePayoutAccount(accountInput(t));
      await claimOnNewDevice(t, "Tuấn");
    },
    act: (t) => deletePayoutAccount({ slug: t.slug }),
  },
  {
    action: "deletePayoutAccount",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      actAs(await prepareMatrixExpense(sql, t), "Tuấn");
      await savePayoutAccount(accountInput(t));
    },
    act: (t) => deletePayoutAccount({ slug: t.slug }),
  },
  {
    action: "markSent",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await prepareMatrixExpense(sql, t);
      newDevice();
    },
    act: (t) => markSent(sentInput(t)),
  },
  // Tuấn là người nhận, không phải người chuyển trên dòng Khoa → Tuấn: không có dòng của Tuấn.
  {
    action: "markSent",
    role: "K",
    expect: "NOTHING_TO_PAY",
    setup: async (t) => actAs(await prepareMatrixExpense(sql, t), "Tuấn"),
    act: (t) => {
      const { crew } = matrixExpense(t);
      return markSent({ ...sentInput(t), toMemberId: crew.id["Khoa"] });
    },
  },
  {
    action: "markSent",
    role: "Đ",
    expect: "ok",
    setup: async (t) => actAs(await prepareMatrixExpense(sql, t), "Khoa"),
    act: (t) => markSent(sentInput(t)),
  },
  {
    action: "voidPayment",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await paymentByKhoa(t);
      newDevice();
    },
    act: (t) => voidPayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  {
    action: "voidPayment",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => actAs(await paymentByKhoa(t), "Tuấn"),
    act: (t) => voidPayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  {
    action: "voidPayment",
    role: "Đ",
    expect: "ok",
    setup: async (t) => actAs(await paymentByKhoa(t), "Khoa"),
    act: (t) => voidPayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  // Slice 06 — markReceived (người nhận trên dòng), disputePayment (người nhận của lần 'sent').
  {
    action: "markReceived",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await prepareMatrixExpense(sql, t);
      newDevice();
    },
    act: (t) => markReceived(receivedInput(t)),
  },
  // Hùng không phải người nhận trên dòng Khoa → Tuấn: không có dòng của Hùng.
  {
    action: "markReceived",
    role: "K",
    expect: "NOTHING_TO_PAY",
    setup: async (t) => actAs(await prepareMatrixExpense(sql, t), "Hùng"),
    act: (t) => markReceived(receivedInput(t)),
  },
  {
    action: "markReceived",
    role: "Đ",
    expect: "ok",
    setup: async (t) => actAs(await prepareMatrixExpense(sql, t), "Tuấn"),
    act: (t) => markReceived(receivedInput(t)),
  },
  {
    action: "disputePayment",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await paymentByKhoa(t);
      newDevice();
    },
    act: (t) => disputePayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  {
    action: "disputePayment",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => actAs(await paymentByKhoa(t), "Hùng"),
    act: (t) => disputePayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  {
    action: "disputePayment",
    role: "Đ",
    expect: "ok",
    setup: async (t) => actAs(await paymentByKhoa(t), "Tuấn"),
    act: (t) => disputePayment({ slug: t.slug, paymentId: matrixPayments.get(t.tripId)! }),
  },
  // v1.2 — updateTripPin: chưa chọn tên / thành viên kèo khác → NOT_MEMBER; mọi thành viên → ok.
  {
    action: "updateTripPin",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => updateTripPin({ slug: t.slug, pinnedNote: "6h tập trung" }),
  },
  {
    action: "updateTripPin",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async () => {
      const other = await tripByAction(sql, { creatorName: "Khoa" });
      trips.push(other.tripId);
    },
    act: (t) => updateTripPin({ slug: t.slug, pinnedNote: "6h tập trung" }),
  },
  {
    action: "updateTripPin",
    role: "Đ",
    expect: "ok",
    setup: (t) => asPlainMember(t),
    act: (t) => updateTripPin({ slug: t.slug, pinnedNote: "6h tập trung" }),
  },
  // v1.3 — lịch trình và sửa tên: chưa chọn tên → NOT_MEMBER; mọi thành viên → ok.
  {
    action: "savePlanItem",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => savePlanItem(planInput(t)),
  },
  {
    action: "savePlanItem",
    role: "Đ",
    expect: "ok",
    setup: (t) => asPlainMember(t),
    act: (t) => savePlanItem(planInput(t)),
  },
  {
    action: "addPlanItems",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => addPlanItems({ slug: t.slug, dayNo: 1, items: [{ time: null, title: "Ăn sáng" }] }),
  },
  {
    action: "addPlanItems",
    role: "Đ",
    expect: "ok",
    setup: (t) => asPlainMember(t),
    act: (t) => addPlanItems({ slug: t.slug, dayNo: 1, items: [{ time: null, title: "Ăn sáng" }] }),
  },
  {
    action: "setPlanUrl",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => setPlanUrl({ slug: t.slug, url: "https://example.com/lich-trinh" }),
  },
  {
    action: "setPlanUrl",
    role: "Đ",
    expect: "ok",
    setup: (t) => asPlainMember(t),
    act: (t) => setPlanUrl({ slug: t.slug, url: "https://example.com/lich-trinh" }),
  },
  {
    action: "setPlanItemDone",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await planItemBySql(t);
      newDevice();
    },
    act: (t) =>
      setPlanItemDone({ slug: t.slug, itemId: matrixPlanItems.get(t.tripId)!, done: true }),
  },
  {
    action: "setPlanItemDone",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      await planItemBySql(t);
      await asPlainMember(t);
    },
    act: (t) =>
      setPlanItemDone({ slug: t.slug, itemId: matrixPlanItems.get(t.tripId)!, done: true }),
  },
  {
    action: "deletePlanItem",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await planItemBySql(t);
      newDevice();
    },
    act: (t) =>
      deletePlanItem({ slug: t.slug, itemId: matrixPlanItems.get(t.tripId)!, expectedVersion: 1 }),
  },
  {
    action: "deletePlanItem",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      await planItemBySql(t);
      await asPlainMember(t);
    },
    act: (t) =>
      deletePlanItem({ slug: t.slug, itemId: matrixPlanItems.get(t.tripId)!, expectedVersion: 1 }),
  },
  {
    action: "renameMember",
    role: "N",
    expect: "NOT_MEMBER",
    setup: () => newDevice(),
    act: (t) => renameMember({ slug: t.slug, displayName: "Lan" }),
  },
  {
    action: "renameMember",
    role: "K",
    expect: "FORBIDDEN", // máy lạ nhận tên người khác (R12)
    setup: async (t) => {
      newDevice();
      await claimMember({ slug: t.slug, memberId: t.creatorId, confirmOtherDevice: true });
    },
    act: (t) => renameMember({ slug: t.slug, displayName: "Lan" }),
  },
  {
    action: "renameMember",
    role: "Đ",
    expect: "ok",
    setup: (t) => asPlainMember(t),
    act: (t) => renameMember({ slug: t.slug, displayName: "Lan" }),
  },
  // v1.5.1: xóa tên (US-37). "Nam" vào kèo từ máy riêng, rồi đổi sang máy của vai cần thử.
  {
    action: "removeMember",
    role: "N",
    expect: "NOT_MEMBER",
    setup: async (t) => {
      await joinNam(t);
      newDevice();
    },
    act: (t) => removeMember({ slug: t.slug, memberId: matrixNam.get(t.tripId) }),
  },
  {
    action: "removeMember",
    role: "K",
    expect: "FORBIDDEN",
    setup: async (t) => {
      await joinNam(t);
      await asPlainMember(t);
    },
    act: (t) => removeMember({ slug: t.slug, memberId: matrixNam.get(t.tripId) }),
  },
  {
    action: "removeMember",
    role: "Đ",
    expect: "ok",
    setup: async (t) => {
      await joinNam(t);
      asCreator(t);
    },
    act: (t) => removeMember({ slug: t.slug, memberId: matrixNam.get(t.tripId) }),
  },
  {
    action: "removeMember",
    role: "Đ",
    expect: "ok", // chính máy đã tạo ra tên
    setup: (t) => joinNam(t),
    act: (t) => removeMember({ slug: t.slug, memberId: matrixNam.get(t.tripId) }),
  },
];

const matrixNam = new Map<string, string>();
async function joinNam(t: TestTrip) {
  newDevice();
  const r = await joinAsNewMember({ slug: t.slug, displayName: "Nam" });
  if (!r.ok) throw new Error(r.error.code);
  matrixNam.set(t.tripId, r.data.memberId);
}

// v1.3: một mục lịch trình có sẵn (chèn thẳng) và input mẫu.
const matrixPlanItems = new Map<string, string>();
async function planItemBySql(t: TestTrip) {
  const [row] = await sql<{ id: string }[]>`
    insert into plan_items (trip_id, day_no, title) values (${t.tripId}, 1, 'Ăn sáng') returning id`;
  matrixPlanItems.set(t.tripId, row.id);
}
const planInput = (t: TestTrip) => ({
  slug: t.slug,
  itemId: null,
  expectedVersion: null,
  dayNo: 1,
  time: null,
  title: "Ăn sáng",
  note: "",
  url: "",
  assigneeId: null,
});

// Slice 06: input mẫu cho markReceived (Tuấn nhận 150.000 từ Khoa).
const receivedInput = (t: TestTrip) => ({
  slug: t.slug,
  fromMemberId: matrixExpense(t).crew.id["Khoa"],
  kind: "pay" as const,
  expectedAmountVnd: 150_000,
});

// 04-contracts §3: đủ 26 action, mỗi action có dòng ở ma trận.
const ALL_ACTIONS = [
  "createTrip",
  "updateTrip",
  "closeTrip",
  "reopenVoting",
  "updateTripPin",
  "savePlanItem",
  "addPlanItems",
  "setPlanUrl",
  "setPlanItemDone",
  "deletePlanItem",
  "renameMember",
  "removeMember",
  "claimMember",
  "joinAsNewMember",
  "releaseClaim",
  "setVote",
  "createExpense",
  "updateExpense",
  "deleteExpense",
  "markChangesSeen",
  "savePayoutAccount",
  "deletePayoutAccount",
  "markSent",
  "markReceived",
  "voidPayment",
  "disputePayment",
];

// Slice 05: input mẫu và máy mới gắn vào tên có sẵn (claimed, < 24 giờ).
const accountInput = (t: TestTrip) => ({
  slug: t.slug,
  bankBin: "970422",
  accountNumber: "000011112222",
  accountName: "Tuan",
});
const sentInput = (t: TestTrip) => ({
  slug: t.slug,
  toMemberId: matrixExpense(t).crew.id["Tuấn"],
  kind: "pay" as const,
  expectedAmountVnd: 150_000,
});
async function claimOnNewDevice(t: TestTrip, name: string) {
  newDevice();
  const r = await claimMember({
    slug: t.slug,
    memberId: matrixExpense(t).crew.id[name],
    confirmOtherDevice: true,
  });
  if (!r.ok) throw new Error(r.error.code);
}
const matrixPayments = new Map<string, string>();
async function paymentByKhoa(t: TestTrip) {
  const crew = await prepareMatrixExpense(sql, t);
  actAs(crew, "Khoa");
  const r = await markSent(sentInput(t));
  if (!r.ok) throw new Error(r.error.code);
  matrixPayments.set(t.tripId, r.data.paymentId);
  return crew;
}

// Slice 03: thành viên thường (máy mới, tên "Linh"); chốt kèo thẳng bằng SQL; input hợp lệ cho sửa/chốt.
async function asPlainMember(t: TestTrip) {
  newDevice();
  const r = await joinAsNewMember({ slug: t.slug, displayName: "Linh" });
  if (!r.ok) throw new Error(r.error.code);
}
async function closeBySql(t: TestTrip, switchToCreator = true) {
  await sql`update trips set status = 'closed', closed_date_option_id = ${t.dateOptionIds[0]}, closed_place_option_id = ${t.placeOptionIds[0]}, closed_at = now() where id = ${t.tripId}`;
  if (switchToCreator) asCreator(t);
}
const editInput = (t: TestTrip) => ({
  slug: t.slug,
  title: "Vũng Tàu đổi tên",
  dateRanges: [{ start: futureDate(10), end: futureDate(11) }],
  places: [
    { id: t.placeOptionIds[0], name: "Homestay Biển Xanh", pricePerNightVnd: null, url: null },
  ],
});
const closeInput = (t: TestTrip) => ({
  slug: t.slug,
  dateOptionId: t.dateOptionIds[0],
  placeOptionId: t.placeOptionIds[0],
});

beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of trips) await cleanupTrip(sql, id);
  await sql.end();
});

describe("khung ma trận quyền", () => {
  it("dấu vân DB ổn định khi không có gì đổi, đổi khi có dòng mới", async () => {
    const trip = await createTripSql(sql, ["Hùng", "Linh"]);
    try {
      const a = await fingerprint(sql, trip.tripId);
      expect(await fingerprint(sql, trip.tripId)).toBe(a);
      await sql`insert into trip_events (trip_id, actor_member_id, kind) values (${trip.tripId}, ${trip.memberIds[0]}, 'trip_updated')`;
      expect(await fingerprint(sql, trip.tripId)).not.toBe(a);
    } finally {
      await deleteTrip(sql, trip);
    }
  });
});

describe("ma trận quyền (05-test-plan §3b)", () => {
  it("có dòng cho đủ 26 action của 04-contracts §3", () => {
    expect(ALL_ACTIONS).toHaveLength(26);
    const covered = new Set(MATRIX.map((r) => r.action));
    expect(ALL_ACTIONS.filter((a) => !covered.has(a))).toEqual([]);
    expect([...covered].filter((a) => !ALL_ACTIONS.includes(a))).toEqual([]);
  });

  it.each(MATRIX.map((r) => [`${r.action} · ${r.role} → ${r.expect}`, r] as const))(
    "%s",
    async (_, row) => {
      const trip = await tripByAction(sql);
      trips.push(trip.tripId);
      await row.setup?.(trip);
      const opts = { tripOnly: COOKIE_ACTIONS.has(row.action) };
      const before = await fingerprint(sql, trip.tripId, opts);
      const result = await row.act(trip);
      expect(result.ok ? "ok" : result.error?.code).toBe(row.expect);
      if (!result.ok) expect(await fingerprint(sql, trip.tripId, opts)).toBe(before);
    },
  );
});
