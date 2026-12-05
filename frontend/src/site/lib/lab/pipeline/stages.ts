/**
 * The five pipeline stages as StageDefs for the one stage runner (lib/lab/runner.ts runPipeline).
 *
 * Execution paths (no second runner, no second worker):
 *   learner SQL ... sqlRunner.runRaw with policy "read-only" (parser policy, then a rolled-back READ ONLY transaction) and a
 *                   trusted setup that sets search_path to the run schema (Transform also stages the accepted rows there,
 *                   inside the same rolled-back transaction)
 *   learner Python  PyRuntime.run (browser: lib/pyRunner.ts runPython in the existing Pyodide worker) with the accepted rows
 *                   as `<source>.csv`; a harness appended after the code prints `result` as one marked JSON line
 *   Load .......... trusted SQL only, inside ctx.schema: DROP SCHEMA IF EXISTS <schema> CASCADE, CREATE SCHEMA, reference
 *                   tables and the typed target table (PK, NOT NULL, FK), batched multi-row INSERTs, one transaction. The
 *                   same transaction drops the schema the previous committed Load created on this engine (lastSchema), so
 *                   an engine keeps at most the latest run's schema; no other schema is ever dropped
 */
import type { Cell, StageContext, StageDef } from "../contract";
import { RuntimeUnavailableError } from "../contract";
import { ddlOf } from "../datasets/loader";
import { toCell, type SqlResult } from "../checks/sql";
import { PolicyRefusal, runRaw, type SqlDb } from "../../sqlRunner";
import { isSingleQuery } from "../../../workspace/adapters/sql/safety";
import { identName, lex } from "../../../workspace/adapters/sql/lexer";
import type {
  AnalyseOutput,
  ConstraintFinding,
  ExtractOutput,
  LearnerCode,
  LoadOutput,
  LoadedScenario,
  PipelineRuntimes,
  PipelineSource,
  TransformOutput,
  ValidateOutput,
} from "./types";
import { analyseGate, extractGate, loadGate, transformGate, validateGate } from "./gates";
import { repairRow, validateSource } from "./validate";
import { cents, moneyText, sqlLiteral, typedCell } from "./values";
import { rowsToCsv } from "./csv";
import { StageCodeError, pyKind, sqlKind } from "./errors";

/** Learner SQL stages (Transform SQL, Analyse): the existing 8 s query limit (browserDb.QUERY_TIMEOUT_MS) plus staging time. */
export const SQL_STAGE_TIMEOUT_MS = 10_000;
/** Python transform when the runtime gives no limit (a warm interpreter: pyRunner.PY_TIMEOUT_MS plus margin). */
export const PY_TRANSFORM_TIMEOUT_MS = 12_000;
/** Load: may include the first start of the PGlite worker (1.5 to 2.5 s) plus the batched inserts. */
export const LOAD_TIMEOUT_MS = 15_000;
/** Rows per INSERT statement. */
export const LOAD_BATCH_ROWS = 500;

const SCHEMA = /^run_[a-z0-9]{1,24}$/;
const IDENT = /^[a-z_][a-z0-9_]*$/;
/** Python harness output line marker. Starts with the worker's TRACE_MARK, the only stdout line the worker never truncates. */
export const PIPE_MARK = "\u001eDFTRACE\u001eDFPIPE";

/**
 * The run schema the last committed Load created, per engine instance (a reset worker is a new instance with no schemas).
 * The next Load drops it, so run schemas do not pile up in the worker's memory.
 */
const lastSchema = new WeakMap<SqlDb, string>();

function schemaOf(ctx: StageContext): string {
  if (!SCHEMA.test(ctx.schema)) throw new Error(`Refusing to use schema "${ctx.schema}": only run_<id> schemas are allowed.`);
  return ctx.schema;
}
const ident = (s: string) => {
  if (!IDENT.test(s)) throw new Error(`"${s}" is not a valid identifier.`);
  return s;
};

async function dbOf(rt: PipelineRuntimes): Promise<SqlDb> {
  try {
    return await rt.sql.db();
  } catch (e) {
    throw new RuntimeUnavailableError(`The SQL engine could not start: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Settle with `work`, or reject as cancelled when the run's signal aborts (cancel or runner timeout); `onAbort` stops the engine. */
function watch<T>(signal: AbortSignal, work: () => Promise<T>, onAbort: () => void, engine: "sql" | "python"): Promise<T> {
  if (signal.aborted) return Promise.reject(new StageCodeError("The run was cancelled.", "cancelled", engine));
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      onAbort();
      reject(new StageCodeError("The run was cancelled.", "cancelled", engine));
    };
    signal.addEventListener("abort", abort, { once: true });
    work().then(
      (v) => (signal.removeEventListener("abort", abort), resolve(v)),
      (e) => (signal.removeEventListener("abort", abort), reject(e)),
    );
  });
}

/** INSERT statements of at most LOAD_BATCH_ROWS rows each. */
function inserts(table: string, tuples: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tuples.length; i += LOAD_BATCH_ROWS) out.push(`INSERT INTO ${table} VALUES\n${tuples.slice(i, i + LOAD_BATCH_ROWS).join(",\n")}`);
  return out;
}

const asResult = (r: { columns: string[]; rows: unknown[][] }): SqlResult => ({ columns: r.columns, rows: r.rows.map((row) => row.map(toCell)) });

/**
 * Schema qualifiers the learner may not write. The parser policy treats `public.x` as `x` and reads from other schemas are
 * not writes, so `SELECT * FROM run_other.t` would pass it; the run schema is reached through search_path only. Uses the
 * policy's own tokenizer, so quoted identifiers ("run_x".t), strings and comments are read like PostgreSQL reads them.
 */
const SCHEMA_QUALIFIER = /^(run_.*|pg_.*|information_schema|public)$/i;
export function schemaQualifiers(sql: string): string[] {
  const { tokens } = lex(sql);
  const out: string[] = [];
  tokens.forEach((t, i) => {
    const name = identName(t);
    if (name && tokens[i + 1]?.text === "." && SCHEMA_QUALIFIER.test(name)) out.push(name);
  });
  return [...new Set(out)];
}

/** One read-only learner statement, policy-checked, in a rolled-back transaction after the trusted setup. */
async function learnerSql(db: SqlDb, sql: string, setup: string): Promise<SqlResult> {
  if (!sql.trim()) throw new StageCodeError("Write a query first.", "other", "sql");
  if (!isSingleQuery(sql)) throw new StageCodeError("Write exactly one SELECT statement (WITH ... SELECT is fine). Other statements are not allowed in this stage.", "other", "sql");
  const schemas = schemaQualifiers(sql);
  if (schemas.length) throw new StageCodeError(`This statement is not allowed here: it names the schema ${schemas.join(", ")}. Use the table names alone; they refer to this run's tables.`, "other", "sql");
  try {
    return asResult(await runRaw(db, sql, { policy: "read-only", setup }));
  } catch (e) {
    if (e instanceof PolicyRefusal) throw new StageCodeError(`This statement is not allowed here: ${e.message}`, "other", "sql");
    const msg = e instanceof Error ? e.message : String(e);
    throw new StageCodeError(msg, sqlKind(msg), "sql");
  }
}

function pythonHarness(): string {
  return String.raw`

# DataForge pipeline harness (runs after your code)
def __df_emit():
    import json as _json, math as _math, sys as _sys
    _pd = _sys.modules.get("pandas")
    try:
        frame = result
    except NameError:
        raise NameError("name 'result' is not defined: assign the cleaned DataFrame to a variable called result") from None
    if not hasattr(frame, "columns") or not hasattr(frame, "itertuples"):
        raise TypeError("result must be a pandas DataFrame")
    def cell(v):
        if v is None:
            return None
        if _pd is not None and (v is _pd.NA or v is _pd.NaT):
            return None
        if hasattr(v, "item") and not isinstance(v, (str, bytes)):
            try:
                v = v.item()
            except Exception:
                pass
        if isinstance(v, bool):
            return "true" if v else "false"
        if isinstance(v, float):
            return None if _math.isnan(v) else v
        if isinstance(v, (int, str)):
            return v
        if hasattr(v, "strftime"):
            try:
                s = v.strftime("%Y-%m-%d %H:%M:%S")
            except ValueError:
                return None
            return s[:10] if s.endswith(" 00:00:00") else s
        return str(v)
    rows = [[cell(v) for v in r] for r in frame.itertuples(index=False, name=None)]
    print("\x1eDFTRACE\x1eDFPIPE" + _json.dumps({"columns": [str(c) for c in frame.columns], "rows": rows}))
__df_emit()
`;
}

/** Split the harness line from what the learner printed. */
export function parsePythonOutput(stdout: string): { table: { columns: string[]; rows: Cell[][] } | null; printed: string } {
  const lines = stdout.split("\n");
  const at = lines.map((l) => l.startsWith(PIPE_MARK)).lastIndexOf(true);
  if (at < 0) return { table: null, printed: stdout };
  const data = JSON.parse(lines[at].slice(PIPE_MARK.length)) as { columns: string[]; rows: Cell[][] };
  return { table: data, printed: lines.filter((l, i) => i !== at && !l.startsWith(PIPE_MARK)).join("\n").trim() };
}

export function buildStages(loaded: LoadedScenario, learner: LearnerCode, runtimes: PipelineRuntimes): StageDef[] {
  const sc = loaded.scenario;
  const src = ident(sc.source.name);
  const target = ident(sc.target.table);
  const pyLimit = runtimes.python?.limitMs ?? PY_TRANSFORM_TIMEOUT_MS;

  const extract: StageDef<PipelineSource, ExtractOutput> = {
    id: "extract",
    validator: extractGate(sc),
    rowsOf: (o) => o.rows.length,
    async run(source) {
      if (!source || !Array.isArray(source.columns) || !Array.isArray(source.rows)) throw new Error("No source to read. Pick a sample or upload a CSV.");
      return { columns: [...source.columns], rows: source.rows.map((r) => [...r]), source };
    },
  };

  const validate: StageDef<ExtractOutput, ValidateOutput> = {
    id: "validate",
    validator: validateGate(loaded),
    rowsOf: (o) => o.accepted.rows.length,
    async run(input) {
      return validateSource(loaded, input.source);
    },
  };

  const transform: StageDef<ValidateOutput, TransformOutput> = {
    id: "transform",
    validator: transformGate(loaded),
    rowsOf: (o) => o.rows.length,
    timeoutMs: learner.transform.lang === "python" ? pyLimit : SQL_STAGE_TIMEOUT_MS,
    async run(validated, ctx) {
      const inputRows = validated.accepted.rows.length;
      if (learner.transform.lang === "python") {
        const py = runtimes.python;
        if (!py) throw new RuntimeUnavailableError("Python is not available in this browser session.");
        const files = { [`${src}.csv`]: rowsToCsv(validated.columns, validated.accepted.rows) };
        const res = await watch(ctx.signal, () => py.run(learner.transform.code + pythonHarness(), files, Math.max(1000, pyLimit - 1000)), () => py.stop?.(), "python");
        if (!res.ok) {
          const msg = res.error ?? "Python stopped with an error.";
          if (res.phase === "load") throw new RuntimeUnavailableError(msg);
          if (res.phase === "timeout") throw new StageCodeError(msg, "timeout", "python");
          if (res.phase === "stopped") throw new StageCodeError(msg, "cancelled", "python");
          throw new StageCodeError(msg, pyKind(msg), "python");
        }
        const { table, printed } = parsePythonOutput(res.stdout);
        if (!table) throw new StageCodeError("The code finished but produced no result table. Assign the cleaned DataFrame to result.", "wrong-output", "python");
        return { lang: "python", columns: table.columns, rows: table.rows, inputRows, ...(printed ? { stdout: printed } : {}), validated };
      }
      const s = schemaOf(ctx);
      const db = await dbOf(runtimes);
      const setup = [
        `CREATE SCHEMA IF NOT EXISTS ${s}`,
        `SET LOCAL search_path TO ${s}`,
        `CREATE TABLE ${s}.${src} (${validated.columns.map((c) => `${ident(c)} text`).join(", ")})`,
        ...inserts(`${s}.${src}`, validated.accepted.rows.map((r) => `(${r.map((v) => sqlLiteral(v === null ? null : String(v), "text")).join(", ")})`)),
      ].join(";\n");
      const out = await watch(ctx.signal, () => learnerSql(db, learner.transform.code, setup), () => runtimes.sql.reset?.(), "sql");
      return { lang: "sql", columns: out.columns, rows: out.rows as Cell[][], inputRows, validated };
    },
  };

  const load: StageDef<TransformOutput, LoadOutput> = {
    id: "load",
    validator: loadGate(sc),
    rowsOf: (o) => o.loaded,
    timeoutMs: LOAD_TIMEOUT_MS,
    async run(tr, ctx) {
      const s = schemaOf(ctx);
      const cols = sc.target.columns;
      const found: Record<ConstraintFinding["id"], ConstraintFinding> = {
        types: { id: "types", count: 0, samples: [] },
        "not-null": { id: "not-null", count: 0, samples: [] },
        pk: { id: "pk", count: 0, samples: [] },
        fk: { id: "fk", count: 0, samples: [] },
      };
      const hit = (id: ConstraintFinding["id"], row: Cell[]) => {
        found[id].count++;
        if (found[id].samples.length < 5) found[id].samples.push(row);
      };
      const keys = new Set<string>();
      const tuples: string[] = [];
      for (const row of tr.rows) {
        const typed = cols.map((c, i) => typedCell(row[i], c.type));
        const bad = new Set<ConstraintFinding["id"]>();
        cols.forEach((c, i) => {
          const v = typed[i];
          if (v === undefined) bad.add("types");
          else if (v === null && (c.notNull || c.pk)) bad.add(c.pk ? "pk" : "not-null");
          else if (v !== null && c.ref && !loaded.refKeys[`${c.ref.table}.${c.ref.column}`]?.has(v)) bad.add("fk");
          if (c.pk && typeof v === "string") {
            if (keys.has(v)) bad.add("pk");
            keys.add(v);
          }
        });
        if (bad.size) {
          for (const id of bad) hit(id, row);
          continue;
        }
        tuples.push(`(${typed.map((v, i) => sqlLiteral(v as string | null, cols[i].type)).join(", ")})`);
      }

      const db = await dbOf(runtimes);
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const refDdl = sc.refTables.map((name) => {
        const t = loaded.refRows[name];
        return {
          ddl: ddlOf([{ name: ident(name), description: "", rows: [], columns: t.columns.map((c) => ({ name: c.name, type: c.type, nullable: c.nullable, description: "", ...(c.pk ? { pk: true } : {}) })) }]),
          inserts: inserts(`${s}.${name}`, t.rows.map((r) => `(${r.map((v, j) => sqlLiteral(v === null ? null : String(v), t.columns[j].type)).join(", ")})`)),
        };
      });
      const targetDdl = ddlOf([{ name: target, description: "", rows: [], columns: cols.map((c) => ({ name: c.name, type: c.type, nullable: !c.notNull, description: "", ...(c.pk ? { pk: true } : {}), ...(c.ref ? { ref: c.ref } : {}) })) }]);
      const targetInserts = inserts(`${s}.${target}`, tuples);
      const prev = lastSchema.get(db);
      const statements = [
        ...(prev && prev !== s && SCHEMA.test(prev) ? [`DROP SCHEMA IF EXISTS ${prev} CASCADE`] : []),
        `DROP SCHEMA IF EXISTS ${s} CASCADE`,
        `CREATE SCHEMA ${s}`,
        `SET LOCAL search_path TO ${s}`,
        ...refDdl.flatMap((r) => [r.ddl, ...r.inserts]),
        targetDdl,
        ...targetInserts,
      ];
      await watch(
        ctx.signal,
        async () => {
          await db.exec("BEGIN");
          try {
            for (const st of statements) await db.exec(st);
            await db.exec("COMMIT");
            lastSchema.set(db, s);
          } catch (e) {
            await db.exec("ROLLBACK").catch(() => undefined);
            const msg = e instanceof Error ? e.message : String(e);
            throw new StageCodeError(`Loading failed: ${msg}`, sqlKind(msg), "sql");
          }
        },
        () => runtimes.sql.reset?.(),
        "sql",
      );
      const ms = Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 10) / 10;
      return { schema: s, table: target, offered: tr.rows.length, loaded: tuples.length, constraints: Object.values(found), batches: targetInserts.length, ms, transform: tr };
    },
  };

  const analyse: StageDef<LoadOutput, AnalyseOutput> = {
    id: "analyse",
    validator: analyseGate(sc),
    rowsOf: (o) => o.learner.rows.length,
    timeoutMs: SQL_STAGE_TIMEOUT_MS,
    async run(ld, ctx) {
      const s = schemaOf(ctx);
      if (ld.schema !== s) throw new Error(`Loaded schema ${ld.schema} is not this run's schema ${s}.`);
      const db = await dbOf(runtimes);
      const cols = sc.target.columns;
      const truth = ld.transform.validated.accepted.rows.map((r) => repairRow(loaded, r as (string | null)[]));
      const totalIx = cols.findIndex((c) => c.name === sc.target.total);
      const total = ident(sc.target.total);
      return watch(
        ctx.signal,
        async () => {
          const learnerResult = await learnerSql(db, learner.analyse, `SET LOCAL search_path TO ${s}`);
          const setup = [
            `SET LOCAL search_path TO ${s}`,
            `DELETE FROM ${s}.${target}`,
            ...inserts(`${s}.${target}`, truth.map((r) => `(${r.map((v, i) => sqlLiteral(v, cols[i].type)).join(", ")})`)),
          ].join(";\n");
          const expected = asResult(await runRaw(db, sc.analyse.reference, { setup }));
          const [rec] = await db.exec(`SELECT count(*)::int, coalesce(sum(${total}), 0)::numeric(14,2)::text FROM ${s}.${target}`, { rowMode: "array" });
          const [loadedRows, loadedTotal] = rec.rows[0] as [number, string];
          const expectedTotal = moneyText(truth.reduce((a, r) => a + (r[totalIx] === null ? 0n : cents(r[totalIx]!)), 0n));
          return {
            learner: learnerResult,
            expected,
            reconciliation: { loadedRows: Number(loadedRows), expectedRows: truth.length, loadedTotal: String(loadedTotal), expectedTotal, totalColumn: sc.target.total },
          };
        },
        () => runtimes.sql.reset?.(),
        "sql",
      );
    },
  };

  return [extract, validate, transform, load, analyse];
}
