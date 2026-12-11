import { expect, test } from "./fixtures";

/**
 * Knowledge Library interactive widgets (agent D2), against a real build served like production:
 *
 *   DF_DIST=dist-site-d2 npm run build:site && node scripts/serve-dist.mjs dist-site-d2 --port 4196 &
 *   E2E_BASE_URL=http://localhost:4196 npx playwright test e2e/klib-widgets.spec.ts --project=desktop --project=mobile
 *
 * The prerendered page shows a static fallback (caption, summary, "Start interactive explanation"); the widget module loads
 * on the client only. Every widget is labelled "Conceptual simulation", steps by buttons and keys, narrates each step in a
 * live region, never plays by itself, and fits a phone screen.
 */
test.use({ serviceWorkers: "block" });
test.setTimeout(90_000);

/** One concept note per widget that a published note references. */
const NOTES: { widget: string; path: string; title: string }[] = [
  { widget: "sql-logical-order", path: "/knowledge-library/sql/sql-logical-order", title: "Logical processing order" },
  { widget: "sql-join", path: "/knowledge-library/sql/sql-joins", title: "How joins match rows" },
  { widget: "sql-window-frame", path: "/knowledge-library/sql/sql-window-functions", title: "Window frames: ROWS vs RANGE" },
  { widget: "api-request-lifecycle", path: "/knowledge-library/apis/api-request-response-lifecycle", title: "Life of an HTTP request" },
  { widget: "api-auth-flow", path: "/knowledge-library/apis/api-oauth2", title: "OAuth 2.0 authorization code flow" },
  { widget: "api-retry-backoff", path: "/knowledge-library/apis/api-retries-rate-limits", title: "Retries with exponential backoff" },
  { widget: "api-pagination", path: "/knowledge-library/apis/api-pagination", title: "Offset vs cursor pagination" },
  { widget: "de-etl-stages", path: "/knowledge-library/data-engineering/de-etl-vs-elt", title: "ETL: extract, validate, transform, load" },
  { widget: "de-batch-vs-stream", path: "/knowledge-library/data-engineering/de-batch-vs-streaming", title: "Batch vs stream processing" },
  { widget: "de-kafka-flow", path: "/knowledge-library/data-engineering/de-kafka", title: "Kafka: partitions, offsets, consumer groups" },
];

test("the prerendered note has a static widget fallback and no widget code", async ({ request }) => {
  const res = await request.get("/knowledge-library/sql/sql-logical-order");
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('data-widget-mount="sql-logical-order"');
  expect(html).toContain("Start interactive explanation");
  expect(html).toContain("Conceptual simulation");
  expect(html).not.toContain("klw-ctrls");
});

for (const n of NOTES) {
  test(`${n.widget}: starts from the fallback, steps with buttons and keys, narrates`, async ({ page }) => {
    await page.goto(n.path);
    const mount = page.locator(`[data-widget-mount="${n.widget}"]`).first();
    await expect(mount).toBeAttached();
    const start = mount.getByRole("button", { name: "Start interactive explanation" });
    if (await start.isVisible().catch(() => false)) await start.click().catch(() => undefined); // may already have loaded on scroll
    const region = page.getByRole("region", { name: n.title, exact: true }).first();
    await expect(region).toBeVisible({ timeout: 20_000 });
    await expect(region.getByText("Conceptual simulation", { exact: true })).toBeVisible();
    const live = region.locator("[aria-live=polite]");
    await expect(live).toContainText(/Step 1 of \d+/);
    await region.getByRole("button", { name: "Next step" }).click();
    await expect(live).toContainText(/Step 2 of \d+/);
    await region.getByRole("button", { name: "Next step" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(live).toContainText(/Step 1 of \d+/);
    for (const b of await region.getByRole("button").all()) {
      const box = await b.boundingBox();
      if (box) { expect(box.width, await b.getAttribute("aria-label") ?? "").toBeGreaterThanOrEqual(43.5); expect(box.height).toBeGreaterThanOrEqual(43.5); }
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("the note page hydrates without React errors (#418) around the widget fallback", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/knowledge-library/sql/sql-logical-order");
  expect(errors.filter((e) => /#418|#423|#425|hydrat/i.test(e))).toEqual([]);
});

test("Start moves focus to the widget, and nothing plays by itself under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/knowledge-library/sql/sql-logical-order");
  const mount = page.locator('[data-widget-mount="sql-logical-order"]').first();
  const start = mount.getByRole("button", { name: "Start interactive explanation" });
  if (await start.isVisible().catch(() => false)) {
    await start.click();
    await expect(page.getByRole("heading", { name: "Logical processing order", exact: true })).toBeFocused();
  }
  const region = page.getByRole("region", { name: "Logical processing order", exact: true }).first();
  await expect(region).toContainText("Reduced motion is on");
  await page.waitForTimeout(3500);
  await expect(region.locator("[aria-live=polite]")).toContainText(/Step 1 of/);
  // Play is still available as an explicit action and advances without animation.
  await region.getByRole("button", { name: "Play" }).click();
  await expect(region.locator("[aria-live=polite]")).toContainText(/Step 2 of/, { timeout: 6000 });
  await region.getByRole("button", { name: "Pause" }).click();
});

test("the widget loads by itself when scrolled into view", async ({ page }) => {
  await page.goto("/knowledge-library/sql/sql-logical-order");
  const mount = page.locator('[data-widget-mount="sql-logical-order"]').first();
  await mount.scrollIntoViewIfNeeded();
  await expect(page.getByRole("region", { name: "Logical processing order", exact: true }).first()).toBeVisible({ timeout: 20_000 });
});
