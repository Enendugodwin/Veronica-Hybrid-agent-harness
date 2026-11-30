import { defineConfig } from "@playwright/test";

/**
 * E2E harness. The suite runs against the Vite dev server in demo mode: no Firebase
 * project, local storage, simulated inference. That is deliberate — the flows under
 * test (routing, refusals, approvals, memory) are independent of which model answers.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:5173",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -w @veronica/web",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
    timeout: 90_000,
    // Hermetic: never let a developer's real .env.local put the suite on a live
    // project (auth, quotas, and data would all become test dependencies).
    env: { ...process.env, VITE_FORCE_DEMO: "1" },
  },
});
