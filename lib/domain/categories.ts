// Phân loại khoản chi (PRD R16). Không bắt buộc: null = không phân loại.
export const CATEGORIES = ["food", "stay", "transport", "fun"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  food: "Ăn uống",
  stay: "Chỗ ở",
  transport: "Đi lại",
  fun: "Vui chơi",
};

// Giá trị lạ (dữ liệu cũ, payload hoạt động) → null.
export const toCategory = (value: unknown): Category | null =>
  CATEGORIES.find((c) => c === value) ?? null;
