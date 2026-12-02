// @vitest-environment node
// PY-005 / PY-006: the hidden tests must kill the known boundary mutants, and the VISIBLE tests of PY-130 must kill trivial
// implementations. Every mutant is a one-line change to the reference solution, run in REAL CPython with the app's own counting
// harness (the same wrapper the Check button uses). Nothing is mocked.
//
//   DAILY_PYTHON=/path/to/venv/bin/python   interpreter with numpy (content/daily/requirements.txt)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseExercise } from "../site/lib/pyExercises";
import { countingHarness } from "../site/lib/tasks";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;
const hasNumpy = hasPython && spawnSync(PYTHON, ["-c", "import numpy"]).status === 0;

const load = (slug: string) => {
  const ex = parseExercise(readFileSync(path.resolve(__dirname, `../site/content/python/${slug}.md`), "utf8"), slug);
  if (!ex.task) throw new Error(`${slug}: no task`);
  return ex.task;
};

/** Does `code` pass the groups? Same harness as the Check button. */
function passes(code: string, groups: { name: "visible" | "hidden"; src: string }[]): boolean {
  const r = spawnSync(PYTHON, ["-I", "-c", `${code}\n${countingHarness(groups)}`], { encoding: "utf8", timeout: 30_000 });
  return r.status === 0;
}

/** Replace exactly one occurrence of `from`; a mutant that changes nothing would pass for the wrong reason. */
function mutate(src: string, from: string, to: string): string {
  expect(src.split(from).length - 1, `"${from}" must occur once in the reference solution`).toBe(1);
  return src.replace(from, to);
}

interface Case { slug: string; id: string; needsNumpy?: boolean; mutants: [name: string, from: string, to: string][] }
const CASES: Case[] = [
  {
    slug: "chunk-generator", id: "PY-002",
    mutants: [
      ["size=1 raises (size < 1 -> size <= 1)", "size < 1", "size <= 1"],
      ["size=1 raises (size < 1 -> size < 2)", "size < 1", "size < 2"],
    ],
  },
  {
    slug: "lowest-stock-items", id: "PY-043",
    mutants: [["k=1 returns nothing (k <= 0 -> k <= 1)", "k <= 0", "k <= 1"]],
  },
  {
    slug: "timed-step-decorator", id: "PY-107",
    mutants: [
      ["clock() + start instead of clock() - start (both tests start the clock at 0)", "clock() - start", "clock() + start"],
      ["rounds to 2 places", "round(clock() - start, 3)", "round(clock() - start, 2)"],
      ["rounds to 4 places", "round(clock() - start, 3)", "round(clock() - start, 4)"],
    ],
  },
  {
    slug: "numpy-vectorised-zscore", id: "PY-011", needsNumpy: true,
    mutants: [
      ["value exactly at the threshold is flagged (> -> >=)", "> threshold", ">= threshold"],
      ["a standard deviation of exactly 1 is treated as constant (s == 0 -> s == 1)", "s == 0", "s == 1"],
      ["default threshold 4 instead of 3", "threshold: float = 3.0", "threshold: float = 4.0"],
      ["default threshold 2 instead of 3", "threshold: float = 3.0", "threshold: float = 2.0"],
    ],
  },
];

for (const c of CASES) {
  describe.skipIf(!hasPython || (c.needsNumpy && !hasNumpy))(`PY-005 ${c.id} ${c.slug}`, () => {
    const task = load(c.slug);
    const all = [{ name: "visible" as const, src: task.tests }, { name: "hidden" as const, src: task.hidden ?? "" }];
    it("the reference solution still passes visible and hidden tests", () => {
      expect(passes(task.solution, all)).toBe(true);
    });
    it.each(c.mutants)("a wrong solution fails: %s", (_name, from, to) => {
      expect(passes(mutate(task.solution, from, to), all)).toBe(false);
    });
  });
}

// PY-006: the visible test is what the learner sees on a plain run; it must not pass when the digest is a constant or the raw rows.
describe.skipIf(!hasPython)("PY-006 PY-130 visible tests reject trivial implementations", () => {
  const task = load("idempotent-batch-ledger");
  const visible = [{ name: "visible" as const, src: task.tests }];
  const DIGEST = "h = _digest(rows)";
  it("the reference solution passes the visible tests", () => {
    expect(passes(task.solution, visible)).toBe(true);
  });
  it.each(["[]", "{}", "0", "''", "True", "False", "()", "rows"])("a digest of %s fails the visible tests", (value) => {
    expect(passes(mutate(task.solution, DIGEST, `h = ${value}`), visible)).toBe(false);
  });
});
