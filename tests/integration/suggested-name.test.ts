import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, crewByAction, type Crew } from "./helpers/expenses";
import { newDevice } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// Slice 08 — "Tạo kèo mới với nhóm này": gợi ý tên máy đã dùng (I-34, AC-26.3). Chỉ đọc, không gắn máy vào tên.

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

async function crew(names: readonly string[]): Promise<Crew> {
  const c = await crewByAction(sql, names);
  created.push(c.trip.tripId);
  return c;
}

describe("gợi ý tên (slice 08)", () => {
  it("I-34 máy của Tuấn ở kèo A mở kèo B chưa chọn tên → suggestedName = Tuấn; không tạo dòng member_devices nào", async () => {
    const a = await crew(["Hùng", "Tuấn"]);
    const b = await crew(["Lan"]);
    actAs(a, "Tuấn");
    const [{ n: before }] = await sql<{ n: number }[]>`
      select count(*)::int as n from member_devices where trip_id = ${b.trip.tripId}`;
    const view = await getTripView(b.trip.slug);
    expect(view!.viewer.memberId).toBeNull();
    expect(view!.viewer.suggestedName).toBe("Tuấn");
    const [{ n: after }] = await sql<{ n: number }[]>`
      select count(*)::int as n from member_devices where trip_id = ${b.trip.tripId}`;
    expect(after).toBe(before);
  });

  it("đã là thành viên kèo này → không gợi ý; máy mới tinh → không gợi ý", async () => {
    const a = await crew(["Hùng", "Tuấn"]);
    actAs(a, "Tuấn");
    expect((await getTripView(a.trip.slug))!.viewer.suggestedName).toBeUndefined();
    newDevice();
    expect((await getTripView(a.trip.slug))!.viewer.suggestedName).toBeUndefined();
  });

  it("tên gợi ý đã có người dùng ở kèo này → không gợi ý (tránh 'Bạn là X này à?')", async () => {
    const a = await crew(["Hùng", "Tuấn"]);
    const b = await crew(["Lan", "Tuấn"]);
    actAs(a, "Tuấn");
    expect((await getTripView(b.trip.slug))!.viewer.suggestedName).toBeUndefined();
  });

  it("lấy tên của lần chọn gần nhất", async () => {
    const a = await crew(["Hùng", "Tuấn"]);
    const b = await crew(["Lan"]);
    const c = await crew(["Mai"]);
    actAs(a, "Tuấn");
    // Máy của Tuấn vào kèo B với tên "Tuấn B" (mới hơn) → mở kèo C thấy "Tuấn B".
    const { joinAsNewMember } = await import("@/lib/actions/members");
    const r = await joinAsNewMember({ slug: b.trip.slug, displayName: "Tuấn B" });
    expect(r.ok).toBe(true);
    expect((await getTripView(c.trip.slug))!.viewer.suggestedName).toBe("Tuấn B");
  });
});
