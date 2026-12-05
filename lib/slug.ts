import { randomBytes } from "node:crypto";

const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// Link kèo là "chìa khóa" (kiến trúc D2): 16 ký tự base62 ngẫu nhiên ≈ 95 bit. Loại byte ≥ 248 để không lệch phân bố.
export function randomSlug(length = 16): string {
  let out = "";
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 248 && out.length < length) out += BASE62[byte % 62];
    }
  }
  return out;
}
