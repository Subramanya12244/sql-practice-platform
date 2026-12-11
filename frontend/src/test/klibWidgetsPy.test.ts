// @vitest-environment node
/**
 * Knowledge Library Python widgets (D2): every hand-traced step is checked against CPython.
 * Interpreter: KLIB_PYTHON, else <repo>/.venv-daily/bin/python, else python3 (run with -I in an empty temp dir).
 *  - py-references: the scenario code runs line by line; after each step every shown name's repr/type and which names share
 *    one object (id()) must match the trace.
 *  - py-call-stack / py-decorator: sys.settrace call/return events (function, arguments, return value, exception unwinding)
 *    must equal the trace's events in order; stdout must match.
 *  - py-generator: inspect.getgeneratorstate / getgeneratorlocals after each driver statement must match the checkpoints.
 */
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { REFERENCE_SCENARIOS } from "../site/lib/klib/widgets/pyReferences";
import { STACK_SCENARIOS, type CallEvent } from "../site/lib/klib/widgets/pyCallStack";
import { GENERATOR_SCENARIOS } from "../site/lib/klib/widgets/pyGenerator";
import { DECORATOR_SCENARIOS } from "../site/lib/klib/widgets/pyDecorator";

const repoRoot = resolve(__dirname, "../../..");
const venvPython = join(repoRoot, ".venv-daily/bin/python");
const PYTHON = process.env.KLIB_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;

/** Run a Python script; returns stdout (throws with stderr on a non-zero exit). */
function py(script: string): string {
  const cwd = mkdtempSync(join(tmpdir(), "klibw-"));
  try {
    const r = spawnSync(PYTHON, ["-I", "-"], { input: script, cwd, encoding: "utf8", timeout: 30_000, env: { PATH: process.env.PATH, PYTHONHASHSEED: "0", TZ: "UTC", LC_ALL: "C.UTF-8", HOME: cwd } });
    if (r.status !== 0) throw new Error(`python failed (${r.status}): ${r.stderr}`);
    return r.stdout;
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}
const MARK = "\u0000KLIBW\u0000";
/** Program stdout before the marker, JSON payload after it. */
function split(out: string): { stdout: string; data: unknown } {
  const i = out.lastIndexOf(MARK);
  return { stdout: out.slice(0, i), data: JSON.parse(out.slice(i + MARK.length)) };
}
const pyStr = (s: string) => JSON.stringify(s);

it.skipIf(hasPython)("has a Python interpreter", () => { throw new Error(`No Python at ${PYTHON}; set KLIB_PYTHON or create .venv-daily.`); });

describe.skipIf(!hasPython)("py-references against CPython", () => {
  for (const sc of REFERENCE_SCENARIOS) {
    it(`${sc.id}: reprs, types and shared identities match after every line`, () => {
      const plan = sc.steps.map((s) => ({ run: s.run, exprs: s.names.map((n) => n.name) }));
      const script = `import json, sys, io
lines = ${pyStr(sc.code)}.split("\\n")
plan = json.loads(${pyStr(JSON.stringify(plan))})
ns = {"__name__": "__main__"}
out = []
for p in plan:
    exec(compile(lines[p["run"] - 1], "<widget>", "exec"), ns)
    out.append([[e, repr(v), type(v).__name__, id(v)] for e in p["exprs"] for v in [eval(e, ns)]])
sys.stdout.write(${pyStr(MARK)} + json.dumps(out))`;
      const { stdout, data } = split(py(script));
      expect(stdout).toBe(sc.steps.at(-1)!.stdout);
      const got = data as [string, string, string, number][][];
      sc.steps.forEach((s, k) => {
        const row = got[k];
        s.names.forEach((n, j) => {
          const o = s.objects.find((x) => x.id === n.obj)!;
          const [expr, repr, type] = row[j];
          expect(expr).toBe(n.name);
          expect(type, `${sc.id} step ${k + 1} ${n.name} type`).toBe(o.type);
          if (o.checkRepr !== false) expect(repr, `${sc.id} step ${k + 1} ${n.name}`).toBe(o.repr);
          s.names.forEach((m, i) => expect(row[i][3] === row[j][3], `${sc.id} step ${k + 1}: ${n.name} is ${m.name}`).toBe(m.obj === n.obj));
        });
      });
    });
  }
});

describe("py-references trace shape", () => {
  for (const sc of REFERENCE_SCENARIOS) {
    it(`${sc.id}: one step per line, every name points at a shown object`, () => {
      const n = sc.code.split("\n").length;
      expect(sc.steps.map((s) => s.run)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      for (const s of sc.steps) for (const b of s.names) expect(s.objects.some((o) => o.id === b.obj)).toBe(true);
    });
  }
});

/**
 * Run `code` under sys.settrace and return its stdout plus the call/return/unwind events of functions defined in it.
 * Functions (arguments or return values) print as <function qualname> so addresses never matter.
 */
function traceEvents(code: string): { stdout: string; events: CallEvent[] } {
  const script = `import json, sys
def show(v):
    return f"<function {v.__qualname__}>" if callable(v) and hasattr(v, "__qualname__") else repr(v)
events, raised = [], set()
def tracer(frame, event, arg):
    code = frame.f_code
    if code.co_filename != "<widget>":
        return None
    name = code.co_qualname
    if name == "<module>":
        return tracer
    if event == "call":
        n = code.co_argcount + code.co_kwonlyargcount
        events.append({"kind": "call", "fn": name, "args": {k: show(frame.f_locals[k]) for k in code.co_varnames[:n]}})
    elif event == "exception":
        raised.add(id(frame))
    elif event == "return":
        if id(frame) in raised and arg is None:
            events.append({"kind": "unwind", "fn": name})
        else:
            events.append({"kind": "return", "fn": name, "value": show(arg)})
    return tracer
src = ${pyStr(code)}
sys.settrace(tracer)
try:
    exec(compile(src, "<widget>", "exec"), {"__name__": "__main__"})
finally:
    sys.settrace(None)
sys.stdout.write(${pyStr(MARK)} + json.dumps(events))`;
  const { stdout, data } = split(py(script));
  return { stdout, events: data as CallEvent[] };
}

describe.skipIf(!hasPython)("py-call-stack against CPython (sys.settrace)", () => {
  for (const sc of STACK_SCENARIOS) {
    it(`${sc.id}: push/pop/unwind events and stdout match`, () => {
      const { stdout, events } = traceEvents(sc.code);
      expect(stdout).toBe(sc.steps.at(-1)!.stdout);
      expect(events).toEqual(sc.steps.filter((s) => s.event).map((s) => s.event));
    });
  }
});

describe("py-call-stack trace shape", () => {
  for (const sc of STACK_SCENARIOS) {
    it(`${sc.id}: depth changes by one per push/pop, starts and ends at <module>, lines are real`, () => {
      const n = sc.code.split("\n").length;
      let prev = 1;
      for (const s of sc.steps) {
        const d = s.stack.length;
        expect(s.stack[0].fn).toBe("<module>");
        expect(d - prev).toBe(s.event?.kind === "call" ? 1 : s.event ? -1 : 0);
        if (s.event?.kind === "call") expect(s.stack[d - 1].fn).toBe(s.event.fn);
        for (const l of s.lines) { expect(l).toBeGreaterThanOrEqual(1); expect(l).toBeLessThanOrEqual(n); }
        prev = d;
      }
      expect(prev).toBe(1);
    });
  }
});

describe.skipIf(!hasPython)("py-generator against CPython (inspect)", () => {
  for (const sc of GENERATOR_SCENARIOS) {
    it(`${sc.id}: generator state and locals match at every checkpoint`, () => {
      const script = `import inspect, json, sys
lines = ${pyStr(sc.code)}.split("\\n")
driver = json.loads(${pyStr(JSON.stringify(sc.driver))})
ns = {"__name__": "__main__"}
out = []
for a, b in driver:
    exec(compile("\\n".join(lines[a - 1:b]), "<widget>", "exec"), ns)
    g = ns.get("g")
    out.append(None if g is None else {"state": inspect.getgeneratorstate(g), "locals": {k: repr(v) for k, v in inspect.getgeneratorlocals(g).items()}})
sys.stdout.write(${pyStr(MARK)} + json.dumps(out))`;
      const { stdout, data } = split(py(script));
      expect(stdout).toBe(sc.steps.at(-1)!.stdout);
      const got = data as ({ state: string; locals: Record<string, string> } | null)[];
      const marked = sc.steps.filter((s) => s.checkpoint !== undefined);
      expect(marked.map((s) => s.checkpoint)).toEqual(sc.driver.map((_, i) => i));
      for (const s of marked) {
        const want = s.gen ? { state: s.gen.state, locals: Object.fromEntries(s.gen.locals) } : null;
        expect(got[s.checkpoint!], `${sc.id}: ${s.title}`).toEqual(want);
      }
    });
  }
});

describe("py-generator trace shape", () => {
  for (const sc of GENERATOR_SCENARIOS) {
    it(`${sc.id}: lines are real, stdout only grows, suspended steps name their line`, () => {
      const n = sc.code.split("\n").length;
      let prev = "";
      for (const s of sc.steps) {
        for (const l of s.lines) { expect(l).toBeGreaterThanOrEqual(1); expect(l).toBeLessThanOrEqual(n); }
        expect(s.stdout.startsWith(prev)).toBe(true);
        prev = s.stdout;
        if (s.gen?.state === "GEN_SUSPENDED") expect(sc.code.split("\n")[s.gen.at! - 1]).toContain("yield");
        if (s.gen?.state === "GEN_CLOSED") expect(s.gen.locals).toEqual([]);
      }
    });
  }
});

describe.skipIf(!hasPython)("py-decorator against CPython", () => {
  for (const sc of DECORATOR_SCENARIOS) {
    it(`${sc.id}: call order (sys.settrace) and stdout match`, () => {
      const { stdout, events } = traceEvents(sc.code);
      expect(stdout).toBe(sc.steps.at(-1)!.stdout);
      expect(events).toEqual(sc.steps.filter((s) => s.event).map((s) => s.event));
    });
    it(`${sc.id}: the facts shown are what CPython reports`, () => {
      const script = `import contextlib, io, json, sys
ns = {"__name__": "__main__"}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(${pyStr(sc.code)}, "<widget>", "exec"), ns)
sys.stdout.write(${pyStr(MARK)} + json.dumps([repr(eval(e, ns)) for e in json.loads(${pyStr(JSON.stringify(sc.facts.map((f) => f.expr)))})]))`;
      expect(split(py(script)).data).toEqual(sc.facts.map((f) => f.value));
    });
  }
});

describe("py-decorator trace shape", () => {
  for (const sc of DECORATOR_SCENARIOS) {
    it(`${sc.id}: stack balance, names and links point at shown objects`, () => {
      let prev = 1;
      for (const s of sc.steps) {
        expect(s.stack[0]).toBe("<module>");
        expect(s.stack.length - prev).toBe(s.event?.kind === "call" ? 1 : s.event ? -1 : 0);
        prev = s.stack.length;
        const ids = new Set(s.objects.map((o) => o.id));
        for (const n of s.names) expect(ids.has(n.obj)).toBe(true);
        for (const l of s.links) { expect(ids.has(l.from)).toBe(true); expect(ids.has(l.to)).toBe(true); }
      }
      expect(prev).toBe(1);
    });
  }
});
