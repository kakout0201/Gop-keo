import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
      // "server-only" ném lỗi ngoài React Server; trong test thay bằng module rỗng.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    coverage: {
      provider: "v8",
      include: ["lib/domain/**/*.ts"],
      exclude: ["lib/domain/types.ts", "lib/domain/banks.ts"],
      // Slice 01: logic tiền phủ 100% nhánh, phần còn lại của lib/domain ≥ 90%.
      thresholds: {
        "lib/domain/{split,balances,transfers}.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        "lib/domain/**/*.ts": { branches: 90, functions: 90, lines: 90, statements: 90 },
      },
    },
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/global-setup.ts"],
          setupFiles: ["tests/integration/setup.ts"],
          // Test dùng chung một DB local: chạy tuần tự từng file để giới hạn tần suất không lẫn nhau.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
