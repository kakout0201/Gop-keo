import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteExpense, updateExpense } from "@/lib/actions/expenses";
import { savePayoutAccount } from "@/lib/actions/accounts";
import {
  claimMember,
  joinAsNewMember,
  releaseClaim,
  removeMember,
  renameMember,
} from "@/lib/actions/members";
import { savePlanItem } from "@/lib/actions/plan";
import { setVote } from "@/lib/actions/votes";
import { callRpc } from "@/lib/db/rpc";
import { DEVICE_COOKIE } from "@/lib/device";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction, idsOf, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { cookieValue, newDevice } from "./helpers/request";
import { cleanupTrip, reopenInDb } from "./helpers/trips";

// US-37 xóa tên bấm nhầm hoặc người không đi nữa. 05-test-plan I-60..I-65.

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});
beforeEach(() => newDevice());

async function crew(names: readonly string[] = ["Hùng", "Linh", "Nhầm"]): Promise<Crew> {
  const c = await crewByAction(sql, names);
  created.push(c.trip.tripId);
  return c;
}
const deviceOf = async (c: Crew, name: string) => {
  const [row] = await sql<{ device_id: string }[]>`
    select device_id from member_devices where trip_id = ${c.trip.tripId} and member_id = ${c.id[name]}`;
  return row.device_id;
};
const outcome = (r: { ok: boolean; error?: { code: string; message: string } }) =>
  r.ok ? "ok" : `${r.error!.code}: ${r.error!.message}`;
const removeAs = async (c: Crew, by: string, name: string) => {
  actAs(c, by);
  return outcome(await removeMember({ slug: c.trip.slug, memberId: c.id[name] }));
};
// Bị chặn thì DB không được đổi gì.
async function blocked(c: Crew, by: string, name: string, expected: string) {
  const before = await fingerprint(sql, c.trip.tripId);
  expect(await removeAs(c, by, name)).toBe(expected);
  expect(await fingerprint(sql, c.trip.tripId)).toBe(before);
}
const view = async (c: Crew) => (await getTripView(c.trip.slug))!;
const orders = async (c: Crew) =>
  (
    await sql<{ display_name: string; join_order: number }[]>`
      select display_name, join_order from members where trip_id = ${c.trip.tripId} order by join_order`
  ).map((m) => `${m.join_order} ${m.display_name}`);
const payBySql = (c: Crew, from: string, to: string, voided = false) => sql`
  insert into payments (trip_id, from_member_id, to_member_id, amount_vnd, method, recorded_by_member_id,
                        voided_at, voided_by_member_id, void_reason)
  values (${c.trip.tripId}, ${c.id[from]}, ${c.id[to]}, 50000, 'sent', ${c.id[from]},
          ${voided ? new Date() : null}, ${voided ? c.id[from] : null}, ${voided ? "undo" : null})`;

describe("Xóa tên khỏi kèo (US-37)", () => {
  it("I-60 người tạo xóa tên: hết lượt chọn, máy đó phải chọn tên lại, việc được giao để trống, dồn thứ tự", async () => {
    const c = await crew(["Hùng", "Nhầm", "Linh"]);
    const { slug, tripId } = c.trip;
    await reopenInDb(sql, tripId);
    actAs(c, "Nhầm");
    await setVote({ slug, kind: "date", optionId: c.trip.dateOptionIds[0], on: true });
    await setVote({ slug, kind: "place", optionId: c.trip.placeOptionIds[0], on: true });
    await savePlanItem({
      slug,
      itemId: null,
      expectedVersion: null,
      dayNo: 0,
      time: null,
      title: "Mua đá",
      note: "",
      url: "",
      assigneeId: c.id["Nhầm"],
    });
    await sql`insert into member_reads (member_id, trip_id) values (${c.id["Nhầm"]}, ${tripId})`;

    expect(await removeAs(c, "Hùng", "Nhầm")).toBe("ok");
    const v = await view(c);
    expect(v.members.map((m) => m.name)).toEqual(["Hùng", "Linh"]);
    expect(v.voteSummary.memberCount).toBe(2);
    expect(JSON.stringify([v.dateOptions, v.placeOptions, v.plan])).not.toContain(c.id["Nhầm"]);
    expect(v.plan.flatMap((d) => d.items).map((i) => i.title)).toEqual(["Mua đá"]);
    expect(v.activity[0].text).toBe("Hùng xóa tên Nhầm khỏi kèo");
    expect(await orders(c)).toEqual(["1 Hùng", "2 Linh"]);
    actAs(c, "Nhầm");
    expect((await view(c)).viewer.memberId).toBeNull();
    // Xóa lần nữa (hai người cùng bấm) → báo rõ; tên cũ dùng lại được.
    expect(await removeAs(c, "Hùng", "Nhầm")).toBe("TRIP_NOT_FOUND: Tên này không còn trong kèo.");
    newDevice();
    expect(outcome(await joinAsNewMember({ slug, displayName: "Nhầm" }))).toBe("ok");
    expect(await orders(c)).toEqual(["1 Hùng", "2 Linh", "3 Nhầm"]);
  });

  it("I-61 máy đã tạo ra tên tự xóa được: tên đang dùng, hoặc tên cũ sau khi đã chọn tên khác", async () => {
    const c = await crew(["Hùng", "Linh", "Nhầm"]);
    const { slug } = c.trip;
    expect(await removeAs(c, "Linh", "Linh")).toBe("ok");
    expect((await view(c)).viewer.memberId).toBeNull();
    expect((await view(c)).activity[0].text).toBe("Tên Linh đã được xóa khỏi kèo");

    actAs(c, "Nhầm");
    await releaseClaim({ slug });
    expect(outcome(await joinAsNewMember({ slug, displayName: "Mai" }))).toBe("ok");
    expect(outcome(await removeMember({ slug, memberId: c.id["Nhầm"] }))).toBe("ok");
    expect((await view(c)).activity[0].text).toBe("Mai xóa tên Nhầm khỏi kèo");
    expect(await orders(c)).toEqual(["1 Hùng", "2 Mai"]);
  });

  it("I-62 dính tiền thì chặn, DB không đổi; bỏ khỏi khoản chi rồi thì xóa được và lịch sử vẫn ghi đúng tên", async () => {
    const c = await crew(["Hùng", "Linh", "Nhầm", "Mai"]);
    const { slug, tripId } = c.trip;
    const inExpense = "FORBIDDEN: Cần bỏ Nhầm khỏi các khoản chi trước khi xóa khỏi kèo.";
    const homestay = await addExpense(c, {
      by: "Hùng",
      title: "Homestay",
      amountVnd: 400_000,
      payer: "Hùng",
      split: ["Hùng", "Linh", "Nhầm", "Mai"],
    });
    await blocked(c, "Hùng", "Nhầm", inExpense);

    // Khoản đã xóa mềm mà còn phần chia của Nhầm: gỡ được, không nổ trigger tổng phần chia hay khóa ngoại.
    const taxi = await addExpense(c, {
      by: "Hùng",
      title: "Taxi",
      amountVnd: 90_000,
      payer: "Hùng",
      split: ["Hùng", "Linh", "Nhầm"],
    });
    actAs(c, "Hùng");
    expect(outcome(await deleteExpense({ slug, expenseId: taxi, expectedVersion: 1 }))).toBe("ok");
    expect(
      outcome(
        await updateExpense({
          slug,
          expenseId: homestay,
          expectedVersion: 1,
          title: "Homestay",
          amountVnd: 400_000,
          payerId: c.id["Hùng"],
          splitMemberIds: idsOf(c, ["Hùng", "Linh", "Mai"]),
        }),
      ),
    ).toBe("ok");
    const balances = (await view(c)).balances.filter((b) => b.memberId !== c.id["Nhầm"]);
    const history = () => sql`
      select kind, expense_id, payload from trip_events where trip_id = ${tripId} and expense_id is not null order by id`;
    const before = await history();
    expect(await removeAs(c, "Hùng", "Nhầm")).toBe("ok");
    const v = await view(c);
    expect(v.balances).toEqual(balances);
    expect(v.expenses.map((e) => e.amountVnd)).toEqual([400_000]);
    expect(await history()).toEqual(before); // lịch sử khoản chi còn nguyên từng con số
    expect(v.removedMembers).toEqual([{ id: c.id["Nhầm"], name: "Nhầm" }]);
  });

  it("I-62 người trả, lần chuyển (kể cả đã hoàn tác), người từng ghi khoản chi, người có tài khoản → chặn", async () => {
    const c = await crew(["Hùng", "Linh", "Mai", "Nam", "Khoa", "Tuấn"]);
    await addExpense(c, {
      by: "Hùng",
      title: "Vé",
      amountVnd: 100_000,
      payer: "Linh",
      split: ["Hùng"],
    });
    await blocked(
      c,
      "Hùng",
      "Linh",
      "FORBIDDEN: Cần bỏ Linh khỏi các khoản chi trước khi xóa khỏi kèo.",
    );
    await payBySql(c, "Mai", "Hùng");
    await payBySql(c, "Nam", "Hùng", true);
    for (const name of ["Mai", "Nam"])
      await blocked(
        c,
        "Hùng",
        name,
        `FORBIDDEN: ${name} đã có giao dịch chuyển tiền nên không xóa được.`,
      );
    const byKhoa = await addExpense(c, {
      by: "Khoa",
      title: "Nước",
      amountVnd: 20_000,
      payer: "Hùng",
      split: ["Hùng"],
    });
    const wrote =
      "FORBIDDEN: Khoa đã ghi, sửa hoặc trả một khoản chi nên không xóa được, để giữ đúng lịch sử tiền.";
    await blocked(c, "Hùng", "Khoa", wrote);
    actAs(c, "Hùng");
    await deleteExpense({ slug: c.trip.slug, expenseId: byKhoa, expectedVersion: 1 });
    await blocked(c, "Khoa", "Khoa", wrote);
    await sql`
      insert into payout_accounts (member_id, trip_id, bank_bin, account_number, account_name, saved_from_claimed_device)
      values (${c.id["Tuấn"]}, ${c.trip.tripId}, '970422', '000011112222', 'NGUYEN VAN A', false)`;
    await blocked(
      c,
      "Hùng",
      "Tuấn",
      "FORBIDDEN: Tuấn đã nhập tài khoản nhận tiền. Tuấn cần xóa tài khoản trước, rồi mới xóa tên được.",
    );
  });

  it("I-63 IDOR và R12: không ai xóa được tên người tạo; người thường, kèo khác, máy mới nhận tên người tạo đều bị chặn", async () => {
    const [a, b] = [await crew(), await crew()];
    await blocked(a, "Hùng", "Hùng", "FORBIDDEN: Không xóa được tên người tạo kèo.");
    await blocked(a, "Linh", "Hùng", "FORBIDDEN: Không xóa được tên người tạo kèo.");
    await blocked(a, "Linh", "Nhầm", "FORBIDDEN: Bạn không làm được việc này.");

    const before = [await fingerprint(sql, a.trip.tripId), await fingerprint(sql, b.trip.tripId)];
    actAs(b, "Hùng");
    expect(outcome(await removeMember({ slug: a.trip.slug, memberId: a.id["Nhầm"] }))).toMatch(
      /^NOT_MEMBER/,
    );
    expect(outcome(await removeMember({ slug: b.trip.slug, memberId: a.id["Nhầm"] }))).toMatch(
      /^TRIP_NOT_FOUND/,
    );
    const rpc = (trip: Crew, device: string, member: string) =>
      callRpc("app_remove_member", {
        p_trip_id: trip.trip.tripId,
        p_device_id: device,
        p_member_id: member,
      });
    const hungB = await deviceOf(b, "Hùng");
    expect(await rpc(a, hungB, a.id["Nhầm"])).toMatchObject({ code: "NOT_MEMBER" });
    expect(await rpc(b, hungB, a.id["Nhầm"])).toMatchObject({ code: "TRIP_NOT_FOUND" });
    expect([await fingerprint(sql, a.trip.tripId), await fingerprint(sql, b.trip.tripId)]).toEqual(
      before,
    );

    // Máy lạ nhận tên Hùng rồi định xóa Linh để lập "Linh" giả: phải đợi 24 giờ như khi đổi tài khoản.
    newDevice();
    await claimMember({ slug: a.trip.slug, memberId: a.id["Hùng"], confirmOtherDevice: true });
    a.token["Máy lạ"] = cookieValue(DEVICE_COOKIE)!;
    await blocked(
      a,
      "Máy lạ",
      "Linh",
      "FORBIDDEN: Máy mới cần đợi 24 giờ mới xóa được tên người khác. Bạn dùng máy cũ nhé.",
    );
    await sql`update member_devices set created_at = now() - interval '25 hours'
               where trip_id = ${a.trip.tripId} and claimed_via = 'claimed'`;
    expect(await removeAs(a, "Máy lạ", "Nhầm")).toBe("ok");
  });

  it("I-65 R12: xóa Linh rồi lập Linh khác (gõ thẳng, hoặc gõ tên gần giống rồi đổi) → thẻ trả tiền có cảnh báo", async () => {
    for (const first of ["Linh", "Lnh"]) {
      const c = await crew(["Hùng", "Linh", "Mai"]);
      const { slug } = c.trip;
      expect(await removeAs(c, "Hùng", "Linh")).toBe("ok");
      newDevice();
      const fake = await joinAsNewMember({ slug, displayName: first });
      if (!fake.ok) throw new Error(fake.error.code);
      c.id["Giả"] = fake.data.memberId;
      c.token["Giả"] = cookieValue(DEVICE_COOKIE)!;
      expect(
        outcome(
          await savePayoutAccount({
            slug,
            bankBin: "970422",
            accountNumber: "000011112222",
            accountName: "NGUYEN VAN A",
          }),
        ),
      ).toBe("ok");
      if (first !== "Linh")
        expect(outcome(await renameMember({ slug, displayName: "Linh" }))).toBe("ok");
      await addExpense(c, {
        by: "Hùng",
        title: "Vé",
        amountVnd: 100_000,
        payer: "Giả",
        split: ["Mai"],
      });
      actAs(c, "Mai");
      expect((await view(c)).accounts[c.id["Giả"]].recentWarning?.reason).toBe("name_reused");
    }
  });

  it("I-65 hoạt động cũ của người bị xóa tên vẫn ghi đúng tên (R12.3)", async () => {
    const c = await crew(["Hùng", "Linh"]);
    newDevice();
    await claimMember({ slug: c.trip.slug, memberId: c.id["Linh"], confirmOtherDevice: true });
    expect(await removeAs(c, "Linh", "Linh")).toBe("ok");
    expect((await view(c)).activity.slice(0, 3).map((a) => a.text)).toEqual([
      "Tên Linh đã được xóa khỏi kèo",
      "Linh vừa mở kèo trên một máy khác",
      "Linh vào kèo",
    ]);
  });

  it("I-64 đủ 20 người: xóa rồi thêm nhiều lần vẫn vào được, vẫn chặn người thứ 21", async () => {
    const c = await crew(["Hùng"]);
    const { slug, tripId } = c.trip;
    for (let i = 2; i <= 20; i += 1)
      await sql`insert into members (trip_id, display_name, name_key, join_order)
                values (${tripId}, ${`Bạn ${i}`}, ${`ban${i}`}, ${i})`;
    for (const gone of ["Bạn 2", "Bạn 11", "Bạn 20"]) {
      const [m] = await sql<{ id: string }[]>`
        select id from members where trip_id = ${tripId} and display_name = ${gone}`;
      newDevice();
      expect(outcome(await joinAsNewMember({ slug, displayName: "Người mới" }))).toBe(
        "LIMIT_REACHED: Kèo đã đủ 20 người.",
      );
      actAs(c, "Hùng");
      expect(outcome(await removeMember({ slug, memberId: m.id }))).toBe("ok");
      newDevice();
      expect(outcome(await joinAsNewMember({ slug, displayName: `Thay ${gone}` }))).toBe("ok");
    }
    const names = await orders(c);
    expect(names).toHaveLength(20);
    expect(names.map((n) => Number(n.split(" ")[0]))).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    expect(names.slice(-3)).toEqual(["18 Thay Bạn 2", "19 Thay Bạn 11", "20 Thay Bạn 20"]);
  });

  it("I-64 xóa tên đúng lúc người khác ghi khoản chi có tên đó: chỉ một bên thành công, không nổ khóa ngoại", async () => {
    const c = await crew(["Hùng", "Linh", "Nhầm"]);
    const [hung, linh] = [await deviceOf(c, "Hùng"), await deviceOf(c, "Linh")];
    const [removed, expense] = await Promise.all([
      callRpc("app_remove_member", {
        p_trip_id: c.trip.tripId,
        p_device_id: hung,
        p_member_id: c.id["Nhầm"],
      }),
      callRpc("app_create_expense", {
        p_trip_id: c.trip.tripId,
        p_device_id: linh,
        p_title: "Kem",
        p_amount_vnd: 60_000,
        p_payer_id: c.id["Linh"],
        p_shares: ["Linh", "Nhầm"].map((n) => ({
          memberId: c.id[n],
          amountVnd: 30_000,
          fixed: false,
        })),
        p_category: null,
      }),
    ]);
    expect([removed.ok, expense.ok].filter(Boolean)).toHaveLength(1);
  });
});
