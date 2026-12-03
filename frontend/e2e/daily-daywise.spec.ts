import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

/**
 * Day-wise Daily Learning: selecting a day on the roadmap opens that day's own detailed lesson, and navigation, path preview
 * and progress behave. Runs on desktop and mobile. See docs/audit/DATAFORGE_DAILY_LEARNING_DAYWISE_AUDIT.md.
 */
const KEY = "sqlp.public.progress";
const noHorizontalScroll = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const progress = (p: Page) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null"), KEY);
const seed = (p: Page, daily: object) =>
  p.addInitScript(([k, d]) => {
    try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem(k as string, JSON.stringify({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"], daily: d })); sessionStorage.setItem("seeded", "1"); } } catch { /* ignore */ }
  }, [KEY, daily]);
const lessonLoaded = async (p: Page, day: number, title: RegExp) => {
  await expect(p.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(p).toHaveTitle(new RegExp(`^Day ${day}:`));
  await expect(p.getByTestId("lesson-contents")).toBeVisible();
};

// The prerendered 404 page does not know the address, so on an invalid /daily/... URL React logs hydration error #418/#423 and
// re-renders on the client. That predates this work (it also happens on plain main) and is listed in the audit as a remaining
// defect. Only the invalid-route test tolerates it, and only those two codes.
let tolerateHydrationOn404 = false;
test.beforeEach(async ({ page }) => {
  tolerateHydrationOn404 = false;
  page.on("pageerror", (e) => {
    if (tolerateHydrationOn404 && /React error #(418|423)/.test(e.message)) return;
    throw new Error(`page error: ${e.message}`);
  });
});

test("roadmap day entry states day, title, topics, time, lesson availability and status, and the whole entry opens the lesson", async ({ page }) => {
  await page.goto("/daily");
  const row = page.locator('[data-day-id="d001"] a');
  await expect(row).toBeVisible();
  await expect(row).toContainText("Day 1");
  await expect(row).toContainText("Install Python, the REPL and your first script");
  await expect(row).toContainText("REPL vs script"); // topics
  await expect(row).toContainText(/2\.2 h/); // duration
  await expect(row).toContainText("Full lesson ready");
  await expect(row).toContainText("Available"); // status text is visible at every width, mobile included
  await expect(row).toHaveAttribute("href", "/daily/day/1");
  // Click on the topics line (not the title): the entire row is the link.
  await row.getByText("REPL vs script").click();
  await expect(page).toHaveURL(/\/daily\/day\/1$/);
  await lessonLoaded(page, 1, /Install Python/);
  await expect(page.getByRole("heading", { name: "Objectives" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Understand" }).first()).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("Day 1 to Day 2 and back keeps the correct lesson, with back-to-roadmap returning to the phase", async ({ page }) => {
  await page.goto("/daily/day/1");
  await lessonLoaded(page, 1, /Install Python/);
  const nav = page.getByRole("navigation", { name: "Lesson navigation" });
  await expect(nav.getByRole("link", { name: /Previous/ })).toHaveCount(0); // Day 1 has no previous
  await nav.getByRole("link", { name: /Next: Day 2/ }).click();
  await expect(page).toHaveURL(/\/daily\/day\/2$/);
  await lessonLoaded(page, 2, /Variables and data types/);
  await expect(page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: /Next: Day 3/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: /Previous: Day 1/ }).click();
  await expect(page).toHaveURL(/\/daily\/day\/1$/);
  await lessonLoaded(page, 1, /Install Python/);
  await page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: "Back to roadmap" }).click();
  await expect(page).toHaveURL(/\/daily\?phase=python-fundamentals$/);
  await expect(page.locator("#phase-python-fundamentals").getByRole("button", { expanded: true })).toBeVisible();
});

test("clicking Day 2 in the roadmap opens Day 2's own content", async ({ page }) => {
  await page.goto("/daily");
  await page.locator('[data-day-id="d002"] a').click();
  await expect(page).toHaveURL(/\/daily\/day\/2$/);
  await lessonLoaded(page, 2, /Variables and data types/);
  await expect(page.getByText(/In this lesson: \d+ runnable examples?/)).toBeVisible();
});

test("every lesson section that exists is listed in the lesson contents and opens its step", async ({ page }) => {
  await page.goto("/daily/day/12");
  await lessonLoaded(page, 12, /while loops/);
  const outline = page.getByRole("navigation", { name: "Lesson contents" });
  // On narrow screens the rail is a disclosure.
  if (!(await outline.isVisible())) await page.getByRole("button", { name: "Lesson overview" }).click();
  for (const label of ["Theory and explanations", "Syntax and key functions", "Step-by-step examples", "Guided exercises", "Independent exercises", "Knowledge check", "Review and recap", "Completion"]) {
    await expect(outline.getByRole("button", { name: new RegExp(label) })).toBeVisible();
  }
  await outline.getByRole("button", { name: /Knowledge check/ }).click();
  await expect(page.getByRole("heading", { name: "Knowledge check" }).first()).toBeVisible();
  await outline.getByRole("button", { name: /Review and recap/ }).click();
  await expect(page.getByRole("heading", { name: "Daily review" })).toBeVisible();
});

test("jump to day opens a late common day; Day 90 offers the path choice instead of a dead end", async ({ page }) => {
  await page.goto("/daily");
  await page.getByLabel("Open day").fill("89");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(/\/daily\/day\/89$/);
  await lessonLoaded(page, 89, /Sampling and confidence intervals/);
  await page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: /Next: Day 90/ }).click();
  await lessonLoaded(page, 90, /Hypothesis testing/);
  const nav = page.getByRole("navigation", { name: "Lesson navigation" });
  await expect(nav.getByRole("link", { name: /Next:/ })).toHaveCount(0); // no path yet
  const choice = page.getByRole("region", { name: "Choose your path" }).or(page.locator('[aria-label="Choose your path"]')).first();
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Follow this path" }).first().click();
  await expect(page).toHaveURL(/\/daily\/analyst\/day\/91$/);
  await lessonLoaded(page, 91, /Excel workbooks/);
  expect((await progress(page)).daily.path).toBe("analyst");
  // With a path chosen, Day 90 now links to Day 91 of that path.
  await page.goto("/daily/day/90");
  await expect(page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: /Next: Day 91/ })).toHaveAttribute("href", "/daily/analyst/day/91");
});

test("jump to day rejects out-of-range numbers and path-less days beyond 90", async ({ page }) => {
  await page.goto("/daily");
  await page.getByLabel("Open day").fill("181");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("1 to 180");
  await page.getByLabel("Open day").fill("120");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("path");
  await expect(page).toHaveURL(/\/daily$/);
});

for (const [path, title, first, firstTitle, secondNext] of [
  ["analyst", "Data Analyst", "a091", /Excel workbooks/, /Next: Day 92/],
  ["engineer", "Data Engineer", "e091", /./, /Next: Day 92/],
] as const) {
  test(`previewing the ${title} path opens its first day without changing the selected path or progress`, async ({ page }) => {
    await seed(page, { days: { d001: { theory: "2026-12-01T10:00:00.000Z" } } });
    await page.goto("/daily");
    const before = await progress(page);
    expect(before.daily.path).toBeUndefined();
    await page.locator(`[data-help="daily-path"]`).getByRole("button", { name: "Preview roadmap" }).nth(path === "analyst" ? 0 : 1).click();
    await expect(page.getByRole("status").filter({ hasText: `previewing the ${title} path` })).toBeVisible();
    const row = page.locator(`[data-day-id="${first}"] a`);
    await expect(row).toHaveAttribute("href", `/daily/${path}/day/91`);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/daily/${path}/day/91$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(firstTitle);
    await expect(page.getByTestId("lesson-contents")).toBeVisible();
    await expect(page.getByTestId("path-notice")).toContainText("Nothing here changes your path");
    const nav = page.getByRole("navigation", { name: "Lesson navigation" });
    await expect(nav.getByRole("link", { name: /Previous: Day 90/ })).toHaveAttribute("href", "/daily/day/90");
    await expect(nav.getByRole("link", { name: secondNext })).toHaveAttribute("href", new RegExp(`/daily/${path}/day/92$`));
    const after = await progress(page);
    expect(after.daily.path).toBeUndefined(); // preview never selects the path
    expect(after.daily.days.d001).toEqual(before.daily.days.d001); // and never touches progress
  });
}

test("switching paths keeps work done on the other path, and Day 90 follows the selected path", async ({ page }) => {
  await seed(page, { path: "analyst", days: { d001: { completedAt: "2026-12-01T10:00:00.000Z" }, a091: { theory: "2026-12-01T11:00:00.000Z" } } });
  await page.goto("/daily");
  await page.locator('[data-help="daily-path"]').getByRole("button", { name: "Switch to this path" }).click();
  await expect(page.getByText(/Following: Data Engineer/)).toBeVisible();
  let p = await progress(page);
  expect(p.daily.path).toBe("engineer");
  expect(p.daily.days.a091.theory).toBe("2026-12-01T11:00:00.000Z");
  expect(p.daily.days.d001.completedAt).toBeTruthy();
  await page.goto("/daily/day/90");
  await expect(page.getByRole("navigation", { name: "Lesson navigation" }).getByRole("link", { name: /Next: Day 91/ })).toHaveAttribute("href", "/daily/engineer/day/91");
  // The analyst lesson is still reachable and says it is outside the chosen path.
  await page.goto("/daily/analyst/day/91");
  await expect(page.getByTestId("path-notice")).toContainText("following the Data Engineer");
  p = await progress(page);
  expect(p.daily.path).toBe("engineer");
  await page.getByTestId("path-notice").getByRole("button", { name: "Switch to this path" }).click();
  await expect(page.getByTestId("path-notice")).toHaveCount(0);
  p = await progress(page);
  expect(p.daily.path).toBe("analyst");
  expect(p.daily.days.a091.theory).toBe("2026-12-01T11:00:00.000Z");
});

test("direct URL and refresh load the right lesson for first, middle and last days of each route", async ({ page }) => {
  for (const [url, day, title] of [
    ["/daily/day/45", 45, /./], ["/daily/day/90", 90, /Hypothesis testing/],
    ["/daily/analyst/day/180", 180, /Capstone/], ["/daily/engineer/day/100", 100, /./], ["/daily/engineer/day/180", 180, /Capstone/],
  ] as const) {
    await page.goto(url);
    await lessonLoaded(page, day, title);
    await page.reload();
    await lessonLoaded(page, day, title);
  }
});

test("invalid or unpublished lesson routes show the not-found page", async ({ page }) => {
  tolerateHydrationOn404 = true;
  for (const url of ["/daily/day/0", "/daily/day/91", "/daily/day/181", "/daily/day/abc", "/daily/analyst/day/90", "/daily/analyst/day/181", "/daily/teacher/day/91"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 }), url).toHaveText("Page not found");
    await expect(page.getByRole("link", { name: /Daily Learning roadmap/ }), url).toHaveAttribute("href", "/daily");
  }
});

test("progress: read, revisit, refresh; roadmap shows In progress and Completed; revisiting a completed lesson keeps its record", async ({ page }) => {
  await seed(page, { days: { d002: { theory: "2026-12-01T10:00:00.000Z", startedAt: "2026-12-01T10:00:00.000Z" }, d003: { completedAt: "2026-12-01T10:00:00.000Z", theory: "2026-12-01T10:00:00.000Z", check: { best: 1, last: 1, at: "2026-12-01T10:00:00.000Z" } } } });
  await page.goto("/daily");
  await expect(page.locator('[data-day-id="d002"] a')).toContainText("In progress");
  await expect(page.locator('[data-day-id="d003"] a')).toContainText("Completed");
  await page.goto("/daily/day/1");
  // Scrolling the button into view can reach the end of the theory, which marks it read on its own and removes the button.
  // Either way the day ends up read, so a click that loses that race is fine.
  await page.getByRole("button", { name: "Mark as read" }).click({ timeout: 5_000 }).catch(() => undefined);
  await expect(page.getByText("Theory read.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Theory read.")).toBeVisible();
  expect((await progress(page)).daily.days.d001.theory).toBeTruthy();
  // Completed lesson: open, navigate away and back, record intact.
  await page.goto("/daily/day/3");
  await expect(page.getByText("Day complete")).toBeVisible();
  await page.getByRole("navigation", { name: "Previous and next day" }).getByRole("link", { name: /Day 2/ }).click();
  await page.goBack();
  await expect(page).toHaveURL(/\/daily\/day\/3$/);
  const d003 = (await progress(page)).daily.days.d003;
  expect(d003.completedAt).toBe("2026-12-01T10:00:00.000Z");
  expect(d003.check.best).toBe(1);
  await page.goto("/daily");
  await page.locator('[data-day-id="d001"] a').first().click();
  await expect(page.getByText("Theory read.")).toBeVisible();
});

test("the next-day link on the completion step is an in-app link", async ({ page }) => {
  await seed(page, { days: { d001: { completedAt: "2026-12-01T10:00:00.000Z", theory: "2026-12-01T10:00:00.000Z", check: { best: 1, last: 1, at: "2026-12-01T10:00:00.000Z" } } } });
  await page.goto("/daily/day/1");
  await page.getByRole("list", { name: "Lesson steps" }).getByRole("button").nth(6).click();
  const next = page.getByRole("link", { name: /Continue to Day 2/ });
  await expect(next).toHaveAttribute("href", "/daily/day/2");
  await next.click();
  await lessonLoaded(page, 2, /Variables and data types/);
});

test("the roadmap offers expand and collapse for every phase and has no horizontal scroll", async ({ page }) => {
  await page.goto("/daily");
  const roadmap = page.locator('[data-help="daily-roadmap"]');
  await roadmap.getByRole("button", { name: "Expand all phases" }).click();
  await expect(roadmap.getByRole("button", { expanded: true })).toHaveCount(8);
  await expect(roadmap.locator("[data-day-id]")).toHaveCount(90);
  await roadmap.getByRole("button", { name: "Collapse all" }).click();
  await expect(roadmap.getByRole("button", { expanded: true })).toHaveCount(0);
  expect(await noHorizontalScroll(page)).toBe(true);
});
