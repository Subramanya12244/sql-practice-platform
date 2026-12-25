import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Resumable placement check (brief Phase E) in a real browser, desktop and mobile: the draft survives a reload and a browser restart
 * (a new context with the saved storage state), Resume / Start over (confirmed, keyboard only), one result for a double click,
 * corrupted drafts and blocked storage never break the page, nothing is completed and an existing path is kept, and axe finds no
 * serious or critical violation on the intro, the resume offer and the result.
 *
 * Tasks are skipped here (the graders need PGlite / Pyodide and are covered by their own specs); graded resumes are covered by
 * src/test/sitePlacementResume.test.tsx.
 *
 * Run against a dev server: E2E_BASE_URL=http://localhost:4741 npx playwright test e2e/placement.spec.ts
 */
const DRAFT = "df.placement.draft.v1";
const RESULT = "df.placement.v1";
const PROGRESS = "sqlp.public.progress";

const position = (page: Page) => page.getByTestId("placement-position");
const skip = (page: Page) => page.getByRole("button", { name: "Skip: I have not learned this yet" }).click();
const read = (page: Page, key: string) => page.evaluate((k) => { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }, key);

async function open(page: Page) {
  await page.goto("/daily/placement");
  await expect(page.getByRole("heading", { name: "Placement check", level: 1 })).toBeVisible();
}
async function startCheck(page: Page) {
  await open(page);
  await page.getByRole("button", { name: /Start the check|Retake the check/ }).click();
  await expect(position(page)).toHaveText("Question 1 of 7");
}
async function skipTo(page: Page, n: number) {
  for (let i = 1; i < n; i++) {
    await skip(page);
    await expect(position(page)).toHaveText(`Question ${i + 1} of 7`);
  }
}
async function axe(page: Page, where: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude(".monaco-editor")
    .analyze();
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), `axe on ${where}`).toEqual([]);
}

test.describe("placement check: resumable", () => {
  test("new learner: draft on start; refresh at the first question resumes the same run", async ({ page }) => {
    await startCheck(page);
    const d = await read(page, DRAFT);
    expect(d).toMatchObject({ v: 1, status: "in-progress", index: 0 });
    await page.reload();
    await expect(page.getByTestId("placement-resume")).toContainText("Question 1 of 7");
    await expect(page.getByRole("button", { name: "Start the check" })).toHaveCount(0);
    await axe(page, "resume offer");
    await page.getByRole("button", { name: "Resume the check" }).click();
    await expect(position(page)).toHaveText("Question 1 of 7");
    expect((await read(page, DRAFT)).attemptId).toBe(d.attemptId);
  });

  test("refresh halfway, then finish: one result, the draft removed, nothing completed, the path set once", async ({ page }) => {
    await open(page);
    await axe(page, "intro");
    await startCheck(page);
    await skipTo(page, 4);
    const sid = (await read(page, DRAFT)).attemptId;
    await page.reload();
    await expect(page.getByTestId("placement-resume")).toContainText("Question 4 of 7, 3 answered or skipped");
    await page.getByRole("button", { name: "Resume the check" }).click();
    await expect(position(page)).toHaveText("Question 4 of 7");
    for (let i = 4; i <= 6; i++) await skip(page);
    await expect(position(page)).toHaveText("Question 7 of 7");
    await page.getByText("Data Analyst path").click();
    // A double click must not save twice or crash.
    await page.getByRole("button", { name: "See my result" }).dblclick();
    await expect(page.getByRole("heading", { name: "Recommended for you: Day 1" })).toBeVisible();
    await expect(page.getByTestId("placement-why")).toContainText("Not measured");
    expect(await read(page, DRAFT)).toBeNull();
    const rec = await read(page, RESULT);
    expect(rec.sid).toBe(sid);
    const progress = await read(page, PROGRESS);
    expect(progress?.daily?.path).toBe("analyst");
    expect(Object.values(progress?.daily?.days ?? {}).some((x) => (x as { completedAt?: string }).completedAt)).toBe(false);
    expect((progress?.events ?? []).filter((e: { t: string }) => e.t === "assess")).toHaveLength(0); // skips record nothing
    await axe(page, "result");
    await page.reload();
    await expect(page.getByTestId("placement-previous")).toContainText("start at Day 1");
  });

  test("browser restart: a new context with the saved storage resumes", async ({ page, browser }, info) => {
    await startCheck(page);
    await skipTo(page, 3);
    const state = await page.context().storageState();
    const ctx = await browser.newContext({ storageState: state, baseURL: info.project.use.baseURL, viewport: info.project.use.viewport ?? undefined, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch });
    const second = await ctx.newPage();
    await second.goto("/daily/placement");
    await second.waitForSelector("html[data-hydrated]");
    await expect(second.getByTestId("placement-resume")).toContainText("Question 3 of 7");
    await second.getByRole("button", { name: "Resume the check" }).click();
    await expect(position(second)).toHaveText("Question 3 of 7");
    await ctx.close();
  });

  test("start over asks first, by keyboard; keeping returns focus; yes starts a new run", async ({ page }) => {
    await startCheck(page);
    await skipTo(page, 2);
    const old = await read(page, DRAFT);
    await page.reload();
    await page.getByRole("button", { name: "Start over" }).focus();
    await page.keyboard.press("Enter");
    const prompt = page.getByText(/Start over\? The answers in this check so far will be discarded/);
    await expect(prompt).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Yes, start over" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Keep my progress" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Start over" })).toBeFocused();
    expect(await read(page, DRAFT)).toEqual(old);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Yes, start over" }).focus();
    await page.keyboard.press("Enter");
    await expect(position(page)).toHaveText("Question 1 of 7");
    const fresh = await read(page, DRAFT);
    expect(fresh.attemptId).not.toBe(old.attemptId);
    expect(fresh.outcomes).toEqual({});
  });

  test("an existing path is kept", async ({ page }) => {
    // Before the first load (this test navigates once), so no second page load is needed.
    await page.addInitScript((k) => {
      if (sessionStorage.getItem("pl-e2e-seeded")) return;
      sessionStorage.setItem("pl-e2e-seeded", "1");
      localStorage.setItem(k, JSON.stringify({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"], daily: { days: {}, path: "engineer" } }));
    }, PROGRESS);
    await startCheck(page);
    for (let i = 0; i < 6; i++) await skip(page);
    await page.getByText("Data Analyst path").click();
    await page.getByRole("button", { name: "See my result" }).click();
    await expect(page.getByText(/your current path is unchanged/)).toBeVisible();
    expect((await read(page, PROGRESS)).daily.path).toBe("engineer");
  });

  test("a corrupted or outdated draft is ignored safely", async ({ page }) => {
    await open(page);
    await page.evaluate((k) => localStorage.setItem(k, "{\"v\":1,\"items\":[oops"), DRAFT);
    await page.reload();
    await expect(page.getByTestId("placement-draft-ignored")).toContainText("could not be read");
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 0, step: 2 })), DRAFT);
    await page.reload();
    await expect(page.getByTestId("placement-draft-ignored")).toContainText("older version");
    await page.getByRole("button", { name: "Start the check" }).click();
    await expect(position(page)).toHaveText("Question 1 of 7");
  });

  test("storage blocked for the draft: the check still works, with a note", async ({ page }) => {
    await page.addInitScript((k) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === k) throw new DOMException("blocked", "QuotaExceededError");
        return set.call(this, key, value);
      };
    }, DRAFT);
    await startCheck(page);
    await expect(page.getByTestId("placement-unsaved")).toBeVisible();
    for (let i = 0; i < 6; i++) await skip(page);
    await page.getByRole("button", { name: "See my result" }).click();
    await expect(page.getByRole("heading", { name: "Recommended for you: Day 1" })).toBeVisible();
  });

  test("/daily offers to resume a check in progress", async ({ page }) => {
    await startCheck(page);
    await skip(page);
    await page.goto("/daily");
    await expect(page.getByTestId("placement-draft")).toContainText("question 2 of 7");
    await page.getByTestId("placement-draft").getByRole("link", { name: "resume it" }).click();
    await expect(page.getByTestId("placement-resume")).toBeVisible();
  });
});
