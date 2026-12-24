import type { Sql } from "./db";

// "Dấu vân" DB của một kèo (05-test-plan §3b): hash nội dung mọi bảng có trip_id, cộng số dòng devices và
// rate_limit_hits. Lỗi thì dấu vân phải giữ nguyên.
const TRIP_TABLES = [
  "trips",
  "members",
  "member_devices",
  "date_options",
  "place_options",
  "date_votes",
  "place_votes",
  "expenses",
  "expense_shares",
  "payout_accounts",
  "payments",
  "trip_events",
  "member_reads",
  "plan_items",
] as const;

// tripOnly: chỉ dữ liệu của kèo — dùng cho action tạo cookie (createTrip, claimMember, joinAsNewMember): máy mới có thể
// được cấp thiết bị (devices + rate_limit_hits create_device:ip) dù action sau đó bị từ chối; dữ liệu kèo vẫn phải giữ nguyên.
export async function fingerprint(
  sql: Sql,
  tripId: string,
  opts: { tripOnly?: boolean } = {},
): Promise<string> {
  const parts: string[] = [];
  for (const table of TRIP_TABLES) {
    const column = table === "trips" ? "id" : "trip_id";
    const [row] = await sql<{ h: string | null }[]>`
      select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h
      from ${sql(table)} t where ${sql(column)} = ${tripId}`;
    parts.push(`${table}:${row.h}`);
  }
  if (opts.tripOnly) return parts.join(";");
  const [devices] = await sql<{ n: number }[]>`select count(*)::int as n from devices`;
  const [hits] = await sql<{ n: number }[]>`select count(*)::int as n from rate_limit_hits`;
  parts.push(`devices:${devices.n}`, `rate_limit_hits:${hits.n}`);
  return parts.join(";");
}
