import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { connectLocalDb, type Sql } from "./helpers/db";

// I-29: mọi hàm trong schema public — anon/authenticated không EXECUTE được, service_role được.
// Tự phủ cả hàm của các slice sau.
let sql: Sql;
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  await sql.end();
});

describe("I-29 quyền hàm SQL", () => {
  it("mọi hàm public: anon/authenticated không EXECUTE, service_role có", async () => {
    const rows = await sql<{ fn: string; anon: boolean; auth: boolean; service: boolean }[]>`
      select p.oid::regprocedure::text as fn,
             has_function_privilege('anon', p.oid, 'execute') as anon,
             has_function_privilege('authenticated', p.oid, 'execute') as auth,
             has_function_privilege('service_role', p.oid, 'execute') as service
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.anon || r.auth).map((r) => r.fn)).toEqual([]);
    const appFunctions = rows.filter((r) => r.fn.startsWith("app_"));
    expect(appFunctions.length).toBeGreaterThanOrEqual(2);
    expect(appFunctions.filter((r) => !r.service).map((r) => r.fn)).toEqual([]);
  });

  it("gọi RPC bằng anon key vào mọi hàm app_* → bị từ chối", async () => {
    const names = await sql<{ name: string }[]>`
      select distinct p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'app\_%'`;
    const { apiUrl, anonKey } = inject("supabase");
    for (const { name } of names) {
      const res = await fetch(`${apiUrl}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      expect([401, 403, 404], name).toContain(res.status);
    }
  });
});
