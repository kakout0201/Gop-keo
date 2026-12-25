import { describe, expect, it } from "vitest";
import { activityText } from "@/lib/domain/activity";
import { can, canEditPayoutAccount, type PermissionContext } from "@/lib/domain/permissions";
import {
  groupReminder,
  individualReminders,
  inviteText,
  voteReminder,
} from "@/lib/domain/reminders";
import { isNewMember, recentWarning } from "@/lib/domain/warnings";
import { MEMBERS } from "../../fixtures/vung-tau";

const NBSP = " ";
const LINK = "https://gopkeo.vercel.app/k/AbCdEfGh12345678/tra-tien";
const debtors = [
  { name: "Khoa", amountVnd: 870_000 },
  { name: "Tuấn", amountVnd: 190_000 },
];
const base = { tripTitle: "Vũng Tàu 2N1Đ", senderName: "Hùng", link: LINK, debtors } as const;

describe("tin soạn sẵn (PRD R11)", () => {
  it("cả nhóm · nhẹ nhàng (P20)", () => {
    expect(groupReminder({ ...base, kind: "pay", style: "gentle" })).toBe(
      `Nhắc nhẹ kèo Vũng Tàu 2N1Đ: Khoa còn 870.000${NBSP}₫, Tuấn còn 190.000${NBSP}₫, chuyển cho Hùng giúp mình nhé. Mở link để quét mã QR, số tiền đã điền sẵn: ${LINK}`,
    );
  });
  it("cả nhóm · ngắn gọn", () => {
    expect(groupReminder({ ...base, kind: "pay", style: "short" })).toBe(
      `Kèo Vũng Tàu 2N1Đ, còn chờ chuyển cho Hùng: Khoa 870.000${NBSP}₫, Tuấn 190.000${NBSP}₫. Mã QR có sẵn số tiền: ${LINK}`,
    );
  });
  it("nhắn riêng · nhẹ nhàng (P21) và ngắn gọn", () => {
    expect(individualReminders({ ...base, kind: "pay", style: "gentle" })[0]).toEqual({
      name: "Khoa",
      text: `Khoa ơi, kèo Vũng Tàu 2N1Đ bạn còn 870.000${NBSP}₫ chuyển cho Hùng giúp mình nhé. Mở link để quét mã QR: ${LINK}`,
    });
    expect(individualReminders({ ...base, kind: "pay", style: "short" })[1].text).toBe(
      `Tuấn: kèo Vũng Tàu 2N1Đ, bạn còn 190.000${NBSP}₫ chuyển cho Hùng. Mã QR có sẵn số tiền: ${LINK}`,
    );
  });
  it("hoàn lại thay 'chuyển cho' bằng 'hoàn lại cho'", () => {
    const text = groupReminder({ ...base, kind: "refund", style: "gentle" });
    expect(text).toContain("hoàn lại cho Hùng");
    expect(text).not.toContain("chuyển cho");
  });
  it("tin tiền không có 'nè' / 'nha'", () => {
    for (const style of ["gentle", "short"] as const) {
      for (const kind of ["pay", "refund"] as const) {
        const texts = [
          groupReminder({ ...base, kind, style }),
          ...individualReminders({ ...base, kind, style }).map((r) => r.text),
        ];
        for (const t of texts) expect(t).not.toMatch(/\b(nè|nha)\b/u);
      }
    }
  });
  it("tin mời và nhắc vote (S2, S3)", () => {
    expect(inviteText("fun", "Hùng", "Vũng Tàu 2N1Đ", "L", "dates")).toBe(
      "Hùng rủ đi Vũng Tàu 2N1Đ nè! Chạm link chọn ngày bạn đi được, không cần đăng ký: L",
    );
    // Tên kèo hay bắt đầu bằng "Đi": không lặp "đi Đi" (AC-02.9).
    for (const kind of ["dates", "closed"] as const) {
      for (const title of ["Đi Đà Lạt", "đi  Đà Lạt", "ĐI Đà Lạt"])
        expect(inviteText("fun", "Tính", title, "L", kind)).toMatch(/^Tính rủ đi Đà Lạt nè!/);
      expect(inviteText("fun", "Tính", "Điện Biên", "L", kind)).toMatch(
        /^Tính rủ đi Điện Biên nè!/,
      );
      expect(inviteText("fun", "Tính", "Đi", "L", kind)).toMatch(/^Tính rủ đi Đi nè!/);
      // Emoji đứng đầu tên kèo: vẫn bỏ chữ "Đi", giữ emoji.
      for (const [title, shown] of [
        ["🌲 Đi Đà Lạt", "🌲 Đà Lạt"],
        ["🏖️đi Vũng Tàu", "🏖️Vũng Tàu"],
        ["👨‍👩‍👧 Đi Huế", "👨‍👩‍👧 Huế"],
        ["Điền kinh Đà Lạt", "Điền kinh Đà Lạt"],
        ["🌲 Điền kinh", "🌲 Điền kinh"],
        ["2 Đi 1 Về", "2 Đi 1 Về"],
        ["Hè đi biển", "Hè đi biển"],
      ])
        expect(inviteText("fun", "Tính", title, "L", kind)).toContain(`rủ đi ${shown} nè!`);
    }
    expect(inviteText("short", "Tính", "Đi Đà Lạt", "L", "dates")).toMatch(/^Kèo Đi Đà Lạt,/);
    const has = { dates: "chọn ngày", places: "chọn nơi đi và ngày", closed: "xem ngày đi" };
    for (const kind of ["dates", "places", "closed"] as const) {
      for (const style of ["fun", "polite", "short"] as const) {
        const text = inviteText(style, "Hùng", "Vũng Tàu 2N1Đ", "L", kind);
        expect(text).toMatch(/Vũng Tàu 2N1Đ.*: L$/);
        expect(text).toContain(has[kind]);
        if (kind === "closed") expect(text).not.toContain("chọn"); // US-36: không còn gì để chọn
        if (style !== "fun") expect(text).not.toMatch(/(^|\s)(nè|nha)/u);
      }
    }
    expect(voteReminder(["Khoa"], "Đi Tết", "L", "places")).toContain("chưa chọn nơi đi và ngày");
    expect(voteReminder(["Khoa"], "Vũng Tàu 2N1Đ", "L", "dates")).toBe(
      "Còn Khoa chưa chọn ngày cho kèo Vũng Tàu 2N1Đ nè! Chạm link chọn ngày bạn đi được, 1 phút thôi: L",
    );
    expect(() => voteReminder([], "x", "L", "dates")).toThrow(RangeError);
    expect(() => groupReminder({ ...base, debtors: [], kind: "pay", style: "short" })).toThrow(
      RangeError,
    );
  });
});

describe("can() — bảng quyền PRD R9", () => {
  const ctx = (over: Partial<PermissionContext>): PermissionContext => ({
    viewerId: "mai",
    creatorId: "hung",
    tripStatus: "voting",
    ...over,
  });
  const roles = {
    creator: "hung",
    recorder: "linh",
    payer: "tuan",
    other: "mai",
    outsider: null,
  } as const;

  it("người chưa chọn tên không làm được gì", () => {
    for (const action of ["vote", "createExpense", "viewAccountNumbers", "remindVote"] as const) {
      expect(can(action, ctx({ viewerId: null }))).toBe(false);
    }
  });
  it("vote chỉ khi đang vote", () => {
    expect(can("vote", ctx({}))).toBe(true);
    expect(can("vote", ctx({ tripStatus: "closed" }))).toBe(false);
  });
  it("sửa kèo, chốt, mở lại vote: chỉ người tạo, đúng trạng thái", () => {
    expect(can("editTrip", ctx({ viewerId: "hung" }))).toBe(true);
    expect(can("closeTrip", ctx({ viewerId: "hung" }))).toBe(true);
    expect(can("closeTrip", ctx({}))).toBe(false);
    expect(can("editTrip", ctx({ viewerId: "hung", tripStatus: "closed" }))).toBe(false);
    expect(can("reopenVoting", ctx({ viewerId: "hung", tripStatus: "closed" }))).toBe(true);
    expect(can("reopenVoting", ctx({ viewerId: "hung" }))).toBe(false);
    expect(can("reopenVoting", ctx({ tripStatus: "closed" }))).toBe(false);
  });
  it("sửa/xóa khoản chi: người ghi, người trả, người tạo", () => {
    const expense = { createdById: roles.recorder, payerId: roles.payer };
    expect(can("editExpense", ctx({ viewerId: roles.creator, expense }))).toBe(true);
    expect(can("editExpense", ctx({ viewerId: roles.recorder, expense }))).toBe(true);
    expect(can("editExpense", ctx({ viewerId: roles.payer, expense }))).toBe(true);
    expect(can("editExpense", ctx({ viewerId: roles.other, expense }))).toBe(false);
    expect(can("editExpense", ctx({ viewerId: roles.outsider, expense }))).toBe(false);
    expect(can("editExpense", ctx({ viewerId: roles.creator }))).toBe(false);
  });
  it("đánh dấu chuyển / nhận / nhắc theo dòng", () => {
    const line = { fromId: "khoa", toId: "hung" };
    expect(can("markSent", ctx({ viewerId: "khoa", line }))).toBe(true);
    expect(can("markSent", ctx({ viewerId: "hung", line }))).toBe(false);
    expect(can("markReceived", ctx({ viewerId: "hung", line }))).toBe(true);
    expect(can("markReceived", ctx({ viewerId: "linh", line }))).toBe(false);
    expect(can("remindDebt", ctx({ viewerId: "hung", line }))).toBe(true);
    expect(can("markSent", ctx({ viewerId: "khoa" }))).toBe(false);
  });
  it("hoàn tác: người đã ghi; chưa nhận được: người nhận, chỉ lần 'sent' chưa hủy", () => {
    const sent = { recordedById: "khoa", toId: "hung", method: "sent" as const, voided: false };
    expect(can("voidPayment", ctx({ viewerId: "khoa", payment: sent }))).toBe(true);
    expect(can("voidPayment", ctx({ viewerId: "hung", payment: sent }))).toBe(false);
    expect(can("disputePayment", ctx({ viewerId: "hung", payment: sent }))).toBe(true);
    expect(can("disputePayment", ctx({ viewerId: "khoa", payment: sent }))).toBe(false);
    expect(can("disputePayment", ctx({ viewerId: "nam", payment: sent }))).toBe(false);
    const received = { ...sent, recordedById: "hung", method: "received" as const };
    expect(can("disputePayment", ctx({ viewerId: "hung", payment: received }))).toBe(false);
    expect(can("voidPayment", ctx({ viewerId: "hung", payment: received }))).toBe(true);
    expect(can("voidPayment", ctx({ viewerId: "khoa", payment: { ...sent, voided: true } }))).toBe(
      false,
    );
  });
  it("thành viên: thêm khoản, xem số TK, nhập TK của mình, nhắc vote", () => {
    for (const action of [
      "createExpense",
      "viewAccountNumbers",
      "editOwnPayoutAccount",
      "remindVote",
    ] as const) {
      expect(can(action, ctx({}))).toBe(true);
    }
  });
});

describe("R12 — 24 giờ và cảnh báo 48 giờ", () => {
  const now = new Date("2026-11-25T12:00:00.000Z");
  const hoursAgo = (h: number, m = 0) =>
    new Date(now.getTime() - (h * 60 + m) * 60_000).toISOString();

  it("canEditPayoutAccount: máy tạo tên được ngay; máy gắn vào tên có sẵn đợi đủ 24 giờ", () => {
    expect(canEditPayoutAccount({ claimedVia: "created", claimedAt: hoursAgo(0) }, now)).toEqual({
      ok: true,
    });
    expect(
      canEditPayoutAccount({ claimedVia: "claimed", claimedAt: hoursAgo(23, 59) }, now),
    ).toEqual({
      ok: false,
      allowedAt: new Date(now.getTime() + 60_000).toISOString(),
    });
    expect(canEditPayoutAccount({ claimedVia: "claimed", claimedAt: hoursAgo(24) }, now)).toEqual({
      ok: true,
    });
    expect(() => canEditPayoutAccount({ claimedVia: "claimed", claimedAt: "x" }, now)).toThrow(
      RangeError,
    );
  });

  it("recentWarning: đổi < 48 giờ → changed; lưu từ máy claimed < 48 giờ → new_device; cả hai → changed", () => {
    const acc = (over: Partial<Parameters<typeof recentWarning>[0]>) => ({
      changedAt: null,
      savedFromClaimedDevice: false,
      updatedAt: hoursAgo(1),
      ...over,
    });
    expect(recentWarning(acc({ changedAt: hoursAgo(47, 59) }), now)).toEqual({
      reason: "changed",
      at: hoursAgo(47, 59),
    });
    expect(
      recentWarning(acc({ changedAt: hoursAgo(48, 1), updatedAt: hoursAgo(48, 1) }), now),
    ).toBeNull();
    expect(recentWarning(acc({}), now)).toBeNull();
    // Tên bị xóa rồi lập lại: tính theo lần lưu tài khoản hoặc lần dùng lại tên, cái nào còn trong 48 giờ.
    const old = hoursAgo(72);
    expect(recentWarning(acc({ updatedAt: hoursAgo(1), nameReusedAt: old }), now)?.reason).toBe(
      "name_reused",
    );
    expect(recentWarning(acc({ updatedAt: old, nameReusedAt: hoursAgo(1) }), now)?.reason).toBe(
      "name_reused",
    );
    expect(recentWarning(acc({ updatedAt: old, nameReusedAt: old }), now)).toBeNull();
    expect(
      recentWarning(acc({ savedFromClaimedDevice: true, updatedAt: hoursAgo(47, 59) }), now),
    ).toEqual({
      reason: "new_device",
      at: hoursAgo(47, 59),
    });
    expect(
      recentWarning(acc({ savedFromClaimedDevice: true, updatedAt: hoursAgo(48) }), now),
    ).toBeNull();
    expect(
      recentWarning(acc({ changedAt: hoursAgo(2), savedFromClaimedDevice: true }), now)?.reason,
    ).toBe("changed");
  });

  it("nhãn 'mới': < 48 giờ, không bao giờ cho người tạo", () => {
    expect(isNewMember({ joinedAt: hoursAgo(47, 59), isCreator: false }, now)).toBe(true);
    expect(isNewMember({ joinedAt: hoursAgo(48, 1), isCreator: false }, now)).toBe(false);
    expect(isNewMember({ joinedAt: hoursAgo(1), isCreator: true }, now)).toBe(false);
  });
});

describe("activityText", () => {
  const nameOf = (id: string) => MEMBERS.find((m) => m.id === id)?.name ?? "?";
  it("đủ mọi loại sự kiện, không có số TK", () => {
    const pay = { fromId: "khoa", toId: "hung", amountVnd: 870_000, method: "sent" as const };
    const texts = [
      activityText({ kind: "trip_created", actorId: "hung" }, nameOf),
      activityText({ kind: "trip_updated", actorId: "hung" }, nameOf),
      activityText({ kind: "trip_closed", actorId: "hung" }, nameOf),
      activityText({ kind: "trip_reopened", actorId: "hung" }, nameOf),
      activityText({ kind: "member_joined", actorId: "nam" }, nameOf),
      activityText({ kind: "member_new_device", actorId: "tuan" }, nameOf),
      activityText(
        {
          kind: "expense_created",
          actorId: "linh",
          payload: { title: "Cà phê", amountVnd: 140_000 },
        },
        nameOf,
      ),
      activityText(
        { kind: "expense_updated", actorId: "tuan", payload: { title: "Bia", amountVnd: 600_000 } },
        nameOf,
      ),
      activityText(
        {
          kind: "expense_updated",
          actorId: "tuan",
          payload: { title: "Bia", amountVnd: 700_000, beforeVnd: 600_000 },
        },
        nameOf,
      ),
      activityText(
        { kind: "expense_deleted", actorId: "hung", payload: { title: "Bia", amountVnd: 600_000 } },
        nameOf,
      ),
      activityText({ kind: "payment_recorded", actorId: "khoa", payload: pay }, nameOf),
      activityText(
        { kind: "payment_recorded", actorId: "hung", payload: { ...pay, method: "received" } },
        nameOf,
      ),
      activityText({ kind: "payment_voided", actorId: "khoa", payload: pay }, nameOf),
      activityText({ kind: "payment_disputed", actorId: "hung", payload: pay }, nameOf),
      activityText(
        { kind: "account_saved", actorId: "hung", payload: { bankName: "MB Bank" } },
        nameOf,
      ),
      activityText({ kind: "account_deleted", actorId: "hung" }, nameOf),
      activityText(
        { kind: "trip_pin_updated", actorId: "linh", payload: { note: true, album: true } },
        nameOf,
      ),
    ];
    expect(texts).toEqual([
      "Hùng tạo kèo",
      "Hùng sửa kèo",
      "Hùng chốt kèo",
      "Hùng mở lại để cả nhóm chọn ngày",
      "Nam vào kèo",
      "Tuấn vừa mở kèo trên một máy khác",
      `Linh thêm khoản Cà phê 140.000${NBSP}₫`,
      "Tuấn sửa khoản Bia",
      `Tuấn sửa khoản Bia: 600.000${NBSP}₫ → 700.000${NBSP}₫`,
      "Hùng đã xóa khoản Bia",
      `Khoa đánh dấu đã chuyển 870.000${NBSP}₫ cho Hùng`,
      `Hùng đánh dấu đã nhận 870.000${NBSP}₫ từ Khoa`,
      `Khoa hoàn tác lần chuyển 870.000${NBSP}₫ từ Khoa cho Hùng`,
      `Hùng báo chưa nhận được 870.000${NBSP}₫ từ Khoa`,
      "Hùng vừa lưu tài khoản nhận tiền (MB Bank)",
      "Hùng vừa xóa tài khoản nhận tiền",
      "Linh cập nhật ghi chú và link album ảnh",
    ]);
  });
});
