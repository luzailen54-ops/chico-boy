import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/server-only.ts", import.meta.url)) } },
  test: { environment: "node", include: process.env.RUN_DB_TESTS === "1" ? ["tests/**/*.test.ts"] : ["tests/invoice-visibility.test.ts","tests/access.test.ts","tests/route-sales.test.ts","tests/imports.test.ts","tests/export-guide.test.ts","tests/pos.test.ts","tests/cancellations.test.ts","tests/writeoffs.test.ts","tests/stock-import.test.ts","tests/stock-catalog.test.ts","tests/category-suggestions.test.ts","tests/import-review.test.ts","tests/stock-plan.test.ts","tests/pricing.test.ts","tests/price-floor.test.ts","tests/payments.test.ts","tests/payment-summary.test.ts","tests/pagination.test.ts","tests/report-sort.test.ts","tests/branding.test.ts","tests/backups-movement.test.ts","tests/commercial.test.ts"] },
});
