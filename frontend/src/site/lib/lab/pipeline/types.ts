/**
 * Phase 6 stage 3 pipeline playground: shared types of the pipeline facade (lib/lab/pipeline/index.ts).
 * Frozen Phase 6 types (StageDef, StageResult, ...) come from ../contract; nothing here redefines them.
 */
import type { Cell, ColumnType, ResultCompareSpec, ValidationReport } from "../contract";
import type { SqlDb } from "../../sqlRunner";
import type { SqlResult } from "../checks/sql";

export type PipeLang = "sql" | "python";

/** One column of the raw source (every raw cell is text; "" in a CSV is NULL). */
export interface SourceColumn {
  name: string;
  /** The type the value must have once cleaned (Validate checks it, Load enforces it). */
  type: ColumnType;
  required: boolean;
  /** Referential rule: the value must exist in this dataset table's key column. Checked only when the value is present. */
  ref?: { table: string; column: string };
}

/** A typed target column in the run schema (the Load stage creates it with these constraints). */
export interface TargetColumn {
  name: string;
  type: ColumnType;
  notNull: boolean;
  pk?: boolean;
  /** FOREIGN KEY to a reference table that Load copies (clean) from the dataset into the run schema. */
  ref?: { table: string; column: string };
}

/** Metadata of a scenario, cheap to list (no dataset loaded). */
export interface ScenarioSummary {
  /** kebab-case; item refs are `pipe:<id>#<stage>`. */
  id: string;
  title: string;
  /** Lab dataset slug the messy source is derived from. */
  dataset: string;
  /** Dataset table the source rows come from. */
  table: string;
  /** The situation, in the voice of the person handing over the file. */
  brief: string;
}

/** Everything a scenario needs to run. Pure data plus starter and reference code. */
export interface PipelineScenario extends ScenarioSummary {
  /** Raw source: staging table name (SQL) and CSV file name stem (Python: `<name>.csv`). */
  source: { name: string; columns: SourceColumn[]; key: string; positive: string[] };
  /** Typed target table in the run schema. */
  target: { table: string; columns: TargetColumn[]; key: string; total: string };
  /** Clean dataset tables Load copies into the run schema so FOREIGN KEYs and Analyse joins work. */
  refTables: string[];
  /** Validate passes only when rejected rows / source rows is at most this. */
  maxRejectRate: number;
  starter: Record<PipeLang, string>;
  /** Reference transforms; tests prove each passes end to end. Never shown before the learner asks for the solution. */
  reference: Record<PipeLang, string>;
  analyse: { prompt: string; starter: string; reference: string; compare: ResultCompareSpec };
  /** What the learner should notice about the injected faults (shown with the Validate report). */
  notes: string[];
}

export type FaultKind = "null" | "duplicate" | "type" | "bad-date" | "ref" | "decimal-comma" | "whitespace";

/** One injected fault. `row` is the 0-based index in `PipelineSource.rows`. */
export interface InjectedFault {
  row: number;
  kind: FaultKind;
  column: string;
  /** Rejected by Validate (null, duplicate, type, bad-date, ref) or repairable by the Transform (decimal-comma, whitespace). */
  rejects: boolean;
}

/** The input of Extract: a bundled messy sample or a learner upload. */
export interface PipelineSource {
  kind: "sample" | "upload";
  scenario: string;
  /** File name shown to the learner, e.g. "orders_raw.csv". */
  name: string;
  columns: string[];
  /** Raw text cells; null = empty CSV cell. */
  rows: (string | null)[][];
  bytes: number;
  /** Sample sources only: the faults the generator injected (tests assert Validate finds exactly these). */
  faults?: InjectedFault[];
  /** Sample sources only: the generator seed. */
  seed?: number;
}

export interface LoadedScenario {
  scenario: PipelineScenario;
  /** The bundled messy sample (seeded, deterministic). */
  sample: PipelineSource;
  /** Valid key values per referential rule, `<table>.<column>` -> keys as canonical text. */
  refKeys: Record<string, Set<string>>;
  /** Clean rows of each reference table, for Load. */
  refRows: Record<string, { columns: { name: string; type: ColumnType; nullable: boolean; pk?: boolean }[]; rows: Cell[][] }>;
}

export interface LearnerCode {
  transform: { lang: PipeLang; code: string };
  /** One SELECT over the loaded tables. */
  analyse: string;
}

// ------------------------------------------------------------------------------------------------
// Runtimes. The browser uses browserRuntimes() (existing PGlite worker + existing Pyodide runner); tests inject PGlite and a
// CPython-backed Python adapter. A runtime that cannot start makes the stage throw RuntimeUnavailableError (phase "runtime").
// ------------------------------------------------------------------------------------------------

export interface SqlRuntime {
  /** The database the pipeline writes its run schemas to. Rejects when the engine cannot start. */
  db(): Promise<SqlDb>;
  /** Stop a runaway query (browser: terminate the worker; the next run starts a fresh one). Called on cancel and timeout. */
  reset?(): void;
}

export interface PyRunResult {
  ok: boolean;
  stdout: string;
  error?: string;
  /** Same values as lib/pyRunner.ts PyResult.phase: "load" means Python could not start. */
  phase?: "load" | "code" | "tests" | "timeout" | "stopped";
}

export interface PyRuntime {
  /** Run code with `files` written to its working directory. */
  run(code: string, files: Record<string, string>, timeoutMs: number): Promise<PyRunResult>;
  /** Stop the current run (browser: stopPython). Called on cancel and timeout. */
  stop?(): void;
  /** Stage time limit for a Python transform; defaults to PY_TRANSFORM_TIMEOUT_MS. Cold Pyodide needs a long one. */
  limitMs?: number;
}

export interface PipelineRuntimes {
  sql: SqlRuntime;
  /** Missing: a Python transform throws RuntimeUnavailableError. */
  python?: PyRuntime;
}

// ------------------------------------------------------------------------------------------------
// Stage outputs (StageResult.output). The UI renders these; success is StageResult.status, never inferred here.
// ------------------------------------------------------------------------------------------------

export interface RowTable {
  columns: string[];
  rows: Cell[][];
}

export interface ExtractOutput extends RowTable {
  source: PipelineSource;
}

/** One row-level rule of the Validate stage (nulls, duplicates, type errors, bad dates, referential breaks, repairable values). */
export interface RuleFinding {
  id: string;
  rule: "required" | "unique" | "type" | "date" | "ref" | "positive" | "whitespace" | "decimal-comma";
  column: string;
  label: string;
  /** Rows that break the rule. */
  count: number;
  /** Whether rows breaking it are rejected (quarantined) or passed on for the Transform to repair. */
  rejects: boolean;
  /** Up to 5 offending raw rows. */
  samples: Cell[][];
}

export interface ValidateOutput {
  source: PipelineSource;
  columns: string[];
  /** Rows passed on to the Transform (raw text; repairable values still raw). */
  accepted: RowTable;
  /** Quarantined rows with their first reason. */
  rejected: { row: number; reason: string; values: Cell[] }[];
  /** Every rule with its count and samples, as a ValidationReport (a failing check = rows break the rule). */
  findings: ValidationReport;
  rules: RuleFinding[];
}

export interface TransformOutput extends RowTable {
  lang: PipeLang;
  /** Rows given to the transform (the accepted rows). */
  inputRows: number;
  /** Python only: anything the code printed. */
  stdout?: string;
  /** Carried on so Load and Analyse can reconcile against the source. */
  validated: ValidateOutput;
}

export interface ConstraintFinding {
  id: "types" | "not-null" | "pk" | "fk";
  count: number;
  samples: Cell[][];
}

export interface LoadOutput {
  schema: string;
  table: string;
  /** Rows offered (transform output) and rows actually inserted. */
  offered: number;
  loaded: number;
  constraints: ConstraintFinding[];
  /** Number of INSERT statements (batches) used for the target table. */
  batches: number;
  ms: number;
  transform: TransformOutput;
}

export interface AnalyseOutput {
  learner: SqlResult;
  /** The reference query's result on the documented clean rows (source after rejects, repaired). */
  expected: SqlResult;
  reconciliation: { loadedRows: number; expectedRows: number; loadedTotal: string; expectedTotal: string; totalColumn: string };
}

/** Where the UI should look for help text: lib/errorHelp.ts explainError (sql) or lib/pyErrors.ts friendlyPyError (python). */
export interface ErrorHelpTarget {
  engine: "sql" | "python";
  message: string;
  /** StageError.kind (mistake category, "timeout" or "cancelled"). */
  kind?: string;
}
