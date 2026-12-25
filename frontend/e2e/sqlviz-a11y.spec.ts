import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";
import { CASES } from "../src/test/sqlvizCases.data";
import { needs, visualize } from "./sqlviz-helpers";

/**
 * axe-core (WCAG 2.1/2.2 A and AA) on the question page with the upgraded visualizer open, in Learning mode and in Database plan
 * mode, desktop and mobile. Fails on serious and critical violations, the same rule as a11y-axe.spec.ts, with the same exclusion
 * (the third-party Monaco editor). The query is F_CASES C12 (three CTEs), so the timeline, structure tree and CTE graph exist.
 */
const C12 = CASES.find((c) => c.id === "C12")!.sql;

async function scan(page: import("@playwright/test").Page, where: string) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude(".monaco-editor")
    .analyze();
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const minor = result.violations.filter((v) => !bad.includes(v));
  if (minor.length) console.log(`[${test.info().project.name}] ${where} moderate/minor:`, minor.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
  const report = bad.map((v) => `${v.impact} ${v.id}: ${v.help}\n  ${v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`).join("\n  ")}`);
  expect(report, `serious or critical axe violations: ${where}`).toEqual([]);
}

test.describe("sqlviz a11y", () => {
  test("axe: visualizer open in Learning mode and in Database plan mode", async ({ page }) => {
    needs("mode-switch", "timeline");
    test.setTimeout(240_000);
    await visualize(page, C12);
    await expect(page.getByTestId("classic-step-rail").locator("button").first()).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Next step" }).click();
    await scan(page, "Learning mode, step 2 of C12");
    await page.getByRole("radiogroup", { name: /mode/i }).getByRole("radio", { name: "How PostgreSQL ran it" }).click();
    await expect(page.getByTestId("classic-viz").getByText(/Seq Scan|Hash|Aggregate|Sort/).first()).toBeVisible({ timeout: 60_000 });
    await scan(page, "Database plan mode, C12");
  });
});
