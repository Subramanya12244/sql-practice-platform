/**
 * The execution-stage runner: learner SQL → safety gate → B's analysis → derived stages (derive.ts) → exactness (exactness.ts)
 * → ONE batch (batch.ts: READ ONLY, savepoint per stage, rows capped in the database) → StageCapture per stage.
 *
 * - Nothing runs unless safety.checkVizSql verifies one read-only query (S3, C-02).
 * - Every captured stage says what ran (`sql`), under which equivalence rule (`rule`), and its label. Labels come from derive and
 *   exactness only; the runner can lower a label (a stage whose query failed carries no rows) but never raise one.
 * - Correlated subqueries: the outer rows first, then one evaluation per sampled outer row with the outer values as typed
 *   parameters, in the same transaction ("showing the first N outer rows").
 * - Cancellation: pass an AbortSignal; a stale run stops before its next query and releases the database lock.
 * - Cache: results of identical stage SQL on the same dataset are reused (cache.ts); clock-reading queries are never cached.
 */
import type { ExecutionStage, QueryAnalysis, SchemaCatalog, StageId, StageLabel, StageResult } from "../../sqlviz/types";
import { COUNT_CAP, type BatchItem, type BatchOutcome } from "./batch";
import { cacheKey, cacheable, getCached, putCached } from "./cache";
import { derivePlan, EQUIVALENCE, ITERATION_ROW_CAP, type CorrelatedPlan, type DeriveOptions, type DerivedPlan, type ProbeKind, type RuleId } from "./derive";
import { applyExactness } from "./exactness";
import { checkVizSql, type VizSafety } from "./safety";

export interface Relation {
  columns: { name: string; type: string | null }[];
  rows: unknown[][];
  rowCount: number | null;
  truncated: boolean;
}

export interface OuterRowEval {
  /** The outer reference values of this row, keyed by the reference as written (e.g. "o.customer_id"). */
  outer: Record<string, unknown>;
  /** The hosting predicate's value for this row (TRUE / FALSE / NULL), when it could be computed (rule outer-verdict). */
  verdict?: boolean | null;
  /** The subquery's own result for this row, or the error PostgreSQL gave. */
  value?: Relation;
  error?: string;
  /** The exact SQL and parameters that produced `value`. */
  sql: string;
  params: unknown[];
}

export interface StageCapture extends StageResult {
  label: StageLabel;
  /** The query that ran for this stage (shown to the learner), absent when nothing ran. */
  sql?: string;
  rule?: { ruleId: string; note: string };
  /** Why nothing ran (illustrative stages). */
  reason?: string;
  notes: string[];
  removed?: Relation;
  verdicts?: { true: number; false: number; null: number };
  join?: { leftRows: number; rightRows: number; matchedPairs: number; unmatchedLeft: number; unmatchedRight: number };
  partitions?: Relation;
  iterations?: { iteration: number; rowsAdded: number }[];
  iterationRows?: Relation;
  perOuterRow?: OuterRowEval[];
  cached?: boolean;
}

export interface StageRun {
  sql: string;
  safety: VizSafety;
  analysis: QueryAnalysis | null;
  stages: ExecutionStage[];
  results: Record<StageId, StageCapture>;
  cancelled: boolean;
  /** PostgreSQL's own parser could not read the text (libpg-query): its message and 1-based position. Nothing ran. */
  parseError?: { message: string; position?: number };
  /** Stage queries sent to the database (cache hits excluded). */
  queries: number;
  elapsedMs: number;
}

/** How stage queries reach a database: runBatch on a handle (node, tests) or browserDb.runStageBatch (page, with the budget). */
export type Executor = (items: BatchItem[], opts: { signal?: AbortSignal; followUp?: (first: BatchOutcome[]) => BatchItem[] }) => Promise<BatchOutcome[]>;

export interface RunStagesOptions extends DeriveOptions {
  executor: Executor;
  /** Dataset id, part of the cache key. */
  dataset?: string;
  signal?: AbortSignal;
  /**
   * The dataset's catalog (e.g. the editor's live EditorCatalog). With it the analyzer resolves `GROUP BY <name>` to the input
   * column or the output alias exactly as PostgreSQL does; without it alias keys run as written and may be illustrative.
   */
  schema?: SchemaCatalog;
  /** Reuse an analysis the caller already has (must be for exactly this `sql`). */
  analysis?: QueryAnalysis;
  /** Set false to bypass the cache (tests). */
  cache?: boolean;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
/** Rows counted per stage when the query has a recursive CTE (R13). */
export const RECURSIVE_COUNT_CAP = 2_000;
const ok = (o: BatchOutcome | undefined): o is Extract<BatchOutcome, { ok: true }> => Boolean(o && o.ok);
const rel = (o: Extract<BatchOutcome, { ok: true }>): Relation => ({ columns: o.columns, rows: o.rows, rowCount: o.rowCount, truncated: o.truncated });
const n = (v: unknown) => Number(v);

function emptyCapture(s: ExecutionStage, notes: string[]): StageCapture {
  const rule = s.exec.mode === "sql" && s.exec.equivalence ? s.exec.equivalence : undefined;
  return {
    stageId: s.id,
    status: s.exec.mode === "none" ? "skipped" : "ok",
    columns: [],
    rows: [],
    rowCount: null,
    truncated: false,
    label: s.label,
    ...(s.exec.mode === "sql" ? { sql: s.exec.sql } : {}),
    ...(rule ? { rule } : {}),
    ...(s.exec.mode === "none" ? { reason: s.exec.reason.message } : {}),
    notes,
  };
}

/** Run one visualization. Never throws for SQL problems: they come back per stage. */
export async function runStages(sql: string, opts: RunStagesOptions): Promise<StageRun> {
  const t0 = now();
  const dataset = opts.dataset ?? "northwind";
  const useCache = opts.cache !== false && cacheable(sql);
  let analysis: QueryAnalysis | null = opts.analysis ?? null;
  const cancelledRun = (): StageRun => ({ sql, safety: { ok: false, code: "empty", message: "Cancelled: a newer visualization replaced this one.", reasons: [] }, analysis, stages: [], results: {}, cancelled: true, queries: 0, elapsedMs: Math.round(now() - t0) });
  if (opts.signal?.aborted) return cancelledRun();
  if (!analysis) {
    const { analyzeSql } = await import("../../sqlviz/analyze");
    try {
      analysis = await analyzeSql(sql, { signal: opts.signal, ...(opts.schema ? { schema: opts.schema } : {}) });
    } catch (err) {
      if (opts.signal?.aborted) return cancelledRun();
      throw err;
    }
  }
  if (analysis.status === "error") {
    // A syntax error: PostgreSQL's own grammar (libpg-query) already says what and where. Nothing is sent to the database.
    const d = analysis.diagnostics.find((x) => x.severity === "error" && x.source === "syntax");
    const parseError = d ? { message: d.message, position: d.range.start + 1 } : { message: analysis.fallbacks[0]?.message ?? "The query could not be read." };
    const safety: VizSafety = { ok: false, code: "not-read-only", message: `PostgreSQL cannot read this query: ${parseError.message}. Nothing was run.`, reasons: [parseError.message] };
    return { sql, safety, analysis, stages: [], results: {}, cancelled: false, parseError, queries: 0, elapsedMs: Math.round(now() - t0) };
  }
  const safety = await checkVizSql(sql, analysis.statement?.readOnly);
  const base: StageRun = { sql, safety, analysis, stages: [], results: {}, cancelled: false, queries: 0, elapsedMs: 0 };
  if (!safety.ok || !analysis.rootId || analysis.status === "unsupported") {
    return { ...base, elapsedMs: Math.round(now() - t0) };
  }
  const plan: DerivedPlan = applyExactness(analysis, derivePlan(analysis, opts));
  const results: Record<StageId, StageCapture> = {};
  for (const s of plan.stages) results[s.id] = emptyCapture(s, plan.notes[s.id] ?? []);

  // Round 1: every stage query and probe.
  type Slot = { stageId: StageId; kind: "stage" | ProbeKind; rule?: RuleId };
  const items: BatchItem[] = [];
  const slots: Slot[] = [];
  // The learner's own query runs first, so its result is kept even if a later stage query is stopped (R13). A query with a
  // recursive CTE counts at most RECURSIVE_COUNT_CAP rows per stage: the CTE may only stop because the learner's query has LIMIT.
  const recursive = Object.values(analysis.blocks).some((b) => b.kind === "cte" && b.cte?.recursive);
  const ordered = [...plan.stages.filter((s) => s.step === "final"), ...plan.stages.filter((s) => s.step !== "final")];
  for (const s of ordered) {
    if (s.exec.mode !== "sql") continue;
    const corr = plan.correlated.find((c) => c.stageId === s.id);
    items.push({ key: s.id, sql: s.exec.sql, maxRows: corr ? corr.sample : s.caps.rows, count: true, ...(recursive && s.step !== "final" ? { countCap: RECURSIVE_COUNT_CAP } : {}) });
    slots.push({ stageId: s.id, kind: "stage" });
  }
  for (const p of plan.probes) {
    items.push({ key: `${p.stageId}|${p.kind}`, sql: p.sql, maxRows: p.maxRows, count: p.count });
    slots.push({ stageId: p.stageId, kind: p.kind, rule: p.ruleId });
  }

  // Round 2 (same transaction): one evaluation per sampled outer row of each correlated subquery.
  const evalSlots: { plan: CorrelatedPlan; row: number; sql: string; params: unknown[]; outer: Record<string, unknown>; verdict?: boolean | null }[] = [];
  const followUp = (first: BatchOutcome[]): BatchItem[] => {
    const out: BatchItem[] = [];
    for (const c of plan.correlated) {
      const at = items.findIndex((x) => x.key === c.stageId);
      const o = first[at];
      if (!ok(o)) continue;
      const k = c.refTexts.length;
      o.rows.slice(0, c.sample).forEach((row, r) => {
        const params = row.slice(0, k);
        const typesOf = row.slice(k, 2 * k).map(String);
        const text = substitute(c.template.text, c.template.holes, typesOf);
        const q = c.template.prefix && /^\s*with\b/i.test(text) ? `${c.template.prefix}SELECT * FROM (\n${text}\n) AS _df_b` : `${c.template.prefix}${text}`;
        const outer = Object.fromEntries(c.refTexts.map((name, i) => [name, params[i]]));
        evalSlots.push({ plan: c, row: r, sql: q, params, outer, ...(c.hasVerdict ? { verdict: row[2 * k] as boolean | null } : {}) });
        out.push({ key: `${c.stageId}|eval:${r}`, sql: q, params, maxRows: 10, count: true });
      });
    }
    return out;
  };

  // Cache: only the misses go to the database.
  const outcomes: (BatchOutcome | undefined)[] = items.map((it) => (useCache ? getCached(cacheKey(dataset, it.sql, it.params)) : undefined));
  const missIdx = items.map((_, i) => i).filter((i) => !outcomes[i]);
  let queries = 0;
  let cancelled = false;
  if (missIdx.length || plan.correlated.length) {
    const misses = missIdx.map((i) => items[i]);
    const got = await opts.executor(misses, {
      signal: opts.signal,
      followUp: plan.correlated.length ? (first) => {
        const merged = [...outcomes];
        missIdx.forEach((i, j) => { merged[i] = first[j]; });
        return followUp(merged as BatchOutcome[]);
      } : undefined,
    });
    missIdx.forEach((i, j) => { outcomes[i] = got[j]; });
    const evals = got.slice(misses.length);
    queries = misses.length + evals.length;
    evalSlots.forEach((e, i) => {
      const o = evals[i];
      const target = results[e.plan.stageId];
      const entry: OuterRowEval = { outer: e.outer, sql: e.sql, params: e.params, ...(e.verdict !== undefined ? { verdict: e.verdict } : {}) };
      if (ok(o)) entry.value = rel(o);
      else entry.error = o?.error.message ?? "Not evaluated (stopped before this row).";
      (target.perOuterRow ??= []).push(entry);
    });
    cancelled = got.some((o) => o && !o.ok && o.cancelled);
    if (useCache) missIdx.forEach((i) => { const o = outcomes[i]; if (o) putCached(cacheKey(dataset, items[i].sql, items[i].params), o); });
  }

  slots.forEach((slot, i) => {
    const o = outcomes[i];
    const r = results[slot.stageId];
    const fromCache = !missIdx.includes(i);
    if (slot.kind === "stage") {
      if (!o) return;
      if (!o.ok) {
        r.status = o.cancelled ? "cancelled" : "error";
        // A position is only meaningful in the learner's own text: kept for the final stage (their exact statement), dropped for
        // derived stage SQL (it would point into text the learner did not write).
        const stage = plan.stages.find((x) => x.id === slot.stageId);
        const pos = stage?.step === "final" && o.error.position ? o.error.position + (stage.range?.start ?? 0) : undefined;
        r.error = { message: o.error.message, ...(pos ? { position: pos } : {}) };
        // No rows were produced: a derived stage keeps its rule but carries no data claim. The final stage did run (the learner's
        // query, as written) and its error is the result, so it stays "executed".
        if (stage?.step !== "final") r.label = "illustrative";
        return;
      }
      r.columns = o.columns;
      r.rows = o.rows;
      r.rowCount = o.rowCount === null ? null : { value: o.rowCount, exact: true };
      if (o.countCapped) r.notes.push(`More than ${(recursive ? RECURSIVE_COUNT_CAP : COUNT_CAP).toLocaleString("en-US")} rows: counting stopped there, so the row count is not shown.`);
      r.truncated = o.truncated;
      r.status = o.truncated ? "capped" : "ok";
      r.elapsedMs = o.elapsedMs;
      if (fromCache) r.cached = true;
      const corr = plan.correlated.find((c) => c.stageId === slot.stageId);
      if (corr) relabelOuter(r, corr);
      if (plan.stages.find((s) => s.id === slot.stageId)?.step === "recursive-iteration") {
        r.iterations = o.rows.map((row) => ({ iteration: n(row[0]), rowsAdded: n(row[1]) }));
      }
      return;
    }
    if (!ok(o)) return;
    switch (slot.kind) {
      case "removed": r.removed = rel(o); break;
      case "verdicts": r.verdicts = { true: n(o.rows[0]?.[0]), false: n(o.rows[0]?.[1]), null: n(o.rows[0]?.[2]) }; break;
      case "join-stats": {
        const x = o.rows[0] ?? [];
        r.join = { leftRows: n(x[0]), rightRows: n(x[1]), matchedPairs: n(x[2]), unmatchedLeft: n(x[3]), unmatchedRight: n(x[4]) };
        break;
      }
      case "partitions": r.partitions = rel(o); break;
      case "iterations": {
        r.iterationRows = rel(o);
        // The iterations are counted over the CTE's first ITERATION_ROW_CAP + 1 rows only (R13). Past the cap the recursion had
        // not finished (it may have no stop of its own: the learner's LIMIT stops it), and the last listed iteration is partial.
        if (o.rowCount !== null && o.rowCount > ITERATION_ROW_CAP) {
          if (r.iterations?.length && !r.truncated) r.iterations = r.iterations.slice(0, -1);
          r.notes.push(`The recursion was still adding rows after ${ITERATION_ROW_CAP.toLocaleString("en-US")} rows, so counting stopped there: it may have no stop condition of its own (a LIMIT in your query stops it). The iterations listed are complete.`);
        }
        break;
      }
      default: break;
    }
  });

  return { sql, safety, analysis, stages: plan.stages, results, cancelled, queries, elapsedMs: Math.round(now() - t0) };
}

/** Replace each outer reference with `$k::<type>` (types from pg_typeof on the outer row), right to left so offsets stay valid. */
export function substitute(text: string, holes: CorrelatedPlan["template"]["holes"], types: string[]): string {
  let out = text;
  for (const h of [...holes].sort((x, y) => y.start - x.start)) {
    const type = types[h.ref] && /^[a-z0-9 _"[\](),.]+$/i.test(types[h.ref]) ? types[h.ref] : "text";
    out = `${out.slice(0, h.start)}$${h.ref + 1}::${type}${out.slice(h.end)}`;
  }
  return out;
}

/** The outer-rows stage shows the references as written and the verdict, not the helper type columns. */
function relabelOuter(r: StageCapture, c: CorrelatedPlan) {
  const k = c.refTexts.length;
  const keep = [...Array(k).keys(), ...(c.hasVerdict ? [2 * k] : [])];
  r.columns = keep.map((i) => (i < k ? { name: c.refTexts[i], type: r.columns[i]?.type ?? null } : { name: "verdict", type: "boolean" }));
  r.rows = r.rows.map((row) => keep.map((i) => row[i]));
}

/** Convenience for tests and node: an executor over one database handle. */
export async function handleExecutor(db: import("../../sqlRunner").SqlDb): Promise<Executor> {
  const { runBatch } = await import("./batch");
  return (items, o) => runBatch(db, items, o);
}

/** The browser executor: the dataset's worker, one wall-clock budget for the whole visualization. */
export function browserExecutor(dataset = "northwind", budgetMs = 8000): Executor {
  return async (items, o) => {
    const { runStageBatch } = await import("../../browserDb");
    return runStageBatch(items, { dataset, budgetMs, signal: o.signal, followUp: o.followUp });
  };
}

export { EQUIVALENCE };
