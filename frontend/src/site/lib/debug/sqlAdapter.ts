/**
 * SQL Debug Studio adapter: logical inspection checkpoints over the existing stage runner (lib/visual/exec/stageRunner.ts).
 *
 * `start` runs `runStages` once: PostgreSQL's own parser (libpg-query) analyses the text, the safety gate admits one read-only
 * query only, and every checkpoint query runs in one READ ONLY transaction that is rolled back. Navigation then moves over the
 * finished list of checkpoints; nothing is re-run. This is not a PostgreSQL breakpoint: the server has no such thing. The physical
 * plan is the separate `explain` call (EXPLAIN, and EXPLAIN ANALYZE only for statements proven read-only).
 *
 * Engines load on the first start (dynamic import), so this module adds nothing to the entry bundle beyond the lazy chunk that
 * imports it. Tests inject an executor over an in-process PGlite and an `explain` over the same handle.
 */
import type { SchemaCatalog } from "../sqlviz/types";
import type { explainQuery as ExplainQuery, PlanNodeView } from "../visual/exec/plan";
import type { Executor, StageRun } from "../visual/exec/stageRunner";
import { buildSqlModel, locatePosition, readsFrom, unitHasLine, withinBlock, type SqlDebugModel } from "./sqlStages";
import {
  PREVIEW_ROWS,
  TIMELINE_CAP,
  emptyState,
  type DebugAdapter,
  type DebugBreakpoint,
  type DebugCapabilities,
  type DebugFrame,
  type DebugPlan,
  type DebugPlanNode,
  type DebugStartRequest,
  type DebugState,
  type DebugStatus,
  type DebugVariable,
} from "./types";

export interface SqlDebugAdapterOptions {
  /** How checkpoint queries reach a database. Default: the page dataset's worker (browserExecutor). */
  executor?: Executor;
  /** Default dataset when the start request names none. */
  dataset?: string;
  /** The dataset's catalog, so the analyzer resolves aliases exactly as PostgreSQL does. */
  schema?: SchemaCatalog;
  /** EXPLAIN implementation. Default: explainQuery on the page dataset's worker. */
  explain?: typeof ExplainQuery;
}

export const SQL_CAPABILITIES: Readonly<DebugCapabilities> = {
  breakpoints: true,
  conditionalBreakpoints: false,
  hitCountBreakpoints: false,
  logpoints: false,
  stepInto: true,
  stepOver: true,
  stepOut: true,
  stepBack: true,
  livePause: false,
  variableInspection: false,
  stackInspection: false,
  intermediateResults: true,
  executionPlan: true,
  traceReplay: false,
};

const LOGICAL_NOTE = "Logical inspection checkpoints: each step is a real query rebuilt from your text and run in a READ ONLY transaction that is rolled back. PostgreSQL's actual plan may do the work in a different order; see the plan view for that.";
const RUN_NOTE = "Use Run to see PostgreSQL's own result and message for this text.";

export class SqlDebugAdapter implements DebugAdapter {
  readonly language = "sql" as const;
  readonly mode = "sql-logical" as const;
  readonly capabilities = SQL_CAPABILITIES;

  private opts: SqlDebugAdapterOptions;
  private ctl: AbortController | null = null;
  private run: StageRun | null = null;
  private model: SqlDebugModel | null = null;
  private position = 0;
  private status: DebugStatus = "idle";
  private docVersion = 0;
  private dataset = "northwind";
  private breakpoints: DebugBreakpoint[] = [];
  private stopReason: string | undefined;
  private notes: string[] = [];
  private error: DebugState["error"] = null;

  constructor(opts: SqlDebugAdapterOptions = {}) {
    this.opts = opts;
    this.dataset = opts.dataset ?? "northwind";
  }

  async start(request: DebugStartRequest, signal: AbortSignal): Promise<DebugState> {
    this.ctl?.abort();
    const ctl = new AbortController();
    this.ctl = ctl;
    const onAbort = () => ctl.abort();
    if (signal.aborted) ctl.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
    this.run = null;
    this.model = null;
    this.position = 0;
    this.error = null;
    this.notes = [];
    this.stopReason = undefined;
    this.docVersion = request.docVersion;
    this.dataset = request.dataset ?? this.opts.dataset ?? "northwind";
    if (request.breakpoints) this.breakpoints = request.breakpoints;
    try {
      const { runStages, browserExecutor } = await import("../visual/exec/stageRunner");
      if (ctl.signal.aborted) return this.cancelledState();
      const executor = this.opts.executor ?? browserExecutor(this.dataset);
      const run = await runStages(request.source, {
        executor,
        dataset: this.dataset,
        signal: ctl.signal,
        sampleRows: PREVIEW_ROWS,
        ...(this.opts.schema ? { schema: this.opts.schema } : {}),
      });
      if (ctl.signal.aborted || run.cancelled || this.ctl !== ctl) return this.cancelledState();
      this.run = run;
      return this.afterRun(run);
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }

  /** Turn a finished run into the first stopped state (or an honest failure). */
  private afterRun(run: StageRun): DebugState {
    const sql = run.sql;
    if (run.parseError) {
      this.status = "failed";
      this.error = {
        type: "SyntaxError",
        message: run.parseError.message,
        ...(run.parseError.position ? { location: locatePosition(sql, run.parseError.position) } : {}),
        explanation: "PostgreSQL's own parser could not read this text, so nothing was run.",
        raw: run.parseError.message,
      };
      this.notes = [RUN_NOTE];
      return this.state();
    }
    if (!run.safety.ok) {
      this.status = "failed";
      this.error = { type: run.safety.code === "multi-statement" ? "MultipleStatements" : run.safety.code === "empty" ? "Empty" : "Refused", message: run.safety.message, explanation: "The debugger only inspects one read-only query. Nothing was run." };
      this.notes = [RUN_NOTE];
      return this.state();
    }
    if (!run.stages.length) {
      this.status = "failed";
      const why = run.analysis?.fallbacks[0]?.message ?? "This query has no steps the debugger can inspect.";
      this.error = { type: "Unsupported", message: why, explanation: "Nothing was run." };
      this.notes = [RUN_NOTE];
      return this.state();
    }
    const model = buildSqlModel(run);
    this.model = model;
    const illustrative = model.units.filter((u) => u.label === "illustrative").length;
    this.notes = [LOGICAL_NOTE, ...(illustrative ? [`${illustrative} checkpoint${illustrative === 1 ? " was" : "s were"} not run (marked illustrative, with the reason).`] : [])];
    const finalIdx = model.units.findIndex((u) => u.kind === "final");
    const fin = finalIdx >= 0 ? run.results[model.stages[finalIdx].id] : undefined;
    if (fin?.status === "error" && fin.error) {
      // The learner's query itself failed when run: that is the result. Checkpoints stay visible for inspection.
      this.status = "failed";
      this.position = finalIdx;
      this.error = {
        type: "QueryError",
        message: fin.error.message,
        ...(fin.error.position ? { location: locatePosition(sql, fin.error.position) } : {}),
        explanation: "PostgreSQL reported this error when it ran your query as written.",
        raw: fin.error.message,
      };
      return this.state();
    }
    const bp = this.firstBreakpointFrom(0);
    this.position = bp ? bp.index : 0;
    this.stopReason = bp ? bp.id : "start";
    this.status = this.position >= model.units.length - 1 ? "completed" : "paused";
    return this.state();
  }

  /** The first unit at or after `from` whose lines contain an enabled breakpoint. */
  private firstBreakpointFrom(from: number): { index: number; id: string } | null {
    const units = this.model?.units ?? [];
    const active = this.breakpoints.filter((b) => b.enabled);
    if (!active.length) return null;
    for (let i = from; i < units.length; i++) {
      const hit = active.find((b) => unitHasLine(units[i], b.line));
      if (hit) return { index: i, id: hit.id };
    }
    return null;
  }

  private cancelledState(): DebugState {
    this.status = "cancelled";
    return { ...emptyState(this.language, this.mode, "cancelled", this.docVersion), notes: ["Cancelled: nothing more was run."] };
  }

  /** Move to a unit; reaching the last one completes the inspection. */
  private moveTo(index: number, reason: string): DebugState {
    const units = this.model?.units ?? [];
    if (!units.length || (this.status !== "paused" && this.status !== "completed")) return this.state();
    this.position = Math.max(0, Math.min(index, units.length - 1));
    this.status = this.position === units.length - 1 ? "completed" : "paused";
    this.stopReason = this.status === "completed" && reason === "step" ? "end" : reason;
    return this.state();
  }

  async stepOver(): Promise<DebugState> {
    return this.moveTo(this.position + 1, "step");
  }

  async stepBack(): Promise<DebugState> {
    return this.moveTo(this.position - 1, "step");
  }

  /** Into the first checkpoint of a CTE or subquery the current checkpoint reads; otherwise the next checkpoint. */
  async stepInto(): Promise<DebugState> {
    const m = this.model;
    if (!m || !this.run) return this.state();
    const targets = readsFrom(this.run.analysis, m.stages[this.position]);
    for (const t of targets) {
      const i = m.stages.findIndex((s) => withinBlock(this.run!.analysis, s.blockId, t));
      if (i >= 0 && i !== this.position) return this.moveTo(i, "step");
    }
    return this.moveTo(this.position + 1, "step");
  }

  /** Out of the current block: the first checkpoint after it that belongs to another block (its consumer). */
  async stepOut(): Promise<DebugState> {
    const m = this.model;
    if (!m || !this.run) return this.state();
    const block = m.stages[this.position].blockId;
    const a = this.run.analysis;
    for (let i = this.position + 1; i < m.stages.length; i++) {
      if (!withinBlock(a, m.stages[i].blockId, block)) return this.moveTo(i, "step");
    }
    return this.moveTo(m.units.length - 1, "step");
  }

  /** To the next checkpoint containing a breakpoint line, else to the end. */
  async resume(): Promise<DebugState> {
    if (!this.model) return this.state();
    const bp = this.firstBreakpointFrom(this.position + 1);
    return bp ? this.moveTo(bp.index, bp.id) : this.moveTo(this.model.units.length - 1, "end");
  }

  async goTo(index: number): Promise<DebugState> {
    return this.moveTo(index, "goto");
  }

  async selectFrame(): Promise<DebugState> {
    return this.state();
  }

  async setBreakpoints(breakpoints: DebugBreakpoint[]): Promise<void> {
    this.breakpoints = breakpoints.slice();
  }

  async getVariables(): Promise<DebugVariable[]> {
    return [];
  }

  async getFrames(): Promise<DebugFrame[]> {
    return [];
  }

  async cancel(): Promise<void> {
    this.ctl?.abort();
  }

  async dispose(): Promise<void> {
    this.ctl?.abort();
    this.ctl = null;
    this.run = null;
    this.model = null;
    this.breakpoints = [];
    this.status = "disposed";
  }

  /**
   * PostgreSQL's physical plan for the last started query. Plain EXPLAIN never runs it. ANALYZE runs it, so it is refused unless
   * the safety check proved the statement read-only (plan.ts checks again before running), and the answer says it ran.
   */
  async explain(opts: { analyze: boolean }): Promise<DebugPlan> {
    const run = this.run;
    if (!run) return { ok: false, analyze: opts.analyze, root: null, message: "Start debugging first: the plan is for the query being inspected." };
    if (opts.analyze && (!run.safety.ok || run.parseError)) {
      return { ok: false, analyze: true, root: null, message: "EXPLAIN ANALYZE runs the statement, so it is only allowed for a query verified as read-only. Nothing was run." };
    }
    const explain = this.opts.explain ?? (await import("../visual/exec/plan")).explainQuery;
    const res = await explain(run.sql, { dataset: this.dataset, analyze: opts.analyze, verdict: run.analysis?.statement?.readOnly ?? null });
    if (!res.ok) return { ok: false, analyze: opts.analyze, root: null, message: res.message };
    const { planNodeHelp } = await import("../visual/planExplain");
    const toNode = (n: PlanNodeView): DebugPlanNode => {
      const help = planNodeHelp(n.type, n.joinType);
      return {
        id: n.id,
        type: n.type,
        ...(n.relation ? { relation: n.relation } : {}),
        ...(n.joinType ? { joinType: n.joinType } : {}),
        estimatedRows: n.estimated.rows ?? 0,
        ...(n.estimated.totalCost !== null ? { totalCost: n.estimated.totalCost } : {}),
        ...(n.estimated.startupCost !== null ? { startupCost: n.estimated.startupCost } : {}),
        ...(n.actual ? { actualRows: n.actual.rowsPerLoop, loops: n.actual.loops } : {}),
        ...(n.actual?.totalMs !== undefined ? { actualMs: n.actual.totalMs } : {}),
        ...(help ? { help } : {}),
        children: n.children.map(toNode),
      };
    };
    return {
      ok: true,
      analyze: res.analyzed,
      root: toNode(res.root),
      message: res.analyzed
        ? "EXPLAIN ANALYZE executed your query once (read-only, rolled back) to measure actual rows per node."
        : "Estimates only: plain EXPLAIN does not run the query.",
      ...(res.planningMs !== undefined ? { planningMs: res.planningMs } : {}),
      ...(res.executionMs !== undefined ? { executionMs: res.executionMs } : {}),
    };
  }

  /** The current state (a fresh object every time). */
  private state(): DebugState {
    const m = this.model;
    const base = emptyState(this.language, this.mode, this.status, this.docVersion);
    if (!m) return { ...base, notes: [...this.notes], error: this.error, ...(this.stopReason ? { stopReason: this.stopReason } : {}) };
    const unit = m.units[this.position];
    return {
      ...base,
      position: this.position,
      total: m.units.length,
      location: unit?.location ?? null,
      units: m.units,
      stage: m.details[this.position] ?? null,
      timeline: m.units.slice(0, TIMELINE_CAP).map((u, index) => ({
        index,
        kind: "stage" as const,
        ...(u.location ? { line: u.location.line } : {}),
        label: `${u.title}${u.outputRows !== null && u.outputRows !== undefined ? ` · ${u.outputRows.toLocaleString("en-US")} rows` : ""}`,
      })),
      error: this.error,
      notes: [...this.notes],
      ...(this.stopReason ? { stopReason: this.stopReason } : {}),
    };
  }
}
