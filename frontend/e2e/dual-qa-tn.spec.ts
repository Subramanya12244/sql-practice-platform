import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Theory-notes round (TN): DOM-only visual checks of handwritten notes, NO screenshots or image files.
 * Runs against a PREVIEW build (review notes are served only with VITE_DF_DUAL_PREVIEW=1). The lead runs it once per batch:
 *
 *   TN_LABEL=<batch> TN_IDS=note/a,note/b E2E_BASE_URL=http://localhost:4600 npx playwright test e2e/dual-qa-tn.spec.ts --project=desktop --project=mobile --output=test-results-tn-<batch>
 *
 * Per note, light and dark theme, reduced motion, 1280 px (desktop) and 390 px (mobile): 200, 0 console errors, no horizontal
 * page overflow, one h1 and no skipped heading levels, format switcher present, every diagram SVG has a non-empty box, no text
 * outside its viewBox, heavy text overlaps listed, axe colour contrast (serious/critical) clean.
 * Findings: docs/dual-format/qa/tn/<label>-visual-<project>.json.
 */
test.use({ serviceWorkers: "block", screenshot: "off", video: "off", trace: "off" });
test.beforeEach(() => test.setTimeout(600_000));

const QA = path.resolve(process.cwd(), "../docs/dual-format/qa/tn");
const LABEL = process.env.TN_LABEL ?? "adhoc";
const NOTES = (process.env.TN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Diagram SVG health: non-empty boxes; text whose box leaves the SVG viewport; pairs of text boxes that overlap heavily. */
const svgHealth = (page: Page) => page.evaluate(() => {
  const out = { svgs: 0, empty: 0, clipped: [] as string[], overlaps: [] as string[] };
  const svgs = [...document.querySelectorAll<SVGSVGElement>(".hw-sheet svg")].filter((s) => s.querySelector("text"));
  for (const svg of svgs) {
    out.svgs++;
    const r = svg.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) { out.empty++; continue; }
    const texts = [...svg.querySelectorAll("text")].filter((t) => (t.textContent ?? "").trim());
    const boxes = texts.map((t) => ({ t: (t.textContent ?? "").trim().slice(0, 40), b: t.getBoundingClientRect() }));
    for (const { t, b } of boxes) {
      if (b.width === 0) continue;
      if (b.left < r.left - 2 || b.right > r.right + 2 || b.top < r.top - 2 || b.bottom > r.bottom + 2) out.clipped.push(`${svg.getAttribute("aria-label") ?? "svg"} :: "${t}"`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].b, c = boxes[j].b;
      const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (w <= 0 || h <= 0) continue;
      const small = Math.min(a.width * a.height, c.width * c.height);
      if (small > 0 && (w * h) / small > 0.5) out.overlaps.push(`${svg.getAttribute("aria-label")?.slice(0, 50) ?? "svg"} :: "${boxes[i].t}" x "${boxes[j].t}"`);
    }
  }
  return out;
});

const headingOrder = (page: Page) => page.evaluate(() => {
  const hs = [...document.querySelectorAll("main h1, main h2, main h3, main h4, main h5, main h6")].map((h) => Number(h.tagName[1]));
  const skips: string[] = [];
  for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) skips.push(`h${hs[i - 1]}→h${hs[i]} at #${i}`);
  return { h1: hs.filter((x) => x === 1).length, skips };
});

const contrast = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withRules(["color-contrast"]).include(".hw-sheet").exclude("[data-vn-sketch]").analyze();
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").flatMap((v) => v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")}: ${n.failureSummary?.split("\n").pop()?.trim()}`));
};

// Ad-hoc QA tool: skipped in a plain e2e run unless TN_IDS is set.
test.skip(NOTES.length === 0, "set TN_IDS to run the TN DOM scan");

test(`TN ${LABEL}: every note renders cleanly in light and dark`, async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  if (!mobile) await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors = watch(page);
  const report: Record<string, unknown> = {};
  const bad: string[] = [];
  expect(NOTES.length, "set TN_IDS").toBeGreaterThan(0);
  fs.mkdirSync(QA, { recursive: true });

  for (const theme of ["light", "dark"] as const) {
    await page.goto("/");
    await page.evaluate((t) => localStorage.setItem("sqlp.theme", t), theme);
    for (const ref of NOTES) {
      const url = `/handwritten/${ref}`;
      const before = errors.length;
      const res = await page.goto(url);
      const status = res?.status();
      await expect(page.locator(".hw-sheet")).toBeVisible();
      const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const switcher = await page.getByTestId("dual-switcher").count();
      const sections = await page.locator("[data-hw-section]").count();
      // Scroll through the sheet so anything lazily drawn is drawn before measuring.
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } window.scrollTo(0, 0); });
      const svg = await svgHealth(page);
      const heads = await headingOrder(page);
      const low = await contrast(page);
      const errs = errors.slice(before);
      const key = `${theme} ${url}`;
      report[key] = { status, dark, overflow, switcher, sections, svg, heads, contrast: low, errors: errs };
      if (status !== 200) bad.push(`${key}: status ${status}`);
      if (dark !== (theme === "dark")) bad.push(`${key}: theme not applied`);
      if (overflow > 1) bad.push(`${key}: horizontal overflow ${overflow}px`);
      if (switcher !== 1) bad.push(`${key}: format switcher count ${switcher}`);
      if (svg.svgs === 0 || svg.empty) bad.push(`${key}: diagrams ${svg.svgs}, empty ${svg.empty}`);
      if (svg.clipped.length) bad.push(`${key}: clipped text ${svg.clipped.length}`);
      if (heads.h1 !== 1 || heads.skips.length) bad.push(`${key}: headings h1=${heads.h1} skips=${heads.skips.join(",")}`);
      if (low.length) bad.push(`${key}: contrast ${low.length}`);
      if (errs.length) bad.push(`${key}: console errors ${errs.length}`);

    }
  }
  fs.writeFileSync(path.join(QA, `${LABEL}-visual-${info.project.name}.json`), JSON.stringify({ checked: new Date().toISOString(), bad, report }, null, 2));
  expect(bad).toEqual([]);
});
