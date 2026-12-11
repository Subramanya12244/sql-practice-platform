import fs from "node:fs";
import type { Download, Page } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { expect, test } from "./fixtures";

/**
 * Knowledge Library export (agent F): single concept PDF, study pack (tray, preview, combined PDF, ZIP), subject pack, cancel.
 * Every downloaded file is parsed in Node (pdf.js / fflate), not only sniffed.
 *
 *   DF_DIST=dist-site-f npm run build:site && node scripts/serve-dist.mjs dist-site-f --port 4196 &
 *   E2E_BASE_URL=http://localhost:4196 npx playwright test e2e/klib-export.spec.ts --project=desktop
 */
test.use({ serviceWorkers: "block" });
test.beforeEach(() => test.setTimeout(240_000));

async function pdfText(bytes: Uint8Array): Promise<{ pages: number; text: string[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true }).promise;
  const text: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) text.push((await (await doc.getPage(i)).getTextContent()).items.map((it) => ("str" in it ? it.str : "")).join(" "));
  const pages = doc.numPages;
  await doc.destroy();
  return { pages, text };
}
const flat = (s: string) => s.replace(/\s+/g, "");
async function bytesOf(d: Download): Promise<Uint8Array> {
  const p = await d.path();
  return new Uint8Array(fs.readFileSync(p!));
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test("single concept note: Download PDF saves a real PDF with headings, code, output and page numbers", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/knowledge-library/sql/sql-cte");
  const tools = page.getByTestId("klx-note-tools");
  await expect(tools.getByRole("button", { name: "Download PDF" })).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), tools.getByRole("button", { name: "Download PDF" }).click()]);
  expect(dl.suggestedFilename()).toBe("dataforge-common-table-expressions-with.pdf");
  await expect(page.getByTestId("klx-note-status")).toContainText(/Saved dataforge-common-table-expressions-with\.pdf: \d+ pages/);
  const { pages, text } = await pdfText(await bytesOf(dl));
  expect(pages).toBeGreaterThan(3);
  const all = flat(text.join(" "));
  for (const t of ["Common Table Expressions (WITH)", "What you'll learn", "Worked example", "Verified output · PGlite (PostgreSQL 18)", "WITH customer_totals AS (", "Interview questions", "Revision card"]) expect(all).toContain(flat(t));
  for (let p = 1; p <= pages; p++) expect(flat(text[p - 1])).toContain(`Page${p}of${pages}`);
  const status = await page.getByTestId("klx-note-status").textContent();
  expect(status).toContain(`${pages} pages`);
  expect(errors).toEqual([]);
});

test("study pack: add with deeper reading, preview, exclusions listed, combined PDF and ZIP parsed", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/knowledge-library/sql/sql-cte");
  await page.getByTestId("klx-add-note").click();
  await expect(page.getByTestId("klx-add-note")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("klx-add-deeper").click();
  await page.goto("/knowledge-library/python/python-decorators");
  await page.getByTestId("klx-add-note").click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.klib.pack.v1") ?? "[]") as { id: string }[]);
  expect(stored[0].id).toBe("klib:sql-cte");
  expect(stored.at(-1)!.id).toBe("klib:python-decorators");
  const nonPdf = stored.filter((s) => !/^(klib|vn):/.test(s.id)).length;
  expect(nonPdf).toBeGreaterThan(0); // sql-cte's deeper reading has theory-note pages: no PDF version

  // The pack persists to the hub (reload) and opens the dialog there.
  await page.goto("/knowledge-library");
  await page.reload();
  const tray = page.getByTestId("klx-pack");
  await expect(tray.getByRole("listitem")).toHaveCount(stored.length);
  await page.getByTestId("klx-review-pack").click();
  const dialog = page.getByTestId("klx-dialog");
  await expect(dialog.getByTestId("klx-plan-table")).toBeVisible();
  const included = stored.length - nonPdf;
  await expect(dialog.getByTestId("klx-plan-table").locator("tbody tr")).toHaveCount(included);
  await expect(dialog.getByTestId("klx-excluded")).toContainText(`Excluded before download (${nonPdf})`);
  await expect(dialog.getByTestId("klx-excluded")).toContainText("no PDF version");

  // Preview of a single note: the real PDF drawn by pdf.js.
  await dialog.getByRole("button", { name: /Preview the PDF of Common Table Expressions/ }).click();
  await expect(dialog.getByTestId("klx-preview").locator("canvas")).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByTestId("klx-preview")).toContainText(/\d+ pages/);

  // Combined PDF.
  await dialog.getByTestId("klx-build").click();
  await expect(dialog.getByTestId("klx-book-result")).toBeVisible({ timeout: 120_000 });
  await expect(dialog.getByTestId("klx-book-result")).toContainText(`Ready: ${included} of ${stored.length} items`);
  const [book] = await Promise.all([page.waitForEvent("download"), dialog.getByTestId("klx-save-pdf").click()]);
  expect(book.suggestedFilename()).toBe("dataforge-my-study-pack.pdf");
  const b = await pdfText(await bytesOf(book));
  const cover = flat(b.text[0]);
  expect(cover).toContain(flat("DATAFORGE · KNOWLEDGE LIBRARY"));
  expect(cover).toContain("Contents");
  expect(cover).toContain(flat(`Not in this PDF (${nonPdf} selected item`));
  expect(cover).toContain(flat("Common Table Expressions (WITH)"));
  expect(cover).toContain(flat("Decorators"));
  for (let p = 2; p <= b.pages; p++) expect(flat(b.text[p - 1])).toContain(`Page${p}of${b.pages}`);

  // ZIP of separate PDFs.
  // ZIP of separate PDFs, from a fresh dialog (after a build the options are hidden).
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByTestId("klx-review-pack").click();
  await page.getByTestId("klx-dialog").getByTestId("klx-format-zip").check();
  const d2 = page.getByTestId("klx-dialog");
  await d2.getByTestId("klx-build").click();
  await expect(d2.getByTestId("klx-zip-result")).toBeVisible({ timeout: 120_000 });
  const [zip] = await Promise.all([page.waitForEvent("download"), d2.getByTestId("klx-save-zip").click()]);
  const files = unzipSync(await bytesOf(zip));
  const pdfs = Object.keys(files).filter((n) => n.endsWith(".pdf"));
  expect(pdfs).toHaveLength(stored.length - nonPdf);
  for (const n of pdfs) {
    expect(strFromU8(files[n].slice(0, 5))).toBe("%PDF-");
    const r = await pdfText(files[n]);
    expect(flat(r.text[r.pages - 1])).toContain(`Page${r.pages}of${r.pages}`);
  }
  const contents = strFromU8(files["CONTENTS.txt"]);
  expect(contents).toContain("from DataForge Knowledge Library");
  expect(contents).toContain("Not included (no PDF version, excluded before the export):");
  expect(contents.split("Not included (no PDF version, excluded before the export):")[1].trim().split("\n")).toHaveLength(nonPdf);
  expect(errors).toEqual([]);
});

test("subject pack: every concept note of a subject as one PDF; remove and clear in the tray", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/knowledge-library/devtools");
  const panel = page.getByTestId("klx-subject-pack");
  await expect(panel).toContainText("Every published concept note of Developer Tools and Backend (8)");
  await panel.getByTestId("klx-subject-review").click();
  const dialog = page.getByTestId("klx-dialog");
  await expect(dialog.getByTestId("klx-plan-table").locator("tbody tr")).toHaveCount(8);
  await expect(dialog.getByTestId("klx-excluded")).toHaveCount(0);
  await dialog.getByTestId("klx-build").click();
  await expect(dialog.getByTestId("klx-progress")).toBeVisible();
  await expect(dialog.getByTestId("klx-progress")).toContainText(/\d+ of 8/);
  await expect(dialog.getByTestId("klx-book-result")).toContainText("Ready: 8 of 8 items", { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), dialog.getByTestId("klx-save-pdf").click()]);
  expect(dl.suggestedFilename()).toBe("dataforge-developer-tools-and-backend-study-pack.pdf");
  const r = await pdfText(await bytesOf(dl));
  expect(r.pages).toBeGreaterThan(40);
  expect(flat(r.text[0])).toContain(flat("8 notes"));
  await dialog.getByRole("button", { name: "Close" }).click();

  // Tray: tick two notes, remove one, clear.
  const picks = page.locator("[data-pick]");
  await picks.nth(0).locator("input").check();
  await picks.nth(1).locator("input").check();
  await expect(page.getByTestId("klx-pack").getByRole("listitem")).toHaveCount(2);
  await page.getByTestId("klx-pack").getByRole("button", { name: /^Remove / }).first().click();
  await expect(page.getByTestId("klx-pack").getByRole("listitem")).toHaveCount(1);
  await page.getByTestId("klx-clear-pack").click();
  await expect(page.getByTestId("klx-pack-empty")).toBeVisible();
  expect(errors).toEqual([]);
});

test("cancel stops the build and saves nothing; a failing note is reported, never skipped silently", async ({ page }) => {
  await page.goto("/knowledge-library/python");
  const panel = page.getByTestId("klx-subject-pack");
  await panel.locator('input[data-group="problem"]').check();
  await panel.getByTestId("klx-subject-review").click();
  const dialog = page.getByTestId("klx-dialog");
  await expect(dialog.getByTestId("klx-plan")).toContainText(/notes will be exported/);
  let downloads = 0;
  page.on("download", () => downloads++);
  await dialog.getByTestId("klx-build").click();
  await expect(dialog.getByTestId("klx-progress")).toBeVisible();
  await dialog.getByTestId("klx-cancel").click();
  await expect(dialog.getByTestId("klx-cancelled")).toHaveText("Cancelled. Nothing was saved.");
  expect(downloads).toBe(0);
  await dialog.getByRole("button", { name: "Close" }).click();

  // A stale pack entry (unpublished id) and a page without PDF: both listed before download, with reasons.
  await page.evaluate(() => localStorage.setItem("sqlp.klib.pack.v1", JSON.stringify([
    { id: "klib:api-idempotency", title: "Idempotency", href: "/knowledge-library/apis/api-idempotency" },
    { id: "klib:sql-removed-note", title: "Removed note", href: "/knowledge-library/sql/sql-removed-note" },
    { id: "tool:api", title: "API visualizer", href: "/visual/api" },
  ])));
  await page.goto("/knowledge-library");
  await page.getByTestId("klx-review-pack").click();
  const d = page.getByTestId("klx-dialog");
  await expect(d.getByTestId("klx-excluded")).toContainText("Removed note");
  await expect(d.getByTestId("klx-excluded")).toContainText("not published");
  await expect(d.getByTestId("klx-excluded")).toContainText("Interactive tool: it is interactive and has no PDF version");
  await expect(d.getByTestId("klx-plan-table").locator("tbody tr")).toHaveCount(1);
});
