// @vitest-environment node
// Data inspector logic (lib/debug/dataInspect.ts) and the Python adapter's snapshot lookup (lib/debug/pyAdapter.ts
// `snapshotBefore`). The comparisons run on fixture previews shaped like the recorder's; the last block records a real pandas /
// NumPy program in CPython (skipped when the test Python has no pandas).
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  arrayOperands, broadcastAll, broadcastShapes, compareData, detectTransforms, explainBroadcast, formatShape, isPyInspector, missingCounts, previewScope, shapeChange,
} from "../site/lib/debug/dataInspect";
import { PyDebugAdapter } from "../site/lib/debug/pyAdapter";
import type { DebugDataPreview, DebugStartRequest } from "../site/lib/debug/types";
import { TRACE_TIMEOUT_MS, buildTraceProgram, parseTrace, type Trace, type TraceOptions, type traceRun } from "../site/lib/visual/pyTrace";
import { FIRST_RUN_TIMEOUT_MS, type PyResult } from "../site/lib/pyRunner";

const df = (over: Partial<DebugDataPreview>): DebugDataPreview => ({
  kind: "dataframe", shape: [3, 2], columns: ["a", "b"], dtypes: ["int64", "int64"], index: ["0", "1", "2"],
  rows: [["1", "10"], ["2", "20"], ["3", "30"]], missing: [0, 0], truncated: false, ...over,
});

describe("compareData", () => {
  it("finds an added column (assign) and reports the shape change", () => {
    const after = df({ shape: [3, 3], columns: ["a", "b", "c"], dtypes: ["int64", "int64", "int64"], rows: [["1", "10", "11"], ["2", "20", "22"], ["3", "30", "33"]], missing: [0, 0, 0] });
    const d = compareData(df({}), after);
    expect(d.addedColumns).toEqual(["c"]);
    expect(d.removedColumns).toEqual([]);
    expect(d.colsDelta).toBe(1);
    expect(d.rowsDelta).toBe(0);
    expect(d.changedCells).toEqual([]);
    expect(d.same).toBe(false);
  });

  it("finds a removed column and a dtype change", () => {
    const after = df({ shape: [3, 1], columns: ["a"], dtypes: ["float64"], rows: [["1.0"], ["2.0"], ["3.0"]], missing: [0] });
    const d = compareData(df({}), after);
    expect(d.removedColumns).toEqual(["b"]);
    expect(d.dtypeChanges).toEqual([{ column: "a", from: "int64", to: "float64" }]);
    // Same values in another dtype read differently: they count as changed cells (text differs).
    expect(d.changedCells.map((c) => c.after)).toEqual(["1.0", "2.0", "3.0"]);
  });

  it("matches changed cells by index label and column name, not by position", () => {
    const after = df({ index: ["2", "1", "0"], rows: [["3", "30"], ["2", "99"], ["1", "10"]] });
    const d = compareData(df({}), after);
    expect(d.changedCells).toEqual([{ index: "1", column: "b", before: "20", after: "99" }]);
    expect(d.index).toEqual({ added: [], removed: [], reordered: true });
  });

  it("reports index labels added and removed (dropna) and missing counts per column", () => {
    const before = df({ rows: [["1", "<NA>"], ["2", "20"], ["3", "<NA>"]], missing: [0, 2] });
    const after = df({ shape: [1, 2], index: ["1"], rows: [["2", "20"]], missing: [0, 0] });
    const d = compareData(before, after);
    expect(d.rowsDelta).toBe(-2);
    expect(d.index).toEqual({ added: [], removed: ["0", "2"], reordered: false });
    expect(d.missing).toEqual([{ column: "a", before: 0, after: 0 }, { column: "b", before: 2, after: 0 }]);
    expect(d.missingExact).toBe(true);
    expect(d.changedCells).toEqual([]);
  });

  it("does not count NA to NaN as a change, caps the cell list and says when nothing differs", () => {
    expect(compareData(df({ rows: [["1", "<NA>"], ["2", "20"], ["3", "30"]] }), df({ rows: [["1", "nan"], ["2", "20"], ["3", "30"]] })).changedCells).toEqual([]);
    const big = (v: string) => df({ shape: [3, 2], rows: [[v, v], [v, v], [v, v]] });
    const capped = compareData(big("1"), big("2"), 4);
    expect(capped.changedCells).toHaveLength(4);
    expect(capped.changedCellsMore).toBe(2);
    expect(compareData(df({}), df({})).same).toBe(true);
  });

  it("compares Series (one column named by the series) and notes a kind change", () => {
    const s = (rows: string[][], name = "a"): DebugDataPreview => ({ kind: "series", shape: [rows.length], dtype: "int64", columns: [name], index: rows.map((_, i) => String(i)), rows, truncated: false });
    const d = compareData(s([["1"], ["2"]]), s([["1"], ["5"]]));
    expect(d.changedCells).toEqual([{ index: "1", column: "a", before: "2", after: "5" }]);
    expect(missingCounts(s([["<NA>"], ["2"]]))).toEqual({ counts: [1], exact: false });
    expect(compareData(df({}), s([["1"]])).kindChanged).toEqual({ from: "dataframe", to: "series" });
  });

  it("labels the comparison scope precisely", () => {
    expect(previewScope("dataframe")).toBe("Compared within the recorded preview (first 10 rows × 8 columns)");
    expect(formatShape([3])).toBe("(3,)");
    expect(formatShape([2, 4])).toBe("(2, 4)");
  });
});

describe("detectTransforms", () => {
  it("names known pandas methods on the line, in order, ignoring strings and comments", () => {
    expect(detectTransforms("df = df.assign(total=df.qty * df.price)")).toEqual(["assign"]);
    expect(detectTransforms("out = pd.merge(a, b, on='id').groupby('k').sum()")).toEqual(["merge", "groupby"]);
    expect(detectTransforms("x = df.query('a.merge(1) > 0')  # dropna() later")).toEqual(["query"]);
    expect(detectTransforms("s = ', '.join(names)")).toEqual(["join"]);
    expect(detectTransforms("total = join(a, b)")).toEqual([]);
    expect(detectTransforms("df.sort_values('a').astype(float).melt()")).toEqual(["sort_values", "astype", "melt"]);
  });
});

describe("NumPy shapes", () => {
  it("broadcasts by NumPy's rules", () => {
    expect(broadcastShapes([3, 1], [4])).toEqual({ ok: true, shape: [3, 4] });
    expect(broadcastShapes([2, 3], [2, 3])).toEqual({ ok: true, shape: [2, 3] });
    expect(broadcastShapes([5, 1, 4], [3, 1])).toEqual({ ok: true, shape: [5, 3, 4] });
    expect(broadcastShapes([], [2, 2])).toEqual({ ok: true, shape: [2, 2] });
    expect(broadcastAll([[3, 1], [1, 4], [4]])).toEqual({ ok: true, shape: [3, 4] });
  });

  it("explains incompatible shapes with the clashing axis", () => {
    const r = broadcastShapes([2, 3], [4]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.axisFromEnd).toBe(0);
      expect(r.sizes).toEqual([3, 4]);
      expect(r.reason).toContain("last axis");
    }
    expect(explainBroadcast([2, 3], [4]).at(-1)).toContain("neither is 1");
    expect(explainBroadcast([3, 1], [4])[0]).toContain("Align the shapes on the right");
  });

  it("classifies shape changes and finds array operands on the right-hand side", () => {
    expect(shapeChange([2, 3], [3, 2])).toBe("transpose");
    expect(shapeChange([6], [2, 3])).toBe("reshape");
    expect(shapeChange([6], [7])).toBe("resize");
    expect(shapeChange([2, 2], [2, 2])).toBe("same");
    const arrays = [{ name: "a", shape: [3, 1] }, { name: "b", shape: [4] }, { name: "c", shape: [9] }];
    expect(arrayOperands("c = a + b", arrays).map((o) => o.name)).toEqual(["a", "b"]);
    expect(arrayOperands("a += b", arrays).map((o) => o.name)).toEqual(["a", "b"]);
    expect(arrayOperands("print(a == c)", arrays).map((o) => o.name)).toEqual(["a", "c"]);
  });
});

/* ───────────── adapter snapshot lookup ───────────── */

const live = () => new AbortController().signal;
const req = (source: string): DebugStartRequest => ({ source, docVersion: 1, breakpoints: [] });
const canned = (t: Trace) => (async () => ({ trace: t, result: { ok: true, stdout: "", ms: 1 } })) as unknown as typeof traceRun;

describe("PyDebugAdapter.startTimeoutMs", () => {
  it("allows the cold first-run download plus margin (the session waits the larger of this and its own limit)", () => {
    // No worker has run in this test process, so Python is not warm.
    expect(new PyDebugAdapter({ stop: () => undefined }).startTimeoutMs()).toBe(FIRST_RUN_TIMEOUT_MS + 10_000);
    expect(TRACE_TIMEOUT_MS + 10_000).toBeLessThan(FIRST_RUN_TIMEOUT_MS + 10_000);
  });
});

describe("PyDebugAdapter.snapshotBefore", () => {
  // x: 1 → 1 → 2 in the module; f() has its own x that must not be mixed with the module's.
  const t: Trace = {
    ok: true, stdout: "", truncated: false, stat: { loopDepth: 0, recursive: [], loops: 0 },
    vals: [{ k: "int", r: "1" }, { k: "int", r: "2" }, { k: "int", r: "7" }, { k: "list", r: "[0, 1, …]", t: "list", n: 40, items: [0, 1], more: true }],
    steps: [
      { ev: "line", line: 1, out: 0, frames: [{ fn: "<module>", line: 1, vars: {} }] },
      { ev: "line", line: 2, out: 0, frames: [{ fn: "<module>", line: 2, vars: { x: 0 } }] },
      { ev: "line", line: 3, out: 0, frames: [{ fn: "<module>", line: 3, vars: { x: 0, xs: 3 } }] },
      { ev: "call", line: 8, out: 0, frames: [{ fn: "<module>", line: 3, vars: { x: 0, xs: 3 } }, { fn: "f", line: 8, vars: {} }] },
      { ev: "line", line: 9, out: 0, frames: [{ fn: "<module>", line: 3, vars: { x: 0, xs: 3 } }, { fn: "f", line: 9, vars: { x: 2 } }] },
      { ev: "line", line: 4, out: 0, frames: [{ fn: "<module>", line: 4, vars: { x: 1, xs: 3 } }] },
    ],
  };

  it("is detected as an inspector and finds the closest and the last different snapshot in the same frame", async () => {
    const a = new PyDebugAdapter({ trace: canned(t), stop: () => undefined });
    expect(isPyInspector(a)).toBe(true);
    await a.start(req("x = 1"), live());
    const s = await a.goTo(5);
    expect(s.variables.find((v) => v.name === "xs")).toMatchObject({ truncated: true, size: 40 });
    const near = a.snapshotBefore("x", 5);
    expect(near).toMatchObject({ step: 4, line: 3 });
    // The module frame at step 4 is frame f0 (outermost); its x was 1 at the call step.
    expect(near!.variable.value).toBe("1");
    const changed = a.snapshotBefore("x", 5, undefined, { changedOnly: true });
    expect(changed).toMatchObject({ step: 4, variable: { value: "1" } });
    // Only module-level lines (depth 1) count as lines that ran; f()'s line 9 belongs to another frame.
    expect(changed!.ranLines).toEqual([{ line: 3 }]);
    expect(a.snapshotBefore("x", 1)).toBeNull();
  });

  it("stays inside the activation of an inner frame", async () => {
    const a = new PyDebugAdapter({ trace: canned(t), stop: () => undefined });
    await a.start(req("x = 1"), live());
    // f's x at step 4 has no earlier snapshot inside f (the call step had no x), even though the module had an x.
    expect(a.snapshotBefore("x", 4, "f1")).toBeNull();
    expect(a.snapshotBefore("x", 4, "f0")).toMatchObject({ step: 3, variable: { value: "1" } });
  });
});

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPandas = spawnSync(PYTHON, ["--version"]).status === 0 && spawnSync(PYTHON, ["-c", "import pandas, numpy"]).status === 0;

describe.skipIf(!hasPandas)("real pandas / NumPy recording (CPython)", () => {
  const root = mkdtempSync(path.join(tmpdir(), "dfdatainspect-"));
  let n = 0;
  const cpython = (async (code: string, _stdin?: string, _run?: unknown, options?: Partial<TraceOptions>) => {
    const prog = path.join(root, `p${++n}.py`);
    writeFileSync(prog, buildTraceProgram(code, options ?? {}));
    const r = spawnSync(PYTHON, ["-I", prog], { cwd: root, encoding: "utf8", timeout: 120_000, maxBuffer: 1 << 28 });
    return { trace: parseTrace(r.stdout), result: { ok: true, stdout: "", ms: 1 } as PyResult };
  }) as unknown as typeof traceRun;

  it("finds the column added by assign and names the method on the line that ran", async () => {
    const code = [
      "import pandas as pd", //                                           1
      "df = pd.DataFrame({'qty': [2, 1, None], 'price': [3, 4, 5]})", // 2
      "df = df.assign(total=df.qty * df.price)", //                     3
      "print(len(df))", //                                               4
    ].join("\n");
    const a = new PyDebugAdapter({ trace: cpython, stop: () => undefined });
    const s = await a.start({ source: code, docVersion: 1, breakpoints: [{ id: "b", line: 4, enabled: true }] }, live());
    expect(s.location?.line).toBe(4);
    const now = s.variables.find((v) => v.name === "df")!;
    const before = a.snapshotBefore("df", s.position)!;
    expect(before.line).toBe(3);
    const d = compareData(before.variable.data!, now.data!);
    expect(d.addedColumns).toEqual(["total"]);
    expect(d.missing.find((m) => m.column === "total")?.after).toBe(1);
    expect(before.ranLines.flatMap((l) => detectTransforms(code.split("\n")[l.line - 1]))).toEqual(["assign"]);
  });

  it("records shapes the broadcasting explainer can use", async () => {
    const code = ["import numpy as np", "a = np.arange(3).reshape(3, 1)", "b = np.arange(4)", "c = a + b", "print(c.shape)"].join("\n");
    const a = new PyDebugAdapter({ trace: cpython, stop: () => undefined });
    const s = await a.start({ source: code, docVersion: 1, breakpoints: [{ id: "b", line: 4, enabled: true }] }, live());
    const arrays = s.variables.filter((v) => v.data?.kind === "ndarray").map((v) => ({ name: v.name, shape: v.data!.shape }));
    const ops = arrayOperands(code.split("\n")[3], arrays);
    expect(ops.map((o) => formatShape(o.shape))).toEqual(["(3, 1)", "(4,)"]);
    expect(broadcastAll(ops.map((o) => o.shape))).toEqual({ ok: true, shape: [3, 4] });
  });
});
