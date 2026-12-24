import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { PRESETS } from "../src/site/lib/theme/presets";
import { parseHex } from "../src/site/lib/theme/contrast";

/** Theme Studio in a real browser: presets, custom colours, fonts, persistence, no flash, corrupted storage, legacy users. */
const PREFS = "sqlp.themeStudio.v1";
const CSS = "sqlp.themeStudio.css";

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => { throw new Error(`page error: ${e.message}`); });
});

const rgb = (hex: string) => { const c = parseHex(hex)!; return `rgb(${c[0]}, ${c[1]}, ${c[2]})`; };
const bodyBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const htmlClass = (page: Page) => page.evaluate(() => document.documentElement.className);
const cssVar = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const family = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontFamily);
const card = (page: Page, id: string) => page.getByTestId(`theme-card-${id}`);
/** Aborts every external script (the app bundle, in the dev server and in the build), so only the inline bootstrap can run. */
const blockScripts = (page: Page) => page.route("**/*", (r) => (r.request().resourceType() === "script" ? r.abort() : r.continue()));
const hexBox = (page: Page, label: string) => page.getByRole("textbox", { name: label, exact: true });

test("every preset can be selected and re-themes the whole page", async ({ page }) => {
  await page.goto("/settings/theme");
  await expect(page.getByRole("heading", { level: 1, name: "Theme Studio" })).toBeVisible();
  for (const p of PRESETS) {
    await card(page, p.id).click();
    await expect(card(page, p.id)).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("active-theme-name")).toHaveText(p.name);
    await expect(page.locator("html")).toHaveAttribute("data-df-theme-id", p.id);
    if (p.id === "original") {
      expect(await page.evaluate(() => !!document.getElementById("df-theme-vars"))).toBe(false);
    } else {
      expect(await htmlClass(page)).toContain(p.mode);
      await expect.poll(() => bodyBg(page), { message: p.name }).toBe(rgb(p.colors.background));
    }
  }
  // Original again: the warm charcoal the site ships with.
  await card(page, "original").click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(17, 16, 15)");
});

test("Arctic Light uses the owner's exact palette (computed styles)", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(244, 248, 247)"); // Cloud Background #f4f8f7
  expect(await page.evaluate(() => getComputedStyle(document.body).color)).toBe("rgb(21, 60, 74)"); // Deep Petrol #153c4a
  expect(await page.locator("h1").first().evaluate((el) => getComputedStyle(el).color)).toBe("rgb(21, 60, 74)");
  expect(await cssVar(page, "--color-brand")).toBe("36 125 145"); // Ocean Teal #247d91
  expect(await cssVar(page, "--color-surface-soft")).toBe("220 239 235"); // Pale Ice #dcefeb
  expect(await cssVar(page, "--color-selected")).toBe("99 214 194"); // Signal Mint #63d6c2
  expect(await htmlClass(page)).toContain("light");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe("light");
});

test("a custom colour applies to the whole site, and survives navigation and reload", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await hexBox(page, "Background").fill("#ffeedd");
  await expect.poll(() => bodyBg(page)).toBe("rgb(255, 238, 221)");
  await expect(page.getByTestId("reset-theme")).toBeEnabled();
  await page.getByRole("link", { name: "Back to Settings" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  expect(await bodyBg(page)).toBe("rgb(255, 238, 221)");
  await page.goto("/settings/theme");
  expect(await bodyBg(page)).toBe("rgb(255, 238, 221)");
  await expect(hexBox(page, "Background")).toHaveValue("#FFEEDD".toLowerCase());
  // Reset one colour returns to the preset's value.
  await page.getByRole("button", { name: "Reset Background" }).click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(244, 248, 247)");
});

test("an invalid HEX is rejected and never applied", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(244, 248, 247)"); // let the page background finish easing into the theme
  const before = await bodyBg(page);
  const box = hexBox(page, "Background");
  await box.fill("#zz1234");
  await expect(page.getByRole("alert").filter({ hasText: "Enter a colour like #247d91" })).toBeVisible();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  expect(await bodyBg(page)).toBe(before);
  await box.fill("#12");
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await box.fill("<b>");
  expect(await bodyBg(page)).toBe(before);
  await box.blur();
  await expect(box).toHaveValue("#f4f8f7");
  expect(await page.evaluate((k) => localStorage.getItem(k), PREFS)).not.toContain("overrides");
});

test("low contrast shows warnings that name the pair and ratio, and focus the colour", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await hexBox(page, "Text").fill("#e8f0ee");
  const w = page.getByTestId("warning-text-background");
  await expect(w).toBeVisible();
  await expect(w).toContainText("Text on Background");
  await expect(w).toContainText(/\d\.\d\d:1/);
  await expect(w).toHaveAttribute("data-severity", "error");
  await w.getByRole("button", { name: "Edit text" }).click();
  await expect(hexBox(page, "Text")).toBeFocused();
  // Warn only: the colour the learner chose stays.
  await expect(hexBox(page, "Text")).toHaveValue("#e8f0ee");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).color)).toBe("rgb(232, 240, 238)"); // the colour eases in
});

test("save, rename, duplicate and delete a custom theme", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "ocean-dark").click();
  await hexBox(page, "Accent").fill("#ff8800");
  await page.getByTestId("save-as-custom").click();
  await page.getByTestId("theme-name-input").fill("Ocean Dark"); // taken by a built-in
  await page.getByTestId("name-submit").click();
  await expect(page.getByRole("alert").filter({ hasText: "built-in" })).toBeVisible();
  await page.getByTestId("theme-name-input").fill("Sunset <b>");
  await page.getByTestId("name-submit").click();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Sunset b");
  const stored = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), PREFS))!);
  expect(stored.customThemes).toHaveLength(1);
  expect(stored.customThemes[0].colors.accent).toBe("#ff8800");
  expect(stored.overrides).toBeUndefined();
  expect(await cssVar(page, "--color-accent")).toBe("255 136 0");

  await page.getByTestId("rename-theme").click();
  await page.getByTestId("theme-name-input").fill("Sunset");
  await page.getByTestId("name-submit").click();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Sunset");

  await page.getByTestId("duplicate-theme").click();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Sunset copy");
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), PREFS))!).customThemes).toHaveLength(2);

  // Persist across reload (custom theme active).
  await page.reload();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Sunset copy");
  expect(await cssVar(page, "--color-accent")).toBe("255 136 0");

  // Delete asks first; Keep it leaves everything.
  await page.getByTestId("delete-theme").click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Sunset copy");
  await page.getByTestId("delete-theme").click();
  await page.getByTestId("delete-confirm-yes").click();
  await expect(page.getByTestId("active-theme-name")).toHaveText("Forged ledger");
  expect(await page.evaluate(() => !!document.getElementById("df-theme-vars"))).toBe(false);
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), PREFS))!).customThemes).toHaveLength(1);
});

test("no flash: a saved theme paints from the pre-paint script alone, before any app code runs", async ({ page, context }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(244, 248, 247)");
  // A second page in the same storage with every script blocked: only the inline bootstrap can have done this.
  const bare = await context.newPage();
  await blockScripts(bare);
  await bare.goto("/", { waitUntil: "domcontentloaded" });
  expect(await bare.evaluate(() => document.documentElement.className)).toContain("light");
  expect(await bare.evaluate(() => document.documentElement.dataset.dfThemeId)).toBe("arctic-light");
  expect(await bare.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--color-surface").trim())).toBe("244 248 247");
  // In the production build the stylesheet is a plain <link>, so the page itself is already painted with the theme.
  if (await bare.evaluate(() => !!document.querySelector('link[rel="stylesheet"][href*="/assets/"]'))) {
    expect(await bare.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(244, 248, 247)");
  }
  expect(await bare.evaluate(() => !!document.getElementById("df-theme-vars"))).toBe(true);
  expect(await bare.evaluate(() => !!document.getElementById("df-theme-fonts"))).toBe(false); // every face is self-hosted: no font link is ever added
  await bare.close();
});

test("corrupted, truncated, future and tampered storage fall back to Original without errors", async ({ browser, baseURL }) => {
  const cases: [string, string][] = [
    ["garbage", "{not json"],
    ["truncated", '{"version":1,"activeId":"arctic-li'],
    ["future version", JSON.stringify({ version: 9, activeId: "arctic-light", customThemes: [] })],
    ["unknown active theme", JSON.stringify({ version: 1, activeId: "custom-deleted9", customThemes: [] })],
  ];
  for (const [name, raw] of cases) {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(([p, c, r]) => { localStorage.setItem(p, r); localStorage.setItem(c, "/*df{broken*/html{--x:1}"); localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); }, [PREFS, CSS, raw]);
    const p = await ctx.newPage();
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("/settings/theme");
    await p.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
    await expect(p.getByTestId("active-theme-name"), name).toHaveText("Forged ledger");
    expect(await bodyBg(p), name).toBe("rgb(17, 16, 15)");
    expect(await p.evaluate(() => !!document.getElementById("df-theme-vars")), name).toBe(false);
    expect(errors, name).toEqual([]);
    await ctx.close();
  }
  // A tampered cache that tries to pull a remote resource is ignored by the bootstrap.
  const ctx = await browser.newContext({ baseURL });
  await ctx.addInitScript(([p, c]) => {
    localStorage.setItem(p, JSON.stringify({ version: 1, activeId: "arctic-light", customThemes: [] }));
    localStorage.setItem(c, '/*df{"v":1,"id":"arctic-light","mode":"light","fonts":null}*/html{background:url(https://evil.example/x.png)}');
  }, [PREFS, CSS]);
  const bare = await ctx.newPage();
  await blockScripts(bare);
  await bare.goto("/", { waitUntil: "domcontentloaded" });
  expect(await bare.evaluate(() => !!document.getElementById("df-theme-vars"))).toBe(false);
  expect(await bare.evaluate(() => document.documentElement.className)).toContain("dark");
  await ctx.close();
});

test("an existing user with sqlp.theme=light keeps light Original and nothing is overwritten", async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem("sqlp.theme")) localStorage.setItem("sqlp.theme", "light"); });
  await page.goto("/");
  expect(await htmlClass(page)).toContain("light");
  expect(await bodyBg(page)).toBe("rgb(246, 242, 234)");
  await page.goto("/settings/theme");
  await expect(page.getByTestId("active-theme-name")).toHaveText("Forged ledger");
  expect(await bodyBg(page)).toBe("rgb(246, 242, 234)");
  const keys = await page.evaluate(() => ({ legacy: localStorage.getItem("sqlp.theme"), prefs: localStorage.getItem("sqlp.themeStudio.v1"), css: localStorage.getItem("sqlp.themeStudio.css") }));
  expect(keys).toEqual({ legacy: "light", prefs: null, css: null });
  // Trying Arctic Light and coming back restores their light Original, legacy key still "light".
  await card(page, "arctic-light").click();
  await card(page, "original").click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(246, 242, 234)"); // the page background eases between themes
  expect(await page.evaluate(() => localStorage.getItem("sqlp.theme"))).toBe("light");
});

test("the Original dark/light toggle still works, and opens the Studio for other themes", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "the toggle lives in Settings on desktop and mobile alike; covered once");
  await page.goto("/settings");
  await expect(page.getByTestId("settings-theme-name")).toHaveText("Forged ledger");
  await page.getByRole("group", { name: "Color theme" }).getByRole("button", { name: "Light" }).click();
  await expect.poll(() => bodyBg(page)).toBe("rgb(246, 242, 234)");
  await page.getByTestId("quick-theme-select").selectOption("arctic-light");
  await expect.poll(() => bodyBg(page)).toBe("rgb(244, 248, 247)");
  const link = page.getByTestId("theme-toggle-studio-link").first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/settings\/theme$/);
});

test("fonts apply to the right categories and never request a font host", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith(page.url().split("/").slice(0, 3).join("/")) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) external.push(r.url()); });
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await page.getByTestId("font-select-heading").selectOption("system-sans");
  await page.getByTestId("font-select-body").selectOption("system-serif");
  await page.getByTestId("font-select-code").selectOption("system-mono");
  await expect.poll(() => family(page, "[data-testid=preview-heading]")).toContain("system-ui");
  expect(await family(page, "body")).toMatch(/Georgia/);
  expect(await family(page, "[data-testid=preview-body]")).toMatch(/Georgia/);
  expect(await family(page, "[data-testid=preview-body]")).not.toContain("system-ui");
  expect(await family(page, "[data-testid=preview-code] code")).toContain("ui-monospace");
  // No font link, no request to a font host.
  expect(await page.evaluate(() => document.querySelectorAll("#df-theme-fonts").length)).toBe(0);
  expect(external.filter((u) => /fonts\.(googleapis|gstatic)/.test(u))).toEqual([]);
  // Size controls reach the preview.
  await page.getByTestId("font-code-size").fill("18");
  await expect.poll(() => cssVar(page, "--code-size")).toBe("18px");
  await page.getByTestId("font-scale").fill("1.2");
  await expect.poll(() => cssVar(page, "--font-scale")).toBe("1.2");
  // Persist.
  await page.reload();
  expect(await family(page, "[data-testid=preview-heading]")).toContain("system-ui");
  // Reset fonts: back to the ledger's serif.
  await page.getByTestId("reset-fonts").click();
  await expect.poll(() => family(page, "[data-testid=preview-heading]")).toContain("Instrument Serif");
});

test("Original keeps Instrument Serif, Inter and JetBrains Mono and loads no extra font link", async ({ page }) => {
  await page.goto("/settings/theme");
  expect(await family(page, "[data-testid=preview-heading]")).toContain("Instrument Serif");
  expect(await family(page, "[data-testid=preview-body]")).toContain("Inter");
  expect(await family(page, "[data-testid=preview-code] code")).toContain("JetBrains Mono");
  expect(await page.evaluate(() => !!document.getElementById("df-theme-fonts"))).toBe(false);
});

test("Monaco follows the editor colours and the code font stack", async ({ page }) => {
  await page.goto("/settings/theme");
  await card(page, "arctic-light").click();
  await page.getByTestId("font-select-code").selectOption("system-mono");
  await page.goto("/playground?editor=monaco"); // pinned: touch devices default to CodeMirror, this test reads Monaco's DOM and theme
  const editor = page.locator(".monaco-editor").first();
  const ready = await editor.waitFor({ state: "visible", timeout: 25_000 }).then(() => true, () => false);
  test.skip(!ready, "Monaco is served from a CDN that this environment cannot reach");
  await expect.poll(() => editor.evaluate((el) => getComputedStyle(el.querySelector(".view-lines") ?? el).fontFamily), { timeout: 10_000 }).toMatch(/ui-monospace|Menlo|Consolas|monospace/);
  // Arctic Light editor background is white.
  await expect.poll(() => editor.evaluate((el) => getComputedStyle(el.querySelector(".monaco-editor-background") ?? el).backgroundColor)).toBe("rgb(255, 255, 255)");
});

test("the Studio layout holds on this viewport: no horizontal scroll, controls reachable", async ({ page }) => {
  await page.goto("/settings/theme");
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await expect(page.getByTestId("live-preview")).toBeAttached();
  await expect(page.getByRole("region", { name: "Theme controls" })).toBeVisible();
});
