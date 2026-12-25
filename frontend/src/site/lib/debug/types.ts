/**
 * Debug Studio contract (docs/editor-debug/ARCHITECTURE.md). Language-independent: the SQL adapter (logical stage inspection on
 * real reconstructed queries, lib/visual/exec) and the Python adapter (a real sys.settrace recording, replayed) both implement
 * `DebugAdapter`, and the shell (components/debug) only reads `DebugState` and `DebugCapabilities`.
 *
 * Honesty rules encoded here:
 *  - `capabilities` says what an adapter really does. The shell never shows a control whose capability is false.
 *  - `mode` names the kind of debugging: "sql-logical" (logical inspection checkpoints, not PostgreSQL breakpoints) or
 *    "python-replay" (stepping through a finished, recorded run; not live pausing and not reverse execution).
 *  - Every intermediate value shown comes from an actual run. When a stage or a step was not recorded, the state says so.
 *
 * Pure module: no engine, runtime or React import.
 */

export type DebugLanguage = "sql" | "python";

/** Session lifecycle (lib/debug/session.ts owns the transitions). */
export type DebugStatus = "idle" | "initializing" | "running" | "paused" | "completed" | "cancelled" | "failed" | "disposed";

/** What kind of debugging this is, shown to the learner in plain words. */
export type DebugMode = "sql-logical" | "python-replay";

export interface DebugCapabilities {
  /** Line breakpoints (Python) or inspection checkpoints (SQL: a stage list, not native PostgreSQL breakpoints). */
  breakpoints: boolean;
  conditionalBreakpoints: boolean;
  hitCountBreakpoints: boolean;
  logpoints: boolean;
  stepInto: boolean;
  stepOver: boolean;
  stepOut: boolean;
  /** Move to the previous recorded step / stage (replay of a recording, not reverse execution). */
  stepBack: boolean;
  /** Pause a program while it runs. False for both adapters today: Pyodide cannot block without cross-origin isolation. */
  livePause: boolean;
  variableInspection: boolean;
  stackInspection: boolean;
  intermediateResults: boolean;
  executionPlan: boolean;
  traceReplay: boolean;
}

export interface DebugBreakpoint {
  id: string;
  /** Workspace file the line belongs to (Python multi-file). Omitted = the active document. */
  file?: string;
  /** 1-based line. */
  line: number;
  enabled: boolean;
  /** Python expression evaluated in the frame at that line; the breakpoint stops only when it is truthy. */
  condition?: string;
  /** Stop only from the N-th hit on (1 = every hit). */
  hitCount?: number;
  /** Logpoint: record this message (f-string body, evaluated in the frame) instead of stopping. */
  logMessage?: string;
}

export interface DebugLocation {
  file?: string;
  /** 1-based. */
  line: number;
  endLine?: number;
  /** 0-based UTF-16 offsets into the document (SQL fragments), `to` exclusive. */
  from?: number;
  to?: number;
}

export interface DebugVariable {
  name: string;
  /** Python type name or SQL column type. */
  type: string;
  /** Bounded short text (never a full serialisation). */
  value: string;
  /** Expandable children, already bounded by the recorder. */
  children?: DebugVariable[];
  /** More items existed than were captured. */
  truncated?: boolean;
  /** Compared with the previous step of the same frame. */
  change?: "new" | "changed";
  /** Where it lives: local, global, argument (Python). */
  scope?: "local" | "global" | "argument";
  /** A DataFrame / Series / ndarray snapshot (rendered by the data inspector). */
  data?: DebugDataPreview;
}

export interface DebugDataPreview {
  kind: "dataframe" | "series" | "ndarray";
  shape: number[];
  dtype?: string;
  columns?: string[];
  dtypes?: string[];
  index?: string[];
  rows?: string[][];
  /** Missing values per column, when recorded. */
  missing?: number[];
  /** The preview shows only part of the data. */
  truncated: boolean;
}

export interface DebugFrame {
  id: string;
  name: string;
  file?: string;
  line: number;
  /** Argument names with short values. */
  args?: { name: string; value: string }[];
  current: boolean;
  /** Return value when this step is a return. */
  returnValue?: string;
}

/** A SQL logical inspection checkpoint (one stage of the query's logical processing). */
export interface DebugUnit {
  id: string;
  title: string;
  kind: "cte" | "from" | "join" | "where" | "group" | "having" | "window" | "select" | "distinct" | "order" | "limit" | "subquery" | "setop" | "values" | "final" | "other";
  /** executed = this relation came from a real query; derived = computed from executed stages; illustrative = not run (reason says why). */
  label: "executed" | "derived" | "illustrative";
  location?: DebugLocation;
  /** The SQL that produced the relation (shown on request). */
  sql?: string;
  reason?: string;
  inputRows?: number | null;
  outputRows?: number | null;
  /** The block it belongs to (main, a CTE name, a subquery) for grouping. */
  block?: string;
}

/** A bounded relation preview. */
export interface DebugRelation {
  columns: { name: string; type: string | null }[];
  rows: unknown[][];
  rowCount: number | null;
  /** True when rowCount is exact. */
  exact: boolean;
  truncated: boolean;
}

/** SQL stage detail (what the variables panel shows in SQL mode). */
export interface DebugStageDetail {
  unitId: string;
  output: DebugRelation | null;
  removed?: DebugRelation | null;
  verdicts?: { true: number; false: number; null: number };
  join?: { leftRows: number; rightRows: number; matchedPairs: number; unmatchedLeft: number; unmatchedRight: number; kind?: string };
  partitions?: DebugRelation | null;
  iterations?: { iteration: number; rowsAdded: number }[];
  /** Plain-language explanation of what this stage did. */
  explanation: string;
  /** Evidence-based warnings (e.g. a join multiplied rows before an aggregate). */
  warnings: string[];
  notes: string[];
  error?: string;
}

export interface DebugTimelineEvent {
  index: number;
  kind: "line" | "call" | "return" | "exception" | "output" | "stage" | "log" | "gap";
  line?: number;
  file?: string;
  label: string;
}

export interface DebugError {
  type: string;
  message: string;
  location?: DebugLocation;
  /** Plain-language explanation (rule-based, never invented values). */
  explanation?: string;
  /** Raw traceback / PostgreSQL message. */
  raw?: string;
}

export interface DebugState {
  status: DebugStatus;
  language: DebugLanguage;
  mode: DebugMode;
  /** The document version the session was started for. */
  docVersion: number;
  /** The editor has changed since the session started: what is shown belongs to an earlier version. */
  stale: boolean;
  /** Current index in the timeline (Python steps) or the unit list (SQL stages). */
  position: number;
  total: number;
  location: DebugLocation | null;
  frames: DebugFrame[];
  /** Variables of the selected frame (Python). */
  variables: DebugVariable[];
  units: DebugUnit[];
  /** SQL: the selected stage's detail. */
  stage?: DebugStageDetail | null;
  /** Bounded event list (at most `TIMELINE_CAP`). */
  timeline: DebugTimelineEvent[];
  output: string;
  error?: DebugError | null;
  /** Why the run stopped where it did (breakpoint id, "end", "exception", "start", "gap"). */
  stopReason?: string;
  /** Honest notes about limits (sampled steps, illustrative stages, truncation). */
  notes: string[];
  /** Log lines produced by logpoints. */
  logs?: string[];
}

export interface DebugStartRequest {
  source: string;
  docVersion: number;
  /** Python multi-file workspace: the other files (name to text) and the active file name. */
  files?: Record<string, string>;
  activeFile?: string;
  stdin?: string;
  /** SQL: the dataset of the page database. */
  dataset?: string;
  breakpoints?: DebugBreakpoint[];
}

export interface DebugAdapter {
  readonly language: DebugLanguage;
  readonly mode: DebugMode;
  readonly capabilities: DebugCapabilities;
  /** Run / record / inspect. Resolves with the first stopped state. Must honour `signal`. */
  start(request: DebugStartRequest, signal: AbortSignal): Promise<DebugState>;
  /**
   * The longest a `start` may legitimately take right now, in ms (e.g. Python's first run downloads the interpreter inside the
   * recording and has its own 90 s limit). The session waits for the larger of this and its own timeout, so a cold runtime load
   * is never reported as an endless loop. Omitted: the session timeout alone.
   */
  startTimeoutMs?(): number;
  /** Continue to the next breakpoint (or the end). */
  resume(): Promise<DebugState>;
  stepInto(): Promise<DebugState>;
  stepOver(): Promise<DebugState>;
  stepOut(): Promise<DebugState>;
  stepBack(): Promise<DebugState>;
  /** Jump to a timeline index / unit index. */
  goTo(index: number): Promise<DebugState>;
  /** Select a frame of the current step (variables follow). */
  selectFrame(frameId: string): Promise<DebugState>;
  setBreakpoints(breakpoints: DebugBreakpoint[]): Promise<void>;
  getVariables(frameId?: string): Promise<DebugVariable[]>;
  getFrames(): Promise<DebugFrame[]>;
  cancel(): Promise<void>;
  dispose(): Promise<void>;
  /**
   * SQL only (`capabilities.executionPlan`): PostgreSQL's physical plan for the last started query. `analyze` runs the query
   * (only accepted for statements the safety check proves read-only); the result says so.
   */
  explain?(opts: { analyze: boolean }, signal?: AbortSignal): Promise<DebugPlan>;
}

/** A physical plan node (EXPLAIN FORMAT JSON), normalised. */
export interface DebugPlanNode {
  id: string;
  type: string;
  relation?: string;
  joinType?: string;
  estimatedRows: number;
  totalCost?: number;
  startupCost?: number;
  actualRows?: number;
  loops?: number;
  actualMs?: number;
  /** Plain-language note on what this node does (lib/visual/planExplain.ts). Never "bad" or "good" by node type alone. */
  help?: string;
  children: DebugPlanNode[];
}

export interface DebugPlan {
  ok: boolean;
  analyze: boolean;
  root: DebugPlanNode | null;
  /** Refusal or error text when `ok` is false; when `ok` is true, a note such as "EXPLAIN ANALYZE executed the query". */
  message?: string;
  planningMs?: number;
  executionMs?: number;
}

/** Default bounds (docs/editor-debug/ARCHITECTURE.md §Bounds). */
export const TIMELINE_CAP = 5000;
export const PREVIEW_ROWS = 100;
export const SESSION_TIMEOUT_MS = 30_000;

export const NO_CAPABILITIES: Readonly<DebugCapabilities> = {
  breakpoints: false, conditionalBreakpoints: false, hitCountBreakpoints: false, logpoints: false,
  stepInto: false, stepOver: false, stepOut: false, stepBack: false, livePause: false,
  variableInspection: false, stackInspection: false, intermediateResults: false, executionPlan: false, traceReplay: false,
};

export function emptyState(language: DebugLanguage, mode: DebugMode, status: DebugStatus = "idle", docVersion = 0): DebugState {
  return { status, language, mode, docVersion, stale: false, position: 0, total: 0, location: null, frames: [], variables: [], units: [], timeline: [], output: "", notes: [] };
}
