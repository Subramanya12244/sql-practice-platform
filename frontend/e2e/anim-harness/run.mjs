// Drives the dev-only animation harness in real Chrome. Starts its own Vite dev server, runs the checks, writes screenshots, stops the server.
//   node e2e/anim-harness/run.mjs --shots <dir> [--port 5411]
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const port = Number(flag("--port", "5411"));
const shots = resolve(flag("--shots", join(root, "anim-shots")));
mkdirSync(shots, { recursive: true });
const URL_ = `http://127.0.0.1:${port}/e2e/anim-harness/index.html`;

const server = spawn("npx", ["vite", "--config", "vite.site.config.ts", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { cwd: root, stdio: "ignore" });
for (let i = 0; i < 100; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 300)); }

// The GSAP package itself (pre-bundled by Vite in dev), not our own gsapLoader.ts source.
const GSAP_PKG = /deps\/gsap|node_modules\/gsap/;
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok, extra }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); };
const browser = await chromium.launch({ channel: "chrome" });

async function open({ mobile = false, reduced = false, pref = null }) {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
    reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block", colorScheme: "dark",
  });
  if (pref) await ctx.addInitScript((p) => { try { localStorage.setItem("sqlp.visual.reduceMotion", p); } catch { /* none */ } }, pref);
  const page = await ctx.newPage();
  const errors = [];
  const gsapReqs = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (r) => { if (GSAP_PKG.test(r.url())) gsapReqs.push(r.url().replace(`http://127.0.0.1:${port}`, "")); });
  await page.goto(URL_, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  return { ctx, page, errors, gsapReqs };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const textVisible = (page, text) => page.evaluate((t) => { const el = [...document.querySelectorAll("h1,h2")].find((e) => e.textContent.includes(t)); if (!el) return "missing"; const pieces = [...el.querySelectorAll("[data-split-piece]")]; return pieces.every((p) => Number(getComputedStyle(p).opacity) === 1) ? "visible" : "hidden"; }, text);

try {
  // 1. Normal motion, desktop: GSAP loads lazily after mount, scenes run, scroll story reveals, nothing traps scrolling.
  {
    const { ctx, page, errors, gsapReqs } = await open({});
    check("desktop/normal: GSAP requested lazily after load", gsapReqs.length > 0, gsapReqs.join(" "));
    check("desktop/normal: gate says canAnimate", JSON.parse(await page.textContent("[data-testid=gate]")).canAnimate === true);
    check("desktop/normal: below-fold heading starts hidden by JS only", (await textVisible(page, "far below the fold")) === "hidden");
    await page.screenshot({ path: join(shots, "harness-desktop-top.png") });
    await page.evaluate(() => document.querySelector("#end").scrollIntoView());
    await page.waitForTimeout(1200);
    const y = await page.evaluate(() => window.scrollY);
    check("desktop/normal: native scroll reached the end of the page (no trap)", y > 1000, `scrollY ${y}`);
    check("desktop/normal: scroll heading revealed after scrolling", (await textVisible(page, "far below the fold")) === "visible");
    await page.screenshot({ path: join(shots, "harness-desktop-end.png") });
    // Pointer depth.
    await page.evaluate(() => window.scrollTo(0, 0));
    const card = page.locator(".df-depth");
    await card.scrollIntoViewIfNeeded();
    const box = await card.boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.1, { steps: 4 });
    await page.waitForTimeout(250);
    const state = await card.getAttribute("data-depth-state");
    const ry = await card.evaluate((el) => el.style.getPropertyValue("--df-ry"));
    const tr = await card.evaluate((el) => getComputedStyle(el).transform);
    check("desktop/normal: mouse tilts the card (state pointer, --df-ry set, transform applied)", state === "pointer" && /deg$/.test(ry) && tr !== "none", `${state} ${ry} ${tr.slice(0, 40)}`);
    await page.screenshot({ path: join(shots, "harness-desktop-tilt.png"), clip: { x: Math.max(0, box.x - 20), y: Math.max(0, box.y - 20), width: box.width + 40, height: box.height + 40 } });
    await page.mouse.move(5, 5);
    await page.waitForTimeout(400);
    check("desktop/normal: leaving resets the card", (await card.getAttribute("data-depth-state")) === "idle");
    // Keyboard: Tab to the bubble, then pipeline arrows, then the card link.
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press("Tab"); // motion select
    await page.keyboard.press("Tab"); // first bubble
    const b = page.getByRole("button", { name: /Window function/ });
    check("desktop/keyboard: Tab opens the bubble detail (aria-expanded)", (await b.getAttribute("aria-expanded")) === "true");
    await page.screenshot({ path: join(shots, "harness-desktop-bubble-focus.png"), clip: { x: 0, y: 100, width: 700, height: 220 } });
    await page.keyboard.press("Escape");
    check("desktop/keyboard: Escape closes it", (await b.getAttribute("aria-expanded")) === "false");
    const first = page.getByRole("button", { name: /CSV source/ });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    check("desktop/keyboard: ArrowRight moves to the next pipeline node and previews it", (await page.textContent("[data-testid=pipeline-detail]")).includes("Clean: Drops duplicate rows."));
    await page.keyboard.press("Enter");
    check("desktop/keyboard: Enter selects the node", (await page.getByRole("button", { name: /Clean/ }).getAttribute("aria-pressed")) === "true");
    await page.getByRole("link", { name: "Open" }).focus();
    await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
    check("desktop/keyboard: keyboard focus on the card link gives the focus pose", (await card.getAttribute("data-depth-state")) === "focus");
    check("desktop/normal: no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    // Live switch: turning Reduce motion on reverts the scene and stops tilt.
    await page.evaluate(() => { localStorage.setItem("sqlp.visual.reduceMotion", "reduce"); window.dispatchEvent(new Event("visual-motion")); });
    await page.waitForTimeout(300);
    check("desktop/in-app switch (live): html marked reduce, gate off", (await page.evaluate(() => document.documentElement.getAttribute("data-df-motion"))) === "reduce" && JSON.parse(await page.textContent("[data-testid=gate]")).canAnimate === false);
    check("desktop/in-app switch (live): scroll heading is simply present", (await textVisible(page, "far below the fold")) === "visible");
    await ctx.close();
  }
  // 2. System reduced motion: GSAP never requested, everything visible.
  {
    const { ctx, page, errors, gsapReqs } = await open({ reduced: true });
    check("reduced(system): GSAP is never requested", gsapReqs.length === 0, gsapReqs.join(" "));
    check("reduced(system): headings fully visible without any hiding", (await textVisible(page, "Forge data")) === "visible" && (await textVisible(page, "far below the fold")) === "visible");
    const card = page.locator(".df-depth");
    const box = await card.boundingBox();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.1, { steps: 4 });
    await page.waitForTimeout(200);
    check("reduced(system): pointer depth inert (no transform)", (await card.getAttribute("data-depth-state")) === "idle" && (await card.evaluate((el) => getComputedStyle(el).transform)) === "none");
    await page.screenshot({ path: join(shots, "harness-desktop-reduced.png"), fullPage: false });
    check("reduced(system): no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  // 3. In-app switch set before load: GSAP never requested even though the system allows motion.
  {
    const { ctx, page, gsapReqs } = await open({ pref: "reduce" });
    check("in-app Reduce motion (stored): GSAP is never requested", gsapReqs.length === 0, gsapReqs.join(" "));
    check("in-app Reduce motion (stored): content present", (await textVisible(page, "far below the fold")) === "visible");
    await ctx.close();
  }
  // 4. Mobile (touch): lazy GSAP, no tilt on touch, no horizontal overflow, tap works.
  {
    const { ctx, page, errors, gsapReqs } = await open({ mobile: true });
    check("mobile/normal: GSAP loads lazily", gsapReqs.length > 0);
    check("mobile/normal: no horizontal overflow at 390px", (await overflow(page)) <= 0, `overflow ${await overflow(page)}`);
    await page.screenshot({ path: join(shots, "harness-mobile-top.png") });
    const card = page.locator(".df-depth");
    await card.scrollIntoViewIfNeeded();
    await card.tap();
    await page.waitForTimeout(200);
    check("mobile/touch: tap does not tilt the card", (await card.getAttribute("data-depth-state")) !== "pointer" && (await card.evaluate((el) => el.style.getPropertyValue("--df-ry"))) === "");
    const bub = page.getByRole("button", { name: /Generator/ });
    await bub.scrollIntoViewIfNeeded();
    await bub.tap();
    check("mobile/touch: tap pins the bubble detail open", (await bub.getAttribute("aria-expanded")) === "true");
    await page.screenshot({ path: join(shots, "harness-mobile-bubble-tap.png") });
    // A bubble at the right edge: its popover must stay inside the viewport (no horizontal overflow).
    await bub.tap(); // close the one pinned above
    await page.evaluate(() => { const b = document.querySelector('[aria-label="Bubbles"]'); b.style.justifyContent = "flex-end"; });
    const edge = page.getByRole("button", { name: /Idempotent load/ });
    await edge.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await edge.tap();
    await page.waitForTimeout(400);
    const pop = await page.evaluate(() => { const d = [...document.querySelectorAll(".df-bubble__detail")].find((e) => e.textContent.includes("Re-running")); const r = d.getBoundingClientRect(); return { l: r.left, r: r.right, vw: document.documentElement.clientWidth, over: document.documentElement.scrollWidth - window.innerWidth }; });
    check("mobile/touch: edge bubble popover stays inside the viewport", pop.l >= 0 && pop.r <= pop.vw && pop.over <= 0, JSON.stringify(pop));
    await page.screenshot({ path: join(shots, "harness-mobile-bubble-edge.png"), clip: { x: 0, y: 150, width: 390, height: 300 } });
    await edge.tap();
    const node = page.getByRole("button", { name: /Warehouse/ });
    await node.scrollIntoViewIfNeeded();
    await node.tap();
    check("mobile/touch: tapping a pipeline node selects it and shows its detail", (await node.getAttribute("aria-pressed")) === "true" && (await page.textContent("[data-testid=pipeline-detail]")).includes("star schema"));
    await page.screenshot({ path: join(shots, "harness-mobile-pipeline.png") });
    await page.evaluate(() => document.querySelector("#end").scrollIntoView());
    await page.waitForTimeout(1000);
    check("mobile/normal: native scroll reaches the end", (await page.evaluate(() => window.scrollY)) > 1000);
    check("mobile/normal: no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  {
    const { ctx, page } = await open({ mobile: true, reduced: true });
    check("mobile/reduced: GSAP never requested", true && (await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /deps\/gsap|node_modules\/gsap/.test(r.name)).length)) === 0);
    check("mobile/reduced: no horizontal overflow", (await overflow(page)) <= 0);
    await page.screenshot({ path: join(shots, "harness-mobile-reduced.png") });
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill("SIGTERM");
  spawn("pkill", ["-f", `--port ${port}`], { stdio: "ignore" });
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
