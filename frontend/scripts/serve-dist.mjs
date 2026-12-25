// Serve the prerendered site (dist-site) the way Cloudflare static assets does, for browser tests in CI and locally.
//   node scripts/serve-dist.mjs [dir] [--port 4174]      (also PORT=4174; the directory defaults to dist-site)
// Why not `vite preview`: it answers every unknown path with the home page, so a route that has no prerendered page still
// "loads" (audit UX-017). This server maps /path to /path/index.html or /path.html, answers anything else with 404.html and
// status 404, drops a trailing slash with a redirect (wrangler.jsonc: html_handling drop-trailing-slash), follows _redirects
// (exact paths) and applies the rules of _headers (so the real Content-Security-Policy is under test). Dependency free.
//
// Headers follow Cloudflare: every response, 404s included, starts from the platform defaults (Cache-Control: public, max-age=0,
// must-revalidate, and an ETag), and then every matching _headers rule applies whatever the status is. A long cache lifetime set
// for a path is therefore also sent with the 404 for a missing file under that path, exactly as in production. An earlier version
// dropped Cache-Control from 404s, which hid that problem from every browser test (docs/reliability/F1-ASSET-CACHE-RECOVERY.md).
//
// Known differences from Cloudflare: no compression; .sql is sent as text/plain (Cloudflare: application/sql) and .data as
// application/octet-stream (Cloudflare: no Content-Type); no cf-cache-status or edge cache; a changed file is visible at once, with
// no propagation delay and no moment where two versions answer; ETag values differ; only `*` splats, not `:placeholders`.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const dirArg = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--port");
const root = resolve(dirArg ?? join(here, "..", "dist-site"));
const port = Number(flag("--port") ?? process.env.PORT ?? 4174);

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon",
  ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".map": "application/json; charset=utf-8",
  ".data": "application/octet-stream", ".sql": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json",
};

/** `_headers`: a path pattern on its own line, then indented `Name: value` lines (or `! Name`, which removes a header). `*` matches
 *  anything (a splat). Cloudflare applies the rules in byte order of their patterns, not in file order. */
async function loadHeaderRules() {
  let text = "";
  try { text = await readFile(join(root, "_headers"), "utf8"); } catch { return []; }
  const rules = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim() || raw.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      const re = new RegExp("^" + raw.trim().split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
      rules.push({ pattern: raw.trim(), re, headers: [] });
    } else if (rules.length) {
      const i = raw.indexOf(":");
      if (raw.trim().startsWith("! ")) rules[rules.length - 1].headers.push([raw.trim().slice(2).trim(), null]);
      else if (i > 0) rules[rules.length - 1].headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    }
  }
  return rules.sort((a, b) => Buffer.compare(Buffer.from(a.pattern), Buffer.from(b.pattern)));
}

/** Platform defaults, then every matching rule: a rule replaces a default, and a header set by several rules is joined with commas. */
function applyRules(pathname, defaults) {
  const out = new Map(Object.entries(defaults).map(([name, value]) => [name.toLowerCase(), { name, value, fromRule: false }]));
  for (const r of rules) {
    if (!r.re.test(pathname)) continue;
    for (const [name, value] of r.headers) {
      const key = name.toLowerCase();
      const prev = out.get(key);
      if (value === null) out.delete(key);
      else out.set(key, { name, value: prev?.fromRule ? `${prev.value}, ${value}` : value, fromRule: true });
    }
  }
  return Object.fromEntries([...out.values()].map((h) => [h.name, h.value]));
}

/** `_redirects`: `/from /to [status]`, exact paths only (that is all this site uses). */
async function loadRedirects() {
  const map = new Map();
  try {
    for (const line of (await readFile(join(root, "_redirects"), "utf8")).split("\n")) {
      const [from, to, status] = line.trim().split(/\s+/);
      if (from?.startsWith("/") && to && !from.includes("*")) map.set(from, { to, status: Number(status) || 302 });
    }
  } catch { /* none */ }
  return map;
}

const isFile = async (p) => { try { return (await stat(p)).isFile(); } catch { return false; } };

/** A file inside root for this URL path, or null. */
async function resolveFile(pathname) {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, "");
  const abs = resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + sep)) return null;
  if (pathname === "/") return (await isFile(join(root, "index.html"))) ? join(root, "index.html") : null;
  for (const c of [abs, join(abs, "index.html"), abs + ".html"]) if (await isFile(c)) return c;
  return null;
}

let [rules, redirects] = await Promise.all([loadHeaderRules(), loadRedirects()]);
// A rebuild rewrites _headers (the inline-script CSP hashes change). Re-read it when its mtime changes so a long-lived server
// never serves a build with the previous build's hashes (that looks like "the page is blank, CSP blocked the bootstrap").
const headersFile = join(root, "_headers");
const mtimeOf = async () => { try { return (await stat(headersFile)).mtimeMs; } catch { return 0; } };
let headersMtime = await mtimeOf();

const server = createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { Allow: "GET, HEAD" }).end(); return; }
    const url = new URL(req.url ?? "/", "http://localhost");
    const pathname = url.pathname;
    const mt = await mtimeOf();
    if (mt !== headersMtime) { headersMtime = mt; rules = await loadHeaderRules(); }
    const redirect = redirects.get(pathname);
    if (redirect) { res.writeHead(redirect.status, { Location: redirect.to + url.search }).end(); return; }
    if (pathname.length > 1 && pathname.endsWith("/")) { res.writeHead(308, { Location: pathname.replace(/\/+$/, "") + url.search }).end(); return; }
    let file = await resolveFile(pathname);
    let status = 200;
    if (!file) {
      file = join(root, "404.html");
      status = 404;
      if (!(await isFile(file))) { res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found"); return; }
    }
    const body = await readFile(file);
    const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
    const headers = applyRules(pathname, {
      "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=0, must-revalidate",
      ETag: etag,
    });
    // Like Cloudflare, also for a 404 whose page the browser already has; a file that exists by now has another ETag and is sent whole.
    const known = (req.headers["if-none-match"] ?? "").split(",").map((t) => t.trim().replace(/^W\//, ""));
    if (known.includes(etag)) {
      delete headers["Content-Type"];
      res.writeHead(304, headers).end();
      return;
    }
    headers["Content-Length"] = body.length;
    res.writeHead(status, headers);
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (e) {
    const bad = e instanceof URIError;
    res.writeHead(bad ? 400 : 500, { "Content-Type": "text/plain" }).end(bad ? "Bad request" : "Server error");
  }
});

server.listen(port, "127.0.0.1", () => console.log(`serving ${root} on http://127.0.0.1:${port}`));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.close(() => process.exit(0)));
