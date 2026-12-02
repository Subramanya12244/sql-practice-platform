// @vitest-environment node
// PY-015: the prerendered HTML of /practice/python/<slug> (page text plus the embedded page JSON) must not carry the reference
// solution, the hidden tests or the solution explanation. Grading stays in the browser: the full task is fetched on the client
// from the exercise's own lazy chunk, and a task that was redacted can never be graded (it must not report a pass).
// Real content (all 150 exercises) and real CPython for the graded round trip; the server renderer is the app's own entry-server.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadAllExercises, loadExerciseTask, redactExercise, redactPageData } from "../site/lib/pyExercises";
import { runPythonTask } from "../site/lib/tasks";
import { friendlyPyError } from "../site/lib/pyErrors";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const hasPython = spawnSync(PYTHON, ["--version"]).status === 0;
const hasNumpy = hasPython && spawnSync(PYTHON, ["-c", "import numpy, pandas"]).status === 0;

/** What build-site.mjs writes into the page: the same escaping, the same JSON. */
const embed = (page: unknown) => JSON.stringify(page).replace(/</g, "\\u003c");

const run = async (code: string, tests?: string) => {
  const r = spawnSync(PYTHON, ["-I", "-c", `${code}\n${tests ?? ""}`], { encoding: "utf8", timeout: 30_000 });
  if (r.status === 0) return { ok: true, stdout: r.stdout, ms: 1 };
  return { ok: false, stdout: r.stdout, phase: "tests" as const, error: friendlyPyError(r.stderr).split("\n").slice(-16).join("\n").trim(), ms: 1 };
};

describe("PY-015 redaction of the page data", () => {
  it("removes solution, hidden tests and explanation from every one of the 150 exercises, keeps what the page shows", async () => {
    const all = await loadAllExercises();
    expect(all.length).toBeGreaterThanOrEqual(150);
    for (const ex of all) {
      expect(ex.task, ex.slug).not.toBeNull();
      const t = ex.task!;
      expect(t.solution.length, `${ex.slug}: has a solution`).toBeGreaterThan(10);
      expect(t.hidden?.length ?? 0, `${ex.slug}: has hidden tests`).toBeGreaterThan(10);
      const red = redactExercise(ex);
      expect(red.task?.redacted).toBe(true);
      expect(red.task?.starter).toBe(t.starter);
      expect(red.task?.tests).toBe(t.tests);
      expect(red.task?.instructions).toBe(t.instructions);
      expect(red.body).toBe(ex.body);
      const html = embed({ data: { exercise: red } });
      expect(html.includes(JSON.stringify(t.solution).slice(1, -1)), `${ex.slug}: solution is in the page data`).toBe(false);
      expect(html.includes(JSON.stringify(t.hidden).slice(1, -1)), `${ex.slug}: hidden tests are in the page data`).toBe(false);
      if (t.explanation) expect(html.includes(JSON.stringify(t.explanation).slice(1, -1)), `${ex.slug}: explanation is in the page data`).toBe(false);
      expect("hidden" in (red.task ?? {})).toBe(false);
      // the original is untouched (the client keeps using full tasks after client-side navigation)
      expect(t.hidden).toBeTruthy();
    }
  });

  it("redactPageData only touches the exercise and returns other pages unchanged", async () => {
    const [ex] = await loadAllExercises();
    const page = { notes: [1], exercise: ex };
    const red = redactPageData(page);
    expect(red.notes).toBe(page.notes);
    expect(red.exercise?.task?.redacted).toBe(true);
    const other = { notes: [1] };
    expect(redactPageData(other)).toBe(other);
    expect(redactExercise({ ...ex, task: null }).task).toBeNull();
  });
});

describe("PY-015 grading stays in the browser", () => {
  it("fetches the full task of one exercise lazily, and null for an unknown slug", async () => {
    const t = await loadExerciseTask("chunk-generator");
    expect(t?.redacted).toBeUndefined();
    expect(t?.hidden).toContain("chunked");
    expect(t?.solution).toContain("def chunked");
    expect(t?.explanation).toBeTruthy();
    expect(await loadExerciseTask("no-such-exercise")).toBeNull();
  });

  it("a redacted task is never graded: it cannot report a pass, and the interpreter is not even asked", async () => {
    const [ex] = await loadAllExercises();
    const red = redactExercise(ex).task!;
    let calls = 0;
    const r = await runPythonTask(red, ex.task!.solution, async () => { calls++; return { ok: true, stdout: "", ms: 1 }; }, { count: true });
    expect(r.ok).toBe(false);
    expect(r.phase).toBe("stopped"); // not an attempt: nothing is recorded
    expect(r.message).toMatch(/loading/i);
    expect(calls).toBe(0);
  });

  it.skipIf(!hasNumpy)("round trip: a learner on a redacted page gets the full task, the reference passes visible and hidden, the starter fails", async () => {
    // Python practice pages that need packages are covered by the sweep test; this checks the flow for several different shapes.
    for (const slug of ["chunk-generator", "cart-line-total", "idempotent-batch-ledger", "numpy-vectorised-zscore"]) {
      const full = await loadExerciseTask(slug);
      expect(full, slug).not.toBeNull();
      const ok = await runPythonTask(full!, full!.solution, run, { count: true });
      expect(ok, slug).toMatchObject({ ok: true, message: "All visible and hidden tests passed." });
      const bad = await runPythonTask(full!, full!.starter, run, { count: true });
      expect(bad.ok, slug).toBe(false);
    }
  });
});

describe("PY-015 the prerendered page", () => {
  it("contains neither the solution nor the hidden tests (server renderer + the page JSON the build embeds)", async () => {
    const { setJsonFetcher, render } = await import("../site/entry-server");
    const root = path.resolve(__dirname, "../..");
    setJsonFetcher(async (p: string) => JSON.parse(readFileSync(path.join(root, "public", p), "utf8")));
    const full = (await loadAllExercises()).find((e) => e.slug === "apply-cdc-change-log")!;
    const { html, page } = await render("/practice/python/apply-cdc-change-log");
    const doc = html + embed(page);
    // A line that the page legitimately shows (the starter's signature, a visible assert) proves nothing: pick lines only the secrets have.
    const shown = [full.task!.starter, full.task!.tests, full.task!.instructions, full.body].join("\n");
    for (const secret of [full.task!.solution, full.task!.hidden!, full.task!.explanation!]) {
      const lines = secret.split("\n").map((l) => l.trim()).filter((l) => l.length >= 25 && !shown.includes(l));
      expect(lines.length, "the secret must have a line the page does not show").toBeGreaterThan(0);
      for (const l of lines.slice(0, 4)) {
        expect(doc).not.toContain(l);
        expect(doc).not.toContain(JSON.stringify(l).slice(1, -1));
      }
    }
    expect(page.data.exercise?.task?.redacted).toBe(true);
    // what the page is for is still there
    expect(doc).toContain(full.title);
    expect(doc).toContain(JSON.stringify(full.task!.tests).slice(1, 41));
  }, 60_000);
});
