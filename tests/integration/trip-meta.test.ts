import { afterAll, beforeAll, expect, it, vi } from "vitest";
import OgImage from "@/app/k/[slug]/opengraph-image";
import { savePayoutAccount } from "@/lib/actions/accounts";
import { tripMeta } from "@/lib/trip-meta";
import { connectLocalDb, type Sql } from "./helpers/db";
import { actAs, addExpense, crewByAction } from "./helpers/expenses";
import { cleanupTrip, closeInDb, reopenInDb } from "./helpers/trips";

// Giữ lại cây phần tử để đọc đúng chữ sẽ vẽ lên ảnh.
const drawn = vi.hoisted(() => ({ root: null as unknown }));
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(root: unknown) {
      drawn.root = root;
    }
  },
}));
function texts(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  return texts((node as { props?: { children?: unknown } } | null)?.props?.children ?? []);
}

let sql: Sql;
const created: string[] = [];
beforeAll(() => {
  sql = connectLocalDb();
});
afterAll(async () => {
  for (const id of created) await cleanupTrip(sql, id);
  await sql.end();
});

// Thẻ và ảnh xem trước (OG) là công khai với ai có link: chỉ được lấy từ ba trường này.
it("tripMeta chỉ có tên kèo, người rủ, trạng thái; không tiền, không số TK, không giá/tên chỗ", async () => {
  const crew = await crewByAction(sql, ["Hùng", "Tuấn"]);
  const { tripId, slug } = crew.trip;
  created.push(tripId);
  await addExpense(crew, {
    by: "Hùng",
    title: "Tiền phòng",
    amountVnd: 876_543,
    payer: "Hùng",
    split: ["Hùng", "Tuấn"],
  });
  actAs(crew, "Hùng");
  const saved = await savePayoutAccount({
    slug,
    bankBin: "970422",
    accountNumber: "000011112222",
    accountName: "NGUYEN VAN HUNG",
  });
  expect(saved.ok).toBe(true);
  await sql`insert into place_options (trip_id, name, price_per_night_vnd, position)
    values (${tripId}, 'Homestay bí mật', 654321, 6)`;
  await sql`update trips set title = 'Đà Lạt 870k' where id = ${tripId}`;
  await reopenInDb(sql, tripId);
  const open = await tripMeta(slug);
  expect(Object.keys(open!).sort()).toEqual(["creatorName", "status", "title"]);
  expect(open).toMatchObject({ creatorName: "Hùng", status: "Đang chọn ngày đi" });
  await OgImage({ params: Promise.resolve({ slug }) });
  expect(texts(drawn.root)).toEqual(["Góp Kèo", "Hùng rủ đi", "Đà Lạt …", "Đang chọn ngày đi"]);
  expect(JSON.stringify(open)).not.toMatch(/876|₫|Tiền phòng/);

  await sql`update trips set title = 'Đi Đà Lạt' where id = ${tripId}`; // AC-02.9: không lặp "rủ đi / Đi"
  await OgImage({ params: Promise.resolve({ slug }) });
  expect(texts(drawn.root).slice(1, 3)).toEqual(["Hùng rủ đi", "Đà Lạt"]);

  await closeInDb(sql, crew.trip);
  expect((await tripMeta(slug))!.status).toMatch(/^Đã chốt (T\d|CN)[^ ]* [\d–/]+$/);
  await sql`update date_options set destination = 'Đà Lạt 870k 🌲' where trip_id = ${tripId} and id = ${crew.trip.dateOptionIds[0]}`;
  await OgImage({ params: Promise.resolve({ slug }) });
  expect(texts(drawn.root)[3]).toMatch(/^Đã chốt Đà Lạt … · (T\d|CN)[^ ]* [\d–/]+$/);
  expect(await tripMeta("khong-hop-le")).toBeNull();
});
