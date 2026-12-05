import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db/client";
import { Slug } from "@/lib/schemas";

// Thẻ xem trước khi dán link vào Zalo (kiến trúc D2): chỉ tên kèo và người rủ, không có tiền hay số TK.
// Không phụ thuộc người xem nên được cache vài phút.
export async function tripMeta(
  slug: string,
): Promise<{ title: string; creatorName: string } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`trip-meta:${slug}`);
  if (!Slug.safeParse(slug).success) return null;
  const { data: trip } = await db()
    .from("trips")
    .select("title, creator_member_id")
    .eq("slug", slug)
    .maybeSingle();
  if (!trip) return null;
  const { data: creator } = await db()
    .from("members")
    .select("display_name")
    .eq("id", trip.creator_member_id)
    .maybeSingle();
  return { title: trip.title as string, creatorName: (creator?.display_name as string) ?? "" };
}
