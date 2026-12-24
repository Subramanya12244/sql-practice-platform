import { PGlite } from "@electric-sql/pglite";
import { worker } from "@electric-sql/pglite/worker";

/** Same text as sqlRunner.PG_POSITION_MARKER (not imported, to keep the worker bundle free of the runner). */
const PG_POSITION_MARKER = "\n@@df-pg-position=";

/**
 * The worker RPC forwards only an error's `message`, so PostgreSQL's `position` (where in the SQL the error is) would be lost.
 * Append it as a marker; `sqlRunner.decodeDbError` / `browserDb` strip it again on the page side.
 */
function keepErrorPosition(db: PGlite) {
  const target = db as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  for (const name of ["execProtocol", "execProtocolStream"]) {
    const orig = target[name]?.bind(db);
    if (!orig) continue;
    target[name] = async (...args: unknown[]) => {
      try {
        return await orig(...args);
      } catch (err) {
        const pos = Number((err as { position?: string | number }).position);
        if (err instanceof Error && pos > 0 && !err.message.includes(PG_POSITION_MARKER)) err.message = `${err.message}${PG_POSITION_MARKER}${pos}`;
        throw err;
      }
    };
  }
}

/**
 * PGlite's worker logs every failed RPC call with console.error before forwarding its message. The marker above is transport only:
 * log PostgreSQL's own message (and stack) without it.
 */
const logError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const clean = (x: unknown) => {
    if (x instanceof Error && x.message.includes(PG_POSITION_MARKER)) {
      const copy = new Error(x.message.slice(0, x.message.indexOf(PG_POSITION_MARKER)));
      copy.name = x.name;
      copy.stack = (x.stack ?? "").split(PG_POSITION_MARKER).map((p, i) => (i ? p.replace(/^\d+/, "") : p)).join("");
      return copy;
    }
    return typeof x === "string" && x.includes(PG_POSITION_MARKER) ? x.split(PG_POSITION_MARKER).map((p, i) => (i ? p.replace(/^\d+/, "") : p)).join("") : x;
  };
  logError(...args.map(clean));
};

/**
 * One PGlite instance per dataset (each in its own worker), so a query can only ever
 * see the database it was sent to. `meta.url` loads a shipped dataset; `meta.sql` loads
 * a dataset the visitor generated or imported in this browser.
 */
/** Start-up progress for the page (browserDb.startDb → dbStatus): at most every 150 ms while downloading. */
function progress(stage: "download" | "load", loaded = 0, total = 0) {
  postMessage({ type: "df-progress", stage, loaded, total });
}

/** Download the dataset's SQL, reporting bytes as they arrive (Content-Length may be the compressed size, or absent: then 0). */
async function download(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load dataset (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body) return res.text();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let last = 0;
  progress("download", 0, total);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    const now = Date.now();
    if (now - last > 150) { last = now; progress("download", loaded, total); }
  }
  progress("download", loaded, total);
  return new Blob(chunks as BlobPart[]).text();
}

worker({
  async init(options) {
    try {
      const meta = (options.meta ?? {}) as { url?: string; sql?: string };
      const db = new PGlite();
      const sql = meta.sql ?? (await download(meta.url ?? "/data/northwind.sql"));
      progress("load");
      await db.exec(sql);
      // Planner statistics (decision S5): without them every table is estimated from defaults (e.g. 1,360 rows for a 250-row table),
      // so EXPLAIN's estimates mean little. ANALYZE changes estimates and plan choice only, never a query's result. About 0.1 s.
      try {
        await db.exec("ANALYZE");
      } catch {
        // A dataset ANALYZE cannot handle still loads; plans then use default estimates.
      }
      keepErrorPosition(db);
      return db;
    } catch (err) {
      // PGlite's worker never reports a failed init to the page (its client would wait forever): say so, so the page can show Retry.
      postMessage({ type: "df-init-error", message: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  },
});
