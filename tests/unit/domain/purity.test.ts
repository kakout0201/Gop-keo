import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// CLAUDE.md: lib/domain là hàm thuần, chạy được cả client lẫn server — không I/O, không next/*, Supabase, server-only.
const dir = join(process.cwd(), "lib", "domain");
const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));

describe("lib/domain thuần", () => {
  it.each(files)("%s chỉ import trong lib/domain", (file) => {
    const source = readFileSync(join(dir, file), "utf8");
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    for (const spec of imports) expect(spec, `${file} import ${spec}`).toMatch(/^\.\//);
    expect(source).not.toMatch(/\b(fetch|process\.env|localStorage|document|window)\b/);
  });
});
