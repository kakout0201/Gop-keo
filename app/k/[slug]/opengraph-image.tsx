import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { afterDi } from "@/lib/domain/reminders";
import { tripMeta } from "@/lib/trip-meta";
import { ogText } from "@/lib/view/og-text";

// Ảnh xem trước khi dán link kèo vào Zalo/Messenger. Ai có link đều xem được: chỉ dùng tripMeta (tên kèo, người rủ,
// trạng thái), không bao giờ có số tiền, số TK hay khoản nợ.
export const alt = "Góp Kèo: lên kèo đi chơi và chia tiền";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (subset: string) =>
  readFile(join(process.cwd(), `assets/fonts/nunito-${subset}-800-normal.woff`));

export default async function OgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = await tripMeta(slug);
  if (!meta) return new Response(null, { status: 404 });
  const title = afterDi(ogText(meta.title, "Kèo đi chơi"));
  const [latin, vietnamese] = await Promise.all([font("latin"), font("vietnamese")]);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#fff7ee",
        color: "#2a1d14",
        fontFamily: "Nunito, NunitoVi",
      }}
    >
      <div style={{ fontSize: 44, color: "#b4441f" }}>Góp Kèo</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 44, color: "#6b5546" }}>
          {`${ogText(meta.creatorName, "Bạn của bạn")} rủ đi`}
        </div>
        <div
          style={{
            display: "block",
            fontSize: title.length > 36 ? 72 : 88,
            lineHeight: 1.15,
            lineClamp: 3,
            wordBreak: "break-word",
          }}
        >
          {title}
        </div>
      </div>
      <div style={{ display: "flex" }}>
        <div
          style={{ fontSize: 40, padding: "14px 32px", borderRadius: 999, background: "#ffe3cc" }}
        >
          {ogText(meta.status, "Đã chốt")}
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Nunito", data: latin, weight: 800 },
        { name: "NunitoVi", data: vietnamese, weight: 800 },
      ],
      // Mặc định là "immutable" một năm; trạng thái kèo thì đổi khi chốt.
      headers: { "cache-control": "public, max-age=300, s-maxage=300" },
    },
  );
}
