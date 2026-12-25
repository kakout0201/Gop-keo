import { assertVnd } from "./money";
import type { MemberId, Payment, TransferLine } from "./types";

// Kế hoạch chuyển tiền gộp nợ (PRD R5, kiến trúc D4). Hàm thuần, tất định: cùng đầu vào → cùng kết quả,
// không phụ thuộc thứ tự mảng đầu vào.
//
// D = người nợ theo |số dư| giảm dần, C = người được nợ theo số dư giảm dần; hòa → vào kèo trước đứng trước.
// fit: mỗi người nợ giao hết cho người được nợ đầu tiên còn đủ chỗ; không ai đủ thì rải theo thứ tự C.
// 1. P0 = fit(số dư)                                  — kế hoạch gốc
// 2. Giữ cặp đã trả (net > 0, d ∈ D, c ∈ C), theo lần chuyển đầu tiên: L += min(net, còn nợ, còn nhận)
// 3. Theo P0: L += min(P0 − phần đã giữ, còn nợ, còn nhận)
// 4. fit phần còn lại
// 5. Mỗi cặp: còn = L − net; > 0 → dòng pay d→c; < 0 → dòng refund c→d.

export type PlanInput = {
  balances: ReadonlyMap<MemberId, number>;
  payments: readonly Payment[];
  joinOrder: ReadonlyMap<MemberId, number>;
};

type Remaining = Map<MemberId, number>;
type Ledger = Map<string, number>;

const key = (from: MemberId, to: MemberId) => `${from}\u0000${to}`;

// Số tiền theo khóa; khóa chưa có nghĩa là 0.
const at = (map: ReadonlyMap<string, number>, k: string) => map.get(k) ?? 0;

// Chỉ gọi với amount > 0.
function addTo(ledger: Ledger, k: string, amount: number) {
  ledger.set(k, at(ledger, k) + amount);
}

export function planTransfers({ balances, payments, joinOrder }: PlanInput): TransferLine[] {
  const order = (id: MemberId) => {
    const value = joinOrder.get(id);
    if (value === undefined) throw new RangeError(`Thiếu thứ tự vào kèo của ${id}`);
    return value;
  };

  let total = 0;
  for (const [id, balance] of balances) {
    assertVnd(balance, `số dư của ${id}`);
    order(id);
    total += balance;
  }
  if (total !== 0) throw new RangeError("Tổng số dư phải bằng 0");

  const entries = [...balances];
  const debtors = entries
    .filter(([, b]) => b < 0)
    .sort(([a, x], [b, y]) => x - y || order(a) - order(b))
    .map(([id]) => id);
  const creditors = entries
    .filter(([, b]) => b > 0)
    .sort(([a, x], [b, y]) => y - x || order(a) - order(b))
    .map(([id]) => id);
  const isDebtor = new Set(debtors);
  const isCreditor = new Set(creditors);
  const creditorRank = new Map(creditors.map((id, i) => [id, i]));

  const fresh = (): [Remaining, Remaining] => [
    new Map(debtors.map((id) => [id, -balances.get(id)!])),
    new Map(creditors.map((id) => [id, balances.get(id)!])),
  ];

  const fit = (rd: Remaining, rc: Remaining, ledger: Ledger) => {
    for (const d of debtors) {
      let need = rd.get(d)!;
      if (need === 0) continue;
      const whole = creditors.find((c) => rc.get(c)! >= need);
      const targets = whole ? [whole] : creditors;
      for (const c of targets) {
        if (need === 0) break;
        const give = Math.min(need, rc.get(c)!);
        if (give <= 0) continue;
        addTo(ledger, key(d, c), give);
        rc.set(c, rc.get(c)! - give);
        need -= give;
      }
      rd.set(d, need);
    }
  };

  // 1. Kế hoạch gốc, chỉ từ số dư.
  const p0: Ledger = new Map();
  {
    const [rd, rc] = fresh();
    fit(rd, rc, p0);
  }

  // Lần chuyển còn hiệu lực, ròng theo cặp có hướng.
  const active = payments.filter((p) => !p.voidedAt);
  const gross: Ledger = new Map();
  const firstAt = new Map<string, string>();
  for (const p of active) {
    assertVnd(p.amountVnd, `lần chuyển ${p.id}`);
    const k = key(p.fromId, p.toId);
    addTo(gross, k, p.amountVnd);
    const seen = firstAt.get(k);
    if (seen === undefined || p.createdAt < seen) firstAt.set(k, p.createdAt);
  }
  const net = (from: MemberId, to: MemberId) => at(gross, key(from, to)) - at(gross, key(to, from));

  const [rd, rc] = fresh();
  const plan: Ledger = new Map();
  const take = (d: MemberId, c: MemberId, want: number) => {
    const give = Math.min(want, rd.get(d)!, rc.get(c)!);
    if (give <= 0) return;
    addTo(plan, key(d, c), give);
    rd.set(d, rd.get(d)! - give);
    rc.set(c, rc.get(c)! - give);
  };

  // 2. Giữ cặp đã trả, theo thời điểm chuyển đầu tiên (hòa → thứ tự vào kèo).
  const paidPairs = [...gross.keys()]
    .map((k) => k.split("\u0000") as [MemberId, MemberId])
    .filter(([d, c]) => isDebtor.has(d) && isCreditor.has(c) && net(d, c) > 0)
    .sort(
      ([d1, c1], [d2, c2]) =>
        firstAt.get(key(d1, c1))!.localeCompare(firstAt.get(key(d2, c2))!) ||
        order(d1) - order(d2) ||
        order(c1) - order(c2),
    );
  for (const [d, c] of paidPairs) take(d, c, net(d, c));
  const locked = new Map(plan);

  // 3. Phần còn lại đi theo kế hoạch gốc, trừ phần đã giữ.
  for (const d of debtors) {
    for (const c of creditors) {
      const k = key(d, c);
      take(d, c, at(p0, k) - at(locked, k));
    }
  }

  // 4. Phần dư cuối cùng.
  fit(rd, rc, plan);

  // 5. Dòng theo cặp. Hướng: d→c nếu có kế hoạch, không thì theo chiều tiền đã chuyển ròng.
  const pairs = new Map<string, [MemberId, MemberId]>();
  const orient = (a: MemberId, b: MemberId): [MemberId, MemberId] => {
    if (at(plan, key(a, b)) > 0) return [a, b];
    if (at(plan, key(b, a)) > 0) return [b, a];
    // Ròng = 0 (chuyển rồi hoàn đủ): theo chiều chuyển xảy ra trước, hòa thì ai vào kèo trước. Phải ra cùng một hướng dù gọi
    // (a, b) hay (b, a), không thì một cặp đẻ hai dòng hoàn lại ngược chiều.
    const forward =
      net(a, b) ||
      firstAt.get(key(b, a))!.localeCompare(firstAt.get(key(a, b))!) ||
      order(b) - order(a);
    return forward > 0 ? [a, b] : [b, a];
  };
  for (const k of [...plan.keys(), ...gross.keys()]) {
    const [a, b] = k.split("\u0000") as [MemberId, MemberId];
    const [from, to] = orient(a, b);
    pairs.set(key(from, to), [from, to]);
  }

  const latest = (from: MemberId, to: MemberId) =>
    active
      .filter((p) => p.fromId === from && p.toId === to)
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt) || y.id.localeCompare(x.id))[0];
  const latestDispute = (from: MemberId, to: MemberId) =>
    payments
      .filter(
        (p) => p.fromId === from && p.toId === to && p.voidReason === "disputed" && p.voidedAt,
      )
      .sort((x, y) => y.voidedAt!.localeCompare(x.voidedAt!))[0];

  const withHistory = (line: TransferLine): TransferLine => {
    const last = latest(line.fromId, line.toId);
    if (last) {
      line.lastPayment = {
        id: last.id,
        at: last.createdAt,
        method: last.method,
        recordedById: last.recordedById,
        amountVnd: last.amountVnd,
      };
    }
    const dispute = latestDispute(line.fromId, line.toId);
    if (dispute?.voidedAt && (!last || dispute.voidedAt > last.createdAt)) {
      line.lastDispute = {
        at: dispute.voidedAt,
        amountVnd: dispute.amountVnd,
        markedAt: dispute.createdAt,
      };
    }
    return line;
  };

  const lines: TransferLine[] = [];
  for (const [d, c] of pairs.values()) {
    const l = at(plan, key(d, c));
    const n = net(d, c);
    if (l > 0) {
      // Chuyển ngược chiều (c → d) làm d nợ thêm: remaining có thể lớn hơn kế hoạch.
      const remaining = Math.max(0, l - n);
      lines.push(
        withHistory({
          fromId: d,
          toId: c,
          kind: "pay",
          planVnd: l,
          paidVnd: Math.max(0, l - remaining),
          remainingVnd: remaining,
        }),
      );
    }
    // Đã chuyển thừa so với kế hoạch → người nhận hoàn lại phần thừa.
    const overpaid = at(gross, key(d, c)) - l;
    if (overpaid > 0) {
      const remaining = Math.max(0, n - l);
      lines.push(
        withHistory({
          fromId: c,
          toId: d,
          kind: "refund",
          planVnd: overpaid,
          paidVnd: overpaid - remaining,
          remainingVnd: remaining,
        }),
      );
    }
  }

  // Thứ tự hiển thị: người chuyển theo thứ tự vào kèo; dòng pay trước refund; pay theo thứ tự C, refund theo vào kèo.
  const kindRank = (line: TransferLine) => Number(line.kind === "refund");
  const rank = (line: TransferLine) =>
    line.kind === "pay" ? creditorRank.get(line.toId)! : order(line.toId);
  return lines.sort(
    (x, y) => order(x.fromId) - order(y.fromId) || kindRank(x) - kindRank(y) || rank(x) - rank(y),
  );
}
