import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { CASES } from "../src/test/sqlvizCases.data";
import { focusEditorEnd, needs, openQuestion, openVisualizer, runAll, setSql, small } from "./sqlviz-helpers";

/**
 * Runtime checks of the upgrade on the real question page:
 * - the console stays clean on a page view and after visualizing;
 * - a page view requests NO libpg-query wasm (decision S1 and A's `libpg-query-no-eager-wasm` build plugin); it loads once, after the
 *   learner first edits, and is not fetched again by visualizing;
 * - two tabs on the same question can visualize at the same time (S18): both finish, no lock, stall or duplicate-key errors.
 */
const C12 = CASES.find((c) => c.id === "C12")!.sql;
const C19 = CASES.find((c) => c.id === "C19")!.sql;
const isParserWasm = (url: string) => /libpg|pg[-_]query/i.test(new URL(url).pathname) && /\.wasm(\?|$)/.test(url);

function watch(page: Page) {
  const errors: string[] = [];
  const wasm: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text().slice(0, 300)}`); });
  page.on("request", (r) => { if (isParserWasm(r.url())) wasm.push(r.url()); });
  return { errors, wasm };
}

test.describe("sqlviz runtime", () => {
  test("page view: clean console and no parser wasm; first edit loads it once; visualizing adds no second copy and no console error", async ({ page }) => {
    needs("timeline");
    test.setTimeout(240_000);
    const w = watch(page);
    await openQuestion(page);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3000);
    expect(w.wasm, "no libpg-query wasm on a page view").toEqual([]);
    expect(w.errors, "console on a page view").toEqual([]);
    if (!small(page)) {
      // A real keystroke in the editor (the parse runs 500 ms after the last edit).
      await focusEditorEnd(page);
      await page.keyboard.type(" ");
      await expect.poll(() => w.wasm.length, { timeout: 30_000, message: "the parser wasm loads after the first edit" }).toBe(1);
    }
    await setSql(page, C12);
    await runAll(page);
    await openVisualizer(page);
    await expect(page.getByTestId("classic-step-rail").locator("button").first()).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(2000);
    expect(w.wasm.length, "the wasm is fetched at most once").toBeLessThanOrEqual(1);
    expect(w.errors, "console after visualizing").toEqual([]);
  });

  test("two tabs on the same question visualize at the same time without errors or a stall (S18)", async ({ page, context }) => {
    needs("timeline");
    test.skip(small(page), "desktop: one multi-tab check is enough");
    test.setTimeout(300_000);
    const second = await context.newPage();
    const w1 = watch(page);
    const w2 = watch(second);
    await openQuestion(page);
    await second.goto("/questions/q01-product-revenue");
    await second.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
    await second.locator(".monaco-editor").first().waitFor({ timeout: 90_000 });
    await second.waitForFunction(() => Boolean((window as unknown as { monaco?: { editor: { getModels: () => unknown[] } } }).monaco?.editor.getModels().length), null, { timeout: 60_000 });
    await setSql(page, C12);
    await setSql(second, C19);
    await Promise.all([runAll(page), runAll(second)]);
    await Promise.all([openVisualizer(page), openVisualizer(second)]);
    for (const p of [page, second]) await expect(p.getByTestId("classic-step-rail").locator("button").first()).toBeVisible({ timeout: 90_000 });
    // Both visualizations are complete and different (each tab shows its own query's steps).
    const labels1 = await page.getByTestId("classic-step-rail").locator("button").allInnerTexts();
    const labels2 = await second.getByTestId("classic-step-rail").locator("button").allInnerTexts();
    expect(labels1.join("|")).toContain("big_orders");
    expect(labels2.join("|")).toContain("customer_value");
    // Step through a few steps in both, interleaved: no stall.
    for (let i = 0; i < 3; i++) for (const p of [page, second]) await p.getByRole("button", { name: "Next step" }).click();
    for (const p of [page, second]) await expect(p.getByTestId("classic-viz")).toHaveAttribute("data-step-index", "3");
    const bad = [...w1.errors, ...w2.errors];
    expect(bad.filter((e) => /lock|duplicate key|transaction is aborted|stall|timeout/i.test(e)), "no lock / duplicate-key / aborted-transaction errors").toEqual([]);
    expect(bad, "clean console in both tabs").toEqual([]);
    await second.close();
  });
});
