/**
 * Test explorer (src/site/lib/testExplorer, components/editorTools/TestsTool.tsx): Python per-test splitting on sample test sources,
 * the per-test harness run in CPython (when available) the way the worker runs it, rerun-failed selection and merging, hidden-test
 * non-disclosure, SQL checks derived from SubmitResult, the store, and the panel's states.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildCaseHarness, CASE_MARK, DONE_MARK, fromTaskCounts, mergeRerun, parseCaseOutput, planPythonTests, runPythonTests, selectFailed, splitPythonTests, toTestRun, type RunPy,
} from "../site/lib/testExplorer/pyTests";
import { sqlChecksFromSubmit } from "../site/lib/testExplorer/sqlChecks";
import { __clearTestStore, getTestResults, publishTestResults, publishTestSpec } from "../site/lib/testExplorer/store";
import { tally, type TestRun } from "../site/lib/testExplorer/types";
import TestsTool, { programFor } from "../site/components/editorTools/TestsTool";
import type { ToolPanelProps } from "../site/lib/editorTools/types";
import type { SubmitResult } from "../types";

afterEach(() => { cleanup(); __clearTestStore(); });

/* ───────────── splitting (pure) ───────────── */

describe("splitPythonTests", () => {
  it("splits top-level asserts and keeps setup lines in order", () => {
    const s = splitPythonTests("from math import isclose\nassert add(1, 2) == 3\nx = 5\nassert add(x, 1) == 6  # inline comment\n");
    expect(s.separable).toBe(true);
    expect(s.tests).toBe(2);
    expect(s.segments.map((g) => [g.kind, g.line])).toEqual([["setup", 1], ["assert", 2], ["setup", 3], ["assert", 4]]);
    expect(s.segments[1].name).toBe("assert add(1, 2) == 3");
  });

  it("keeps a multi-line assert (brackets, strings with # and quotes, backslash) as one test", () => {
    const src = [
      "assert f([1,",
      "          2]) == [2,",
      "                  4]",
      "assert g('a # not a comment', \"it's\") == \\",
      "    'x'",
      'assert h("""line one',
      'assert inside a string',
      '""") == 1',
    ].join("\n");
    const s = splitPythonTests(src);
    expect(s.segments.map((g) => g.line)).toEqual([1, 4, 6]);
    expect(s.segments.every((g) => g.kind === "assert")).toBe(true);
    expect(s.segments[0].name).toBe("assert f([1, 2]) == [2, 4]");
  });

  it("finds def test_* functions (with decorators) and loops containing asserts", () => {
    const src = [
      "import functools",
      "",
      "def helper(v):",
      "    return v * 2",
      "",
      "@functools.lru_cache",
      "def test_double():",
      "    assert helper(2) == 4",
      "",
      "def test_zero():",
      "    assert helper(0) == 0",
      "for n in range(3):",
      "    assert helper(n) == n * 2",
      "try:",
      "    assert helper(1) == 2",
      "except NameError:",
      "    pass",
    ].join("\n");
    const s = splitPythonTests(src);
    expect(s.segments.map((g) => g.kind)).toEqual(["setup", "setup", "def", "def", "block", "block"]);
    expect(s.segments[2]).toMatchObject({ fn: "test_double", line: 6, name: "test_double" });
    expect(s.segments[2].src.startsWith("@functools.lru_cache\ndef test_double")).toBe(true);
    expect(s.segments[4].name).toBe("for n in range(3) (block)");
    // except clause stays with its try
    expect(s.segments[5].src).toContain("except NameError");
  });

  it("falls back to one test when nothing is separable, and to none for empty source", () => {
    const s = splitPythonTests("def check():\n    assert 1 == 1\ncheck()\n");
    expect(s).toMatchObject({ separable: false, tests: 1 });
    expect(s.segments[0]).toMatchObject({ kind: "block", name: "All tests", line: 1 });
    expect(splitPythonTests("  \n# only a comment\n")).toMatchObject({ tests: 0, segments: [] });
  });
});

/* ───────────── plan, hidden names, harness shape ───────────── */

describe("planPythonTests and the harness text", () => {
  const spec = { tests: "assert f(1) == 1\nassert f(2) == 4", hidden: "SECRET = 41\nassert f(SECRET) == 1681" };

  it("names hidden tests by number only and keeps ids stable per source", () => {
    const plan = planPythonTests(spec);
    expect(plan.cases.map((c) => [c.id, c.name])).toEqual([["visible:1", "assert f(1) == 1"], ["visible:2", "assert f(2) == 4"], ["hidden:1", "Hidden test 1"]]);
    expect(planPythonTests(spec).key).toBe(plan.key);
    expect(planPythonTests({ ...spec, tests: "assert f(1) == 1" }).key).not.toBe(plan.key);
  });

  it("runs every setup step but only the selected tests when rerunning", () => {
    const plan = planPythonTests(spec);
    const h = buildCaseHarness(plan, ["visible:2"]);
    expect(h).toContain("f(2) == 4");
    expect(h).not.toContain("f(1) == 1");
    expect(h).toContain("SECRET = 41"); // hidden setup still runs (hidden tests are not selected, so nothing of them is reported)
    expect(h).not.toContain("f(SECRET)");
  });
});

/* ───────────── CPython: the harness really runs each test on its own ───────────── */

const hasPython = spawnSync("python3", ["--version"]).status === 0;

/** Run code then tests in one namespace, like lib/pyodide.worker.ts does. */
function cpython(code: string, tests: string): Awaited<ReturnType<RunPy>> {
  const dir = mkdtempSync(join(tmpdir(), "df-tests-"));
  const driver = join(dir, "driver.py");
  writeFileSync(join(dir, "code.py"), code);
  writeFileSync(join(dir, "tests.py"), tests);
  writeFileSync(driver, [
    "import sys",
    "ns = {'__name__': '__main__'}",
    `d = ${JSON.stringify(dir)}`,
    "phase = 'code'",
    "try:",
    "    exec(compile(open(d + '/code.py').read(), '<exec>', 'exec'), ns)",
    "    phase = 'tests'",
    "    exec(compile(open(d + '/tests.py').read(), '<exec>', 'exec'), ns)",
    "except BaseException as e:",
    "    sys.stdout.flush()",
    "    print('PHASE=' + phase + ' ' + type(e).__name__ + ': ' + str(e), file=sys.stderr)",
    "    sys.exit(1)",
  ].join("\n"));
  const r = spawnSync("python3", ["-I", driver], { encoding: "utf8", timeout: 60_000 });
  const ok = r.status === 0;
  const phase = ok ? undefined : /PHASE=(\w+)/.exec(r.stderr)?.[1];
  return { ok, stdout: r.stdout, error: ok ? undefined : r.stderr, phase, ms: 1 };
}

const runCpy: RunPy = async (code, tests) => cpython(code, tests ?? "");

describe.skipIf(!hasPython)("per-test harness in CPython", () => {
  const code = "def square(x):\n    if x < 0:\n        raise ValueError('negative')\n    return x * x\n";
  const spec = {
    tests: [
      "assert square(2) == 4",
      "assert square(3) == 10",
      "print('hello from the tests')",
      "assert square(-1) == 1",
      "def test_big():",
      "    assert square(10) == 100",
      "    assert square(11) == 120",
    ].join("\n"),
    hidden: "SECRET_VALUE = 7\nassert square(SECRET_VALUE) == 50\nassert square(0) == 0",
  };

  it("reports every test, one failure does not hide the rest, with expected vs got and durations", async () => {
    const run = await runPythonTests(spec, { code }, { run: runCpy });
    expect(run.status).toBe("failed");
    expect(run.cases.map((c) => [c.id, c.status])).toEqual([
      ["visible:1", "passed"], ["visible:2", "failed"], ["visible:3", "error"], ["visible:4", "failed"], ["hidden:1", "failed"], ["hidden:2", "passed"],
    ]);
    const v2 = run.cases[1];
    expect(v2).toMatchObject({ expected: "10", actual: "9" });
    expect(v2.message).toMatch(/^AssertionError/);
    expect(run.cases[2].message).toBe("ValueError: negative");
    expect(run.cases[3].message).toMatch(/test line 7/);
    expect(run.cases.every((c) => typeof c.durationMs === "number")).toBe(true);
    expect(run.output).toBe("hello from the tests");
    expect(tally(run.cases)).toMatchObject({ passed: 2, failed: 4 });
  });

  it("never carries hidden source, values or messages", async () => {
    const run = await runPythonTests(spec, { code }, { run: runCpy });
    const hidden = run.cases.filter((c) => c.hidden);
    expect(hidden.map((c) => c.name)).toEqual(["Hidden test 1", "Hidden test 2"]);
    for (const c of hidden) expect(Object.keys(c).sort()).toEqual(["durationMs", "hidden", "id", "name", "status"]);
    // Timing fields are numbers that can contain 49 or 50 by chance (e.g. the run's timestamp); leave them out of the scan.
    const scanned = JSON.stringify(run, (k, v) => (k === "at" || k === "durationMs" ? undefined : v));
    expect(scanned).not.toMatch(/SECRET|49|50/);
  });

  it("rerun failed runs only those tests and merges into the earlier run", async () => {
    const first = await runPythonTests(spec, { code }, { run: runCpy });
    const failed = selectFailed(first);
    expect(failed).toEqual(["visible:2", "visible:3", "visible:4", "hidden:1"]);
    const fixed = "def square(x):\n    return x * x if x != 3 else 10\n";
    const again = await runPythonTests(spec, { code: fixed }, { run: runCpy, only: failed });
    expect(again.scope).toBe("failed");
    expect(again.cases.map((c) => c.id)).toEqual(failed);
    const merged = mergeRerun(first, again);
    expect(merged.cases.map((c) => [c.id, c.status])).toEqual([
      ["visible:1", "passed"], ["visible:2", "passed"], ["visible:3", "passed"], ["visible:4", "failed"], ["hidden:1", "failed"], ["hidden:2", "passed"],
    ]);
  });

  it("reports the learner's own error before the tests as a run error", async () => {
    const run = await runPythonTests(spec, { code: "raise RuntimeError('boom')" }, { run: runCpy });
    expect(run.status).toBe("error");
    expect(run.error).toMatch(/before the tests ran/);
    expect(run.cases.every((c) => c.status === "notRun")).toBe(true);
  });

  it("reports a failing setup line without stopping later tests", async () => {
    const run = await runPythonTests({ tests: "x = undefined_name\nassert square(1) == 1" }, { code }, { run: runCpy });
    expect(run.setupErrors?.[0]).toMatch(/Setup line 1 raised NameError/);
    expect(run.cases[0].status).toBe("passed");
  });
});

/* ───────────── output parsing and run phases (no Python needed) ───────────── */

describe("toTestRun", () => {
  const plan = planPythonTests({ tests: "assert a()\nassert b()" });
  it("reads markers anywhere on a line and marks missing tests as not run", () => {
    const stdout = `printed${CASE_MARK}{"id":"visible:1","s":"passed","ms":0.4}\n${DONE_MARK}\n`;
    const p = parseCaseOutput(stdout);
    expect(p.done).toBe(true);
    expect(p.output).toBe("printed");
    const run = toTestRun(plan, { ok: true, stdout, ms: 3 });
    expect(run.cases.map((c) => c.status)).toEqual(["passed", "notRun"]);
    expect(run.status).toBe("passed");
  });
  it("turns timeout, stop and load phases into a plain-words run error", () => {
    expect(toTestRun(plan, { ok: false, stdout: "", phase: "timeout", error: "Timed out after 10 s.", ms: 10_000 })).toMatchObject({ status: "error", error: "Timed out after 10 s." });
    expect(toTestRun(plan, { ok: false, stdout: "", phase: "stopped", ms: 1 }).error).toMatch(/Stopped/);
    expect(toTestRun(plan, { ok: false, stdout: "", phase: "load", error: "Python could not start.", ms: 1 }).error).toBe("Python could not start.");
    expect(toTestRun(plan, { ok: true, stdout: "", ms: 1 }).error).toMatch(/ended before/);
  });
});

describe("fromTaskCounts (host's graded run)", () => {
  it("lists visible failures, counts passes and hidden results without detail", () => {
    const run = fromTaskCounts({ ok: false, message: "x", ms: 12, counts: { visible: { passed: 3, total: 4, failures: [{ test: "assert f(2) == 5", error: "AssertionError: got 4", got: "4" }] }, hidden: { passed: 1, total: 2, failures: [{ test: "", error: "AssertionError" }] } } });
    expect(run.granularity).toBe("summary");
    expect(tally(run.cases)).toMatchObject({ passed: 4, failed: 2 });
    const hidden = run.cases.filter((c) => c.hidden);
    expect(hidden.every((c) => !c.message && !c.actual)).toBe(true);
  });
});

/* ───────────── SQL checks ───────────── */

const base: SubmitResult = { correct: false, message: "Not quite right.", feedback: [], level_changed: false };

describe("sqlChecksFromSubmit", () => {
  it("all checks pass, order and hidden only when the exercise has them", () => {
    const r = sqlChecksFromSubmit({ ...base, correct: true, message: "Correct", your_row_count: 3, expected_row_count: 3 }, { sortRequired: true, hasHidden: true });
    expect(r.cases.map((c) => [c.name, c.status])).toEqual([["Result shape (columns)", "passed"], ["Row set", "passed"], ["Row order", "passed"], ["Hidden data check", "passed"]]);
    expect(sqlChecksFromSubmit({ ...base, correct: true }).cases.map((c) => c.id)).toEqual(["sql:columns", "sql:rows"]);
  });

  it("a column mismatch stops later checks", () => {
    const r = sqlChecksFromSubmit({ ...base, feedback: ["Check your column names and column order.", "Your columns: a", "Expected columns: a, b"] });
    expect(r.cases.map((c) => c.status)).toEqual(["failed", "notRun"]);
    expect(r.cases[0].notes).toEqual(["Your columns: a", "Expected columns: a, b"]);
  });

  it("row-set failure carries the bounded visible diff", () => {
    const diff = { columns: ["id"], missing: [[2]], extra: [[9], [10]], missingCount: 1, extraCount: 2 };
    const r = sqlChecksFromSubmit({ ...base, your_row_count: 4, expected_row_count: 3, diff, diagnosis: [{ kind: "extra_rows", message: "Your result has 2 rows the expected one does not." }] }, { sortRequired: true });
    expect(r.cases.find((c) => c.id === "sql:rows")).toMatchObject({ status: "failed", diff, message: "Your query returned 4 rows; 3 expected. 1 missing, 2 extra." });
    expect(r.cases.find((c) => c.id === "sql:order")?.status).toBe("notRun");
  });

  it("order failure only when rows match", () => {
    const r = sqlChecksFromSubmit({ ...base, your_row_count: 2, expected_row_count: 2, diff: { columns: ["id"], missing: [], extra: [], missingCount: 0, extraCount: 0 }, feedback: ["The rows are right, but the order is not.", "Expected order: ORDER BY id"] }, { sortRequired: true });
    expect(r.cases.map((c) => c.status)).toEqual(["passed", "passed", "failed"]);
  });

  it("hidden failure reveals status only, never the grader's hidden feedback", () => {
    const r = sqlChecksFromSubmit({ ...base, hidden_failed: true, message: "Matches the sample data, but fails a hidden test case.", feedback: ["On the hidden test data: missing row (id=4242, name='Zed')"], diagnosis: [{ kind: "missing_rows", message: "missing row (id=4242, name='Zed')" }] }, { hasHidden: true });
    expect(r.cases.map((c) => c.status)).toEqual(["passed", "passed", "failed"]);
    expect(JSON.stringify(r)).not.toMatch(/4242|Zed/);
  });

  it("a query error is a run error with every check not run", () => {
    const r = sqlChecksFromSubmit({ ...base, message: "Your query has an error.", feedback: ['column "nam" does not exist'] });
    expect(r).toMatchObject({ status: "error", error: 'Your query has an error: column "nam" does not exist' });
    expect(r.cases.every((c) => c.status === "notRun")).toBe(true);
  });
});

/* ───────────── store ───────────── */

describe("store", () => {
  it("keeps results per document and clears with null", () => {
    const run: TestRun = { language: "sql", status: "passed", cases: [], granularity: "per-test", at: 1 };
    publishTestResults("q1", run);
    expect(getTestResults("q1")).toBe(run);
    expect(getTestResults("q2")).toBeNull();
    publishTestResults("q1", null);
    expect(getTestResults("q1")).toBeNull();
  });
});

/* ───────────── panel ───────────── */

function props(extra: Partial<ToolPanelProps> = {}): ToolPanelProps {
  return { host: "python", language: "python", editorApi: null, source: "def f(x):\n    return x", docKey: "py:demo", onClose: () => {}, ...extra };
}

describe("TestsTool", () => {
  it("empty state, with the Run tests action only when tests are shared", () => {
    render(<TestsTool {...props()} />);
    expect(screen.getByText("Run the tests to see results here")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Run tests/ })).toBeNull();
    act(() => publishTestSpec("py:demo", { tests: "assert f(1) == 1" }));
    expect(screen.getByRole("button", { name: /Run tests/ })).toBeTruthy();
  });

  it("unsupported state on an editor without tests", () => {
    render(<TestsTool {...props({ host: "workspace" })} />);
    expect(screen.getByText("This editor has no tests.")).toBeTruthy();
  });

  it("summary bar is a live region, rows have text status and expandable details; hidden rows show name and status only", () => {
    publishTestResults("py:demo", {
      language: "python", status: "failed", granularity: "per-test", at: 1, durationMs: 42, planKey: "k", cases: [
        { id: "visible:1", name: "assert f(1) == 1", status: "passed", durationMs: 1 },
        { id: "visible:2", name: "assert f(2) == 5", status: "failed", message: "AssertionError", expected: "5", actual: "2", durationMs: 2 },
        // A hidden case that (wrongly) carries detail must still render name + status only.
        { id: "hidden:1", name: "Hidden test 1", status: "failed", hidden: true, message: "SECRET leak", expected: "999", actual: "998" },
      ],
    });
    render(<TestsTool {...props()} />);
    const status = screen.getAllByRole("status")[0];
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe("1 passed, 2 failed · 42 ms");
    const list = screen.getByRole("list", { name: "Test results" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-status"))).toEqual(["passed", "failed", "failed"]);
    expect(within(items[0]).getByText("Passed")).toBeTruthy();
    const toggle = within(items[1]).getByRole("button", { name: /assert f\(2\) == 5/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(items[1]).getByText("Expected")).toBeTruthy();
    expect(within(items[1]).getByText("2")).toBeTruthy();
    expect(within(items[2]).queryByRole("button")).toBeNull();
    expect(document.body.textContent).not.toMatch(/SECRET|999|998/);
  });

  it("Rerun failed runs only the failed tests through the runner and publishes the merged result (no grading path)", async () => {
    const spec = { tests: "assert f(1) == 1\nassert f(2) == 5" };
    const plan = planPythonTests(spec);
    publishTestSpec("py:demo", spec);
    publishTestResults("py:demo", { language: "python", status: "failed", granularity: "per-test", at: 1, planKey: plan.key, cases: [
      { id: "visible:1", name: "assert f(1) == 1", status: "passed" },
      { id: "visible:2", name: "assert f(2) == 5", status: "failed", message: "AssertionError" },
    ] });
    const runPython = vi.fn(async (_code: string, tests?: string) => ({ ok: true, stdout: `${CASE_MARK}{"id":"visible:2","s":"passed","ms":1}\n${DONE_MARK}\n`, ms: 5, tests }));
    vi.doMock("../site/lib/pyRunner", () => ({ runPython, stopPython: vi.fn(), isPythonWarmed: () => true, PY_TIMEOUT_MS: 10_000, FIRST_RUN_TIMEOUT_MS: 90_000 }));
    render(<TestsTool {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: /Rerun failed/ }));
    await waitFor(() => expect(getTestResults("py:demo")?.status).toBe("passed"));
    expect(runPython).toHaveBeenCalledTimes(1);
    const harness = runPython.mock.calls[0][1] as string;
    expect(harness).toContain("f(2) == 5");
    expect(harness).not.toContain("f(1) == 1");
    expect(getTestResults("py:demo")?.cases.map((c) => c.status)).toEqual(["passed", "passed"]);
    vi.doUnmock("../site/lib/pyRunner");
  });

  it("SQL: Debug this calls the host's debug action from a failed check", () => {
    const debug = vi.fn();
    publishTestResults("q:7", sqlChecksFromSubmit({ ...base, your_row_count: 1, expected_row_count: 2, diff: { columns: ["id"], missing: [[2]], extra: [], missingCount: 1, extraCount: 0 } }));
    render(<TestsTool {...props({ host: "practice", language: "sql", docKey: "q:7", actions: { debug } })} />);
    fireEvent.click(screen.getByRole("button", { name: /Row set/ }));
    expect(screen.getByRole("table", { name: "Missing from your result" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Debug this" }));
    expect(debug).toHaveBeenCalledTimes(1);
  });

  it("programFor uses the graded file with the unsaved editor text", () => {
    const spec = { tests: "" };
    expect(programFor(spec, { source: "new", files: { "solution.py": "old", "util.py": "u" }, activeFile: "solution.py" })).toEqual({ code: "new", files: { "util.py": "u" } });
    expect(programFor(spec, { source: "x = 1" })).toEqual({ code: "x = 1" });
  });
});
