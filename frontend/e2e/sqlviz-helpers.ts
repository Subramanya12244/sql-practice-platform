/**
 * Shared helpers for the sqlviz-* specs (SQL editor and visualizer upgrade, owner agent F). They copy the selectors the existing
 * visualizer specs already rely on (sql-practice-visualizer-qa.spec.ts), so a new spec never invents a second way to reach the page.
 *
 * Gating: every test names the feature it needs. A feature is listed in READY only after its owner reports it done in
 * docs/sqlviz-audit/<A|C|D>_STAGE2_NOTES.md and F has confirmed the selectors. Until then the test is `fixme` with the reason in
 * the report: it is never skipped silently and never passes without the feature. Stage 3 requires READY to hold every feature.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "./fixtures";

export type Feature =
  | "completion" // A: scope-aware completion (aliases, CTE names)
  | "run-shortcut" // A: Cmd/Ctrl+Enter only when the editor has focus (S15)
  | "format-lazy" // A: formatter loads on demand (S16)
  | "mode-switch" // D: Learning | Database plan switch (S8)
  | "timeline" // D: adaptive timeline with CTE / subquery steps (S7)
  | "structure-sync" // D + A: structure tree <-> editor highlight
  | "correlated-view" // D + C: per-outer-row evaluation
  | "join-view" // D + C: matched / unmatched rows
  | "setop-label" // D: UNION ALL labelled as such
  | "dml-refusal" // C + D: Learning mode refuses data-changing SQL (S3)
  | "analyze-refusal" // C + D: EXPLAIN ANALYZE only for verified read-only statements (S4)
  | "mobile-tabs"; // A: phone layout = the sticky "Page sections" switcher (S10 lead decision), Monaco kept (S14)

/** Features whose owners reported done and whose selectors F verified. Flip one at a time, with a notes entry. */
export const READY: ReadonlySet<Feature> = new Set<Feature>([
  // A reported CP5 (A_STAGE2_NOTES.md) and D reported CP5 (D_STAGE2_NOTES.md); selectors verified by F against both notes and a
  // private build (2026-12-09). Results of the verification runs: docs/sqlviz-audit/F_STAGE3_QA.md.
  "completion", "run-shortcut", "format-lazy", "mobile-tabs",
  "mode-switch", "timeline", "structure-sync", "correlated-view", "join-view", "setop-label", "dml-refusal", "analyze-refusal",
]);

export function needs(...features: Feature[]) {
  const missing = features.filter((f) => !READY.has(f));
  test.fixme(missing.length > 0, `waiting for: ${missing.join(", ")} (not reported done in docs/sqlviz-audit/*_STAGE2_NOTES.md)`);
}

const here = path.dirname(fileURLToPath(import.meta.url));
let refDb: PGlite | null = null;
/** An independent PostgreSQL in this Node process, loaded from the same northwind.sql the page uses. */
export async function reference(sql: string): Promise<{ columns: string[]; rows: unknown[][] }> {
  if (!refDb) {
    refDb = new PGlite();
    await refDb.exec(await readFile(path.resolve(here, "../public/data/northwind.sql"), "utf8"));
  }
  const r = await refDb.query<unknown[]>(sql, [], { rowMode: "array" });
  return { columns: r.fields.map((f) => f.name), rows: r.rows as unknown[][] };
}
export async function closeReference() { await refDb?.close(); refDb = null; }

export const small = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

type MonacoWin = { monaco: { editor: { getModels: () => { setValue(v: string): void; getValue(): string }[]; getEditors: () => { focus(): void; setPosition(p: { lineNumber: number; column: number }): void; getModel(): { getLineCount(): number; getLineMaxColumn(n: number): number } }[] } } };

export async function openQuestion(page: Page, slug = "q01-product-revenue") {
  await page.goto(`/questions/${slug}`);
  for (let attempt = 0; attempt < 3; attempt++) {
    if (small(page)) await page.locator("button:visible", { hasText: "Visualize ↗" }).first().click().catch(() => undefined);
    const ok = await page.locator(".monaco-editor").first().waitFor({ timeout: attempt < 2 ? 20_000 : 90_000 }).then(() => true, () => false);
    if (ok) break;
    if (attempt === 2) throw new Error("the Monaco editor never became visible");
    await page.reload();
  }
  await page.waitForFunction(() => Boolean((window as unknown as MonacoWin).monaco?.editor.getModels().length), null, { timeout: 60_000 });
}
export async function setSql(page: Page, sql: string) {
  await page.evaluate((q) => (window as unknown as MonacoWin).monaco.editor.getModels()[0].setValue(q), sql);
}
export async function getSql(page: Page) {
  return page.evaluate(() => (window as unknown as MonacoWin).monaco.editor.getModels()[0].getValue());
}
/** Focus the editor with the caret at the end of the text. */
export async function focusEditorEnd(page: Page) {
  await page.evaluate(() => {
    const ed = (window as unknown as MonacoWin).monaco.editor.getEditors()[0];
    const m = ed.getModel();
    const n = m.getLineCount();
    ed.setPosition({ lineNumber: n, column: m.getLineMaxColumn(n) });
    ed.focus();
  });
}
/**
 * Run All and wait for an outcome: the editor's last-run summary (PracticePanel LastRun, aria-label "Last run", present on every
 * viewport, hidden below sm), or an error box in the Results panel ("SQL Error" / "Not permitted" / "Timeout"). A refused or failing
 * statement never shows a row count, so waiting only for rows would burn the whole timeout (D_STAGE2_NOTES "Spec changes for F" 3).
 * The summary is replaced by "Running…" while a run is in flight, so a stale summary of the previous run is not mistaken for this one.
 */
export async function runAll(page: Page): Promise<"rows" | "error"> {
  const rows = page.locator('[aria-label="Last run"]');
  const error = page.locator("#pp-results").getByText(/^(SQL Error|Not permitted|Timeout)$/);
  await page.getByRole("button", { name: /Run All/ }).click();
  const running = page.getByText("Running…").filter({ visible: true });
  await expect(running.first()).toBeVisible({ timeout: 2_000 }).catch(() => undefined);
  await expect(running).toHaveCount(0, { timeout: 90_000 });
  await expect(rows.or(error).first()).toBeAttached({ timeout: 30_000 });
  return (await rows.count()) ? "rows" : "error";
}
export async function openVisualizer(page: Page) {
  await page.locator("button:visible", { hasText: "Visualize query" }).first().click();
  await page.locator("button:visible", { hasText: /Visualize my (latest )?query/ }).first().click();
  await expect(page.getByTestId("classic-viz")).toBeVisible({ timeout: 120_000 });
}
export async function visualize(page: Page, sql: string) {
  await openQuestion(page);
  await setSql(page, sql);
  await runAll(page);
  await openVisualizer(page);
}
/** Labels of the timeline / rail buttons, in order. */
export const railLabels = (page: Page) => page.getByTestId("classic-step-rail").locator("button").allInnerTexts();
