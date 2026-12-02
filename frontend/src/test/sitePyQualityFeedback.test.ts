// @vitest-environment node
// PY-016: a failed visible `assert A == B` must tell the learner what A was (the value their code returned). The grading harness
// (lib/tasks.ts countingHarness) is run in REAL CPython and its output goes through the app's own readCounts, runPythonTask and
// friendlyPyError, so the message is the one the learner reads. Nothing is mocked except the interpreter process boundary.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { countingHarness, readCounts, runPythonTask, type PythonTask } from "../site/lib/tasks";
import { friendlyPyError } from "../site/lib/pyErrors";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;

/** Same contract as runPython: code then tests in one namespace; the error text is cleaned by the app's friendlyPyError. */
const run = async (code: string, tests?: string) => {
  const r = spawnSync(PYTHON, ["-I", "-c", `${code}\n${tests ?? ""}`], { encoding: "utf8", timeout: 20_000 });
  if (r.status === 0) return { ok: true, stdout: r.stdout, ms: 1 };
  return { ok: false, stdout: r.stdout, phase: "tests" as const, error: friendlyPyError(r.stderr).split("\n").slice(-16).join("\n").trim(), ms: 1 };
};

const task = (tests: string, hidden?: string): PythonTask => ({ id: "t", title: "t", type: "python", instructions: "", starter: "", solution: "", tests, hidden });
const check = (code: string, t: PythonTask) => runPythonTask(t, code, run, { count: true });

describe.skipIf(!hasPython)("PY-016 failure feedback shows the value the code returned", () => {
  const WRONG = "def cart_total(items):\n    return 0\n";
  const TEST = "assert cart_total([{'price': 2.5, 'qty': 4}, {'price': 1.99, 'qty': 1}]) == 11.99\n";

  it("names the returned value in the message the learner reads", async () => {
    const r = await check(WRONG, task(TEST));
    expect(r.ok).toBe(false);
    expect(r.message).toContain("assert cart_total(");
    expect(r.message).toMatch(/\bgot 0\b/);
  });

  it("records the value on the failure entry for the Tests tab", async () => {
    const r = await check(WRONG, task(TEST));
    expect(r.counts?.visible.failures[0].got).toBe("0");
    expect(r.counts?.visible.failures[0].error).toContain("got 0");
  });

  it("evaluates the left side exactly once (no repeated side effects)", async () => {
    const code = "calls = []\ndef f():\n    calls.append(1)\n    return len(calls)\n";
    const r = await check(code, task("assert f() == 5\nassert calls == [1]\n"));
    expect(r.message).toMatch(/\bgot 1\b/);
    // the second assert still saw a single call: the first one ran f() once
    expect(r.counts?.visible.failures).toHaveLength(1);
  });

  it("shows the repr, so strings and None are unambiguous", async () => {
    expect((await check("def f(): return 'a'\n", task("assert f() == 'b'\n"))).message).toContain("got 'a'");
    expect((await check("def f(): return None\n", task("assert f() == 1\n"))).message).toContain("got None");
  });

  it("keeps the learner-facing line short: one line, long values cut", async () => {
    const r = await check("def f(): return list(range(500))\n", task("assert f() == []\n"));
    const line = r.message.split("\n")[0];
    expect(line.length).toBeLessThan(400);
    expect(r.message).toContain("...");
    const df = await check("def f(): return 'x\\ny'\n", task("assert f() == ''\n"));
    expect(df.message).not.toContain("\n");
  });

  it("keeps an author's own assertion message exactly", async () => {
    const r = await check("def f(): return 0\n", task("assert f() == 42, 'expected 42 but got 0'\n"));
    expect(r.message).toBe("A test failed: expected 42 but got 0");
  });

  it("leaves other assertions and errors unchanged", async () => {
    const r1 = await check("def f(): return 0\n", task("assert f() > 3\n"));
    expect(r1.message).toBe("A test failed: assert f() > 3");
    const r2 = await check("def f(): return {}['k']\n", task("assert f() == 1\n"));
    expect(r2.message).toMatch(/^A test raised:/);
    expect(r2.message).not.toMatch(/\bgot\b/);
  });

  it("passing still passes, and the counts line still parses", async () => {
    const r = await check("def f(): return 1\n", task("assert f() == 1\n", "assert f() + 1 == 2\n"));
    expect(r.ok).toBe(true);
    expect(r.counts?.visible).toEqual({ passed: 1, total: 1, failures: [] });
  });

  it("never reports a returned value for hidden tests", async () => {
    const r = await check("def f(x): return 1 if x == 1 else 0\n", task("assert f(1) == 1\n", "assert f(2) == 7\n"));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/fails a hidden test/);
    expect(r.message).not.toMatch(/got/);
    const hidden = r.counts?.hidden.failures[0];
    expect(hidden?.got).toBeUndefined();
    expect(hidden?.test).toBe("");
  });

  it("harness output is parseable with a returned value that contains the marker's neighbours", () => {
    const h = countingHarness([{ name: "visible", src: "assert 1 == 2" }]);
    const out = spawnSync(PYTHON, ["-I", "-c", h], { encoding: "utf8" });
    expect(readCounts(out.stdout).counts?.visible.failures[0].got).toBe("1");
  });
});
