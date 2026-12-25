// @vitest-environment node
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * F1 (docs/reliability/F1-ASSET-CACHE-RECOVERY.md): scripts/serve-dist.mjs must send the headers Cloudflare sends, on errors too, so
 * that a `_headers` rule which makes a missing file "permanently missing" shows up in tests and not first in production.
 */
const REAL_HEADERS = readFileSync(join(process.cwd(), "public", "_headers"), "utf8");
const OLD_RULE = "/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n";
const DEFAULT_CACHE = "public, max-age=0, must-revalidate";

const freePort = () => new Promise<number>((ok, fail) => {
  const s = createServer().once("error", fail).listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => ok(port)); });
});

let dir = "";
let origin = "";
let child: ChildProcess | undefined;
let stamp = Date.now();
/** The server re-reads _headers when its mtime changes; wait until the new rules answer. */
async function useHeaders(text: string) {
  const marker = `m${++stamp}`;
  writeFileSync(join(dir, "_headers"), `${text}\n/marker\n  X-Marker: ${marker}\n`);
  await expect.poll(async () => (await fetch(`${origin}/marker`)).headers.get("x-marker"), { timeout: 10_000 }).toBe(marker);
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "df-serve-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>home</title>");
  writeFileSync(join(dir, "404.html"), "<!doctype html><title>Page not found</title>");
  writeFileSync(join(dir, "assets", "a.js"), "export const v = 1;");
  writeFileSync(join(dir, "_headers"), REAL_HEADERS);
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [join(process.cwd(), "scripts", "serve-dist.mjs"), dir, "--port", String(port)], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((ok, fail) => {
    child!.stdout!.on("data", (b: Buffer) => { if (b.toString().includes("serving")) ok(); });
    child!.once("exit", (code) => fail(new Error(`serve-dist exited ${code}`)));
  });
}, 60_000);

afterAll(() => {
  child?.kill("SIGTERM");
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("serve-dist sends Cloudflare's headers", { timeout: 60_000 }, () => {
  it("the real _headers gives a missing asset no long-lived cache policy", async () => {
    await useHeaders(REAL_HEADERS);
    const res = await fetch(`${origin}/assets/missing-abc.js`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe(DEFAULT_CACHE);
  });

  it("reproduces the bug: with the old /assets/* rule the 404 is immutable for a year", async () => {
    await useHeaders(`${REAL_HEADERS}\n${OLD_RULE}`);
    const missing = await fetch(`${origin}/assets/missing-abc.js`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect((await fetch(`${origin}/nope`)).headers.get("cache-control")).toBe(DEFAULT_CACHE);
  });

  it("a missing asset is never answered with the app's HTML as a 200, and is served once it exists", async () => {
    await useHeaders(REAL_HEADERS);
    for (const path of ["/assets/late.js", "/assets/late.css"]) {
      const before = await fetch(origin + path);
      expect(before.status, path).toBe(404);
      const body = await before.text();
      expect(body).toContain("Page not found");
      expect(body).not.toContain("<title>home</title>");
    }
    writeFileSync(join(dir, "assets", "late.js"), "export const v = 2;");
    writeFileSync(join(dir, "assets", "late.css"), "body{color:red}");
    const js = await fetch(`${origin}/assets/late.js`);
    expect([js.status, js.headers.get("content-type"), await js.text()]).toEqual([200, "text/javascript; charset=utf-8", "export const v = 2;"]);
    const css = await fetch(`${origin}/assets/late.css`);
    expect([css.status, css.headers.get("content-type"), await css.text()]).toEqual([200, "text/css; charset=utf-8", "body{color:red}"]);
  });

  it("answers a known ETag with an empty 304, and a 404 page's ETag with the real file once it exists", async () => {
    await useHeaders(REAL_HEADERS);
    const first = await fetch(`${origin}/assets/a.js`);
    const etag = first.headers.get("etag")!;
    expect(etag).toMatch(/^"[0-9a-f]+"$/);
    // `cache: "no-store"` keeps undici from adding its own conditional headers.
    const again = await fetch(`${origin}/assets/a.js`, { headers: { "If-None-Match": `"other", W/${etag}` }, cache: "no-store" });
    expect([again.status, await again.text(), again.headers.get("etag")]).toEqual([304, "", etag]);
    const missing = await fetch(`${origin}/assets/gone.js`);
    const second = await fetch(`${origin}/assets/gone.js`, { headers: { "If-None-Match": missing.headers.get("etag")! }, cache: "no-store" });
    expect(second.status, "still missing: Cloudflare answers 304 here too").toBe(304);
    writeFileSync(join(dir, "assets", "gone.js"), "export const v = 3;");
    const third = await fetch(`${origin}/assets/gone.js`, { headers: { "If-None-Match": missing.headers.get("etag")! }, cache: "no-store" });
    expect([third.status, await third.text()]).toEqual([200, "export const v = 3;"]);
  });

  it("security headers are on 200s and on 404s", async () => {
    await useHeaders(REAL_HEADERS);
    for (const path of ["/", "/assets/a.js", "/assets/missing.js", "/nope"]) {
      const h = (await fetch(origin + path)).headers;
      expect(h.get("x-frame-options"), path).toBe("DENY");
      expect(h.get("x-content-type-options"), path).toBe("nosniff");
      expect(h.get("strict-transport-security"), path).toContain("max-age=31536000");
    }
  });

  it("`! Name` removes a header and several rules for one header are joined, as Cloudflare documents", async () => {
    await useHeaders("/*\n  X-Robots-Tag: nosnippet\n  Cache-Control: public, max-age=60\n/assets/*\n  X-Robots-Tag: noindex\n  ! Cache-Control\n  Cache-Control: no-cache\n");
    const h = (await fetch(`${origin}/assets/a.js`)).headers;
    expect(h.get("x-robots-tag")).toBe("nosnippet, noindex");
    expect(h.get("cache-control")).toBe("no-cache");
  });
});
