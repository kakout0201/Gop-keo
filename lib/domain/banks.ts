// Danh sách ngân hàng hỗ trợ VietQR (Napas 247), lọc transferSupported = 1.
// Nguồn: https://api.vietqr.io/v2/banks — chụp ngày 2026-12-05. Chỉ dữ liệu công khai (BIN, tên ngắn).
// Cập nhật: tải lại nguồn, giữ định dạng { bin, shortName, name }. Riêng 970422 đổi "MBBank" → "MB Bank" theo
// cách gọi ở đặc tả (AC-13.1, AC-23.5).

import { nameKey } from "./text";

export type Bank = { bin: string; shortName: string; name: string };

export const BANKS: readonly Bank[] = [
  { bin: "970425", shortName: "ABBANK", name: "Ngân hàng TMCP An Bình" },
  { bin: "970416", shortName: "ACB", name: "Ngân hàng TMCP Á Châu" },
  {
    bin: "970405",
    shortName: "Agribank",
    name: "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam",
  },
  { bin: "970409", shortName: "BacABank", name: "Ngân hàng TMCP Bắc Á" },
  { bin: "970438", shortName: "BaoVietBank", name: "Ngân hàng TMCP Bảo Việt" },
  { bin: "970418", shortName: "BIDV", name: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam" },
  {
    bin: "546034",
    shortName: "CAKE",
    name: "TMCP Việt Nam Thịnh Vượng - Ngân hàng số CAKE by VPBank",
  },
  {
    bin: "970444",
    shortName: "CBBank",
    name: "Ngân hàng Thương mại trách nhiệm hữu hạn một thành viên Ngoại thương Công nghệ số (Vietcombank Neo Limited)",
  },
  { bin: "422589", shortName: "CIMB", name: "Ngân hàng TNHH MTV CIMB Việt Nam" },
  { bin: "970446", shortName: "COOPBANK", name: "Ngân hàng Hợp tác xã Việt Nam" },
  { bin: "970431", shortName: "Eximbank", name: "Ngân hàng TMCP Xuất Nhập khẩu Việt Nam" },
  { bin: "970437", shortName: "HDBank", name: "Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh" },
  { bin: "970434", shortName: "IndovinaBank", name: "Ngân hàng TNHH Indovina" },
  { bin: "668888", shortName: "KBank", name: "Ngân hàng Đại chúng TNHH Kasikornbank" },
  { bin: "970452", shortName: "KienLongBank", name: "Ngân hàng TMCP Kiên Long" },
  {
    bin: "970463",
    shortName: "KookminHCM",
    name: "Ngân hàng Kookmin - Chi nhánh Thành phố Hồ Chí Minh",
  },
  { bin: "970462", shortName: "KookminHN", name: "Ngân hàng Kookmin - Chi nhánh Hà Nội" },
  { bin: "970449", shortName: "LPBank", name: "Ngân hàng TMCP Lộc Phát Việt Nam" },
  { bin: "970422", shortName: "MB Bank", name: "Ngân hàng TMCP Quân đội" },
  { bin: "970414", shortName: "MBV", name: "Ngân hàng TNHH MTV Việt Nam Hiện Đại" },
  { bin: "971025", shortName: "MoMo", name: "CTCP Dịch Vụ Di Động Trực Tuyến" },
  { bin: "970426", shortName: "MSB", name: "Ngân hàng TMCP Hàng Hải" },
  {
    bin: "971032",
    shortName: "MVAS",
    name: "Trung tâm Dịch vụ số Mobifone – Chi nhánh Tổng Công ty viễn thông Mobifone",
  },
  { bin: "970428", shortName: "NamABank", name: "Ngân hàng TMCP Nam Á" },
  { bin: "970419", shortName: "NCB", name: "Ngân hàng TMCP Quốc Dân" },
  { bin: "970448", shortName: "OCB", name: "Ngân hàng TMCP Phương Đông" },
  { bin: "970430", shortName: "PGBank", name: "Ngân hàng TMCP Thịnh vượng và Phát triển" },
  { bin: "970412", shortName: "PVcomBank", name: "Ngân hàng TMCP Đại Chúng Việt Nam" },
  { bin: "971133", shortName: "PVcomBank Pay", name: "Ngân hàng số PVcomBank" },
  { bin: "970403", shortName: "Sacombank", name: "Ngân hàng TMCP Sài Gòn Tài Lộc" },
  { bin: "970400", shortName: "SaigonBank", name: "Ngân hàng TMCP Sài Gòn Công Thương" },
  { bin: "970429", shortName: "SCB", name: "Ngân hàng TMCP Sài Gòn" },
  { bin: "970440", shortName: "SeABank", name: "Ngân hàng TMCP Đông Nam Á" },
  { bin: "970443", shortName: "SHB", name: "Ngân hàng TMCP Sài Gòn - Hà Nội" },
  { bin: "970424", shortName: "ShinhanBank", name: "Ngân hàng TNHH MTV Shinhan Việt Nam" },
  { bin: "970407", shortName: "Techcombank", name: "Ngân hàng TMCP Kỹ thương Việt Nam" },
  {
    bin: "963388",
    shortName: "Timo",
    name: "Ngân hàng số Timo by Ban Viet Bank (Timo by Ban Viet Bank)",
  },
  { bin: "970423", shortName: "TPBank", name: "Ngân hàng TMCP Tiên Phong" },
  {
    bin: "546035",
    shortName: "Ubank",
    name: "TMCP Việt Nam Thịnh Vượng - Ngân hàng số Ubank by VPBank",
  },
  { bin: "970441", shortName: "VIB", name: "Ngân hàng TMCP Quốc tế Việt Nam" },
  { bin: "970427", shortName: "VietABank", name: "Ngân hàng TMCP Việt Á" },
  { bin: "970433", shortName: "VietBank", name: "Ngân hàng TMCP Việt Nam Thương Tín" },
  { bin: "970454", shortName: "VietCapitalBank", name: "Ngân hàng TMCP Bản Việt" },
  { bin: "970436", shortName: "Vietcombank", name: "Ngân hàng TMCP Ngoại Thương Việt Nam" },
  { bin: "970415", shortName: "VietinBank", name: "Ngân hàng TMCP Công thương Việt Nam" },
  { bin: "970432", shortName: "VPBank", name: "Ngân hàng TMCP Việt Nam Thịnh Vượng" },
  { bin: "970457", shortName: "Woori", name: "Ngân hàng TNHH MTV Woori Việt Nam" },
  { bin: "971101", shortName: "ZaloPay", name: "Ví điện tử ZaloPay" },
];

const byBin = new Map(BANKS.map((bank) => [bank.bin, bank]));

// 8 ngân hàng hay dùng, thứ tự do chủ dự án chọn: VCB, MB, TCB, ACB, BIDV, VietinBank, VPBank, TPBank.
export const POPULAR_BANKS: readonly Bank[] = [
  "970436",
  "970422",
  "970407",
  "970416",
  "970418",
  "970415",
  "970432",
  "970423",
].map((bin) => byBin.get(bin)!);

// Mã và tên quen không suy ra được từ tên ngắn. "bvb" chỉ cả Bảo Việt lẫn Bản Việt: hiện cả hai để người dùng chọn.
const ALIASES: Record<string, string[]> = {
  "970436": ["vcb", "ngoaithuong"],
  "970422": ["mb", "mbb", "quandoi"],
  "970407": ["tcb", "kythuong"],
  "970415": ["ctg", "vtb", "icb", "congthuong"],
  "970432": ["vpb"],
  "970423": ["tpb"],
  "970403": ["stb"],
  "970431": ["eib"],
  "970437": ["hdb"],
  "970449": ["lpb", "lienviet"],
  "970440": ["ssb"],
  "970428": ["nab"],
  "970433": ["vbb"],
  "970438": ["bvb"],
  "970454": ["bvb", "vccb"],
  "970400": ["sgb"],
};

// Tìm không dấu, bỏ khoảng trắng. Đúng mã/tên quen trước, rồi tên bắt đầu bằng, tên chứa, cuối cùng là tên đầy đủ;
// cùng hạng thì ngân hàng phổ biến trước. `sure` = kết quả duy nhất đủ chắc để Enter chọn luôn (sai BIN là sai người nhận).
export function searchBanks(query: string): { banks: Bank[]; sure?: Bank } {
  const q = nameKey(query);
  if (!q) return { banks: [] };
  const rank = ({ bin, shortName, name }: Bank) => {
    const short = nameKey(shortName);
    const keys = [short, ...(ALIASES[bin] ?? [])];
    if (keys.includes(q)) return 0;
    if (keys.some((k) => k.startsWith(q))) return 1;
    if (short.includes(q)) return 2;
    return nameKey(name).includes(q) ? 3 : 4;
  };
  const popular = (bank: Bank) => (POPULAR_BANKS.includes(bank) ? 0 : 1);
  const found = BANKS.map((bank) => ({ bank, r: rank(bank) }))
    .filter((x) => x.r < 4)
    .sort((a, b) => a.r - b.r || popular(a.bank) - popular(b.bank));
  const exact = found.filter((x) => x.r === 0);
  const only = exact.length > 0 ? exact : found;
  return {
    banks: found.slice(0, 12).map((x) => x.bank), // gõ thêm chữ để thu hẹp
    sure: only.length === 1 ? only[0].bank : undefined,
  };
}

export function findBank(bin: string): Bank | undefined {
  return byBin.get(bin);
}

export function isKnownBankBin(bin: string): boolean {
  return byBin.has(bin);
}
