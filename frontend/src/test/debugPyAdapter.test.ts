// @vitest-environment node
// Python debug adapter (lib/debug/pyAdapter.ts): replay of a real recording. The recorder runs in CPython here (the browser runs
// the same tracer in Pyodide); a few tests use a canned trace or a runner that never finishes.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PyDebugAdapter, PY_CAPABILITIES } from "../site/lib/debug/pyAdapter";
import type { DebugBreakpoint, DebugStartRequest, DebugState, DebugVariable } from "../site/lib/debug/types";
import { buildTraceProgram, parseTrace, type Trace, type TraceOptions, type traceRun } from "../site/lib/visual/pyTrace";
import type { PyResult } from "../site/lib/pyRunner";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;
const hasPandas = hasPython && spawnSync(PYTHON, ["-c", "import pandas, numpy"]).status === 0;

const root = mkdtempSync(path.join(tmpdir(), "dfdbgad-"));
let seq = 0;
/** Record `code` in CPython, files in a run directory on sys.path (as the Pyodide worker does). */
function record(code: string, options?: number | Partial<TraceOptions>, files?: Record<string, string>): Trace | null {
  const dir = path.join(root, `run${++seq}`);
  mkdirSync(dir);
  for (const [name, text] of Object.entries(files ?? {})) writeFileSync(path.join(dir, name), text);
  const opts = typeof options === "number" ? { maxSteps: options } : options ?? {};
  const prog = path.join(root, `p${seq}.py`);
  writeFileSync(prog, (files ? "import sys as _s, os as _o\n_s.path.insert(0, _o.getcwd())\n" : "") + buildTraceProgram(code, files ? { ...opts, workspaceFiles: Object.keys(files) } : opts));
  const r = spawnSync(PYTHON, ["-I", prog], { cwd: dir, encoding: "utf8", timeout: 120_000, maxBuffer: 1 << 28 });
  return parseTrace(r.stdout);
}
const cpythonTrace = (async (code: string, _stdin?: string, _run?: unknown, options?: number | Partial<TraceOptions>, files?: Record<string, string>) =>
  ({ trace: record(code, options, files), result: { ok: true, stdout: "", ms: 1 } as PyResult })) as unknown as typeof traceRun;

const bp = (id: string, line: number, extra: Partial<DebugBreakpoint> = {}): DebugBreakpoint => ({ id, line, enabled: true, ...extra });
const req = (source: string, breakpoints: DebugBreakpoint[] = [], extra: Partial<DebugStartRequest> = {}): DebugStartRequest => ({ source, docVersion: 7, breakpoints, ...extra });
const live = () => new AbortController().signal;
const v = (s: DebugState, name: string) => s.variables.find((x) => x.name === name);

describe("Python adapter: contract", () => {
  it("declares replay capabilities honestly", () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    expect(a.language).toBe("python");
    expect(a.mode).toBe("python-replay");
    expect(PY_CAPABILITIES).toMatchObject({ breakpoints: true, conditionalBreakpoints: true, hitCountBreakpoints: true, logpoints: true, stepInto: true, stepOver: true, stepOut: true, stepBack: true, variableInspection: true, stackInspection: true, traceReplay: true, livePause: false, intermediateResults: false, executionPlan: false });
  });
  it("abort during the recording stops the worker and rejects; cancel stops only a run in progress", async () => {
    let stops = 0;
    let finish: (() => void) | null = null;
    const hanging = (() => new Promise((resolve) => { finish = () => resolve({ trace: null, result: { ok: false, stdout: "", phase: "stopped", ms: 1 } }); })) as unknown as typeof traceRun;
    const a = new PyDebugAdapter({ trace: hanging, stop: () => { stops++; finish?.(); } });
    const ctl = new AbortController();
    const p = a.start(req("while True: pass"), ctl.signal);
    ctl.abort();
    await expect(p).rejects.toThrow(/cancelled/);
    expect(stops).toBe(1);
    await a.cancel();
    expect(stops).toBe(1); // nothing running: the worker (maybe busy with another run) is left alone
    const b = new PyDebugAdapter({ trace: hanging, stop: () => { stops++; finish?.(); } });
    const q = b.start(req("while True: pass"), live());
    await b.cancel();
    expect(stops).toBe(2);
    await expect(q).resolves.toMatchObject({ status: "failed", error: { type: "Stopped" } });
    const pre = new AbortController(); pre.abort();
    await expect(b.start(req("x = 1"), pre.signal)).rejects.toThrow();
  });
  it("a run that produced no recording fails with the runner's message", async () => {
    const none = (async () => ({ trace: null, result: { ok: false, stdout: "", phase: "timeout", error: "Time limit exceeded", ms: 25_000 } })) as unknown as typeof traceRun;
    const s = await new PyDebugAdapter({ trace: none, stop: () => undefined }).start(req("x = 1"), live());
    expect(s).toMatchObject({ status: "failed", docVersion: 7, error: { type: "Timeout", message: "Time limit exceeded" }, total: 0 });
  });
  it("maps a canned DataFrame, Series and ndarray to data previews and nested containers to children", async () => {
    const t: Trace = {
      ok: true, stdout: "", truncated: false, stat: { loopDepth: 0, recursive: [], loops: 0 },
      vals: [
        { k: "df", r: "DataFrame", shape: [12, 2], cols: ["a", "b"], dtypes: ["int64", "float64"], index: ["0", "1"], rows: [["1", null], ["2", "2.5"]], na: [0, 1], more: true },
        { k: "series", r: "Series", n: 3, name: "a", dtype: "int64", index: ["0", "1", "2"], rows: [["1"], ["2"], ["3"]] },
        { k: "nd", r: "ndarray", shape: [2, 2], dtype: "int64", data: [["1", "2"], ["3", "4"]] },
        { k: "int", r: "1" }, { k: "str", r: "'k'" },
        { k: "list", r: "[1, {...}]", t: "list", n: 2, items: [3, 6] },
        { k: "dict", r: "{'k': 1}", t: "dict", n: 1, items: [4, 3] },
      ],
      steps: [{ ev: "line", line: 1, out: 0, frames: [{ fn: "<module>", line: 1, vars: { df: 0, s: 1, arr: 2, nested: 5 } }] }],
    };
    const canned = (async () => ({ trace: t, result: { ok: true, stdout: "", ms: 1 } })) as unknown as typeof traceRun;
    const s = await new PyDebugAdapter({ trace: canned, stop: () => undefined }).start(req("df = ..."), live());
    expect(v(s, "df")).toMatchObject({ type: "DataFrame", scope: "global", truncated: true, data: { kind: "dataframe", shape: [12, 2], columns: ["a", "b"], dtypes: ["int64", "float64"], rows: [["1", "<NA>"], ["2", "2.5"]], missing: [0, 1], truncated: true } });
    expect(v(s, "s")?.data).toMatchObject({ kind: "series", shape: [3], dtype: "int64", columns: ["a"], truncated: false });
    expect(v(s, "arr")?.data).toMatchObject({ kind: "ndarray", shape: [2, 2], rows: [["1", "2"], ["3", "4"]] });
    const nested = v(s, "nested")!;
    expect(nested.children!.map((c) => [c.name, c.value])).toEqual([["[0]", "1"], ["[1]", "{'k': 1}"]]);
    expect(nested.children![1].children).toEqual([{ name: "'k'", type: "int", value: "1" }]);
    expect(s.stopReason).toBe("start");
    expect(s.status).toBe("paused");
  });
});

describe.skipIf(!hasPython)("Python adapter: breakpoints, resume and stepping on a real recording", () => {
  const code = [
    "def inner(x):", //        1
    "    y = x + 1", //        2
    "    return y", //         3
    "def outer(a):", //        4
    "    b = inner(a)", //     5
    "    return b * 2", //     6
    "items = []", //           7
    "for k in range(3):", //   8
    "    items.append(outer(k))", // 9
    "print(items)", //         10
  ].join("\n") + "\n";

  it("starts at the first breakpoint hit with frames, arguments, scopes and values", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req(code, [bp("b1", 2, { condition: "x == 1" })]), live());
    expect(s).toMatchObject({ status: "paused", stopReason: "b1", location: { line: 2 }, docVersion: 7, mode: "python-replay" });
    expect(s.frames.map((f) => [f.name, f.line, f.current])).toEqual([["inner", 2, true], ["outer", 5, false], ["<module>", 9, false]]);
    expect(s.frames[0].args).toEqual([{ name: "x", value: "1" }]);
    expect(s.frames[1].args).toEqual([{ name: "a", value: "1" }]);
    expect(v(s, "x")).toMatchObject({ value: "1", type: "int", scope: "argument" });
    expect(s.output).toBe("");
    // Another frame's variables.
    const outer = await a.selectFrame("f1");
    expect(outer.frames.find((f) => f.current)?.name).toBe("outer");
    expect(v(outer, "a")?.value).toBe("1");
    expect((await a.getVariables("f0")).find((x) => x.name === "items")).toMatchObject({ scope: "global", value: "[2]" });
    expect(s.notes[0]).toMatch(/^Replay of a recorded run/);
  });

  it("resume goes to the next hit, then to the normal end (completed) with the full output", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s0 = await a.start(req(code, [bp("b1", 2)]), live());
    expect(v(s0, "x")?.value).toBe("0");
    expect(v((await a.resume()), "x")?.value).toBe("1");
    expect(v((await a.resume()), "x")?.value).toBe("2");
    const end = await a.resume();
    expect(end).toMatchObject({ status: "completed", stopReason: "end" });
    expect(end.position).toBe(end.total - 1);
    expect(end.output).toBe("[2, 4, 6]\n");
    expect(end.timeline.length).toBe(end.total);
    expect(end.timeline.filter((e) => e.kind === "call").length).toBe(6);
    // Step back from the end is replay: paused again, one step earlier.
    const back = await a.stepBack();
    expect(back).toMatchObject({ status: "paused", position: end.total - 2 });
  });

  it("step into / over / out follow the recorded call depths", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req(code, [bp("b5", 5, { hitCount: 2 })]), live());
    expect(v(s, "a")?.value).toBe("1");
    const into = await a.stepInto();
    expect(into.frames[0]).toMatchObject({ name: "inner", line: 1 });
    expect(into.frames).toHaveLength(3);
    const out = await a.stepOut();
    expect(out.frames).toHaveLength(2);
    expect(out.location?.line).toBe(6);
    expect(v(out, "b")).toMatchObject({ value: "2", change: "new" });
    await a.stepBack(); await a.stepBack();
    const again = await a.goTo(s.position);
    expect(again.location?.line).toBe(5);
    const over = await a.stepOver();
    expect(over.frames).toHaveLength(2);
    expect(over.location?.line).toBe(6);
    const ret = await a.stepOver();
    expect(ret.frames[0]).toMatchObject({ name: "outer", returnValue: "4" });
    // Out of the main program is refused with a plain note; the position stays.
    const top = await a.goTo(0);
    const refused = await a.stepOut();
    expect(refused.position).toBe(top.position);
    expect(refused.notes.some((n) => n.includes("Already in the main program"))).toBe(true);
    expect((await a.getFrames()).length).toBe(1);
  });

  it("steps out of recursion one frame at a time, showing each return value", async () => {
    const rec = "def fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(fact(4))\n";
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req(rec, [bp("base", 3)]), live());
    expect(s.frames.map((f) => f.name)).toEqual(["fact", "fact", "fact", "fact", "<module>"]);
    expect(v(s, "n")?.value).toBe("1");
    const values: string[] = [];
    let cur = s;
    for (let i = 0; i < 3; i++) {
      cur = await a.stepOut();
      values.push(`${cur.frames.length - 1}:${cur.frames[0].returnValue}`);
    }
    expect(values).toEqual(["3:2", "2:6", "1:24"]);
  });

  it("exception post-mortem: stops at the raise with the diagnosis and the traceback", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const src = "def ratio(a, b):\n    return a / b\nvals = [4, 0]\nprint(ratio(8, vals[0]))\nprint(ratio(1, vals[1]))\n";
    const s = await a.start(req(src, [], { activeFile: "main.py" }), live());
    expect(s).toMatchObject({ status: "paused", stopReason: "exception", location: { line: 2 } });
    expect(s.error).toMatchObject({ type: "ZeroDivisionError", message: "division by zero", location: { line: 2 } });
    expect(s.error!.raw).toBe('Traceback (most recent call last):\n  File "main.py", line 5, in <module>\n  File "main.py", line 2, in ratio\nZeroDivisionError: division by zero');
    expect(typeof s.error!.explanation).toBe("string");
    expect(v(s, "b")?.value).toBe("0");
    expect(s.output).toBe("2.0\n");
    const r = await a.resume();
    expect(r).toMatchObject({ status: "paused", stopReason: "exception" });
    expect(r.position).toBe(r.total - 1);
  });

  it("a sampled loop: the breakpoint step is there, but stepping across the gap is refused with a reason", async () => {
    const loop = "total = 0\nfor i in range(10000):\n    total += i\nprint(total)\n";
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req(loop, [bp("deep", 3, { condition: "i == 7777" })]), live());
    expect(v(s, "i")?.value).toBe("7777");
    expect(s.notes.some((n) => n.startsWith("Loops were sampled"))).toBe(true);
    expect(s.timeline.some((e) => e.kind === "gap")).toBe(true);
    const back = await a.stepBack();
    expect(back.position).toBe(s.position);
    expect(back.stopReason).toBe("gap");
    expect(back.notes.some((n) => n.includes("sampled this stretch"))).toBe(true);
    // The refusal note is one-off.
    expect((await a.goTo(s.position)).notes.some((n) => n.includes("sampled this stretch"))).toBe(false);
  });

  it("logpoints fill logs up to the current step and never stop resume; removed breakpoints stop stopping", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req(code, [bp("log", 2, { logMessage: "x={x}" }), bp("stop", 6)]), live());
    expect(s.stopReason).toBe("stop");
    expect(s.logs).toEqual(["Line 2: x=0"]);
    const r = await a.resume();
    expect(r.logs).toEqual(["Line 2: x=0", "Line 2: x=1"]);
    expect(r.timeline.some((e) => e.kind === "log")).toBe(true);
    await a.setBreakpoints([bp("log", 2, { logMessage: "x={x}" })]);
    const end = await a.resume();
    expect(end.status).toBe("completed");
    expect(end.logs).toHaveLength(3);
    expect(end.notes.some((n) => n.includes("Removed breakpoints"))).toBe(true);
    await a.setBreakpoints([bp("new", 9)]);
    expect((await a.goTo(0)).notes.some((n) => n.includes("next Debug run"))).toBe(true);
  });

  it("marks changed values and notes breakpoints that were never reached", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req("xs = [1, 2]\nxs.append(3)\nd = {'a': xs}\nn = len(xs)\n", [bp("b", 3), bp("never", 2, { condition: "False" })]), live());
    expect(v(s, "xs")).toMatchObject({ value: "[1, 2, 3]", change: "changed" });
    const next = await a.stepInto();
    const d = v(next, "d") as DebugVariable;
    expect(d.change).toBe("new");
    expect(d.children?.[0]).toMatchObject({ name: "'a'", value: "[1, 2, 3]" });
    expect(d.children?.[0].children?.map((c) => c.value)).toEqual(["1", "2", "3"]);
    expect(s.notes).toContain("The breakpoint on line 2 was never reached with its condition true.");
  });

  it("multi-file: breakpoints in a workspace file and the active file map to the right frames", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const files = { "main.py": "stale copy", "helper.py": "def double(v):\n    return v * 2\n" };
    const s = await a.start(req("from helper import double\nx = double(21)\nprint(x)\n", [bp("h", 2, { file: "helper.py" }), bp("m", 3, { file: "main.py" })], { files, activeFile: "main.py" }), live());
    expect(s).toMatchObject({ stopReason: "h", location: { line: 2, file: "helper.py" } });
    expect(s.frames.map((f) => [f.name, f.file])).toEqual([["double", "helper.py"], ["<module>", undefined]]);
    const m = await a.resume();
    expect(m).toMatchObject({ stopReason: "m", location: { line: 3 } });
    expect(m.location?.file).toBeUndefined();
    expect(v(m, "x")?.value).toBe("42");
  });
});

describe.skipIf(!hasPandas)("Python adapter: a real pandas DataFrame (needs pandas in the test Python; set DAILY_PYTHON)", () => {
  it("previews the recorded DataFrame at a breakpoint", async () => {
    const a = new PyDebugAdapter({ trace: cpythonTrace, stop: () => undefined });
    const s = await a.start(req("import pandas as pd\ndf = pd.DataFrame({'a': [1, 2, None], 'b': ['x', 'y', 'z']})\nn = len(df)\n", [bp("b", 3)]), live());
    expect(v(s, "df")?.data).toMatchObject({ kind: "dataframe", shape: [3, 2], columns: ["a", "b"], dtypes: ["float64", expect.any(String)], missing: [1, 0], truncated: false });
    expect(v(s, "df")!.data!.rows![2][0]).toBe("<NA>");
  });
});
