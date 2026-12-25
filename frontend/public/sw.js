// Offline support. Hashed build assets (JS, CSS, PGlite WASM) never change, so
// they are cache-first; pages and data are network-first with a cached fallback.
// scripts/build-site.mjs replaces the placeholder below with the build id (commit SHA or build time) in dist-site/sw.js, so every
// deploy gets new cache names and the activate handler deletes the caches of older builds.
const VERSION = "__BUILD_ID__";
const ASSETS = `assets-${VERSION}`;
const PAGES = `pages-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![ASSETS, PAGES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** A response that may be served from, or stored in, the asset cache: a real file, not an error, an opaque reply or an HTML page. */
const usable = (res) => res.status === 200 && res.type !== "opaque" && !/^\s*text\/html/i.test(res.headers.get("content-type") ?? "");

/**
 * Fetch an asset, with one retry when the server (or the browser's HTTP cache) answers 404 or 5xx. While a deploy spreads, a new
 * file can be missing for a few seconds; and browsers may still hold 404s that were once sent with a one-year immutable lifetime.
 * `cache: "reload"` skips the HTTP cache and replaces the entry there. A second failure is returned as it is.
 *
 * A network error is not retried. Offline, though, the HTTP cache may still hold a good copy that it will not hand out without asking
 * the server (assets are sent with max-age=0), for example after a new build emptied the asset cache. "only-if-cached" reads that
 * copy and never uses the network; it is only allowed with mode "same-origin".
 */
async function fetchAsset(req) {
  let res;
  try {
    res = await fetch(req);
  } catch (err) {
    const kept = await fetch(req, { cache: "only-if-cached", mode: "same-origin" }).catch(() => undefined);
    if (kept && usable(kept)) return kept;
    throw err;
  }
  if ((res.status !== 404 && res.status < 500) || req.mode === "navigate") return res;
  try {
    return await fetch(req, { cache: "reload" });
  } catch {
    return res;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit && usable(hit)) return hit;
        if (hit) await cache.delete(req);
        const res = await fetchAsset(req);
        if (usable(res)) event.waitUntil(cache.put(req, res.clone()).catch(() => undefined));
        return res;
      }),
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(req, copy));
        }
        return res;
      })
      // Only a page navigation may fall back to the cached home page: a script or JSON request must fail, not receive HTML.
      .catch(async () => (await caches.match(req)) ?? (req.mode === "navigate" ? await caches.match("/") : undefined) ?? Response.error()),
  );
});
