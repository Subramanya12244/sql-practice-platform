import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures";

/**
 * Automated WCAG 2.1/2.2 A and AA scan with axe-core (audit F-16), on the pages the stage-1 accessibility audit covered, at desktop
 * and mobile. Fails on serious and critical violations. Moderate and minor ones are logged, not failed.
 *
 * Excluded regions: the Monaco editor (third-party; its internal textareas are aria-hidden helpers) and the Visual Notes paper sheet's
 * decorative sketch layer. Everything else on the page is scanned. Runs fully locally (axe-core is a dev dependency; no service).
 */
const PAGES = [
  "/",
  "/daily",
  "/daily/day/1",
  "/questions",
  "/questions/q01-product-revenue",
  "/practice/python",
  "/practice/python/average-ignoring-none",
  "/visual-notes",
  "/projects-lab",
  "/dashboard",
  "/settings/theme",
  "/settings/motion",
];

for (const path of PAGES) {
  test(`axe: ${path}`, async ({ page }, info) => {
    await page.goto(path);
    await page.waitForTimeout(1000);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .exclude(".monaco-editor")
      .exclude("[data-vn-sketch]")
      .analyze();
    // With AXE_REPORT_DIR set, keep a small JSON summary per page and project (rule, impact, node count, first targets).
    if (process.env.AXE_REPORT_DIR) {
      mkdirSync(process.env.AXE_REPORT_DIR, { recursive: true });
      const summary = { path, project: info.project.name, axe: result.testEngine.version, passes: result.passes.length, incomplete: result.incomplete.length,
        violations: result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) })) };
      writeFileSync(join(process.env.AXE_REPORT_DIR, `${info.project.name}${path === "/" ? "_home" : path.replace(/\//g, "_")}.json`), JSON.stringify(summary, null, 1));
    }
    const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    const minor = result.violations.filter((v) => !bad.includes(v));
    if (minor.length) console.log(`[${info.project.name}] ${path} moderate/minor:`, minor.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
    const report = bad.map((v) => `${v.impact} ${v.id}: ${v.help}\n  ${v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} ${n.failureSummary?.split("\n")[1]?.trim() ?? ""}`).join("\n  ")}`);
    expect(report, `serious or critical axe violations on ${path}`).toEqual([]);
  });
}
