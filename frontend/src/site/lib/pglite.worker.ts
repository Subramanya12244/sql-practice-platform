import { PGlite } from "@electric-sql/pglite";
import { worker } from "@electric-sql/pglite/worker";
import { engineFiles } from "virtual:pglite-files";
import { createDownloads, loadEngine } from "./pgliteEngine";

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
/** Start-up progress for the page (browserDb.startDb → dbStatus). Every message also restarts the page's start-up limit. */
function progress(stage: "engine" | "download" | "load", loaded = 0, total = 0) {
  postMessage({ type: "df-progress", stage, loaded, total });
}

worker({
  async init(options) {
    try {
      const meta = (options.meta ?? {}) as { url?: string; sql?: string };
      const { get } = createDownloads((loaded, total) => progress("download", loaded, total));
      const [engine, sql] = await Promise.all([
        loadEngine(engineFiles, get),
        meta.sql ?? get(meta.url ?? "/data/northwind.sql", "dataset").then((r) => r.text()),
      ]);
      progress("engine");
      const db = new PGlite(engine);
      await db.waitReady;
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
