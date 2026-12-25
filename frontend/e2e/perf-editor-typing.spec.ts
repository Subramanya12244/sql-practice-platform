/**
 * Typing-latency benchmark (docs/editor-debug/PERFORMANCE_REPORT.md). Opt-in: runs only with PERF_TYPING=1, because timings
 * depend on the machine and must not make the normal suite flaky.
 *
 * Per keystroke it measures keydown → the next animation frame after the editor's DOM changed (input-to-paint proxy), and it
 * records long tasks (> 50 ms, PerformanceObserver "longtask") while typing and for 1.5 s after (the debounced diagnostics:
 * parser, PREPARE check, sql-lint). Results are written to test-results/perf-typing-<engine>-<project>.json.
 */
import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { EDITOR_TEXT_SELECTOR, focusEditorAt, setEditorText, waitForEditor } from "./editor-helpers";

const RUN = process.env.PERF_TYPING === "1";
const TEXT = "SELECT p.product_name, c.category_name, p.unit_price FROM products p JOIN categories c ON c.category_id = p.category_id WHERE p.unit_price > 20 ORDER BY p.unit_price DESC;";

for (const engine of ["monaco", "codemirror"] as const) {
  test(`typing latency on /playground (${engine})`, async ({ page }, info) => {
    test.skip(!RUN, "set PERF_TYPING=1 to run the typing benchmark");
    test.setTimeout(180_000);
    await page.goto(`/playground?editor=${engine}`);
    await waitForEditor(page);
    await setEditorText(page, "");
    await focusEditorAt(page, 0);
    await page.evaluate((sel) => {
      const w = window as unknown as { __perf: { lat: number[]; long: number[]; t0: number } };
      w.__perf = { lat: [], long: [], t0: performance.now() };
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__perf.long.push(e.duration); }).observe({ type: "longtask", buffered: false });
      } catch { /* no longtask support */ }
      const target = document.querySelector(sel)!;
      let pending: number | null = null;
      document.addEventListener("keydown", () => { pending = performance.now(); }, true);
      new MutationObserver(() => {
        if (pending === null) return;
        const start = pending;
        pending = null;
        requestAnimationFrame(() => w.__perf.lat.push(performance.now() - start));
      }).observe(target, { subtree: true, childList: true, characterData: true });
    }, EDITOR_TEXT_SELECTOR);
    // A learner-like pace (~12 chars/s) so debounced work runs between bursts, like real typing.
    await page.keyboard.type(TEXT, { delay: 80 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => (window as unknown as { __perf: { lat: number[]; long: number[] } }).__perf);
    const sorted = [...r.lat].sort((a, b) => a - b);
    const pct = (p: number) => sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] * 10) / 10 : null;
    const out = { engine, project: info.project.name, samples: sorted.length, p50: pct(50), p95: pct(95), p99: pct(99), max: pct(100), longTasks: r.long.length, longTaskMaxMs: r.long.length ? Math.round(Math.max(...r.long)) : 0 };
    fs.mkdirSync("test-results", { recursive: true });
    fs.writeFileSync(path.join("test-results", `perf-typing-${engine}-${info.project.name}.json`), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out));
    expect(sorted.length).toBeGreaterThan(TEXT.length * 0.8);
  });
}
