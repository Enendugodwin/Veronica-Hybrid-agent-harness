import { chromium } from "@playwright/test";

/**
 * Live-project smoke check.
 *
 * Unlike the Playwright suite (which is pinned to demo mode), this exercises the
 * real `.env.local` Firebase project: it boots the app, attempts a sign-in, and
 * reports either success or the exact error the user would see.
 *
 *   node scripts/smoke-live.mjs [email] [password]
 */

const email = process.argv[2] ?? `probe-${Date.now()}@example.com`;
const password = process.argv[3] ?? "probe12345";
const base = process.env.VERONICA_URL ?? "http://127.0.0.1:5173";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(String(e)));

await page.goto(base);

const demoBanner = await page.getByText("demo mode", { exact: false }).count();
const modeLabel = demoBanner > 0 ? "demo" : "firebase";
console.log(`mode: ${modeLabel}`);

await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: "Sign in" }).click();

// Either the app opens, or the inline error explains why it could not.
const outcome = await Promise.race([
  page.getByText(/Veronica is ready/i).waitFor({ timeout: 20_000 }).then(() => "signed-in"),
  page.locator("form p").first().waitFor({ timeout: 20_000 }).then(async () => {
    return `error: ${(await page.locator("form p").first().innerText()).trim()}`;
  }),
]).catch(() => "timeout");

console.log(`outcome: ${outcome}`);

if (outcome === "signed-in") {
  // Prove the Firestore path works: send one message and see it persist.
  await page.getByRole("button", { name: "Assistant", exact: true }).first().click();
  const composer = page.getByLabel("Message");
  await composer.fill("Summarise this: the quick brown fox jumps over the lazy dog.");
  await composer.press("Enter");
  await page.waitForTimeout(6_000);
  const body = await page.locator("main").innerText();
  console.log(`assistant-visible: ${/Summary|Could not complete/i.test(body)}`);
  console.log(`body-sample: ${body.replace(/\s+/g, " ").slice(0, 260)}`);
}

if (consoleErrors.length) {
  console.log("console-errors:");
  for (const e of consoleErrors.slice(0, 6)) console.log(`  - ${e}`);
}

await browser.close();
