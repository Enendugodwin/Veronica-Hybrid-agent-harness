import { expect, test, type Page } from "@playwright/test";

/**
 * The web smoke path.
 *
 * Proves the app actually boots, that a message round-trips through the hybrid
 * engine, and — most importantly — that "on-device only" refuses cloud-only work
 * instead of quietly sending it.
 */

async function signInDemo(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/Veronica is ready/i)).toBeVisible();
}

test("boots, chats, and keeps on-device-only promises", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  await signInDemo(page, `e2e-${Date.now()}@example.com`);

  // Demo mode is labelled, not hidden.
  await expect(page.getByText("Simulated local", { exact: true }).first()).toBeVisible();

  // A normal request round-trips.
  await page.getByRole("button", { name: "Assistant", exact: true }).first().click();
  const composer = page.getByLabel("Message");
  await composer.fill("Summarise this: The quick brown fox jumps over the lazy dog. It was a sunny morning in 2024.");
  await composer.press("Enter");

  await expect(page.getByText(/Summary:/i)).toBeVisible({ timeout: 20_000 });
  // A first-turn summary must run on-device when it is available. Regression guard:
  // counting the just-saved user message as "multi-turn" forced everything to cloud.
  await expect(page.getByText(/On-device \(Gemini Nano\)/).first()).toBeVisible();

  // Now demand local-only and ask for something that cannot run locally.
  await page.getByLabel("Inference mode").selectOption("ONLY_ON_DEVICE");
  await expect(page.getByLabel("Inference mode")).toHaveValue("ONLY_ON_DEVICE");

  await composer.fill("Research the current state of post-quantum TLS adoption");
  await composer.press("Enter");

  await expect(page.getByText(/Could not complete that/i)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/TASK_REQUIRES_CLOUD/)).toBeVisible();
  await expect(page.getByText(/will not send it anywhere/i)).toBeVisible();

  expect(consoleErrors, `unexpected console errors:\n${consoleErrors.join("\n")}`).toEqual([]);
});

test("agent run pauses for approval, then completes", async ({ page }) => {
  await signInDemo(page, `e2e-agent-${Date.now()}@example.com`);

  await page.getByRole("button", { name: "Tasks", exact: true }).first().click();
  const goal = page.getByLabel("Goal");
  await goal.fill("Research on-device inference trade-offs and save the findings");
  await page.getByRole("button", { name: /Plan & run/i }).click();

  // The planner creates a memory-write step; default privacy parks it for approval.
  await expect(page.getByText(/Waiting for approval/i)).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: /^Approve$/ }).first().click();
  await expect(page.getByText(/completed/i).first()).toBeVisible({ timeout: 25_000 });
});
