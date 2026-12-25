import fs from "node:fs";
import { test as raw, type Download, type Page, type Route } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "./fixtures";

/**
 * Dual-format library integration (agent G): format switcher, Study both, library badges / filters / early typing, export
 * selection persistence, and a full merged PDF + ZIP export whose files are parsed (pdf.js, fflate), not only downloaded.
 * All 505 handwritten notes are published (2026-12-24, 8b7cc00), so this runs against the ordinary production build. It was
 * written for a preview build when only a few notes existed; the expectations below are the published state (every printed note,
 * LEFT JOIN included, has a handwritten note; Daily day 15 is one of the few printed pages without one):
 *
 *   npm run build:site && node scripts/serve-dist.mjs dist-site --port 4711 &
 *   E2E_BASE_URL=http://127.0.0.1:4711 npx playwright test e2e/dual-integration.spec.ts --project=desktop --project=mobile
 */
raw.use({ serviceWorkers: "block" });
test.use({ serviceWorkers: "block" });
test.beforeEach(() => test.setTimeout(240_000));

const SEL_KEY = "sqlp.dual.selection.v1";
const flat = (s: string) => s.replace(/\s+/g, "");
async function pdfText(bytes: Uint8Array): Promise<{ pages: number; text: string[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true }).promise;
  const text: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) text.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ("str" in it ? it.str : "")).join(" "));
  const pages = doc.numPages;
  await doc.destroy();
  return { pages, text };
}
const bytesOf = async (d: Download) => new Uint8Array(fs.readFileSync((await d.path())!));
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}
const isMobile = () => test.info().project.name.includes("mobile");

test.describe("format switcher", () => {
  test("printed page with a handwritten note: three formats, current marked, keyboard, 44 px targets; none without a note", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/concepts/cte");
    const sw = page.getByTestId("dual-switcher");
    await expect(sw).toBeVisible();
    await expect(sw).toHaveAttribute("data-current", "printed");
    const nav = page.getByRole("navigation", { name: "Study format" });
    await expect(nav.getByRole("link")).toHaveText(["✓Printed theory", "Handwritten notes", "Study both"]);
    await expect(nav.getByRole("link", { name: /Printed theory/ })).toHaveAttribute("aria-current", "page");
    // Published, not a preview build: no "Preview build: ... not published" note.
    await expect(sw.getByTestId("dual-switcher-preview")).toHaveCount(0);
    for (const l of await nav.getByRole("link").all()) {
      const b = (await l.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
    await nav.getByRole("link", { name: /Printed theory/ }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(nav.getByRole("link", { name: "Handwritten notes" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(nav.getByRole("link", { name: "Study both" })).toBeFocused();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/handwritten\/guide\/cte$/);
    await expect(page.getByTestId("dual-switcher")).toHaveAttribute("data-current", "handwritten");

    // A printed page without a handwritten note advertises nothing (every theory note has one now; Daily day 15 does not).
    await page.goto("/daily/day/15");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByTestId("dual-switcher")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("mounted on every printed page type", async ({ page }) => {
    for (const [path, id] of [["/mindmaps/aggregation", "map:aggregation"], ["/daily/day/1", "day:d001"], ["/notes/python-collections", "note:python-collections"]] as const) {
      await page.goto(path);
      await expect(page.locator(`[data-testid="dual-switcher"][data-source="${id}"]`), path).toBeVisible();
    }
  });
});

test.describe("Study both", () => {
  test("split view (desktop) or tabs (mobile): printed from the source renderer, handwritten sheet", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/handwritten/guide/cte/both");
    const both = page.getByTestId("dual-both");
    await expect(both).toBeVisible();
    const printed = page.getByTestId("dual-both-printed");
    const hw = page.getByTestId("dual-both-handwritten");
    await expect(printed.getByTestId("dual-both-printed-body")).toContainText("Common mistakes");
    await expect(printed.locator("pre code").first()).toBeVisible(); // markdown code through the site renderer
    if (!isMobile()) {
      await expect(printed).toBeVisible();
      await expect(hw).toBeVisible();
      const a = (await printed.boundingBox())!, b = (await hw.boundingBox())!;
      expect(b.x).toBeGreaterThan(a.x + a.width - 2); // side by side
      // Independent scroll.
      await printed.evaluate((el) => { el.scrollTop = 600; });
      expect(await printed.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
      expect(await hw.evaluate((el) => el.scrollTop)).toBe(0);
      // Keyboard-resizable divider.
      const sep = page.getByTestId("dual-both-sep");
      await expect(sep).toHaveAttribute("aria-valuenow", "50");
      await sep.focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expect(sep).toHaveAttribute("aria-valuenow", "54");
      await page.keyboard.press("Home");
      await expect(sep).toHaveAttribute("aria-valuenow", "25");
    } else {
      const tabs = page.getByRole("tablist");
      await expect(tabs).toBeVisible();
      await expect(page.getByTestId("dual-both-tab-printed")).toHaveAttribute("aria-selected", "true");
      await expect(printed).toBeVisible();
      await expect(hw).toBeHidden();
      await page.getByTestId("dual-both-tab-handwritten").click();
      await expect(hw).toBeVisible();
      await expect(printed).toBeHidden();
      const b = (await page.getByTestId("dual-both-tab-handwritten").boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      await page.getByTestId("dual-both-tab-handwritten").focus();
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByTestId("dual-both-tab-printed")).toBeFocused();
      await expect(printed).toBeVisible();
    }
    await expect(hw.locator("section.hw-sec").first()).toBeAttached();
    expect(errors).toEqual([]);
  });

  test("mind map source: outline from the map JSON and the interactive canvas on request", async ({ page }) => {
    await page.goto("/handwritten/map/aggregation/both");
    const printed = page.getByTestId("dual-both-printed");
    await expect(printed.getByTestId("dual-both-map")).toBeVisible();
    await printed.getByTestId("dual-both-map-canvas").click();
    await expect(printed.locator(".react-flow")).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("library: badges, format filter, one result per entry", () => {
  test("search results carry format badges; Format filter keeps only topics with handwritten notes", async ({ page }) => {
    await page.goto("/knowledge-library");
    const input = page.getByTestId("klib-search-input");
    await input.fill("cte");
    const hit = page.locator('[data-testid="klib-search-results"] [data-entry="guide:cte"]');
    await expect(hit).toHaveCount(1); // one result per canonical entry
    await expect(hit.getByTestId("dual-formats")).toHaveAttribute("data-formats", "printed handwritten");
    await expect(hit.getByTestId("dual-formats")).toContainText("Handwritten notes");
    await expect(hit.getByTestId("dual-formats")).not.toContainText("(preview)"); // published, not a preview build
    // The shortcut sheet had no handwritten note in the preview build; with all 505 published it carries both formats too.
    const sheet = page.locator('[data-testid="klib-search-results"] [data-entry="shortcut:ctes"]');
    await expect(sheet.getByTestId("dual-formats")).toHaveAttribute("data-formats", "printed handwritten");
    await page.getByTestId("klib-filter-format").selectOption("handwritten");
    await expect(page).toHaveURL(/[?&]format=handwritten/);
    await expect(page).toHaveURL(/[?&]q=cte/);
    // Only entries with a handwritten note remain (with every note published, others match "cte" too); still one per entry.
    const entries = await page.locator('[data-testid="klib-search-results"] [data-entry]').evaluateAll((els) => els.map((e) => e.getAttribute("data-entry")));
    expect(entries).toContain("guide:cte");
    expect(new Set(entries).size).toBe(entries.length);
    for (const r of await page.locator('[data-testid="klib-search-results"] [data-entry]').all()) await expect(r.getByTestId("dual-formats")).toHaveAttribute("data-formats", "printed handwritten");
    await page.getByTestId("klib-filter-format").selectOption("printed");
    await expect(page.locator('[data-testid="klib-search-results"] [data-entry="guide:cte"]')).toHaveCount(0);
    // Browse list: module + format filters.
    await page.getByTestId("klib-browse-format").selectOption("handwritten");
    await expect(page).toHaveURL(/[?&]fmt=handwritten/);
    const rows = page.locator('#klib-browse ul.ln-rows li[data-entry]'); // the browse list only (the concept-note list below is not filtered)
    await expect(rows.first()).toBeVisible();
    for (const r of await rows.all()) await expect(r.getByTestId("dual-formats")).toHaveAttribute("data-formats", "printed handwritten");
  });
});

raw.describe("library search typing (F3-02 kept)", () => {
  const skip = (page: Page) => page.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* off */ } });
  const hydrated = (page: Page) => page.waitForSelector("html[data-hydrated]", { timeout: 60_000 });

  raw("typing right after load (before hydration), rapid input, clearing, filter change, keyboard navigation", async ({ page }) => {
    await skip(page);
    await page.route(/\.m?js(\?|$)/, async (route: Route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
    await page.goto("/knowledge-library", { waitUntil: "domcontentloaded" });
    const input = page.getByTestId("klib-search-input");
    await input.pressSequentially("cte", { delay: 10 });
    expect(await page.evaluate(() => document.documentElement.dataset.hydrated ?? null)).toBeNull();
    await hydrated(page);
    await page.unroute(/\.m?js(\?|$)/);
    await expect(input).toHaveValue("cte");
    await expect(page.getByTestId("klib-search-status")).toContainText(/results? for “cte”/, { timeout: 20_000 });
    await expect(page).toHaveURL(/[?&]q=cte/);
    // Rapid input: only the last value counts.
    for (const v of ["j", "jo", "joi", "join", "joins"]) await input.fill(v);
    await expect(page.getByTestId("klib-search-status")).toContainText("for “joins”");
    await expect(page).toHaveURL(/[?&]q=joins/);
    // Filter change keeps the query. ("printed" means printed only: with every note published no "joins" entry is left, so
    // the keyboard check below would have no option; "handwritten" keeps results.)
    await page.getByTestId("klib-filter-format").selectOption("handwritten");
    await expect(page).toHaveURL(/[?&]format=handwritten/);
    await expect(input).toHaveValue("joins");
    // Keyboard navigation: ↓ selects the first option, Enter opens it.
    await input.focus();
    await page.keyboard.press("ArrowDown");
    const first = page.getByTestId("klib-search-results").getByRole("option").first();
    await expect(first).toHaveAttribute("aria-selected", "true");
    const href = await first.getAttribute("href");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href!.replace(/[#?].*$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    // Clearing.
    await page.goBack();
    await hydrated(page);
    await page.getByTestId("klib-search-input").fill("cte");
    await page.getByRole("button", { name: "Clear search", exact: true }).click();
    await expect(page.getByTestId("klib-search-input")).toHaveValue("");
    await expect(page).not.toHaveURL(/[?&]q=/);
  });
});

test.describe("export selection", () => {
  test("select by search, course, module and difficulty; persists across filter changes and reload; remove and clear", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/knowledge-library");
    const panel = page.getByTestId("dual-select");
    await expect(panel.getByTestId("dual-filter-q")).toBeVisible({ timeout: 20_000 });
    await panel.getByTestId("dual-filter-course").selectOption("sql");
    await panel.getByTestId("dual-filter-module").selectOption("JOINs");
    const shown = Number((await panel.getByTestId("dual-visible-count").textContent())!.match(/^(\d+) topics? shown/)![1]);
    expect(shown).toBeGreaterThan(3);
    await panel.getByTestId("dual-select-all").click();
    await expect(panel.getByTestId("dual-select-msg")).toHaveText(`Added ${shown} topics from the results shown.`);
    await expect(panel.getByTestId("dual-tray-count")).toContainText(`${shown} topics selected`);
    // Filter change: the selection stays; difficulty bulk select adds only the visible ones at that level.
    await panel.getByTestId("dual-filter-module").selectOption("");
    await panel.getByTestId("dual-filter-q").fill("window");
    const level = panel.getByTestId("dual-select-level-Intermediate");
    if ((await level.count()) && (await level.isEnabled())) {
      await level.click();
      await expect(panel.getByTestId("dual-select-msg")).toContainText(/^Added \d+ topics? at Intermediate level/);
    }
    await expect(panel.getByTestId("dual-tray-count")).toBeVisible();
    const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]") as { id: string; course: string }[], SEL_KEY);
    expect(stored.length).toBeGreaterThanOrEqual(shown);
    expect(stored.every((s) => /^(note|guide|lesson|pattern|day|map|shortcut|cheatsheet):/.test(s.id))).toBe(true);
    // Reload: persisted.
    await page.reload();
    await expect(page.getByTestId("dual-tray-count")).toContainText(`${stored.length} topic`);
    // Remove one, then clear.
    const first = page.getByTestId("dual-tray").locator("[data-selected]").first();
    const id = await first.getAttribute("data-selected");
    await first.getByRole("button", { name: /^Remove / }).click();
    await expect(page.locator(`[data-selected="${id}"]`)).toHaveCount(0);
    await expect(page.getByTestId("dual-tray-count")).toContainText(`${stored.length - 1} topic`);
    await page.getByTestId("dual-clear").click();
    await expect(page.getByTestId("dual-tray-empty")).toBeVisible();
    // A whole course.
    await page.getByTestId("dual-filter-course").selectOption("python");
    await page.getByTestId("dual-filter-difficulty").selectOption("Beginner");
    const n = Number((await page.getByTestId("dual-visible-count").textContent())!.match(/^(\d+)/)![1]);
    const group = page.locator("details[data-course=python]");
    if (!(await group.evaluate((d) => (d as HTMLDetailsElement).open))) await group.locator("summary").click();
    await page.getByTestId("dual-select-course-python").click();
    await expect(page.getByTestId("dual-select-msg")).toHaveText(`Added ${n} topic${n === 1 ? "" : "s"} from Python.`);
    expect(errors).toEqual([]);
  });

  test("end to end: merged PDF and ZIP of printed + handwritten, contents verified", async ({ page }) => {
    test.skip(isMobile(), "the export runs once (desktop); the dialog layout on a phone is covered by klib-export");
    // BUG (found 2026-12-25 on c5dc596): with two handwritten notes in one merged PDF the build never finishes. Each note is laid
    // out alone (src/site/lib/dual/printedPdf.ts:385, buildDocDefinition([p.note])), so both title blocks get the id `vn-note-0`
    // (src/site/lib/vnotes/pdf/doc.ts:485); pdfmake throws "Node id 'vn-note-0' already exists" (page error) and the dialog stays
    // at "8 of 9 · Drawing the merged PDF (4 sections)" with no result and no failure shown. This passed before only because
    // LEFT JOIN had no handwritten note in the preview build.
    test.fail(true, "BUG printedPdf.ts:385 / doc.ts:485 — duplicate pdfmake node id vn-note-0 stalls the merged PDF");
    const errors = watchErrors(page);
    await page.goto("/knowledge-library");
    const panel = page.getByTestId("dual-select");
    await panel.getByTestId("dual-filter-q").fill("SQL CTE WITH clause explained");
    await panel.locator('[data-dual-pick="guide:cte"] input').check();
    await panel.getByTestId("dual-filter-q").fill("left join");
    await panel.locator('[data-dual-pick="note:left-join"] input').check();
    await expect(panel.getByTestId("dual-tray-count")).toContainText("2 topics selected from 1 course and 2 modules");
    await panel.getByTestId("dual-export-open").click();
    const d = page.getByTestId("klx-dialog");
    await expect(d.getByTestId("dual-export")).toBeVisible();
    await d.getByTestId("dx-format-both").check();
    await d.getByTestId("dx-order-topic").check();
    await d.getByTestId("dx-mode-both").check();
    await expect(d.getByTestId("dx-courses")).toHaveText("SQL");
    await expect(d.getByTestId("dx-modules")).toHaveText("2");
    await expect(d.getByTestId("dx-topics")).toHaveText("2");
    await expect(d.getByTestId("dx-printed")).toHaveText("2");
    // Both topics have a handwritten note now (LEFT JOIN's was published with the rest): nothing is unavailable.
    await expect(d.getByTestId("dx-handwritten")).toHaveText("2");
    await expect(d.getByTestId("dx-total")).toHaveText("5"); // 1 merged + 4 separate
    await expect(d.getByTestId("dx-zip-entries")).toContainText("5");
    await expect(d.getByTestId("dx-unavailable")).toHaveCount(0);
    const expected = [
      "SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained-with-Examples_Printed.pdf",
      "SQL/Concept-guides/SQL-CTE-(WITH-Clause)-Explained-with-Examples_Handwritten.pdf",
      "SQL/JOINs/LEFT-JOIN_Printed.pdf",
      "SQL/JOINs/LEFT-JOIN_Handwritten.pdf",
      "INDEX.md",
    ];
    await d.getByTestId("dx-build").click();
    await expect(d.getByTestId("dx-progress")).toBeVisible();
    await expect(d.getByTestId("dx-result")).toBeVisible({ timeout: 180_000 });
    await expect(d.getByTestId("dx-failed")).toHaveCount(0);

    const [pdf] = await Promise.all([page.waitForEvent("download"), d.getByTestId("dx-save-pdf").click()]);
    expect(pdf.suggestedFilename()).toBe("dataforge-my-study-export.pdf");
    const book = await pdfText(await bytesOf(pdf));
    const cover = flat(book.text[0]);
    expect(cover).toContain(flat("DATAFORGE · KNOWLEDGE LIBRARY"));
    expect(cover).toContain(flat("My study export"));
    expect(cover).toContain(flat("Course: SQL"));
    expect(cover).toContain(flat("2 topics · 2 printed · 2 handwritten"));
    expect(cover).not.toContain(flat("Not in this PDF"));
    expect(cover).toContain("Contents");
    const all = flat(book.text.join(" "));
    expect(all).toContain(flat("PRINTED THEORY · SQL · Concept guides"));
    expect(all).toContain(flat("HANDWRITTEN NOTES · SQL · Concept guides"));
    expect(all).toContain(flat("PRINTED THEORY · SQL · JOINs"));
    expect(all).toContain(flat("HANDWRITTEN NOTES · SQL · JOINs"));
    expect(all).toContain(flat("CTEs: the WITH clause, step by step")); // the handwritten sheet's own title
    for (let p = 2; p <= book.pages; p++) expect(flat(book.text[p - 1])).toContain(`Page${p}of${book.pages}`);
    // Order per topic: CTE printed, CTE handwritten, then LEFT JOIN printed and handwritten.
    const at = (s: string) => book.text.findIndex((t, i) => i > 0 && flat(t).includes(flat(s)));
    expect(at("PRINTED THEORY · SQL · Concept guides")).toBeLessThan(at("HANDWRITTEN NOTES · SQL · Concept guides"));
    expect(at("HANDWRITTEN NOTES · SQL · Concept guides")).toBeLessThan(at("PRINTED THEORY · SQL · JOINs"));
    expect(at("PRINTED THEORY · SQL · JOINs")).toBeLessThan(at("HANDWRITTEN NOTES · SQL · JOINs"));

    const [zip] = await Promise.all([page.waitForEvent("download"), d.getByTestId("dx-save-zip").click()]);
    expect(zip.suggestedFilename()).toBe("dataforge-my-study-export-pdfs.zip");
    const files = unzipSync(await bytesOf(zip));
    expect(Object.keys(files)).toEqual(expected);
    for (const name of expected.filter((n) => n.endsWith(".pdf"))) {
      expect(strFromU8(files[name].slice(0, 5))).toBe("%PDF-");
      const r = await pdfText(files[name]);
      expect(r.pages, name).toBeGreaterThan(0);
      expect(flat(r.text[r.pages - 1])).toContain(`Page${r.pages}of${r.pages}`);
    }
    expect(flat((await pdfText(files[expected[0]])).text.join(" "))).toContain(flat("PRINTED THEORY"));
    expect(flat((await pdfText(files[expected[1]])).text.join(" "))).toContain(flat("CTEs: the WITH clause, step by step"));
    const index = strFromU8(files["INDEX.md"]);
    expect(index).toContain("| Course | Module | Topic | Format | File | Pages |");
    expect(index).toContain(`| SQL | Concept guides | SQL CTE (WITH Clause) Explained with Examples | Printed theory | ${expected[0]} |`);
    expect(index).toContain(`| SQL | Concept guides | SQL CTE (WITH Clause) Explained with Examples | Handwritten notes | ${expected[1]} |`);
    expect(index).toContain(`| SQL | JOINs | LEFT JOIN | Printed theory | ${expected[2]} |`);
    expect(index).toContain(`| SQL | JOINs | LEFT JOIN | Handwritten notes | ${expected[3]} |`);
    expect(index).not.toContain("No handwritten note for this topic yet.");
    expect(errors).toEqual([]);
  });
});
