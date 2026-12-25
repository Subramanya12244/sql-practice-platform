import { expect, test } from "./fixtures";

/** The redesigned shell and pages, in a real browser. */
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => { throw new Error(`page error: ${e.message}`); });
});

const noHScroll = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("homepage: the headline, both calls to action and the four paths", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Become a Data Professional." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start Learning" })).toHaveAttribute("href", "/daily/day/1");
  await expect(page.getByRole("link", { name: "Explore Practice" })).toHaveAttribute("href", "/questions");
  for (const t of ["SQL Developer", "Python for Data", "Data Analyst", "Data Engineer"]) await expect(page.getByRole("heading", { name: t })).toBeVisible();
  await expect(page.getByRole("list", { name: "Skills in SQL Developer" })).toBeVisible();
  expect(await noHScroll(page)).toBeLessThanOrEqual(1);
});

test("homepage: every link on the page opens a real page (no dead links)", async ({ page, request, baseURL }) => {
  await page.goto("/");
  const hrefs = await page.locator("main a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]))]);
  expect(hrefs.length).toBeGreaterThan(30);
  for (const h of hrefs) {
    const r = await request.get(`${baseURL}${h}`);
    expect(r.status(), h).toBeLessThan(400);
  }
});

test("navigation: six groups, the header trail, and tooltips from the descriptions", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop sidebar");
  await page.goto("/etl-builder");
  const side = page.getByRole("navigation", { name: "Main" });
  // Navigation regrouped (D13): Home and Career are no longer groups; Review and Progress are.
  await expect(side.locator("button[data-nav-group]")).toHaveText(["Learn", "Practice", "Labs", "Projects", "Review", "Progress"]);
  await expect(side.locator('[data-nav-group="labs"]')).toHaveAttribute("data-active", "true");
  const trail = page.getByTestId("breadcrumbs");
  await expect(trail).toContainText("Labs");
  await expect(trail).toContainText("ETL pipeline builder");
  // Older and specialist labs sit under "More" in the group (D13), one click away. The ETL builder is itself a "More" item now,
  // so on its page the list is already open: a click would close it.
  const more = side.locator('button[aria-controls="nav-labs-more"]');
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(side.getByRole("link", { name: "DAG simulator" })).toHaveAttribute("title", /retries and failures/);
});

test("search (Ctrl+K) finds a tool, a lesson and a Python exercise", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search the site" });
  await box.fill("etl");
  const options = page.locator("#search-results [role=option]");
  await expect(options.first()).toContainText("Tool");
  await expect(options.first()).toContainText("ETL pipeline builder");
  await box.fill("day 12");
  await expect(options.first()).toContainText("Day 12:");
  await box.fill("PY-085");
  await expect(options.first()).toContainText("Exercise");
  await options.first().click();
  await expect(page).toHaveURL(/\/practice\/python\//);
});

test("dashboard: next actions, revision, skill mastery and projects, from real (here: empty) progress", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "What to do next" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Start Day 1/ }).first()).toBeVisible();
  // Phase 5: "Revision and mistakes" is now the "What you are struggling with" sheet; a new learner has nothing flagged.
  await expect(page.getByRole("heading", { name: "What you are struggling with" })).toBeVisible();
  await expect(page.getByText("Nothing flagged")).toBeVisible({ timeout: 15_000 });
  const skills = page.getByRole("region", { name: "Skill mastery" });
  await expect(skills.getByRole("listitem")).toHaveCount(10);
  await expect(skills.getByRole("listitem").getByText("Not assessed")).toHaveCount(10); // a new learner has no evidence for any skill
  await expect(skills.getByText(/0 of 30 lessons completed/)).toBeVisible();
  // Phase 5: project completion is a group inside "What you have learned" (a group label, not a heading).
  // a200e73 (Dec 23 audit) replaced the code-style keys (`projects.completed  0 of N`) with plain labels; see DashStatDeck.tsx:7.
  const learned = page.getByRole("region", { name: "What you have learned" });
  await expect(learned.getByText(/^Projects completed: 0 of [1-9]\d*$/)).toBeVisible({ timeout: 15_000 });
  // with nothing started the group suggests a project to begin (or, if none is suggested, links to the projects lab)
  await expect(learned.locator('a[href^="/projects-lab"]').first()).toBeVisible();
  expect(await noHScroll(page)).toBeLessThanOrEqual(1);
});

test("dashboard: finishing lesson work changes the skill status (started, then practicing)", async ({ page }) => {
  await page.goto("/dashboard");
  // a visit alone is not progress
  await expect(page.getByRole("region", { name: "Skill mastery" }).getByRole("listitem").getByText("Not assessed")).toHaveCount(10);
  await page.evaluate(() => {
    // the store ignores records without a version or without the core sections (Phase 1 validation), so seed them
    const raw = { version: 1, questions: {}, activeDays: [], cards: {}, ...JSON.parse(localStorage.getItem("sqlp.public.progress") ?? "{}") };
    raw.daily = { days: { d031: { completedAt: "2026-02-01T10:00:00Z", lastVisit: "2026-02-01T10:00:00Z", theory: "2026-02-01T09:00:00Z" } } };
    localStorage.setItem("sqlp.public.progress", JSON.stringify(raw));
  });
  await page.reload();
  const sql = page.getByRole("region", { name: "Skill mastery" }).locator("li", { hasText: "SQL" }).first();
  await expect(sql).toContainText("Practicing");
  await expect(sql).toContainText("1 of 30 lessons completed");
});

test("labs and designers never scroll sideways on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  for (const path of ["/schema-designer", "/etl-builder", "/dag-simulator", "/dq-exercises", "/data-profiler", "/de-scenarios", "/query-visualizer", "/daily/day/3", "/learn", "/dashboard", "/learn/path/data-engineer", "/learn/topic/left-join", "/"]) {
    await page.goto(path);
    expect(await noHScroll(page), path).toBeLessThanOrEqual(1);
  }
});

test("query visualizer: Format SQL tidies the query in the editor", async ({ page }) => {
  await page.goto("/query-visualizer");
  const editor = page.getByLabel("Query to visualize");
  await expect(editor.first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Format SQL" }).click();
  await expect(page.getByTestId("format-error")).toHaveCount(0);
  // the first preset is one clause per line already; the formatter keeps keywords upper-case and the text still runs
  await page.getByRole("button", { name: "Visualize", exact: true }).click();
  await expect(page.getByRole("group", { name: "Playback controls" })).toBeVisible({ timeout: 120_000 });
});

test("data profiler: the sample shows its problems, and a real file is profiled in the browser", async ({ page }, info) => {
  await page.goto("/data-profiler");
  await expect(page.getByRole("heading", { level: 1, name: "Data profiler" })).toBeVisible();
  await expect(page.getByText("Nothing profiled yet")).toBeVisible();
  await page.getByRole("button", { name: "Try the sample" }).click();
  await expect(page.getByText("This is a built-in sample with problems added on purpose")).toBeVisible();
  const summary = page.getByTestId("dp-summary");
  await expect(summary).toContainText("11"); // rows
  await expect(summary).toContainText("Duplicate rows");
  const issues = page.getByTestId("dp-issues");
  await expect(issues).toContainText("1 duplicate row");
  await expect(issues).toContainText("1 of 11 values missing in amount");
  await expect(issues).toContainText("order_date looks like date");

  // a file the learner chooses: never uploaded, profiled where it is
  const file = info.outputPath("people.csv");
  const fs = await import("node:fs");
  fs.writeFileSync(file, "id,name,age\n1,Ada,36\n2,Bo,\n3,Cy,41\n4,Di,29\n");
  await page.getByLabel("Choose a CSV file").setInputFiles(file);
  await expect(page.getByText("This is a built-in sample")).toHaveCount(0);
  await expect(summary).toContainText("4");
  await expect(page.getByTestId("dp-issues")).toContainText("1 of 4 values missing in age");
  await expect(page.getByTestId("dp-issues")).toContainText("Possible key columns: id, name");
  // the report downloads
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Report" }).click()]);
  expect(dl.suggestedFilename()).toBe("people-profile.md");
});

test("data profiler: says what is wrong with unusable input", async ({ page }) => {
  await page.goto("/data-profiler");
  await page.getByLabel("Or paste CSV text").fill("a,a\n1,2");
  await page.getByRole("button", { name: "Profile this text" }).click();
  await expect(page.getByRole("alert")).toContainText("same name");
});
