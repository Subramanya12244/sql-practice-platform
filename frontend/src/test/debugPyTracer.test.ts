// @vitest-environment node
// Recorder breakpoints and multi-file tracing (lib/visual/pyTrace.ts), run in real CPython: the browser runs the same tracer in Pyodide.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BREAKPOINT_STEP_CAP, buildTraceProgram, cleanBreakpoints, parseTrace, resolveTraceOptions, traceRun, type Trace, type TraceOptions } from "../site/lib/visual/pyTrace";
import type { PyResult } from "../site/lib/pyRunner";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;

const root = mkdtempSync(path.join(tmpdir(), "dfdbgpy-"));
let seq = 0;

/**
 * Trace `code` in CPython. With `files`, they are written to a fresh run directory that becomes the working directory and the
 * first `sys.path` entry, which is what the Pyodide worker does for a multi-file workspace (SETUP_DIR in pyodide.worker.ts).
 */
function traced(code: string, options?: Partial<TraceOptions>, files?: Record<string, string>): { t: Trace; ms: number; stderr: string } {
  const dir = path.join(root, `run${++seq}`);
  mkdirSync(dir);
  for (const [name, text] of Object.entries(files ?? {})) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  const opts = files ? { ...options, workspaceFiles: Object.keys(files) } : options;
  const prog = path.join(root, `p${seq}.py`);
  writeFileSync(prog, (files ? "import sys as _s, os as _o\n_s.path.insert(0, _o.getcwd())\n" : "") + buildTraceProgram(code, opts));
  const t0 = Date.now();
  const r = spawnSync(PYTHON, ["-I", prog], { cwd: dir, encoding: "utf8", timeout: 120_000, maxBuffer: 1 << 28 });
  const ms = Date.now() - t0;
  const t = parseTrace(r.stdout);
  if (!t) throw new Error(`no trace: ${r.stderr}`);
  return { t, ms, stderr: r.stderr };
}
function plain(code: string) {
  const f = path.join(root, `plain${++seq}.py`);
  writeFileSync(f, code);
  const t0 = Date.now();
  const r = spawnSync(PYTHON, ["-I", f], { encoding: "utf8", timeout: 120_000 });
  return { stdout: r.stdout, ms: Date.now() - t0 };
}
const top = (t: Trace, i: number) => t.steps[i].frames[t.steps[i].frames.length - 1];
const valOf = (t: Trace, i: number, name: string) => {
  const f = top(t, i);
  return f.vars[name] === undefined ? undefined : t.vals[f.vars[name]].r;
};
const bpSteps = (t: Trace) => t.steps.map((s, i) => (s.bp !== undefined ? i : -1)).filter((i) => i >= 0);

const LOOP = "total = 0\nfor i in range(10000):\n    total += i\nprint(total)\n";

describe("breakpoint options: validation and backwards compatibility", () => {
  it("drops invalid breakpoints whole and keeps valid fields", () => {
    const long = "x".repeat(501);
    expect(cleanBreakpoints([
      { line: 0 }, { line: 2.5 }, { line: -1 }, { line: "3" }, null, { line: 4, condition: long }, { line: 5, logMessage: long }, { line: 6, file: long },
      { line: 7, condition: "i > 2", hitCount: 3, logMessage: "i={i}", file: "util.py" }, { line: 8, hitCount: 1, condition: "   " }, { line: 9, hitCount: 0.5 },
    ])).toEqual([{ line: 7, condition: "i > 2", hitCount: 3, logMessage: "i={i}", file: "util.py" }, { line: 8 }, { line: 9 }]);
    expect(cleanBreakpoints("nope")).toEqual([]);
    expect(cleanBreakpoints(Array.from({ length: 300 }, (_, i) => ({ line: i + 1 })))).toHaveLength(200);
  });
  it("leaves the options and the program text unchanged when no breakpoints or files are given", () => {
    const plainOpts = resolveTraceOptions({ maxSteps: 900 });
    expect(Object.keys(plainOpts)).not.toContain("breakpoints");
    expect(Object.keys(plainOpts)).not.toContain("workspaceFiles");
    expect(resolveTraceOptions({ maxSteps: 900, breakpoints: [], workspaceFiles: [] })).toEqual(plainOpts);
    expect(buildTraceProgram("x = 1", { breakpoints: [{ line: 0 }] })).toBe(buildTraceProgram("x = 1"));
    expect(resolveTraceOptions({ workspaceFiles: ["a.py", "../b.py", "/etc/c.py", "d.txt"] }).workspaceFiles).toEqual(["a.py"]);
  });
  it("traceRun passes workspace files to the runner and names their Python files to the tracer", async () => {
    const calls: unknown[][] = [];
    const fake = (async (...args: unknown[]) => { calls.push(args); return { ok: true, stdout: "", ms: 1 } as PyResult; }) as never;
    await traceRun("import util", "in", fake, { maxSteps: 100 }, { "util.py": "x = 1", "data.csv": "a,b" });
    expect(calls[0][3]).toBe("in");
    expect(calls[0][4]).toEqual({ "util.py": "x = 1", "data.csv": "a,b" });
    expect(String(calls[0][0])).toContain(JSON.stringify(JSON.stringify(resolveTraceOptions({ maxSteps: 100, workspaceFiles: ["util.py"] }))));
    await traceRun("x = 1", "", fake, 50);
    expect(calls[1]).toHaveLength(4); // without files the call is exactly the old one
  });
});

describe.skipIf(!hasPython)("recorder breakpoints in CPython", () => {
  it("records a breakpoint step deep inside a sampled 10,000-iteration loop, with the real values", () => {
    const { t } = traced(LOOP, { breakpoints: [{ line: 3, condition: "i == 7777" }] });
    expect(t.stdout).toBe("49995000\n");
    expect(t.gaps!.some((g) => g.kind === "loop")).toBe(true); // the loop really was sampled
    const hits = bpSteps(t);
    expect(hits).toHaveLength(1);
    const s = t.steps[hits[0]];
    expect(s).toMatchObject({ ev: "line", line: 3, bp: 0, loop: [2, 7778] });
    expect(valOf(t, hits[0], "i")).toBe("7777");
    expect(valOf(t, hits[0], "total")).toBe(String((7777 * 7776) / 2));
    expect(t.notes).toEqual([]);
  });
  it("a false condition records nothing, a raising one is noted once and treated as false, and the program is unchanged", () => {
    const f = traced(LOOP, { breakpoints: [{ line: 3, condition: "i < 0" }] }).t;
    expect(bpSteps(f)).toEqual([]);
    const r = traced(LOOP, { breakpoints: [{ line: 3, condition: "undefined_name > 0" }, { line: 3, condition: "i ==" }] }).t;
    expect(bpSteps(r)).toEqual([]);
    expect(r.stdout).toBe(plain(LOOP).stdout);
    expect(r.notes).toHaveLength(2);
    expect(r.notes![0]).toMatch(/^Condition on line 3 is not valid Python/);
    expect(r.notes![1]).toBe("Condition on line 3 raised NameError: name 'undefined_name' is not defined (treated as false).");
    expect(r.ok).toBe(true);
  });
  it("a condition never prints into the program's output and cannot raise into it", () => {
    const { t } = traced("x = 5\ny = x * 2\nprint(y)\n", { breakpoints: [{ line: 2, condition: "print('leak') or x > 1" }, { line: 3, condition: "1/0" }] });
    expect(t.stdout).toBe("10\n"); // the condition's print() went nowhere
    expect(bpSteps(t).map((i) => [t.steps[i].line, t.steps[i].bp])).toEqual([[2, 0]]); // None or True is truthy
    expect(t.notes).toEqual(["Condition on line 3 raised ZeroDivisionError: division by zero (treated as false)."]);
    expect(t.ok).toBe(true);
  });
  it("hit count stops from the N-th hit on (counting only hits where the condition is true)", () => {
    const { t } = traced(LOOP, { breakpoints: [{ line: 3, hitCount: 9995 }] });
    const is = bpSteps(t).map((i) => valOf(t, i, "i"));
    expect(is).toEqual(["9994", "9995", "9996", "9997", "9998", "9999"]);
    const c = traced(LOOP, { breakpoints: [{ line: 3, condition: "i % 1000 == 0", hitCount: 8 }] }).t;
    expect(bpSteps(c).map((i) => valOf(c, i, "i"))).toEqual(["7000", "8000", "9000"]);
  });
  it("a logpoint writes the f-string text to logs, tags its step, never stops and never touches stdout", () => {
    const { t } = traced(LOOP, { breakpoints: [{ line: 3, condition: "i % 2500 == 0", logMessage: "i={i} total={total:,}" }] });
    expect(t.logs!.map((l) => l.text)).toEqual(["i=0 total=0", "i=2500 total=3,123,750", "i=5000 total=12,497,500", "i=7500 total=28,121,250"]);
    expect(bpSteps(t)).toEqual([]);
    for (const l of t.logs!) {
      expect(t.steps[l.step]).toMatchObject({ line: 3, log: true });
      expect(valOf(t, l.step, "i")).toBe(l.text.split(" ")[0].slice(2));
    }
    expect(t.stdout).toBe("49995000\n");
    const bad = traced(LOOP, { breakpoints: [{ line: 3, logMessage: "{nope}" }] }).t;
    expect(bad.logs).toEqual([]);
    expect(bad.notes).toEqual(["Log message on line 3 raised NameError: name 'nope' is not defined (nothing logged)."]);
  });
  it("an unconditional breakpoint in a hot loop keeps the first 2,000 hits, then says so; the step total stays bounded", () => {
    const { t } = traced(LOOP, { maxSteps: 5000, breakpoints: [{ line: 3 }] });
    const hits = bpSteps(t);
    expect(hits.length).toBeGreaterThanOrEqual(BREAKPOINT_STEP_CAP);
    expect(hits.length).toBeLessThan(BREAKPOINT_STEP_CAP + 100); // the rest are only those the loop sampling kept anyway
    expect(t.notes!.some((n) => n.includes("after the first 2,000"))).toBe(true);
    expect(t.steps.length).toBeLessThanOrEqual(5000 + BREAKPOINT_STEP_CAP);
    expect(t.stdout).toBe("49995000\n");
  });
  it("breakpoints inside functions, recursion and past the step budget are recorded", () => {
    const code = "def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nfor k in range(3000):\n    pass\nprint(fact(6))\n";
    const { t } = traced(code, { maxSteps: 60, breakpoints: [{ line: 3 }, { line: 4, condition: "n == 4" }] });
    expect(t.stdout).toBe("720\n");
    const hits = bpSteps(t);
    expect(hits.map((i) => t.steps[i].bp)).toEqual([1, 0]);
    expect(t.steps[hits[0]].frames.map((f) => f.fn)).toEqual(["<module>", "fact", "fact", "fact"]);
    expect(t.steps[hits[1]].frames).toHaveLength(7);
    expect(valOf(t, hits[1], "n")).toBe("1");
  });
  it("without breakpoints the trace is what it was: no tags, no debugger fields", () => {
    const { t } = traced(LOOP);
    expect(bpSteps(t)).toEqual([]);
    expect(t.steps.some((s) => s.log || s.f)).toBe(false);
    expect(t.logs).toBeUndefined();
    expect(t.notes).toBeUndefined();
    expect(t.tb).toBeUndefined();
  });
  it("records the learner frames of the traceback that ended the program", () => {
    const { t } = traced("def f(x):\n    return 1 / x\nf(0)\n");
    expect(t.ok).toBe(false);
    expect(t.tb).toEqual([[null, 3, "<module>"], [null, 2, "f"]]);
  });
});

describe.skipIf(!hasPython)("multi-file tracing in CPython", () => {
  const files = {
    "helper.py": "def double(v):\n    out = v * 2\n    return out\n",
    "pkg/tools.py": "from helper import double\ndef quad(v):\n    return double(double(v))\n",
  };
  const main = "import helper\nfrom pkg.tools import quad\nx = helper.double(4)\ny = quad(3)\nprint(x, y)\n";
  it("traces workspace files' frames with their names; the stack mixes files; stdlib stays out", () => {
    const { t, stderr } = traced(main, {}, files);
    expect(stderr).toBe("");
    expect(t.stdout).toBe("8 12\n");
    const inHelper = t.steps.filter((s) => s.f === "helper.py" && s.ev === "line").map((s) => s.line);
    expect(inHelper).toContain(2);
    const deep = t.steps.find((s) => s.f === "helper.py" && s.frames.length === 3 && s.frames[1].fn === "quad")!;
    expect(deep.frames.map((f) => [f.fn, f.file])).toEqual([["<module>", undefined], ["quad", "pkg/tools.py"], ["double", "helper.py"]]);
    // Only learner files appear: no importlib or stdlib frames.
    const filesSeen = new Set(t.steps.flatMap((s) => s.frames.map((f) => f.file ?? "<main>")));
    expect([...filesSeen].sort()).toEqual(["<main>", "helper.py", "pkg/tools.py"]);
  });
  it("a breakpoint with a file stops in that file; without a file it means the main program", () => {
    const { t } = traced(main, { breakpoints: [{ line: 2, file: "helper.py" }, { line: 2 }, { line: 3, file: "pkg/tools.py", condition: "v == 3" }] }, files);
    const hits = bpSteps(t).map((i) => t.steps[i]);
    const inFile = hits.filter((s) => s.bp === 0);
    expect(inFile.length).toBe(3); // double(4), then double(3) and double(6) from quad
    expect(inFile.every((s) => s.f === "helper.py" && s.line === 2)).toBe(true);
    expect(inFile.map((s) => t.vals[s.frames[s.frames.length - 1].vars.v].r)).toEqual(["4", "3", "6"]);
    expect(hits.filter((s) => s.bp === 1).map((s) => [s.f, s.line])).toEqual([[undefined, 2]]);
    expect(hits.filter((s) => s.bp === 2).map((s) => [s.f, s.line])).toEqual([["pkg/tools.py", 3]]);
  });
  it("an exception raised in a workspace file is located there", () => {
    const { t } = traced("import helper\nhelper.double(None)\n", { breakpoints: [{ line: 99 }] }, { "helper.py": "def double(v):\n    return v * 2\n" });
    expect(t.ok).toBe(false);
    expect(t.steps[t.exceptionStep!]).toMatchObject({ ev: "exception", f: "helper.py", line: 2 });
    expect(t.tb).toEqual([[null, 2, "<module>"], ["helper.py", 2, "double"]]);
  });
});

describe.skipIf(!hasPython)("recorder overhead (measured, reported in docs/editor-debug/PYTHON_DEBUGGER.md)", () => {
  it("times a loop-heavy program untraced, traced, and traced with breakpoints", () => {
    const code = "total = 0\nfor i in range(300000):\n    if i % 3 == 0:\n        total += i\nprint(total)\n";
    const opt = { maxEvents: 5_000_000, maxTraceMs: 0 };
    const p = plain(code);
    const a = traced(code, opt);
    const b = traced(code, { ...opt, breakpoints: [{ line: 4, condition: "i == 299997" }] });
    const c = traced(code, { ...opt, breakpoints: [{ line: 4 }] });
    for (const r of [a, b, c]) expect(r.t.stdout).toBe(p.stdout);
    expect(bpSteps(b.t)).toHaveLength(1);
    console.log(`300,000 iterations (${a.t.counts!.events.toLocaleString("en-US")} events), ${spawnSync(PYTHON, ["--version"]).stdout.toString().trim()}: untraced ${p.ms} ms, traced ${a.ms} ms, conditional breakpoint on the hot line ${b.ms} ms, unconditional breakpoint ${c.ms} ms (includes interpreter start)`);
  }, 120_000);
});
