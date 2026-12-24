import { createExpense } from "@/lib/actions/expenses";
import { joinAsNewMember } from "@/lib/actions/members";
import { DEVICE_COOKIE } from "@/lib/device";
import type { Sql } from "./db";
import { cookieValue, newDevice, putCookie } from "./request";
import { closeInDb, tripByAction, type TestTrip } from "./trips";

// Nhóm dữ liệu mẫu (05-test-plan §7) dựng hoàn toàn qua Server Action: Hùng tạo kèo, 6 người còn lại vào kèo từ máy
// riêng (IP riêng). Tên là giả, theo tests/fixtures/vung-tau.ts.
export const VUNG_TAU = ["Hùng", "Linh", "Tuấn", "Mai", "Thảo", "Nam", "Khoa"] as const;
export type Name = (typeof VUNG_TAU)[number];
export const BIA_5: Name[] = ["Hùng", "Linh", "Tuấn", "Nam", "Khoa"];
export const BIA_6: Name[] = ["Hùng", "Linh", "Tuấn", "Mai", "Nam", "Khoa"];

export type Crew = {
  trip: TestTrip;
  id: Record<string, string>; // tên → memberId
  token: Record<string, string>; // tên → cookie gk_device của máy người đó
};

// Thêm người vào một kèo có sẵn (người tạo là trip.creatorId với tên creatorName).
async function joinCrew(
  trip: TestTrip,
  names: readonly string[],
  creatorName = "Hùng",
): Promise<Crew> {
  const crew: Crew = {
    trip,
    id: { [creatorName]: trip.creatorId },
    token: { [creatorName]: trip.creatorToken },
  };
  for (const name of names) {
    if (name === creatorName) continue;
    newDevice();
    const r = await joinAsNewMember({ slug: trip.slug, displayName: name });
    if (!r.ok) throw new Error(`joinAsNewMember ${name} lỗi: ${r.error.code}`);
    crew.id[name] = r.data.memberId;
    crew.token[name] = cookieValue(DEVICE_COOKIE)!;
  }
  return crew;
}

// Kèo đã chốt, để ghi khoản chi được ngay.
export async function crewByAction(sql: Sql, names: readonly string[] = VUNG_TAU): Promise<Crew> {
  const trip = await tripByAction(sql, { creatorName: names[0] });
  await closeInDb(sql, trip);
  return joinCrew(trip, names, names[0]);
}

// Đổi request giả sang máy của một người trong nhóm (IP mới, cookie của người đó).
export function actAs(crew: Crew, name: string): void {
  newDevice();
  putCookie(DEVICE_COOKIE, crew.token[name]);
}

export function idsOf(crew: Crew, names: readonly string[]): string[] {
  return names.map((n) => crew.id[n]);
}

export type ExpenseSpec = {
  by: string; // người ghi (máy gọi createExpense)
  title: string;
  amountVnd: number;
  payer: string;
  split: readonly string[];
};

export async function addExpense(crew: Crew, spec: ExpenseSpec): Promise<string> {
  actAs(crew, spec.by);
  const r = await createExpense({
    slug: crew.trip.slug,
    title: spec.title,
    amountVnd: spec.amountVnd,
    payerId: crew.id[spec.payer],
    splitMemberIds: idsOf(crew, spec.split),
  });
  if (!r.ok) throw new Error(`createExpense ${spec.title} lỗi: ${r.error.code}`);
  return r.data.expenseId;
}

// 3 khoản dữ liệu mẫu: Homestay 2.800.000 (Hùng, chia 7), Hải sản tối 2.450.000 (Linh, chia 7),
// Bia 600.000 (Tuấn, chia 5 trừ Mai và Thảo — hoặc chia 6 có Mai cho ca P11). Mỗi khoản do chính người trả ghi.
export async function seedVungTau(
  crew: Crew,
  biaSplit: readonly Name[] = BIA_5,
): Promise<{ homestay: string; haiSan: string; bia: string }> {
  const homestay = await addExpense(crew, {
    by: "Hùng",
    title: "Homestay",
    amountVnd: 2_800_000,
    payer: "Hùng",
    split: VUNG_TAU,
  });
  const haiSan = await addExpense(crew, {
    by: "Linh",
    title: "Hải sản tối",
    amountVnd: 2_450_000,
    payer: "Linh",
    split: VUNG_TAU,
  });
  const bia = await addExpense(crew, {
    by: "Tuấn",
    title: "Bia",
    amountVnd: 600_000,
    payer: "Tuấn",
    split: biaSplit,
  });
  return { homestay, haiSan, bia };
}

// Dùng cho ma trận quyền: kèo có Hùng (người tạo), Linh (người ghi), Tuấn (người trả), Khoa (thành viên khác) và
// khoản "Bia" do Linh ghi, Tuấn trả, chia 4. Lưu theo tripId để phần act của dòng ma trận lấy lại.
const matrixExpenses = new Map<string, { crew: Crew; expenseId: string }>();

export async function prepareMatrixExpense(sql: Sql, trip: TestTrip): Promise<Crew> {
  await closeInDb(sql, trip);
  const crew = await joinCrew(trip, ["Hùng", "Linh", "Tuấn", "Khoa"]);
  const expenseId = await addExpense(crew, {
    by: "Linh",
    title: "Bia",
    amountVnd: 600_000,
    payer: "Tuấn",
    split: ["Hùng", "Linh", "Tuấn", "Khoa"],
  });
  matrixExpenses.set(trip.tripId, { crew, expenseId });
  return crew;
}

export function matrixExpense(trip: TestTrip): { crew: Crew; expenseId: string } {
  const entry = matrixExpenses.get(trip.tripId);
  if (!entry) throw new Error("chưa gọi prepareMatrixExpense trong setup");
  return entry;
}
