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
] as const;

export async function fingerprint(sql: Sql, tripId: string): Promise<string> {
  const parts: string[] = [];
  for (const table of TRIP_TABLES) {
    const column = table === "trips" ? "id" : "trip_id";
    const [row] = await sql<{ h: string | null }[]>`
      select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h
      from ${sql(table)} t where ${sql(column)} = ${tripId}`;
    parts.push(`${table}:${row.h}`);
  }
  const [devices] = await sql<{ n: number }[]>`select count(*)::int as n from devices`;
  const [hits] = await sql<{ n: number }[]>`select count(*)::int as n from rate_limit_hits`;
  parts.push(`devices:${devices.n}`, `rate_limit_hits:${hits.n}`);
  return parts.join(";");
}
