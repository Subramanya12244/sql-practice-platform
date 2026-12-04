import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";
import { PROFILE_EFFECTS, SPEED_SCALE, type MotionEffectKey, type MotionProfile } from "../src/site/lib/motion-studio/types";

// Motion Studio in a real browser (run against a production build: DF_DIST=dist-site-studios, E2E_BASE_URL=http://localhost:5541).
// Every switch changes something observable: an attribute, a computed style, a class or the presence of an element, in the live
// preview and on a real page. The OS reduced-motion setting forces everything off and the switches say why.

const KEYS = Object.keys(PROFILE_EFFECTS.balanced) as MotionEffectKey[];
const POINTER: MotionEffectKey[] = ["hover"];
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const prefsJson = (profile: MotionProfile, speed = "normal", effects = PROFILE_EFFECTS[profile]) => JSON.stringify({ version: 1, profile, speed, effects, customised: false });
const seed = (page: Page, profile: MotionProfile, speed = "normal") => page.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch { /* none */ } }, ["sqlp.motionStudio.v1", prefsJson(profile, speed)] as const);
const attr = (page: Page, name: string) => page.evaluate((n) => document.documentElement.getAttribute(n), name);
const studio = async (page: Page) => { await page.goto("/settings/motion"); await expect(page.getByTestId("motion-studio")).toBeVisible({ timeout: 30_000 }); await expect(page.getByTestId("motion-preview")).toBeVisible(); };
const sw = (page: Page, k: MotionEffectKey) => page.getByTestId(`effect-${k}`);
const setSwitch = async (page: Page, k: MotionEffectKey, on: boolean) => { if ((await sw(page, k).getAttribute("aria-checked")) !== String(on)) await sw(page, k).click(); await expect(sw(page, k)).toHaveAttribute("aria-checked", String(on)); };

test("each profile applies its attributes on <html> and its row to the switches", async ({ page, isMobile }) => {
  await studio(page);
  for (const p of ["minimal", "expressive", "reduced", "balanced"] as const) {
    await page.getByTestId(`profile-${p}`).click();
    await expect.poll(() => attr(page, "data-df-profile")).toBe(p);
    for (const k of KEYS) {
      const expected = PROFILE_EFFECTS[p][k] && !(isMobile && POINTER.includes(k));
      await expect.poll(() => attr(page, `data-df-fx-${kebab(k)}`), `${p} ${k}`).toBe(expected ? "on" : "off");
    }
    expect(await attr(page, "data-df-motion")).toBe(p === "reduced" ? "reduce" : "full");
    await expect(page.getByTestId("motion-summary")).toContainText(p === "reduced" ? "Reduced Motion" : p[0].toUpperCase() + p.slice(1));
  }
  await expect(page.getByTestId("motion-custom")).toHaveCount(0);
});

test("speed changes the measured duration: --motion-scale, a CSS transition and a scripted animation", async ({ page }) => {
  await studio(page);
  const measured: Record<string, { cssComputed: number; cssMs: number; jsMs: number; scale: string }> = {};
  for (const [id, name] of [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]] as const) {
    await page.getByRole("radio", { name: new RegExp(name) }).click();
    await expect.poll(() => attr(page, "data-df-speed")).toBe(id);
    await page.getByTestId("speed-run").click();
    await expect(page.getByTestId("speed-js")).toContainText(/\d+ ms/, { timeout: 5000 });
    await expect(page.getByTestId("speed-css")).toContainText(/\d+ ms/, { timeout: 5000 });
    measured[id] = await page.evaluate(() => {
      const bar = document.querySelector(".ms-bar--css")!;
      const sec = parseFloat(getComputedStyle(bar).transitionDuration);
      const num = (t: string) => Number(/(\d+) ms/.exec(document.querySelector(`[data-testid="${t}"]`)!.textContent ?? "")?.[1]);
      return { cssComputed: Math.round(sec * 1000), cssMs: num("speed-css"), jsMs: num("speed-js"), scale: document.documentElement.style.getPropertyValue("--motion-scale") };
    });
  }
  for (const id of ["slow", "normal", "fast"] as const) {
    const m = measured[id];
    expect(Number(m.scale)).toBe(SPEED_SCALE[id]);
    expect(m.cssComputed).toBe(Math.round(1000 * SPEED_SCALE[id]));
    expect(Math.abs(m.cssMs - 1000 * SPEED_SCALE[id]), `${id} css measured ${m.cssMs}`).toBeLessThan(220);
    expect(Math.abs(m.jsMs - 1000 * SPEED_SCALE[id]), `${id} js measured ${m.jsMs}`).toBeLessThan(220);
  }
  expect(measured.slow.jsMs).toBeGreaterThan(measured.normal.jsMs + 400);
  expect(measured.normal.jsMs).toBeGreaterThan(measured.fast.jsMs + 200);
  // The same scale reaches a real stylesheet duration (Tailwind duration-fast on the profile cards' border transition).
  const card = page.getByTestId("profile-balanced");
  const dur = async () => card.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration.split(",")[0]) * 1000);
  await page.getByRole("radio", { name: /Slow/ }).click();
  const slow = await dur();
  await page.getByRole("radio", { name: /Fast/ }).click();
  const fast = await dur();
  expect(slow / fast).toBeCloseTo(SPEED_SCALE.slow / SPEED_SCALE.fast, 1);
});

test.describe("each switch changes something observable", () => {
  test.beforeEach(async ({ page }) => { await studio(page); });

  test("scroll reveal: cards below the fold of the sample start hidden, arrive on scroll, and are never hidden when the switch is off", async ({ page }) => {
    await page.getByTestId("profile-balanced").click();
    await page.getByTestId("motion-replay").click();
    const box = page.getByTestId("preview-scrollbox");
    await expect(box).toHaveAttribute("data-scene", "on", { timeout: 20_000 });
    const opacities = () => box.locator("[data-step]").evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity)));
    await expect.poll(async () => (await opacities()).some((o) => o < 0.5)).toBe(true);
    await box.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect.poll(async () => (await opacities()).every((o) => o > 0.99), { timeout: 8000 }).toBe(true);
    await box.evaluate((el) => { el.scrollTop = 0; });
    await setSwitch(page, "scrollReveal", false);
    await page.getByTestId("motion-replay").click();
    await expect.poll(async () => (await opacities()).every((o) => o > 0.99)).toBe(true);
    await expect(page.getByTestId("preview-scroll-state")).toHaveText("Off");
  });

  test("scroll storytelling: the scene attaches to the sample only while the switch is on", async ({ page }) => {
    await page.getByTestId("profile-balanced").click();
    await expect(page.getByTestId("preview-scrollbox")).toHaveAttribute("data-scene", "on", { timeout: 20_000 });
    await page.getByTestId("preview-scrollbox").evaluate((el) => { el.scrollTop = el.scrollHeight / 2; });
    await expect.poll(() => page.getByTestId("preview-story-fill").evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
    await setSwitch(page, "scrollStory", false);
    await expect(page.getByTestId("preview-scrollbox")).not.toHaveAttribute("data-scene", "on");
    await expect(page.getByTestId("preview-story-state")).toContainText("static");
  });

  test("page transitions: switching the sample page plays a Web Animation; off plays none", async ({ page }) => {
    await page.getByTestId("profile-balanced").click();
    await page.getByTestId("preview-transition-go").scrollIntoViewIfNeeded();
    // Record every Web Animation started on the sample page element (deterministic: no race with the 220 ms animation).
    await page.evaluate(() => {
      const w = window as unknown as { __pt?: number[] };
      if (w.__pt) return;
      w.__pt = [];
      const orig = Element.prototype.animate;
      Element.prototype.animate = function (this: Element, k: Keyframe[] | PropertyIndexedKeyframes | null, o?: number | KeyframeAnimationOptions) {
        if (this.getAttribute("data-testid") === "preview-transition-page") w.__pt!.push(typeof o === "number" ? o : Number(o?.duration));
        return orig.call(this, k, o);
      } as typeof Element.prototype.animate;
    });
    const go = async () => { await page.evaluate(() => { (window as unknown as { __pt: number[] }).__pt.length = 0; }); await page.getByTestId("preview-transition-go").click(); return page.evaluate(() => [...(window as unknown as { __pt: number[] }).__pt]); };
    expect(await go()).toEqual([220]);
    await setSwitch(page, "pageTransitions", false);
    expect(await go()).toEqual([]);
    await page.getByRole("radio", { name: /Slow/ }).click();
    await setSwitch(page, "pageTransitions", true);
    const slow = await go();
    expect(slow).toHaveLength(1);
    expect(slow[0]).toBeCloseTo(220 * 1.6, 0);
  });

  test("hover movement: a row lifts on hover when on, and stays put when off (colour stays)", async ({ page, isMobile }) => {
    test.skip(isMobile, "hover needs a pointer that can hover");
    await page.getByTestId("profile-balanced").click();
    const row = page.getByTestId("preview-hover-rows").locator("button").first();
    await row.scrollIntoViewIfNeeded();
    const rest = await row.evaluate((el) => getComputedStyle(el).transform);
    await row.hover();
    await expect.poll(() => row.evaluate((el) => getComputedStyle(el).transform)).not.toBe(rest);
    await page.mouse.move(0, 0);
    await setSwitch(page, "hover", false);
    expect(await attr(page, "data-df-fx-hover")).toBe("off");
    await page.waitForTimeout(600);
    const rest2 = await row.evaluate((el) => getComputedStyle(el).transform);
    await row.hover();
    await page.waitForTimeout(500);
    expect(await row.evaluate((el) => getComputedStyle(el).transform)).toBe(rest2);
    expect(await row.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)"); // the hover tint stays
  });

  test("count-up: the figure passes through intermediate values when on, and jumps straight to the value when off", async ({ page }) => {
    await page.getByTestId("profile-balanced").click();
    const val = page.getByTestId("preview-count-value");
    await val.scrollIntoViewIfNeeded();
    await page.getByRole("radio", { name: /Slow/ }).click();
    // Record every text the figure shows (a MutationObserver sees each frame; polling would miss some).
    await val.evaluate((el) => {
      const w = window as unknown as { __seen: string[] };
      w.__seen = [el.textContent ?? ""];
      new MutationObserver(() => w.__seen.push(el.textContent ?? "")).observe(el, { subtree: true, characterData: true, childList: true });
    });
    const seen = () => page.evaluate(() => [...new Set((window as unknown as { __seen: string[] }).__seen)]);
    await page.getByTestId("preview-count-go").click();
    await expect.poll(async () => (await seen()).length, { timeout: 5000 }).toBeGreaterThan(3); // React renders the final value first; the frames follow
    await page.waitForTimeout(1000); // let the first count (Slow: 640 ms) finish
    await setSwitch(page, "countUp", false);
    await page.evaluate(() => { (window as unknown as { __seen: string[] }).__seen = []; });
    await page.getByTestId("preview-count-go").click();
    await expect(val).toHaveText("502", { timeout: 5000 });
    await page.waitForTimeout(1200); // longer than any count-up, so a late frame would show
    expect(await seen()).toEqual(["502"]);
    await expect(page.getByTestId("preview-count-state")).toHaveText("Off");
  });

  test("flipping a switch shows Custom; Reset to defaults returns to Balanced and Normal", async ({ page }) => {
    await setSwitch(page, "countUp", false);
    await expect(page.getByTestId("motion-custom")).toBeVisible();
    await page.getByRole("radio", { name: /Slow/ }).click();
    await page.getByTestId("motion-reset").click();
    await expect.poll(() => attr(page, "data-df-profile")).toBe("balanced");
    await expect.poll(() => attr(page, "data-df-speed")).toBe("normal");
    await expect(page.getByTestId("motion-custom")).toHaveCount(0);
    await expect(sw(page, "countUp")).toHaveAttribute("aria-checked", "true");
  });
});

test("touch-only device: the hover switch is locked with a reason (mobile project)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile project only");
  await studio(page);
  await page.getByTestId("profile-expressive").click();
  for (const k of POINTER) { await expect(sw(page, k)).toBeDisabled(); await expect(page.getByTestId(`effect-${k}-reason`)).toContainText("mouse or trackpad"); }
  for (const k of ["scrollReveal", "countUp", "pageTransitions", "scrollStory"] as MotionEffectKey[]) await expect(sw(page, k)).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test("OS reduced motion forces everything off, locks every switch with an explanation, and nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(page, "expressive");
  await studio(page);
  expect(await attr(page, "data-df-motion")).toBe("reduce");
  for (const k of KEYS) {
    expect(await attr(page, `data-df-fx-${kebab(k)}`)).toBe("off");
    await expect(sw(page, k)).toBeDisabled();
    await expect(sw(page, k)).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId(`effect-${k}-reason`)).toContainText("system asks for reduced motion");
  }
  await expect(page.getByText("Your system asks for reduced motion", { exact: true })).toBeVisible();
  await expect(page.getByTestId("preview-scrollbox")).not.toHaveAttribute("data-scene", "on");
  await expect(page.getByTestId("speed-js")).toContainText("0 ms");
  // Choosing a profile cannot override it.
  await page.getByTestId("profile-expressive").click();
  expect(await attr(page, "data-df-motion")).toBe("reduce");
  expect(await attr(page, "data-df-fx-scroll-reveal")).toBe("off");
});

test("the preference survives a reload and the legacy key follows the Reduced profile", async ({ page }) => {
  await studio(page);
  await page.getByTestId("profile-expressive").click();
  await page.getByRole("radio", { name: /Slow/ }).click();
  await setSwitch(page, "scrollStory", false);
  await page.reload();
  await expect(page.getByTestId("motion-studio")).toBeVisible({ timeout: 30_000 });
  expect(await attr(page, "data-df-profile")).toBe("expressive");
  expect(await attr(page, "data-df-speed")).toBe("slow");
  await expect(page.getByTestId("profile-expressive")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("motion-custom")).toBeVisible();
  await expect(sw(page, "scrollStory")).toHaveAttribute("aria-checked", "false");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("sqlp.motionStudio.v1")!));
  expect(stored).toMatchObject({ version: 1, profile: "expressive", speed: "slow", customised: true });
  await page.getByTestId("profile-reduced").click();
  expect(await page.evaluate(() => localStorage.getItem("sqlp.visual.reduceMotion"))).toBe("reduce");
  await page.getByTestId("profile-balanced").click();
  expect(await page.evaluate(() => localStorage.getItem("sqlp.visual.reduceMotion"))).toBeNull();
});

test("a legacy 'reduce' choice migrates to the Reduced profile; invalid stored JSON is ignored", async ({ page }) => {
  await page.addInitScript(() => { try { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("sqlp.visual.reduceMotion", "reduce"); } } catch { /* none */ } });
  await studio(page);
  await expect(page.getByTestId("profile-reduced")).toHaveAttribute("aria-checked", "true");
  expect(await attr(page, "data-df-motion")).toBe("reduce");
  await page.evaluate(() => { localStorage.removeItem("sqlp.visual.reduceMotion"); localStorage.setItem("sqlp.motionStudio.v1", "{not json"); });
  await page.reload();
  await expect(page.getByTestId("motion-studio")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("profile-balanced")).toHaveAttribute("aria-checked", "true");
});

test("Minimal and Balanced differ observably on the home page, and Reduced leaves everything visible", async ({ page }) => {
  const probe = async (profile: MotionProfile) => {
    await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* none */ } }, ["sqlp.motionStudio.v1", prefsJson(profile)] as const);
    await page.goto("/");
    await expect(page.locator("main")).toBeVisible();
    await page.waitForTimeout(800);
    return page.evaluate(() => ({
      profile: document.documentElement.getAttribute("data-df-profile"),
      reveal: document.documentElement.getAttribute("data-df-fx-scroll-reveal"),
      story: document.documentElement.getAttribute("data-df-fx-scroll-story"),
      pendingReveals: document.querySelectorAll(".reveal-pending").length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
  };
  const min = await probe("minimal");
  const bal = await probe("balanced");
  const red = await probe("reduced");
  expect([min.profile, bal.profile, red.profile]).toEqual(["minimal", "balanced", "reduced"]);
  expect([min.reveal, bal.reveal, red.reveal]).toEqual(["off", "on", "off"]);
  expect([min.story, bal.story, red.story]).toEqual(["off", "on", "off"]);
  expect(min.pendingReveals).toBe(0);
  expect(red.pendingReveals).toBe(0);
  for (const r of [min, bal, red]) expect(r.overflow).toBeLessThanOrEqual(1);
});
