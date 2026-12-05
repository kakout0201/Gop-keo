import "server-only";
import { db } from "@/lib/db/client";
import type { ErrorCode } from "@/lib/actions/result";

// Gọi một hàm SQL app_* (kiến trúc D10). Hàm trả jsonb { ok: true, ... } hoặc { ok: false, code, ... }.
export type RpcResult<T> =
  ({ ok: true } & T) | ({ ok: false; code: ErrorCode } & Record<string, unknown>);

export async function callRpc<T extends Record<string, unknown>>(
  fn: `app_${string}`,
  args: Record<string, unknown>,
): Promise<RpcResult<T>> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw error;
  return data as RpcResult<T>;
}
