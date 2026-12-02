// @vitest-environment node
// The GSAP loader: one shared promise, never imported when motion is off, null on failure and retryable, and no static
// import of gsap anywhere in the foundation (so it can never land in the entry chunk).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createGsapLoader } from "../site/lib/anim/gsapLoader";

function fakes() {
  const registerPlugin = vi.fn();
  const gsap = { registerPlugin } as never;
  const ScrollTrigger = { name: "ScrollTrigger" } as never;
  const core = vi.fn(async () => ({ gsap }));
  const scroll = vi.fn(async () => ({ ScrollTrigger }));
  return { registerPlugin, gsap, ScrollTrigger, core, scroll };
}

describe("createGsapLoader", () => {
  it("imports once for any number of concurrent callers and registers ScrollTrigger once", async () => {
    const f = fakes();
    const loader = createGsapLoader({ core: f.core, scroll: f.scroll }, () => true);
    const results = await Promise.all(Array.from({ length: 10 }, () => loader.load()));
    expect(f.core).toHaveBeenCalledTimes(1);
    expect(f.scroll).toHaveBeenCalledTimes(1);
    expect(f.registerPlugin).toHaveBeenCalledTimes(1);
    expect(f.registerPlugin).toHaveBeenCalledWith(f.ScrollTrigger);
    expect(loader.importCount()).toBe(1);
    for (const r of results) expect(r).toBe(results[0]);
    await loader.load();
    expect(f.core).toHaveBeenCalledTimes(1);
    expect(loader.peek()).toBe(results[0]);
  });

  it("never imports and resolves null when motion is not allowed (reduced motion, low-end)", async () => {
    const f = fakes();
    const loader = createGsapLoader({ core: f.core, scroll: f.scroll }, () => false);
    expect(await loader.load()).toBeNull();
    expect(await loader.load()).toBeNull();
    expect(f.core).not.toHaveBeenCalled();
    expect(f.scroll).not.toHaveBeenCalled();
    expect(loader.importCount()).toBe(0);
    expect(loader.peek()).toBeNull();
  });

  it("returns null once motion is switched off after the library was loaded, without re-importing", async () => {
    const f = fakes();
    let allowed = true;
    const loader = createGsapLoader({ core: f.core, scroll: f.scroll }, () => allowed);
    expect(await loader.load()).not.toBeNull();
    allowed = false;
    expect(await loader.load()).toBeNull();
    allowed = true;
    expect(await loader.load()).not.toBeNull();
    expect(f.core).toHaveBeenCalledTimes(1);
  });

  it("a failed chunk resolves null (static fallback, never rejects) and the next call may retry", async () => {
    const f = fakes();
    f.core.mockRejectedValueOnce(new Error("offline"));
    const loader = createGsapLoader({ core: f.core, scroll: f.scroll }, () => true);
    await expect(loader.load()).resolves.toBeNull();
    expect(loader.peek()).toBeNull();
    const kit = await loader.load();
    expect(kit).not.toBeNull();
    expect(loader.importCount()).toBe(2);
  });
});

describe("gsap is only ever loaded lazily", () => {
  const root = join(__dirname, "..", "site");
  const dirs = [join(root, "lib", "anim"), join(root, "components", "anim")];
  const files = dirs.flatMap((d) => readdirSync(d).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));

  it("no file in lib/anim or components/anim has a static (value) import of gsap", () => {
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      const staticImports = [...src.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["'](gsap[^"']*)["']/gm)].map((m) => m[1]);
      expect(staticImports, f).toEqual([]);
    }
  });

  it("the loader reaches gsap only through dynamic import() calls", () => {
    const src = readFileSync(join(dirs[0], "gsapLoader.ts"), "utf8");
    expect(src).toMatch(/import\("gsap"\)/);
    expect(src).toMatch(/import\("gsap\/ScrollTrigger"\)/);
  });

  it("the loader asks the reduced-motion gate before importing (default `allowed` is canAnimateNow)", () => {
    const src = readFileSync(join(dirs[0], "gsapLoader.ts"), "utf8");
    expect(src).toMatch(/allowed: \(\) => boolean = canAnimateNow/);
  });
});
