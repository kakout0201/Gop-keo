import { randomBytes } from "node:crypto";
import { inject, vi } from "vitest";
import { fakeCookies, fakeHeaders } from "./helpers/request";

// Biến môi trường trỏ Supabase LOCAL (khóa demo của CLI), IP_HASH_SECRET ngẫu nhiên mỗi lần chạy.
const sb = inject("supabase");
process.env.SUPABASE_URL = sb.apiUrl;
process.env.SUPABASE_SERVICE_ROLE_KEY = sb.serviceRoleKey;
process.env.IP_HASH_SECRET = randomBytes(32).toString("base64url");
process.env.APP_URL = "https://gopkeo.test";

vi.mock("next/headers", () => ({
  cookies: async () => fakeCookies,
  headers: async () => fakeHeaders(),
}));

// Test gọi thẳng getTripView, không có request của Next: connection() không làm gì.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

vi.mock("next/cache", () => ({
  cacheLife: () => {},
  cacheTag: () => {},
  revalidatePath: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}));
