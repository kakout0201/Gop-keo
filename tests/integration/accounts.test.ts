import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deletePayoutAccount, savePayoutAccount } from "@/lib/actions/accounts";
import { claimMember, joinAsNewMember, releaseClaim } from "@/lib/actions/members";
import { DEVICE_COOKIE } from "@/lib/device";
import { getTripView } from "@/lib/view/get-trip-view";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, crewByAction, seedVungTau, type Crew } from "./helpers/expenses";
import { fingerprint } from "./helpers/fingerprint";
import { cookieValue, newDevice, putCookie } from "./helpers/request";
import { cleanupTrip } from "./helpers/trips";

// Slice 05 — tài khoản nhận tiền (04-contracts §3.5; 05-test-plan I-16..I-19, I-23; 06-acceptance AC-12, AC-23).
// Số TK giả 000011112222 (CLAUDE.md).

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

type Result = { ok: boolean; error?: { code: string; message: string; details?: unknown } };
const code = (r: Result) => (r.ok ? "ok" : r.error!.code);

async function vungTau(): Promise<Crew> {
  const crew = await crewByAction(sql);
  created.push(crew.trip.tripId);
  await seedVungTau(crew);
  return crew;
}

const account = (slug: string, accountNumber = "000011112222") => ({
  slug,
  bankBin: "970422",
  accountNumber,
  accountName: "Nguyễn Văn Hùng",
});

// Máy B chọn tên có sẵn (đã xác nhận "Đây là bạn trên máy mới?"), trả cookie của máy B.
async function claimOnNewDevice(crew: Crew, name: string): Promise<string> {
  newDevice();
  const r = await claimMember({
    slug: crew.trip.slug,
    memberId: crew.id[name],
    confirmOtherDevice: true,
  });
  if (!r.ok) throw new Error(`claimMember lỗi: ${r.error.code}`);
  return cookieValue(DEVICE_COOKIE)!;
}

async function ageClaim(crew: Crew, name: string, interval: string) {
  await sql`update member_devices set created_at = created_at - ${interval}::interval
            where trip_id = ${crew.trip.tripId} and member_id = ${crew.id[name]}
              and claimed_via = 'claimed'`;
}

async function warningFor(crew: Crew, debtor: string, creditor: string) {
  actAs(crew, debtor);
  const view = await getTripView(crew.trip.slug);
  return view!.accounts[crew.id[creditor]]?.recentWarning;
}

describe("savePayoutAccount", () => {
  it("chuẩn hóa số TK và tên (AC-12.1), event không chứa số TK/tên (I-19)", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    expect(code(await savePayoutAccount(account(crew.trip.slug, "0000 1111 2222")))).toBe("ok");
    const [row] = await sql<
      { account_number: string; account_name: string; changed_at: string | null }[]
    >`select account_number, account_name, changed_at from payout_accounts where member_id = ${crew.id["Hùng"]}`;
    expect(row).toEqual({
      account_number: "000011112222",
      account_name: "NGUYEN VAN HUNG",
      changed_at: null,
    });
    const events = await sql<{ payload: Record<string, unknown> }[]>`
      select payload from trip_events where trip_id = ${crew.trip.tripId} and kind = 'account_saved'`;
    expect(events).toHaveLength(1);
    expect(events[0].payload).toEqual({ bankBin: "970422", bankName: "MB Bank", isChange: false });

    // Người chưa chọn tên thấy hoạt động, không thấy số TK (AC-23.5).
    newDevice();
    const view = await getTripView(crew.trip.slug);
    expect(view!.activity.some((a) => a.text.includes("vừa lưu tài khoản nhận tiền"))).toBe(true);
    expect(JSON.stringify(view)).not.toContain("000011112222");
  });

  it("ngân hàng lạ, số TK sai → VALIDATION", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    const bad = await savePayoutAccount({ ...account(crew.trip.slug), bankBin: "123456" });
    expect(code(bad)).toBe("VALIDATION");
    expect(code(await savePayoutAccount(account(crew.trip.slug, "12ab")))).toBe("VALIDATION");
  });

  it("chưa chọn tên → NOT_MEMBER", async () => {
    const crew = await vungTau();
    newDevice();
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("NOT_MEMBER");
  });
});

describe("R12a — máy mới đợi 24 giờ (I-16, I-17, AC-23.1..23.3)", () => {
  it("máy B (claimed) → FORBIDDEN NEW_DEVICE_COOLDOWN, DB không đổi; sau 24 giờ được", async () => {
    const crew = await vungTau();
    await claimOnNewDevice(crew, "Hùng");
    const fp = await fingerprint(sql, crew.trip.tripId);
    const save = await savePayoutAccount(account(crew.trip.slug));
    expect(code(save)).toBe("FORBIDDEN");
    if (save.ok) throw new Error("phải lỗi");
    expect(save.error.details).toMatchObject({ reason: "NEW_DEVICE_COOLDOWN" });
    expect(save.error.message).toMatch(
      /^Máy mới cần đợi 24 giờ mới được đổi tài khoản nhận tiền\. Bạn dùng máy cũ, hoặc quay lại sau \d{2}:\d{2} \d{1,2}\/\d{1,2}\.$/,
    );
    expect(code(await deletePayoutAccount({ slug: crew.trip.slug }))).toBe("FORBIDDEN");
    expect(await fingerprint(sql, crew.trip.tripId)).toBe(fp);

    // View của máy B cũng báo chưa được sửa.
    const view = await getTripView(crew.trip.slug);
    expect(view!.me!.canEditPayoutAccount.ok).toBe(false);

    await ageClaim(crew, "Hùng", "24 hours");
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("ok");
  });

  it("máy tạo kèo lưu/xóa ngay được (AC-23.3)", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("ok");
    expect(code(await deletePayoutAccount({ slug: crew.trip.slug }))).toBe("ok");
    const events = await sql<{ kind: string }[]>`
      select kind from trip_events where trip_id = ${crew.trip.tripId}
        and kind in ('account_saved', 'account_deleted') order by id`;
    expect(events.map((e) => e.kind)).toEqual(["account_saved", "account_deleted"]);
  });

  it("máy A bấm đổi rồi máy B chọn Hùng → vẫn phải đợi (I-17)", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    expect(code(await releaseClaim({ slug: crew.trip.slug }))).toBe("ok");
    newDevice();
    const r = await claimMember({ slug: crew.trip.slug, memberId: crew.id["Hùng"] });
    expect(code(r)).toBe("ok");
    const save = await savePayoutAccount(account(crew.trip.slug));
    expect(code(save)).toBe("FORBIDDEN");
  });
});

describe("R12 — máy gốc nhận lại tên mình (I-37, I-38, AC-23.8)", () => {
  const claimedVia = async (crew: Crew, name: string) =>
    (
      await sql<{ claimed_via: string }[]>`
        select claimed_via from member_devices
         where trip_id = ${crew.trip.tripId} and member_id = ${crew.id[name]} order by created_at`
    ).map((r) => r.claimed_via);
  const newDeviceEvents = async (crew: Crew) =>
    (
      await sql`select 1 from trip_events
                 where trip_id = ${crew.trip.tripId} and kind = 'member_new_device'`
    ).length;

  it.each(["Hùng", "Khoa"])(
    "%s: đổi → chọn tên khác → đổi → chọn lại tên mình: sửa TK được ngay, không báo máy mới",
    async (name) => {
      const crew = await vungTau();
      const { slug } = crew.trip;
      actAs(crew, "Mai");
      expect(code(await releaseClaim({ slug }))).toBe("ok"); // Mai không còn máy nào
      actAs(crew, name);
      expect(code(await savePayoutAccount(account(slug)))).toBe("ok");
      expect(code(await releaseClaim({ slug }))).toBe("ok");
      expect(code(await claimMember({ slug, memberId: crew.id["Mai"] }))).toBe("ok");
      expect(await claimedVia(crew, "Mai")).toEqual(["claimed"]); // mượn tên người khác thì vẫn bị khóa
      expect(code(await savePayoutAccount(account(slug)))).toBe("FORBIDDEN");
      expect(code(await releaseClaim({ slug }))).toBe("ok");
      expect(code(await claimMember({ slug, memberId: crew.id[name] }))).toBe("ok");

      expect(await claimedVia(crew, name)).toEqual(["created"]);
      expect((await getTripView(slug))!.viewer.isOriginDevice).toBe(true);
      expect(code(await savePayoutAccount(account(slug, "999988887777")))).toBe("ok");
      expect(await newDeviceEvents(crew)).toBe(0);
    },
  );

  it("máy gốc đã đổi, máy B lấy tên → B vẫn khóa; máy gốc quay lại được sửa ngay, B vẫn khóa", async () => {
    const crew = await vungTau();
    const { slug } = crew.trip;
    actAs(crew, "Hùng");
    expect(code(await releaseClaim({ slug }))).toBe("ok");
    newDevice();
    expect(code(await claimMember({ slug, memberId: crew.id["Hùng"] }))).toBe("ok");
    const b = cookieValue(DEVICE_COOKIE)!;
    expect((await getTripView(slug))!.viewer.isOriginDevice).toBe(false);
    const save = await savePayoutAccount(account(slug));
    expect(!save.ok && save.error.details).toMatchObject({ reason: "NEW_DEVICE_COOLDOWN" });

    actAs(crew, "Hùng");
    const back = { slug, memberId: crew.id["Hùng"] };
    expect(code(await claimMember(back))).toBe("NAME_IN_USE_ELSEWHERE"); // B đang giữ: vẫn hỏi lại
    expect(code(await claimMember({ ...back, confirmOtherDevice: true }))).toBe("ok");
    expect(await newDeviceEvents(crew)).toBe(1);
    expect(code(await savePayoutAccount(account(slug)))).toBe("ok");
    newDevice();
    putCookie(DEVICE_COOKIE, b);
    expect(code(await savePayoutAccount(account(slug, "999988887777")))).toBe("FORBIDDEN");
  });
});

describe("R12 — chỉ tên đầu tiên của máy được miễn khóa (I-39, AC-23.9)", () => {
  it.each(["người tạo kèo", "người vào sau"])(
    "%s gõ tên thứ hai: nhập TK ngay được; đổi rồi chọn lại tên thứ hai thì khóa, tên đầu thì không",
    async (who) => {
      const crew = await vungTau();
      const { slug } = crew.trip;
      const first = who === "người tạo kèo" ? "Hùng" : "Khoa";
      actAs(crew, first);
      const joined = await joinAsNewMember({ slug, displayName: "Tên Thứ Hai" });
      if (!joined.ok) throw new Error(joined.error.code);
      expect(code(await savePayoutAccount(account(slug)))).toBe("ok");
      // Chọn lại tên này sẽ bị khóa nên giao diện phải báo trước khi "đổi".
      expect((await getTripView(slug))!.viewer.isOriginDevice).toBe(false);

      expect(code(await releaseClaim({ slug }))).toBe("ok");
      expect(code(await claimMember({ slug, memberId: joined.data.memberId }))).toBe("ok");
      const save = await savePayoutAccount(account(slug, "999988887777"));
      expect(!save.ok && save.error.details).toMatchObject({ reason: "NEW_DEVICE_COOLDOWN" });

      expect(code(await releaseClaim({ slug }))).toBe("ok");
      expect(code(await claimMember({ slug, memberId: crew.id[first] }))).toBe("ok");
      expect((await getTripView(slug))!.viewer.isOriginDevice).toBe(true);
      expect(code(await savePayoutAccount(account(slug)))).toBe("ok");
    },
  );
});

describe("Cảnh báo tài khoản vừa đổi (I-18, I-23, AC-23.4, AC-23.6)", () => {
  it("lần đầu không cảnh báo; đổi số → changed; xóa rồi nhập lại vẫn changed; sau 48 giờ mất", async () => {
    const crew = await vungTau();
    actAs(crew, "Hùng");
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("ok");
    expect(await warningFor(crew, "Khoa", "Hùng")).toBeNull();

    actAs(crew, "Hùng");
    expect(code(await savePayoutAccount(account(crew.trip.slug, "999988887777")))).toBe("ok");
    expect(await warningFor(crew, "Khoa", "Hùng")).toMatchObject({ reason: "changed" });

    actAs(crew, "Hùng");
    expect(code(await deletePayoutAccount({ slug: crew.trip.slug }))).toBe("ok");
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("ok");
    expect(await warningFor(crew, "Khoa", "Hùng")).toMatchObject({ reason: "changed" });

    await sql`update payout_accounts set changed_at = changed_at - interval '48 hours'
              where member_id = ${crew.id["Hùng"]}`;
    expect(await warningFor(crew, "Khoa", "Hùng")).toBeNull();
  });

  it("lần nhập đầu từ máy claimed → new_device; máy đó bấm đổi vẫn còn; sau 48 giờ mất", async () => {
    // Đổi vai: Hùng được nợ; máy X chọn tên Hùng (máy mới), qua 24 giờ, nhập TK lần đầu.
    const crew = await vungTau();
    const x = await claimOnNewDevice(crew, "Hùng");
    await ageClaim(crew, "Hùng", "24 hours");
    expect(code(await savePayoutAccount(account(crew.trip.slug)))).toBe("ok");
    const [row] = await sql<{ saved_by_device_id: string; saved_from_claimed_device: boolean }[]>`
      select saved_by_device_id, saved_from_claimed_device from payout_accounts
       where member_id = ${crew.id["Hùng"]}`;
    expect(row.saved_from_claimed_device).toBe(true);
    expect(row.saved_by_device_id).toBeTruthy();
    expect(await warningFor(crew, "Khoa", "Hùng")).toMatchObject({ reason: "new_device" });

    // Máy X bấm "đổi" → cảnh báo vẫn còn.
    newDevice();
    putCookie(DEVICE_COOKIE, x);
    expect(code(await releaseClaim({ slug: crew.trip.slug }))).toBe("ok");
    expect(await warningFor(crew, "Khoa", "Hùng")).toMatchObject({ reason: "new_device" });

    // Trigger touch_updated_at ghi đè updated_at: tắt trigger trong giao dịch này để lùi giờ.
    await sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update payout_accounts set updated_at = updated_at - interval '48 hours'
               where member_id = ${crew.id["Hùng"]}`;
    });
    expect(await warningFor(crew, "Khoa", "Hùng")).toBeNull();
  });
});
