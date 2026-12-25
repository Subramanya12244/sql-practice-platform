/**
 * Regression P2 (security/regression brief 2026-12-25, §2.6): the routes no other spec opens load without a page error or a
 * console error. Dynamic params come from the prerendered build (dist-site), so the slugs are ones the site really publishes.
 * Account pages on a build without Supabase must say accounts are off, not fail.
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p2-routes.spec.ts
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./fixtures";

const DIST = process.env.E2E_DIST ?? join(process.cwd(), "dist-site") // run from frontend/, like the npm scripts;

/** The first prerendered page under `dir` (e.g. "interview" -> "/interview/<slug>"), skipping the given names. */
function firstPage(dir: string, skip: string[] = []): string {
  const abs = join(DIST, dir);
  if (!existsSync(abs)) throw new Error(`no prerendered pages under ${dir} (build dist-site first)`);
  const names = readdirSync(abs, { withFileTypes: true })
    .map((d) => (d.isDirectory() ? d.name : d.name.replace(/\.html$/, "")))
    .filter((n) => n && n !== "index" && !skip.includes(n) && !n.startsWith("."))
    .sort();
  if (!names.length) throw new Error(`no prerendered pages under ${dir}`);
  return `/${dir}/${names[0]}`;
}

function handwrittenPage(): string {
  const abs = join(DIST, "handwritten");
  const types = readdirSync(abs, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const t of types) {
    const refs = readdirSync(join(abs, t), { withFileTypes: true })
      .map((d) => (d.isDirectory() ? d.name : d.name.replace(/\.html$/, "")))
      .filter((n) => n && n !== "index" && n !== "both").sort();
    if (refs.length) return `/handwritten/${t}/${refs[0]}`;
  }
  throw new Error("no prerendered handwritten page");
}

const STATIC = [
  "/portfolio/export", "/debug-lab", "/assessments", "/questions/custom", "/challenge", "/leaderboard", "/profile", "/interview",
  "/solution-comparison", "/readiness", "/ai-tutor", "/data-generator", "/data-engineering", "/achievements", "/career",
  "/career/companies", "/career/answers", "/data-quality", "/lab", "/history", "/admin",
];
const DYNAMIC: [string, () => string][] = [
  ["/interview/:slug", () => firstPage("interview")],
  ["/patterns/:slug", () => firstPage("patterns")],
  ["/shortcuts/:slug", () => firstPage("shortcuts")],
  ["/career/companies/:id", () => firstPage("career/companies")],
  ["/handwritten/:type/:ref", handwrittenPage],
];

/** Pages that need accounts: on this build (no Supabase) they must say so. */
const NO_ACCOUNTS: Record<string, RegExp> = {
  "/admin": /Accounts are not enabled on this deployment\./,
  "/profile": /Community features need accounts, which are not enabled on this deployment\./,
  "/leaderboard": /not enabled on this deployment/,
};

/**
 * Pages whose normal state on this build has no h1: the expected text instead. /questions/custom shows an admin-made question
 * (?q=slug, migration 010); with no accounts there are none, so it shows its empty state (which has no h1: an a11y gap, reported).
 */
const NO_H1: Record<string, RegExp> = {
  "/questions/custom": /Question not found/,
};

/** Noise that is not the page's fault: none expected; keep this list empty unless a reason is written next to an entry. */
const IGNORED_CONSOLE: RegExp[] = [];

const ROUTES: [string, () => string][] = [...STATIC.map((r): [string, () => string] => [r, () => r]), ...DYNAMIC];

for (const [label, resolve] of ROUTES) {
  test(`loads without console errors: ${label}`, async ({ page }) => {
    const url = resolve();
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED_CONSOLE.some((re) => re.test(m.text()))) problems.push(`console: ${m.text()}`); });
    page.on("dialog", (d) => void d.dismiss());
    const res = await page.goto(url, { waitUntil: "load" });
    expect(res?.status(), `${url} status`).toBe(200);
    if (NO_H1[label]) await expect(page.getByText(NO_H1[label]).first()).toBeVisible();
    else await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByText(/^Page not found$/)).toHaveCount(0);
    if (NO_ACCOUNTS[label]) await expect(page.getByText(NO_ACCOUNTS[label]).first()).toBeVisible();
    await page.waitForTimeout(1500); // hydration effects and lazy chunks
    expect(problems, `${url}`).toEqual([]);
  });
}
