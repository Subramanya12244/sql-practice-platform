/**
 * Regression P1 #9 (security/regression brief 2026-12-25): progress import on /settings rejects a bad file whole, a good file
 * merges, and Reset progress clears this browser. No account (this build has no Supabase project).
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p1-progress.spec.ts
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const KEY = "sqlp.public.progress";
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);

/** What this browser already holds before an import: one solved question, one active day. */
const EXISTING = {
  version: 1,
  questions: { "2": { attempts: 3, solvedAt: "2026-11-01T10:00:00.000Z" } },
  activeDays: ["2026-11-01"],
};

async function openSettings(page: Page, seed: unknown = EXISTING) {
  await page.addInitScript(([k, v]) => {
    // Seed once per test (not on every navigation), so a reset is not undone by the next page load.
    if (!sessionStorage.getItem("df.test.seeded")) { localStorage.setItem(k, v); sessionStorage.setItem("df.test.seeded", "1"); }
  }, [KEY, JSON.stringify(seed)] as const);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Import progress" })).toBeVisible();
}

const fileInput = (page: Page) => page.getByRole("button", { name: "Import progress" }).locator("xpath=following-sibling::input[@type='file'][1]");
const choose = (page: Page, name: string, text: string) =>
  fileInput(page).setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text, "utf8") });

const BAD: { name: string; text: string; error: RegExp }[] = [
  { name: "broken.json", text: '{"version": 1, "questions": {', error: /That file is not valid JSON, so it is not a progress export\./ },
  { name: "empty-object.json", text: "{}", error: /its version is missing or unknown\)\. Nothing was imported\./ },
  { name: "version-2.json", text: JSON.stringify({ version: 2, questions: {} }), error: /This file was made by a newer version of DataForge than this one\. Nothing was imported\./ },
  {
    name: "negative-attempts.json",
    text: JSON.stringify({ version: 1, questions: { "1": { attempts: -1, solvedAt: "2026-12-01T00:00:00.000Z" }, "3": { attempts: 1, solvedAt: "2026-12-01T00:00:00.000Z" } }, activeDays: ["2026-12-01"] }),
    error: /The "questions" section is damaged\. Nothing was imported\./,
  },
];

test.describe("progress import and reset (/settings)", () => {
  test.beforeEach(({ page }) => { page.on("dialog", (d) => void d.accept()); });

  for (const bad of BAD) {
    test(`a bad file is rejected whole: ${bad.name}`, async ({ page }) => {
      await openSettings(page);
      const before = await stored(page);
      await choose(page, bad.name, bad.text);
      await expect(page.getByRole("alert").filter({ hasText: bad.error })).toBeVisible();
      // No confirm panel, nothing written: the stored record is byte-for-byte what it was.
      await expect(page.getByRole("group", { name: "Confirm import" })).toHaveCount(0);
      await page.waitForTimeout(500);
      expect(await stored(page)).toBe(before);
    });
  }

  test("a good file asks first, then Merge keeps both sides", async ({ page }) => {
    await openSettings(page);
    const good = { version: 1, questions: { "1": { attempts: 2, solvedAt: "2026-12-01T09:00:00.000Z" } }, activeDays: ["2026-12-01"] };
    await choose(page, "backup.json", JSON.stringify(good));
    const confirm = page.getByRole("group", { name: "Confirm import" });
    await expect(confirm).toContainText("Import backup.json?");
    await expect(confirm).toContainText("1 solved question");
    await confirm.getByRole("button", { name: "Merge (recommended)" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Merged\./ })).toHaveText("Merged. You now have 2 solved questions and 2 active days in this browser.");
    const p = JSON.parse((await stored(page)) ?? "{}") as { questions: Record<string, { solvedAt?: string }>; activeDays: string[] };
    expect(Object.keys(p.questions).sort()).toEqual(["1", "2"]);
    expect([...p.activeDays].sort()).toEqual(["2026-11-01", "2026-12-01"]);
  });

  test("Cancel on the confirm panel imports nothing", async ({ page }) => {
    await openSettings(page);
    const before = await stored(page);
    await choose(page, "backup.json", JSON.stringify({ version: 1, questions: { "1": { attempts: 1, solvedAt: "2026-12-01T09:00:00.000Z" } } }));
    const confirm = page.getByRole("group", { name: "Confirm import" });
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toHaveCount(0);
    expect(await stored(page)).toBe(before);
  });

  test("Reset progress clears this browser and survives a reload", async ({ page }) => {
    await openSettings(page);
    await page.getByRole("button", { name: "Reset progress in this browser" }).click();
    const panel = page.getByRole("group", { name: "Reset progress" });
    await expect(panel).toContainText("Reset all progress in this browser? This cannot be undone.");
    await panel.getByRole("button", { name: "Reset progress", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Progress in this browser was reset." })).toBeVisible();
    await expect.poll(async () => {
      const p = JSON.parse((await stored(page)) ?? "{}") as { questions?: Record<string, unknown>; activeDays?: string[] };
      return Object.keys(p.questions ?? {}).length + (p.activeDays?.length ?? 0);
    }).toBe(0);
    await page.reload();
    const p = JSON.parse((await stored(page)) ?? "{}") as { questions?: Record<string, unknown> };
    expect(Object.keys(p.questions ?? {})).toEqual([]);
  });
});
