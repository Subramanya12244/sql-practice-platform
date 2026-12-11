import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ConsoleMessage, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { prefsForProfile } from "../src/site/lib/motion-studio/store";

/**
 * Visual Notes (Agent F): hub, note pages, the Player, reduced motion, spoilers, downloads, entry points and responsive layout,
 * against a real build. Run it on the prerendered site (vite preview serves the home page for every path, so use serve-dist):
 *
 *   DF_DIST=dist-site-vn npm run build:site && node scripts/serve-dist.mjs dist-site-vn --port 4191 &
 *   E2E_BASE_URL=http://localhost:4191 npx playwright test e2e/visual-notes.spec.ts --project=desktop --project=mobile
 *
 * VN_SHOTS=1 also writes screenshots to docs/visual-notes/screenshots/f-*.png (desktop 1440 and phone 390).
 */
const SHOTS = process.env.VN_SHOTS ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/visual-notes/screenshots") : null;
const Q06 = "/visual-notes/sql/q06-customers-above-average-revenue";
const NORTHWIND = "/visual-notes/dataset/northwind";
const NOTES = [NORTHWIND, Q06, "/visual-notes/python/pandas-groupby-agg", "/visual-notes/python/numpy-moving-sum", "/visual-notes/python/cycle-detect-directed", "/visual-notes/subject/sql"];

/** Console errors and uncaught page errors during a test. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m: ConsoleMessage) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}
const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (page: Page, name: string, fullPage = false) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `f-${name}.png`), fullPage }); };
const width = (page: Page) => page.viewportSize()!.width;
const status = (page: Page) => page.getByTestId("vn-player-status");

test.describe("Visual Notes", () => {
  test("hub: search, filters, favourites and recently viewed", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/visual-notes");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const count = page.getByTestId("vn-result-count");
    const all = await count.textContent();
    await page.getByPlaceholder("Title, summary or concept").fill("above average revenue");
    await expect(count).not.toHaveText(all!);
    await expect(page.getByRole("link", { name: /Customers Above Average Revenue/ }).first()).toBeVisible();
    await page.getByRole("button", { name: "Clear", exact: true }).click();
    await page.getByRole("combobox", { name: "Subject", exact: true }).selectOption("pandas");
    await expect(count).toContainText("13 of 338"); // 12 problem notes + the Pandas subject note (338 = 331 + 7 lab dataset notes)
    await page.getByRole("button", { name: "Clear", exact: true }).click();

    // Favourite a note, then find it (and the visit) on the hub.
    await page.goto(Q06);
    await page.getByRole("button", { name: /Add to favourites/ }).click();
    await expect(page.getByRole("button", { name: /Favourite/ })).toBeVisible();
    await page.goto("/visual-notes");
    await expect(page.getByRole("region", { name: "Favourites" }).getByRole("link", { name: /Customers Above Average Revenue/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Recently viewed" }).getByRole("link", { name: /Customers Above Average Revenue/ })).toBeVisible();
    const marks = await page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.public.progress") ?? "{}").bookmarks as string[]);
    expect(marks).toContain("vn:sql:q06-customers-above-average-revenue");
    expect(await overflowX(page)).toBeLessThanOrEqual(1);
    await shot(page, `hub-${width(page)}`);
    expect(errors).toEqual([]);
  });

  for (const href of NOTES) {
    test(`note page renders: ${href}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(href);
      const article = page.locator("article[data-vn-note]");
      await expect(article).toBeVisible();
      expect(await article.locator("[data-vn-section]").count()).toBeGreaterThan(5);
      expect(await article.locator("svg[role=img]").count()).toBeGreaterThan(0);
      // Direct load of a prerendered note: no autoplay, the whole note is visible.
      await expect(article).not.toHaveAttribute("data-vn-playing");
      expect(await overflowX(page)).toBeLessThanOrEqual(1);
      if (href === NORTHWIND || href === Q06) await shot(page, `${href.split("/").pop()!.slice(0, 3) === "q06" ? "q06" : "northwind"}-${width(page)}`);
      expect(errors).toEqual([]);
    });
  }

  test("player: autoplay from an in-app link, pause, play, next, previous, speed, replay, show everything", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/visual-notes");
    await page.getByRole("link", { name: /Northwind/ }).first().click();
    await expect(page).toHaveURL(/\/visual-notes\/dataset\/northwind$/);
    const article = page.locator("article[data-vn-note]");
    await expect(article).toHaveAttribute("data-vn-playing", "");
    await expect(status(page)).toContainText("Playing");
    await page.waitForTimeout(1200);
    await shot(page, `northwind-${width(page)}-playing`);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(article).toHaveAttribute("data-vn-paused", "");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(status(page)).toContainText("Playing");
    await page.getByRole("button", { name: "Next section" }).click();
    await expect(status(page)).toContainText("Section 2");
    await page.getByRole("button", { name: "Previous section" }).click();
    await expect(status(page)).toContainText("Section 1");
    await page.getByLabel("Animation speed").selectOption({ index: 3 });
    await page.getByRole("button", { name: "Replay from the start" }).click();
    await expect(status(page)).toContainText("Section 1");
    await page.getByRole("button", { name: "Show everything" }).click();
    await expect(article).not.toHaveAttribute("data-vn-playing");
    await shot(page, `northwind-${width(page)}-complete`);
    expect(errors).toEqual([]);
  });

  test("reduced motion: OS setting and the Motion Studio reduced profile show the whole note, play disabled", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/visual-notes");
    await page.getByRole("link", { name: /Northwind/ }).first().click();
    const article = page.locator("article[data-vn-note]");
    await expect(page.getByTestId("vn-player-reduced")).toBeVisible();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeDisabled();
    await expect(article).not.toHaveAttribute("data-vn-playing");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate((v) => localStorage.setItem("sqlp.motionStudio.v1", v), JSON.stringify(prefsForProfile("reduced")));
    await page.goto("/visual-notes");
    await page.getByRole("link", { name: /Northwind/ }).first().click();
    await expect(page.getByTestId("vn-player-reduced")).toBeVisible();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeDisabled();
    await expect(page.locator("article[data-vn-note]")).not.toHaveAttribute("data-vn-playing");
  });

  test("spoilers: SQL reveal; Python solution notes load only after reveal", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(Q06);
    await expect(page.locator("#vn-solution")).not.toContainText("WITH customer_revenue AS");
    await page.locator("#vn-solution").getByRole("button", { name: "Reveal solution" }).click();
    await expect(page.locator("#vn-solution")).toContainText("customer_revenue");
    await page.goto("/visual-notes/python/pandas-groupby-agg");
    const gate = page.getByTestId("vn-python-gate");
    await expect(gate).toBeVisible();
    // The hints already mention nunique; the solution's own last line does not appear before the reveal.
    const solutionLine = 'reset_index(drop=True)[cols]';
    await expect(page.locator("#vn-solution")).toHaveCount(0);
    await expect(page.locator("article[data-vn-note]")).not.toContainText(solutionLine);
    await gate.getByRole("button", { name: "Reveal solution notes" }).click();
    await expect(page.locator("#vn-solution")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("article[data-vn-note]")).toContainText(solutionLine);
    expect(errors).toEqual([]);
  });

  test("downloads: PDF, dataset and topic collections, diagram SVG and PNG", async ({ page, isMobile }, info) => {
    test.skip(isMobile, "downloads run once, on desktop");
    test.setTimeout(420_000);
    const dir = info.outputPath("downloads");
    fs.mkdirSync(dir, { recursive: true });
    const menuItem = async (name: string | RegExp) => {
      await page.getByRole("button", { name: "Download", exact: true }).click();
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: 180_000 }), page.getByRole("menuitem", { name }).first().click()]);
      const to = path.join(dir, d.suggestedFilename());
      await d.saveAs(to);
      return to;
    };
    /** Collections open the study-book dialog (D-03): build, then save every part. */
    const bookFrom = async (name: RegExp) => {
      await page.getByRole("button", { name: "Download", exact: true }).click();
      await page.getByRole("menuitem", { name }).first().click();
      const dialog = page.getByTestId("vn-study-book");
      await dialog.getByTestId("vn-book-start").click();
      await expect(dialog.getByTestId("vn-book-result")).toBeVisible({ timeout: 200_000 });
      const status = (await dialog.getByTestId("vn-book-result").locator("p").first().textContent()) ?? "";
      const files: string[] = [];
      const saves = dialog.getByTestId("vn-book-result").getByRole("button", { name: "Save PDF" });
      for (let i = 0; i < await saves.count(); i++) {
        const [d] = await Promise.all([page.waitForEvent("download"), saves.nth(i).click()]);
        const to = path.join(dir, d.suggestedFilename());
        await d.saveAs(to);
        files.push(to);
      }
      await dialog.getByRole("button", { name: "Close" }).click();
      return { status, files };
    };

    await page.goto(Q06);
    const pdf = await menuItem("Download PDF");
    expect(fs.readFileSync(pdf).subarray(0, 5).toString()).toBe("%PDF-");
    const topicBook = await bookFrom(/Download topic collection/);
    const topic = topicBook.files[0];
    expect(fs.readFileSync(topic).subarray(0, 5).toString()).toBe("%PDF-");
    const svg = await menuItem(/: download SVG/);
    expect(fs.readFileSync(svg, "utf8")).toContain("<svg");
    const png = await menuItem(/: download PNG/);
    expect(fs.readFileSync(png).subarray(1, 4).toString()).toBe("PNG");

    await page.goto(NORTHWIND);
    const single = await menuItem("Download PDF");
    expect(fs.statSync(single).size).toBeGreaterThan(10_000);
    const collBook = await bookFrom(/Download dataset collection \(with 150 related problem notes\)/);
    // 151 notes (the dataset note + its 150 problem notes) in parts of at most 40: nothing is dropped any more.
    expect(collBook.status).toMatch(/151 of 151 notes, \d+ pages in 4 parts/);
    expect(collBook.files).toHaveLength(4);
    const coll = collBook.files[0];
    expect(fs.statSync(coll).size).toBeGreaterThan(fs.statSync(single).size);

    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.vnotes.downloads.v1") ?? "{}") as Record<string, string>);
    expect(Object.keys(rec)).toEqual(expect.arrayContaining(["sql:q06-customers-above-average-revenue", "dataset:northwind"]));
    expect(Object.keys(rec).length).toBeGreaterThan(150);
    fs.writeFileSync(path.join(dir, "files.json"), JSON.stringify({ pdf, topic, svg, png, single, coll }, null, 2));
  });

  test("study book from the hub: multi-select, preview, ZIP, parts and cancel", async ({ page, isMobile }, info) => {
    test.skip(isMobile, "exports run once, on desktop");
    test.setTimeout(240_000);
    const dir = info.outputPath("book");
    fs.mkdirSync(dir, { recursive: true });
    const errors = watchErrors(page);
    await page.goto("/visual-notes");
    await page.getByTestId("vn-select-mode").click();
    const boxes = page.getByTestId("vn-select");
    for (let i = 0; i < 3; i++) await boxes.nth(i).check();
    await expect(page.getByTestId("vn-select-bar")).toContainText("3 notes selected");
    await page.getByTestId("vn-build-book").click();
    const dialog = page.getByTestId("vn-study-book");
    await dialog.getByTestId("vn-book-start").click();
    await expect(dialog.getByTestId("vn-book-result")).toContainText(/Ready: 3 of 3 notes, \d+ pages/, { timeout: 120_000 });
    await expect(dialog.getByTestId("vn-book-preview").locator("canvas").first()).toBeVisible({ timeout: 60_000 });
    await expect(dialog.getByTestId("vn-book-missing")).toHaveCount(0);
    const [d] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Save PDF" }).first().click()]);
    const book = path.join(dir, d.suggestedFilename());
    await d.saveAs(book);
    expect(fs.readFileSync(book).subarray(0, 5).toString()).toBe("%PDF-");
    await dialog.getByRole("button", { name: "Close" }).click();

    // The same selection as a ZIP of one PDF per note (+ CONTENTS.txt).
    await page.getByTestId("vn-build-zip").click();
    await dialog.getByTestId("vn-book-start").click();
    await expect(dialog.getByTestId("vn-zip-result")).toContainText(/Ready: 3 of 3 PDFs/, { timeout: 120_000 });
    const [z] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Save ZIP" }).click()]);
    const zip = path.join(dir, z.suggestedFilename());
    await z.saveAs(zip);
    expect(fs.readFileSync(zip).subarray(0, 2).toString()).toBe("PK");
    await dialog.getByRole("button", { name: "Close" }).click();

    // Every note: parts of at most 40; Cancel stops the build and saves nothing.
    await page.getByTestId("vn-select-shown").click();
    await expect(page.getByTestId("vn-select-bar")).toContainText("338 notes selected");
    await page.getByTestId("vn-build-book").click();
    await dialog.getByTestId("vn-book-start").click();
    await expect(dialog.getByTestId("vn-book-progress")).toContainText(/part 1 of 9/);
    await dialog.getByTestId("vn-book-cancel").click();
    await expect(dialog.getByText("Cancelled. Nothing was saved.")).toBeVisible();
    await expect(dialog.getByTestId("vn-book-start")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("lab dataset notes: namespaced, cross-linked with their practice namesakes and /datasets", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/visual-notes/dataset/lab-hr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("HR analytics (lab dataset)");
    await expect(page.locator("article[data-vn-note]")).toContainText("Which dataset is this?");
    await expect(page.locator('a[href="/visual-notes/dataset/hr"]').first()).toBeAttached();
    await page.goto("/visual-notes/dataset/hr");
    await expect(page.locator('a[href="/visual-notes/dataset/lab-hr"]').first()).toBeAttached();
    await page.goto("/datasets/hr");
    await expect(page.getByTestId("dataset-visual-notes").getByRole("link")).toHaveAttribute("href", "/visual-notes/dataset/lab-hr");
    // Study materials cross-link each other (D-07).
    await page.goto("/study-notes");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My solved-problem PDFs");
    for (const href of ["/visual-notes", "/study-notes", "/notes", "/shortcuts", "/mindmaps"]) {
      await page.goto(href);
      await expect(page.getByTestId("study-materials")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("Motion Studio minimal: no autoplay; idle scrolling moves the section counter", async ({ page }) => {
    await page.goto("/visual-notes");
    await page.evaluate((v) => localStorage.setItem("sqlp.motionStudio.v1", v), JSON.stringify(prefsForProfile("minimal")));
    await page.goto(Q06);
    const status = page.getByTestId("vn-player-status");
    await expect(status).toContainText("Ready to play. Section 1 of");
    await expect(page.locator("article[data-vn-note]")).not.toHaveAttribute("data-vn-playing");
    await page.mouse.wheel(0, 2500);
    await expect(status).not.toContainText("Section 1 of");
  });

  test("entry points link into Visual Notes", async ({ page }) => {
    const errors = watchErrors(page);
    const follow = async (from: string, link: ReturnType<Page["getByRole"]>, to: RegExp) => {
      await page.goto(from);
      await link.first().click();
      await expect(page).toHaveURL(to);
      await expect(page.locator("article[data-vn-note]")).toBeVisible();
    };
    await follow("/questions/q06-customers-above-average-revenue", page.getByRole("link", { name: "Visual notes", exact: true }), /\/visual-notes\/sql\/q06-customers-above-average-revenue$/);
    await follow("/practice/python/pandas-groupby-agg", page.getByRole("link", { name: "Visual notes", exact: true }), /\/visual-notes\/python\/pandas-groupby-agg$/);
    await follow("/schema", page.getByRole("link", { name: "Visual notes for Northwind" }), /\/visual-notes\/dataset\/northwind$/);
    await follow("/playground?db=hr", page.getByRole("link", { name: /Visual notes for HR/i }), /\/visual-notes\/dataset\/hr$/);
    await follow("/learn/topic/left-join", page.getByRole("link", { name: "SQL at a glance" }), /\/visual-notes\/subject\/sql$/);
    await follow("/learn/aggregates", page.getByRole("link", { name: "SQL at a glance" }), /\/visual-notes\/subject\/sql$/);

    // Mistake notebook: a recorded SQL mistake on Q6 links to its problem note.
    await page.goto("/visual-notes/dataset/northwind");
    await page.getByRole("button", { name: /Add to favourites/ }).click(); // writes a progress record we can extend
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("sqlp.public.progress")!);
      const at = new Date().toISOString();
      p.mistakes = { "sql:6": { ref: "sql:6", kind: "sql", topic: "group-by-having", categories: { "group-by": 1 }, count: 1, runErrors: 0, firstAt: at, lastAt: at } };
      localStorage.setItem("sqlp.public.progress", JSON.stringify(p));
    });
    await follow("/mistakes", page.getByRole("link", { name: "Visual notes", exact: true }), /\/visual-notes\/sql\/q06-customers-above-average-revenue$/);
    expect(errors).toEqual([]);
  });

  // Knowledge Library (klib stage 2, Agent B): the library holds the main Learn slot; Visual Notes sits under More and stays
  // reachable from the library hub.
  test("nav: Knowledge Library entry in Learn, Visual Notes reachable from it", async ({ page, isMobile }) => {
    test.skip(isMobile, "the drawer is covered by the nav specs; the entry is the same data");
    await page.goto("/learn");
    await expect(page.locator('a[href="/knowledge-library"]').first()).toBeAttached();
    await page.goto("/knowledge-library");
    await expect(page.locator('a[href="/visual-notes"]').first()).toBeAttached();
  });

  test("no horizontal page overflow at 390, 768 and 1440", async ({ page, isMobile }) => {
    test.skip(isMobile, "this test sets its own viewport sizes");
    for (const w of [390, 768, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const href of ["/visual-notes", ...NOTES]) {
        await page.goto(href);
        expect(await overflowX(page), `${href} @${w}`).toBeLessThanOrEqual(1);
      }
    }
  });
});
