import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@veronica/contracts": r("./packages/contracts/src/index.ts"),
      "@veronica/prompts": r("./packages/prompts/src/index.ts"),
    },
  },
  test: {
    include: ["packages/**/tests/**/*.test.ts", "tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
