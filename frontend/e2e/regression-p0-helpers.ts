/**
 * Shared helpers for the P0 regression specs (regression-p0-*.spec.ts): open a SQL question, submit or run SQL, and read what
 * the app stored in localStorage. Progress lives under `sqlp.public.progress` (src/site/lib/progress.ts): a counted submit
 * increments `questions[n].attempts` and appends an `{ t: "attempt" }` event; a wrong submit or a failed run adds to
 * `mistakes["sql:n"]` (count, runErrors).
 *
 * Run against a local production build only:
 *   npm run build:site && node scripts/serve-dist.mjs dist-site --port 4711 &
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4711 npx playwright test e2e/regression-p0-*.spec.ts --project=desktop --project=mobile
 */
import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";
import { focusEditorAt, setEditorText, waitForEditor } from "./editor-helpers";

/** 250^4 rows to count: always runs past the 8 s query limit. */
export const RUNAWAY = "SELECT count(*) FROM order_details a CROSS JOIN order_details b CROSS JOIN order_details c CROSS JOIN order_details d;";

export type Stored = {
  questions?: Record<string, { attempts?: number; lastSql?: string; solvedAt?: string }>;
  mistakes?: Record<string, { count?: number; runErrors?: number }>;
  events?: { ref: string; t: string; ok?: boolean; kind?: string }[];
};

export const stored = (page: Page): Promise<Stored> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.public.progress") ?? "{}") as Stored);
export const attemptsOf = async (page: Page, n: number) => (await stored(page)).questions?.[String(n)]?.attempts ?? 0;
export const attemptEvents = async (page: Page, n: number) => ((await stored(page)).events ?? []).filter((e) => e.ref === `sql:${n}` && e.t === "attempt").length;

/** Buttons of the practice editor. "Run All" keeps its accessible name on phones, where " All" is visually hidden. */
export const submitButton = (page: Page) => page.getByRole("button", { name: "Submit", exact: true });
export const runButton = (page: Page) => page.getByRole("button", { name: "Run All", exact: true });
export const stopButton = (page: Page) => page.getByRole("button", { name: "Stop", exact: true });
export const results = (page: Page): Locator => page.locator("#pp-results");
export const verdict = (page: Page): Locator => page.getByTestId("verdict");
/** The verdict's label line ("ROWS MATCH 75/75"; shown upper case by CSS). */
export const verdictLabel = (page: Page): Locator => verdict(page).locator("p.pm-verdict");

/**
 * Open a question page, accept any confirm/alert, wait for the editor. `waitDb` also starts PostgreSQL and waits until it is
 * ready. Submit is enabled before the database has started (PracticePanel starts it on the first focus inside the panel), so
 * waiting for Submit alone let the first submit pay the whole database start inside its own, shorter step limit.
 */
export async function openQuestion(page: Page, slug: string, { waitDb = true } = {}) {
  page.on("dialog", (d) => void d.accept());
  await page.goto(`/questions/${slug}`);
  await showEditor(page);
  if (!waitDb) return;
  await focusEditorAt(page);
  await expect(page.getByText(/Ready · /).first()).toBeVisible({ timeout: 180_000 });
  await expect(submitButton(page)).toBeEnabled();
}

/**
 * Below lg the page is one column and the editor loads only when its slot nears the viewport: jump there with the "Page
 * sections" bar (as e2e/editor-hybrid.spec.ts does), then wait for the editor. Also used after client-side navigation.
 */
export async function showEditor(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 1024) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
  await waitForEditor(page);
}
/**
 * Submit `sql` and wait until the grader's verdict for it is stored: the attempt counter moves from `before` to `before + 1`.
 * This is the sync point between two submits whose verdicts read the same.
 */
export async function submitCounted(page: Page, n: number, sql: string) {
  const before = await attemptsOf(page, n);
  await setEditorText(page, sql);
  await submitButton(page).click();
  await expect.poll(() => attemptsOf(page, n), { timeout: 60_000, message: `submit counted: ${sql.slice(0, 60)}` }).toBe(before + 1);
  await expect(verdict(page)).toBeVisible();
}

export const referenceOf = async (page: Page, slug: string) =>
  ((await (await page.request.get(`/data/q/${slug}.json`)).json()) as { referenceQuery: string }).referenceQuery;
