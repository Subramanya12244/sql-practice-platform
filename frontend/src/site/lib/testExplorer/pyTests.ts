/**
 * Python per-test runs for the Tests panel.
 *
 * What exists today (lib/tasks.ts): the graded check runs the learner's code, then the task's `tests` (a block of top-level
 * asserts) and, once they pass, `hidden`. With `count: true` the counting harness reports passed/total and the failures, but not
 * which visible tests passed or how long each took, and the run stops counting nothing else. This module adds a separate,
 * ungraded run: the test source is split into top-level tests here (pure, testable), and one Python program runs each test in
 * try/except in the same worker run, printing one JSON line per test behind a marker (like the tracer), so one failure never hides
 * the rest. It calls `runPython` directly: attempts, progress and history are recorded by the host's own check handler
 * (PythonWorkspace `onCheckResult`), which this path never touches.
 *
 * Hidden tests: their source is run but never shown; the harness prints only status and time for them.
 */
import type { TestCounts } from "../tasks";
import type { PythonTestSpec, TestCase, TestRun } from "./types";

export type PySegmentKind = "setup" | "assert" | "def" | "block";

export interface PySegment {
  kind: PySegmentKind;
  src: string;
  /** 1-based line of the segment's first line in the test source. */
  line: number;
  name: string;
  /** `def test_*` segments: the function to call. */
  fn?: string;
}

export interface PyTestSplit {
  segments: PySegment[];
  /** Number of test segments. */
  tests: number;
  /** False when no top-level assert / `def test_*` was found: the whole source is then one test. */
  separable: boolean;
}

const NAME_MAX = 160;
const MSG_MAX = 300;
const OUTPUT_MAX = 4_000;
export const MAX_CASES = 200;

/**
 * Split test source into top-level statements and classify them: `assert ...` and `def test_*()` are tests; a top-level
 * for/while/with/try/if block that contains an assert is one test; everything else is setup that runs in order. Strings,
 * brackets, backslash continuations, comments, decorators and else/elif/except/finally clauses are respected. When nothing is
 * separable the whole source becomes one test named "All tests".
 */
export function splitPythonTests(src: string): PyTestSplit {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const starts: number[] = [];
  let quote: string | null = null;
  let depth = 0;
  let continued = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!quote && depth === 0 && !continued && trimmed && !trimmed.startsWith("#") && /^\S/.test(line) && !/^(else|elif|except|finally)\b/.test(trimmed)) starts.push(i);
    continued = false;
    for (let j = 0; j < line.length; j++) {
      const c = line[j];
      if (quote) {
        if (c === "\\") { j++; continue; }
        if (quote.length === 3 ? line.startsWith(quote, j) : c === quote) { j += quote.length - 1; quote = null; }
        continue;
      }
      if (c === "#") break;
      if (c === "'" || c === '"') { quote = line.startsWith(c.repeat(3), j) ? c.repeat(3) : c; j += quote.length - 1; continue; }
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
      else if (c === "\\" && j === line.length - 1) continued = true;
    }
    // A one-quote string cannot span lines without a trailing backslash; recover instead of swallowing the rest.
    if (quote && quote.length === 1 && !line.endsWith("\\")) quote = null;
  }

  const raw: { line: number; src: string }[] = [];
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k];
    let to = (k + 1 < starts.length ? starts[k + 1] : lines.length) - 1;
    while (to > from && (!lines[to].trim() || lines[to].trim().startsWith("#"))) to--;
    raw.push({ line: from + 1, src: lines.slice(from, to + 1).join("\n") });
  }
  // A decorator (or a stack of them) belongs to the statement after it.
  const merged: { line: number; src: string }[] = [];
  let decorator: number | null = null;
  for (const r of raw) {
    if (r.src.startsWith("@")) { decorator ??= r.line; continue; }
    if (decorator === null) { merged.push(r); continue; }
    merged.push({ line: decorator, src: lines.slice(decorator - 1, r.line - 1 + r.src.split("\n").length).join("\n") });
    decorator = null;
  }
  if (decorator !== null) merged.push({ line: decorator, src: lines.slice(decorator - 1).join("\n").trimEnd() });

  const segments: PySegment[] = merged.map(({ line, src: s }) => classify(s, line));
  const tests = segments.filter((s) => s.kind !== "setup").length;
  if (tests > 0) return { segments, tests, separable: true };
  if (!starts.length) return { segments: [], tests: 0, separable: false };
  return { segments: [{ kind: "block", src, line: 1, name: "All tests" }], tests: 1, separable: false };
}

function classify(s: string, line: number): PySegment {
  const head = s.split("\n").find((l) => !l.startsWith("@"))?.trim() ?? "";
  if (/^assert\b/.test(s)) return { kind: "assert", src: s, line, name: clip(s.replace(/\s+/g, " ").trim(), NAME_MAX) };
  const def = /^def\s+(test\w*)\s*\(/.exec(head);
  if (def) return { kind: "def", src: s, line, name: def[1], fn: def[1] };
  if (/^(for|while|with|try|if|async\s+for|async\s+with)\b/.test(head) && /\bassert\b/.test(s)) return { kind: "block", src: s, line, name: clip(`${head.replace(/:\s*$/, "")} (block)`, NAME_MAX) };
  return { kind: "setup", src: s, line, name: clip(head, NAME_MAX) };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/* ───────────── plan ───────────── */

export interface PlannedCase { id: string; name: string; group: "visible" | "hidden"; line?: number; seg: PySegment }

export interface PyPlan {
  key: string;
  cases: PlannedCase[];
  /** Every segment in run order (visible source, then hidden): setup steps have a null id. Tests past MAX_CASES are left out. */
  steps: { id: string | null; group: "visible" | "hidden"; seg: PySegment }[];
  separable: boolean;
}

/** djb2 over the test sources: ids are only comparable between runs of the same source. */
function fingerprint(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Split visible and hidden sources into one ordered plan with stable ids (`visible:N`, `hidden:N`). */
export function planPythonTests(spec: Pick<PythonTestSpec, "tests" | "hidden">): PyPlan {
  const steps: PyPlan["steps"] = [];
  const cases: PlannedCase[] = [];
  let separable = true;
  for (const group of ["visible", "hidden"] as const) {
    const src = group === "visible" ? spec.tests : spec.hidden ?? "";
    if (!src.trim()) continue;
    const split = splitPythonTests(src);
    if (group === "visible") separable = split.separable;
    let n = 0;
    for (const seg of split.segments) {
      if (seg.kind === "setup") { steps.push({ id: null, group, seg }); continue; }
      n++;
      if (cases.length >= MAX_CASES) continue;
      const id = `${group}:${n}`;
      cases.push(group === "hidden" ? { id, name: `Hidden test ${n}`, group, seg } : { id, name: seg.name, group, line: seg.line, seg });
      steps.push({ id, group, seg });
    }
  }
  return { key: fingerprint(`${spec.tests}\u0000${spec.hidden ?? ""}`), cases, steps, separable };
}

/* ───────────── harness ───────────── */

export const CASE_MARK = "__DF_CASE__";
export const DONE_MARK = "__DF_CASES_DONE__";

/**
 * One Python program that runs every planned step in order in the learner's namespace. Setup steps always run; a test step runs
 * when `only` is absent or names it. Each test prints `CASE_MARK + json` on its own line: visible tests carry the message, the
 * line that failed and, for `assert A == B`, repr of both sides; hidden tests carry status and time only. Nothing is re-raised,
 * so the run always reaches `DONE_MARK` unless it times out or is stopped.
 */
export function buildCaseHarness(plan: PyPlan, only?: Iterable<string>): string {
  const pick = only ? new Set(only) : null;
  const steps = plan.steps
    .filter((s) => s.id === null || !pick || pick.has(s.id))
    .map((s) => [s.id, s.seg.kind, s.seg.src, s.seg.line, s.seg.fn ?? null, s.group]);
  return `import ast as _df_ast, json as _df_json, time as _df_time
_df_nil = object()
def _df_show(_v):
    try:
        _s = " ".join(repr(_v).split())
    except Exception:
        return None
    return _s if len(_s) <= 120 else _s[:117] + "..."
def _df_tb_line(_e):
    _l = None
    _tb = _e.__traceback__
    while _tb is not None:
        if _tb.tb_frame.f_code.co_filename == "<tests>":
            _l = _tb.tb_lineno
        _tb = _tb.tb_next
    return _l
def _df_emit(_o):
    print("\\n${CASE_MARK}" + _df_json.dumps(_o))
for _df_id, _df_kind, _df_src, _df_line, _df_fn, _df_grp in _df_json.loads(${JSON.stringify(JSON.stringify(steps))}):
    _df_hidden = _df_grp == "hidden"
    _df_got = _df_nil
    _df_exp = _df_nil
    _df_t0 = _df_time.perf_counter()
    try:
        _df_tree = _df_ast.parse("\\n" * (_df_line - 1) + _df_src, "<tests>")
        if _df_kind == "assert" and len(_df_tree.body) == 1 and isinstance(_df_tree.body[0], _df_ast.Assert):
            _df_a = _df_tree.body[0]
            _df_c = _df_a.test
            if isinstance(_df_c, _df_ast.Compare) and len(_df_c.ops) == 1 and isinstance(_df_c.ops[0], _df_ast.Eq):
                # \`assert A == B\` becomes \`assert (_df_got := A) == (_df_exp := B)\`: same order, each side evaluated once.
                _df_n = _df_ast.Assert(test=_df_ast.Compare(left=_df_ast.NamedExpr(target=_df_ast.Name(id="_df_got", ctx=_df_ast.Store()), value=_df_c.left), ops=_df_c.ops, comparators=[_df_ast.NamedExpr(target=_df_ast.Name(id="_df_exp", ctx=_df_ast.Store()), value=_df_c.comparators[0])]), msg=_df_a.msg)
                _df_ast.copy_location(_df_n, _df_a)
                _df_ast.fix_missing_locations(_df_n)
                _df_tree.body[0] = _df_n
        exec(compile(_df_tree, "<tests>", "exec"), globals())
        if _df_kind == "def":
            globals()[_df_fn]()
        if _df_id is not None:
            _df_emit({"id": _df_id, "s": "passed", "ms": round((_df_time.perf_counter() - _df_t0) * 1000, 2)})
    except (Exception, SystemExit) as _df_e:
        _df_ms = round((_df_time.perf_counter() - _df_t0) * 1000, 2)
        if _df_hidden:
            _df_emit({"id": _df_id, "s": "failed" if isinstance(_df_e, AssertionError) else "error", "ms": _df_ms} if _df_id is not None else {"setup": True, "hidden": True})
            continue
        _df_o = {"m": (type(_df_e).__name__ + (": " + str(_df_e) if str(_df_e) else ""))[:${MSG_MAX}], "l": _df_tb_line(_df_e)}
        if _df_id is None:
            _df_o.update({"setup": True, "line": _df_line})
        else:
            _df_o.update({"id": _df_id, "s": "failed" if isinstance(_df_e, AssertionError) else "error", "ms": _df_ms})
            if isinstance(_df_e, AssertionError) and _df_got is not _df_nil:
                _df_o["a"] = _df_show(_df_got)
                if _df_exp is not _df_nil:
                    _df_o["e"] = _df_show(_df_exp)
        _df_emit(_df_o)
print("\\n${DONE_MARK}")
`;
}

/* ───────────── output ───────────── */

interface CaseLine { id?: string; s?: "passed" | "failed" | "error"; ms?: number; m?: string; l?: number | null; a?: string | null; e?: string | null; setup?: boolean; hidden?: boolean; line?: number }

/** Split stdout into the per-test lines (behind the marker, anywhere on a line) and what the program itself printed. */
export function parseCaseOutput(stdout: string): { lines: CaseLine[]; done: boolean; output: string } {
  const lines: CaseLine[] = [];
  const out: string[] = [];
  let done = false;
  for (const l of stdout.split("\n")) {
    const i = l.indexOf(CASE_MARK);
    if (i >= 0) {
      if (i > 0) out.push(l.slice(0, i));
      try { lines.push(JSON.parse(l.slice(i + CASE_MARK.length)) as CaseLine); } catch { /* a cut line: the test shows as not run */ }
      continue;
    }
    const d = l.indexOf(DONE_MARK);
    if (d >= 0) { done = true; if (d > 0) out.push(l.slice(0, d)); continue; }
    out.push(l);
  }
  // The harness prints a newline before each marker; collapse the blank lines that leaves.
  let output = out.join("\n").replace(/\n{2,}/g, "\n").trim();
  if (output.length > OUTPUT_MAX) output = `${output.slice(0, OUTPUT_MAX)}\n… output cut`;
  return { lines, done, output };
}

export type RunPy = (code: string, tests?: string) => Promise<{ ok: boolean; stdout: string; error?: string; phase?: string; ms: number }>;

/** Turn a finished worker run into a TestRun for the planned cases (only the `only` ids when given). */
export function toTestRun(plan: PyPlan, raw: Awaited<ReturnType<RunPy>>, only?: Iterable<string>): TestRun {
  const pick = only ? new Set(only) : null;
  const planned = plan.cases.filter((c) => !pick || pick.has(c.id));
  const { lines, done, output } = parseCaseOutput(raw.stdout ?? "");
  const byId = new Map(lines.filter((l) => l.id).map((l) => [l.id as string, l]));
  const cases: TestCase[] = planned.map((p) => {
    const r = byId.get(p.id);
    if (!r || !r.s) return { id: p.id, name: p.name, status: "notRun", ...(p.group === "hidden" ? { hidden: true } : { line: p.line }) };
    if (p.group === "hidden") return { id: p.id, name: p.name, status: r.s, hidden: true, durationMs: r.ms };
    const at = typeof r.l === "number" && r.l !== p.line ? ` (test line ${r.l})` : "";
    return {
      id: p.id, name: p.name, status: r.s, line: p.line, durationMs: r.ms,
      ...(r.s !== "passed" && r.m ? { message: `${r.m}${at}` } : {}),
      ...(r.a != null ? { actual: r.a } : {}),
      ...(r.e != null ? { expected: r.e } : {}),
    };
  });
  const setupErrors = lines.filter((l) => l.setup).map((l) => (l.hidden ? "A setup line of the hidden tests raised an error." : `Setup line ${l.line ?? "?"} raised ${l.m ?? "an error"}`));
  const base = { language: "python" as const, granularity: "per-test" as const, at: Date.now(), durationMs: raw.ms, planKey: plan.key, scope: pick ? "failed" as const : "all" as const, ...(output ? { output } : {}), ...(setupErrors.length ? { setupErrors } : {}) };
  const lastLine = (raw.error ?? "").trim().split("\n").pop() ?? "";
  const fail = (error: string): TestRun => ({ ...base, status: "error", cases, error });
  if (raw.phase === "load") return fail(raw.error || "Python could not start.");
  if (raw.phase === "stopped") return fail("Stopped before the tests finished.");
  if (raw.phase === "timeout") return fail(raw.error || "The tests took too long and were stopped.");
  if (raw.phase === "code") return fail(`Your code raised an error before the tests ran: ${lastLine || "unknown error"}`);
  if (!raw.ok) return fail(`The test run failed: ${lastLine || "unknown error"}`);
  if (!done) return fail("The test run ended before every test reported.");
  return { ...base, status: cases.some((c) => c.status === "failed" || c.status === "error") ? "failed" : "passed", cases };
}

/** Ids of the failed (or erroring) tests of a run: what "Rerun failed" runs. */
export function selectFailed(run: TestRun | null | undefined): string[] {
  if (!run || run.granularity !== "per-test") return [];
  return run.cases.filter((c) => c.status === "failed" || c.status === "error").map((c) => c.id);
}

/** Put a rerun's cases into the previous run (same plan), keeping the earlier results of tests that were not rerun. */
export function mergeRerun(prev: TestRun, next: TestRun): TestRun {
  const byId = new Map(next.cases.map((c) => [c.id, c]));
  const cases = prev.cases.map((c) => byId.get(c.id) ?? c);
  const status = next.status === "error" ? "error" : cases.some((c) => c.status === "failed" || c.status === "error") ? "failed" : "passed";
  return { ...next, cases, status };
}

/**
 * Run the planned tests (or only `only`) in the Python worker. `run` defaults to lib/pyRunner `runPython`, loaded on demand.
 * Not an attempt: nothing here records statistics, history or progress.
 */
export async function runPythonTests(spec: PythonTestSpec, program: { code: string; files?: Record<string, string> }, opts: { only?: string[]; run?: RunPy } = {}): Promise<TestRun> {
  const plan = planPythonTests(spec);
  if (!program.code.trim()) return { language: "python", status: "error", granularity: "per-test", cases: plan.cases.map((c) => ({ id: c.id, name: c.name, status: "notRun", ...(c.group === "hidden" ? { hidden: true } : { line: c.line }) })), at: Date.now(), error: "Write some code first.", planKey: plan.key };
  let run = opts.run;
  if (!run) {
    const m = await import("../pyRunner");
    const timeout = m.isPythonWarmed() ? m.PY_TIMEOUT_MS : m.FIRST_RUN_TIMEOUT_MS;
    run = (code, tests) => m.runPython(code, tests, timeout, spec.stdin ?? "", program.files);
  }
  const raw = await run(program.code, buildCaseHarness(plan, opts.only));
  return toTestRun(plan, raw, opts.only);
}

/**
 * The host's graded run (runPythonTask with `count: true`) as a summary: each visible failure is its own row; passes and hidden
 * results are counted, because the counting harness does not name them. Hidden failures show no source or message.
 */
export function fromTaskCounts(result: { ok: boolean; message: string; ms?: number; phase?: string; counts?: Record<string, TestCounts> }): TestRun {
  const base = { language: "python" as const, granularity: "summary" as const, at: Date.now(), durationMs: result.ms, scope: "graded" as const };
  const counts = result.counts;
  if (!counts) return { ...base, status: result.ok ? "passed" : "error", cases: [], ...(result.ok ? {} : { error: result.message }) };
  const cases: TestCase[] = [];
  const v = counts.visible;
  if (v) {
    v.failures.slice(0, MAX_CASES).forEach((f, i) => cases.push({ id: `visible-fail:${i + 1}`, name: f.test || "A visible test", status: /^AssertionError/.test(f.error) ? "failed" : "error", message: f.error, ...(f.got ? { actual: f.got } : {}) }));
    if (v.passed) cases.push({ id: "visible-passed", name: `${v.passed} visible test${v.passed === 1 ? "" : "s"} passed`, status: "passed", count: v.passed });
  }
  const h = counts.hidden;
  if (h) {
    const failed = h.total - h.passed;
    if (failed) cases.push({ id: "hidden-failed", name: `${failed} hidden test${failed === 1 ? "" : "s"} failed`, status: "failed", hidden: true, count: failed });
    if (h.passed) cases.push({ id: "hidden-passed", name: `${h.passed} hidden test${h.passed === 1 ? "" : "s"} passed`, status: "passed", hidden: true, count: h.passed });
  }
  const failed = cases.some((c) => c.status !== "passed");
  return { ...base, status: result.ok && !failed ? "passed" : "failed", cases };
}
