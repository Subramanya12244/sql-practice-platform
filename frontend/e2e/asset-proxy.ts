import { spawn, type ChildProcess } from "node:child_process";
import { createServer, request, type Server } from "node:http";
import { createServer as createSocket, type AddressInfo } from "node:net";
import { join } from "node:path";

/**
 * For regression-p0-assets.spec.ts: the real scripts/serve-dist.mjs with a small proxy in front that breaks requests on demand.
 * The proxy never invents a response: a "missing" file is asked for upstream under a name that does not exist, so its status, body
 * and headers are the ones serve-dist (and so `_headers`) gives a real missing file.
 */
const freePort = () => new Promise<number>((ok, fail) => {
  const s = createSocket().once("error", fail).listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => ok(port)); });
});

export interface Hit { path: string; status: number; cacheControl: string; type: string; }

/** Requests kept waiting by `hold()`. */
export interface Gate {
  /** Paths that arrived so far. */
  seen: string[];
  /** Answer everything that waits, and stop holding. */
  release: () => void;
}

export class AssetProxy {
  origin = "";
  /** Every answered request, in order. `status` 0: the connection was dropped. */
  hits: Hit[] = [];
  /** true: drop every connection, as if the network were gone. */
  offline = false;
  private failures = new Map<string, number>();
  private armed: { match: RegExp; times: number } | null = null;
  /** The path the armed failure picked. */
  picked = "";
  private gates: { match: RegExp; gate: Gate; opened: Promise<void> }[] = [];
  private child?: ChildProcess;
  private server?: Server;
  private upstream = 0;

  async start(dir: string) {
    this.upstream = await freePort();
    this.child = spawn(process.execPath, [join(process.cwd(), "scripts", "serve-dist.mjs"), dir, "--port", String(this.upstream)], { stdio: ["ignore", "pipe", "inherit"] });
    await new Promise<void>((ok, fail) => {
      this.child!.stdout!.on("data", (b: Buffer) => { if (b.toString().includes("serving")) ok(); });
      this.child!.once("exit", (code) => fail(new Error(`serve-dist exited ${code}`)));
    });
    this.server = createServer(async (req, res) => {
      const path = new URL(req.url ?? "/", "http://x").pathname;
      const held = this.gates.find((g) => g.match.test(path));
      if (held) { held.gate.seen.push(path); await held.opened; }
      if (res.destroyed) return; // the browser gave up while the request was held
      if (this.offline) { this.hits.push({ path, status: 0, cacheControl: "", type: "" }); req.socket.destroy(); return; }
      if (this.armed?.match.test(path) && !this.picked) { this.picked = path; this.failures.set(path, this.armed.times); }
      const left = this.failures.get(path) ?? 0;
      if (left > 0) this.failures.set(path, left - 1);
      const target = left > 0 ? path.replace(/(\.[a-z0-9]+)$/i, "-not-deployed$1") : (req.url ?? "/");
      const up = request({ host: "127.0.0.1", port: this.upstream, path: target, method: req.method, headers: req.headers, agent: false }, (r) => {
        this.hits.push({ path, status: r.statusCode ?? 0, cacheControl: String(r.headers["cache-control"] ?? ""), type: String(r.headers["content-type"] ?? "") });
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      });
      up.on("error", () => res.destroy());
      req.pipe(up);
    });
    await new Promise<void>((ok) => this.server!.listen(0, "127.0.0.1", ok));
    this.origin = `http://127.0.0.1:${(this.server!.address() as AddressInfo).port}`;
  }

  /** Answer the next `times` requests for this path as a missing file (Infinity: always). 0 makes it available again. */
  fail(path: string, times = Infinity) { this.failures.set(path, times); }
  /** The first path that matches from now on is the one that fails (for hashed names a test cannot know). */
  failNext(match: RegExp, times: number) { this.armed = { match, times }; this.picked = ""; }
  /** Keep the answers to matching requests back until `release()`. Whether an answer is a failure is decided on release. */
  hold(match: RegExp): Gate {
    let open!: () => void;
    const opened = new Promise<void>((ok) => { open = ok; });
    const gate: Gate = { seen: [], release: () => { this.gates = this.gates.filter((g) => g.gate !== gate); open(); } };
    this.gates.push({ match, gate, opened });
    return gate;
  }
  releaseAll() { for (const g of [...this.gates]) g.gate.release(); }
  of(path: string) { return this.hits.filter((h) => h.path === path); }

  async stop() {
    this.releaseAll();
    this.server?.closeAllConnections();
    await new Promise<void>((ok) => (this.server ? this.server.close(() => ok()) : ok()));
    const c = this.child;
    if (c && c.exitCode === null) await new Promise<void>((ok) => { c.once("exit", () => ok()); c.kill("SIGTERM"); });
  }
}
