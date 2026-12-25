// @vitest-environment node
// Downloads for the PGlite worker: combined progress, failures reported at once, and the gzipped file system image.
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDownloads, gunzipIfNeeded } from "../site/lib/pgliteEngine";

const serve = (files: Record<string, Response>) => vi.stubGlobal("fetch", vi.fn(async (url: string) => files[url] ?? new Response("no", { status: 404 })));
afterEach(() => vi.unstubAllGlobals());

describe("createDownloads", () => {
  it("reports the bytes of all files together, and the total once every size is known", async () => {
    serve({ "/a": new Response("aaaa"), "/b": new Response("bb", { headers: { "content-length": "2" } }) });
    const seen: [number, number][] = [];
    const { get } = createDownloads((l, t) => seen.push([l, t]));
    const [a, b] = await Promise.all([get("/a", "a", 4), get("/b", "b")]);
    expect(await a.text()).toBe("aaaa");
    expect(await b.text()).toBe("bb");
    expect(seen.at(-1)).toEqual([6, 6]);
  });

  it("a compressed response's Content-Length is not used as the total", async () => {
    serve({ "/a": new Response("aaaa", { headers: { "content-length": "1", "content-encoding": "br" } }) });
    const seen: [number, number][] = [];
    const { get } = createDownloads((l, t) => seen.push([l, t]));
    await (await get("/a", "a")).text();
    expect(seen.at(-1)).toEqual([4, 0]);
  });

  it("an HTTP error rejects", async () => {
    serve({});
    const { get } = createDownloads(() => undefined);
    await expect(get("/gone", "the database engine")).rejects.toThrow("Could not load the database engine (404)");
  });
});

describe("gunzipIfNeeded", () => {
  it("unpacks gzip and leaves anything else alone", async () => {
    const gz = new Blob([gzipSync("file system image")]);
    const plain = new Blob(["plain"]);
    expect(await (await gunzipIfNeeded(gz)).text()).toBe("file system image");
    expect(await gunzipIfNeeded(plain)).toBe(plain);
  });
});
