// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** The real public/sw.js, run against fake caches and a scripted network: asset recovery (F1) and the offline fallbacks. */
const SOURCE = readFileSync(resolve(__dirname, "../../public/sw.js"), "utf8");
const ORIGIN = "https://site.test";
const ASSET = `${ORIGIN}/assets/page-abc12345.js`;

type Req = { url: string; method: string; mode: string };
const request = (url: string, over: Partial<Req> = {}): Req => ({ url, method: "GET", mode: "cors", ...over });
const js = (body = "export {}", status = 200) => new Response(body, { status, headers: { "Content-Type": "text/javascript" } });
const html = (status = 200, body = "<h1>page</h1>") => new Response(body, { status, headers: { "Content-Type": "text/html" } });

function load() {
  const stores = new Map<string, Map<string, Response>>();
  const key = (r: Req | string) => (typeof r === "string" ? new URL(r, ORIGIN).href : r.url);
  const store = (name: string) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name)!; };
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    open: async (n: string) => {
      const m = store(n);
      return {
        match: async (r: Req) => m.get(key(r))?.clone(),
        put: async (r: Req, res: Response) => void m.set(key(r), new Response(await res.arrayBuffer(), { status: res.status, headers: res.headers })),
        delete: async (r: Req) => m.delete(key(r)),
      };
    },
    match: async (r: Req | string) => { for (const m of stores.values()) { const hit = m.get(key(r)); if (hit) return hit.clone(); } return undefined; },
  };
  const handlers = new Map<string, (e: unknown) => void>();
  const self = { addEventListener: (t: string, f: (e: unknown) => void) => handlers.set(t, f), location: { origin: ORIGIN }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } };
  const network = vi.fn<(req: Req, init?: RequestInit) => Promise<Response>>();
  new Function("self", "caches", "fetch", SOURCE)(self, caches, network);
  /** Dispatch a fetch event; undefined when the worker leaves the request to the browser. Waits for the cache writes. */
  const go = async (req: Req) => {
    let answer: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    handlers.get("fetch")!({ request: req, respondWith: (p: Promise<Response>) => { answer = Promise.resolve(p); }, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    if (!answer) return undefined;
    try { return await answer; } finally { await Promise.all(waits); await new Promise((r) => setTimeout(r, 0)); }
  };
  return { go, network, assets: store("assets-__BUILD_ID__"), pages: store("pages-__BUILD_ID__") };
}

let sw: ReturnType<typeof load>;
beforeEach(() => { sw = load(); });

describe("service worker: /assets/", () => {
  it("a normal success makes one request, is cached, stays readable, and is then served without the network", async () => {
    sw.network.mockResolvedValueOnce(js("good"));
    const res = await sw.go(request(ASSET));
    expect(await res!.text()).toBe("good");
    expect(sw.network.mock.calls).toEqual([[expect.objectContaining({ url: ASSET })]]);
    expect(await (await sw.go(request(ASSET)))!.text()).toBe("good");
    expect(sw.network).toHaveBeenCalledTimes(1);
  });

  it.each([404, 500, 503])("a %i then a 200 recovers with cache: reload, and only the good response is cached", async (status) => {
    sw.network.mockResolvedValueOnce(html(status)).mockResolvedValueOnce(js("good"));
    const res = await sw.go(request(ASSET));
    expect(res!.status).toBe(200);
    expect(res!.headers.get("content-type")).toBe("text/javascript");
    expect(await res!.text()).toBe("good");
    expect(sw.network).toHaveBeenCalledTimes(2);
    expect(sw.network.mock.calls[1]).toEqual([expect.objectContaining({ url: ASSET }), { cache: "reload" }]);
    expect(await sw.assets.get(ASSET)!.clone().text()).toBe("good");
  });

  it.each([404, 503])("a permanent %i makes exactly two requests, keeps its status and caches nothing", async (status) => {
    sw.network.mockImplementation(async () => html(status));
    expect((await sw.go(request(ASSET)))!.status).toBe(status);
    expect(sw.network).toHaveBeenCalledTimes(2);
    expect(sw.assets.size).toBe(0);
  });

  it.each([403, 429])("a %i is not retried or cached", async (status) => {
    sw.network.mockResolvedValue(js("no", status));
    expect((await sw.go(request(ASSET)))!.status).toBe(status);
    expect(sw.network).toHaveBeenCalledTimes(1);
    expect(sw.assets.size).toBe(0);
  });

  it("a network error only looks in the HTTP cache, never at the network again, and stays an error when nothing is there", async () => {
    sw.network.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(sw.go(request(ASSET))).rejects.toThrow("Failed to fetch");
    expect(sw.network.mock.calls.map((c) => c[1])).toEqual([undefined, { cache: "only-if-cached", mode: "same-origin" }]);
  });

  it("offline, a good copy in the HTTP cache is used and stored again", async () => {
    sw.network.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(js("kept"));
    expect(await (await sw.go(request(ASSET)))!.text()).toBe("kept");
    expect(await sw.assets.get(ASSET)!.clone().text()).toBe("kept");
  });

  it("offline, a 404 in the HTTP cache is not passed off as the asset", async () => {
    sw.network.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(html(404));
    await expect(sw.go(request(ASSET))).rejects.toThrow("offline");
    expect(sw.assets.size).toBe(0);
  });

  it("when the retry itself throws, the original failure is returned", async () => {
    sw.network.mockResolvedValueOnce(html(404, "missing")).mockRejectedValueOnce(new TypeError("offline"));
    const res = await sw.go(request(ASSET));
    expect(res!.status).toBe(404);
    expect(await res!.text()).toBe("missing");
  });

  it("opening an asset URL as a page is not retried", async () => {
    sw.network.mockResolvedValue(html(404));
    expect((await sw.go(request(ASSET, { mode: "navigate" })))!.status).toBe(404);
    expect(sw.network).toHaveBeenCalledTimes(1);
  });

  it("an HTML page answered with 200 for an asset is never cached", async () => {
    sw.network.mockResolvedValueOnce(html(200));
    await sw.go(request(ASSET));
    expect(sw.assets.size).toBe(0);
  });

  it.each([["an error", () => html(404)], ["an HTML page", () => html(200)]])("a stored entry that is %s is dropped and replaced", async (_n, bad) => {
    sw.assets.set(ASSET, bad());
    sw.network.mockResolvedValueOnce(js("good"));
    expect(await (await sw.go(request(ASSET)))!.text()).toBe("good");
    expect(await sw.assets.get(ASSET)!.clone().text()).toBe("good");
  });

  it("a stored bad entry is removed even when the file is still missing", async () => {
    sw.assets.set(ASSET, html(200));
    sw.network.mockImplementation(async () => html(404));
    expect((await sw.go(request(ASSET)))!.status).toBe(404);
    expect(sw.assets.size).toBe(0);
  });
});

describe("service worker: everything else", () => {
  it("leaves POST, other origins and Supabase to the browser", async () => {
    for (const r of [request(ASSET, { method: "POST" }), request("https://cdn.jsdelivr.net/pyodide/pyodide.mjs"), request("https://ref.supabase.co/auth/v1/token"), request("https://ref.supabase.co/assets/x.js")]) {
      expect(await sw.go(r)).toBeUndefined();
    }
    expect(sw.network).not.toHaveBeenCalled();
  });

  it("does not retry a missing page or JSON file", async () => {
    sw.network.mockResolvedValue(html(404));
    expect((await sw.go(request(`${ORIGIN}/data/q/nope.json`)))!.status).toBe(404);
    expect(sw.network).toHaveBeenCalledTimes(1);
    expect(sw.pages.size).toBe(0);
  });

  it("offline: a visited copy is served, an unvisited page gets the home page, an uncached JSON file gets an error", async () => {
    sw.pages.set(`${ORIGIN}/`, html(200, "home"));
    sw.pages.set(`${ORIGIN}/data/index.json`, new Response("[]", { headers: { "Content-Type": "application/json" } }));
    sw.network.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await (await sw.go(request(`${ORIGIN}/data/index.json`)))!.text()).toBe("[]");
    expect(await (await sw.go(request(`${ORIGIN}/unvisited`, { mode: "navigate" })))!.text()).toBe("home");
    expect((await sw.go(request(`${ORIGIN}/data/q/x.json`)))!.type).toBe("error");
  });
});
