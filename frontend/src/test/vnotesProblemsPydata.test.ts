// @vitest-environment node
// Visual Notes (Agent C): Pandas/NumPy before → after visuals. The inputs come from pydata-visuals.ts (the exercises' own visible
// test data); every output in pydata-verified.json was produced by running the exercise's reference solution in CPython with
// pandas + numpy (scripts/vnotes_pydata_verify.py). This test checks the stored JSON against the spec and, when a Python with pandas and numpy
// is available, re-runs the solutions and compares. Point VNOTES_PYTHON at such an interpreter, e.g. the scratch venv:
//   python3 -m venv /tmp/vn-venv && /tmp/vn-venv/bin/pip install pandas==2.3.3 numpy
//   VNOTES_PYTHON=/tmp/vn-venv/bin/python npx vitest run src/test/vnotesProblemsPydata.test.ts      (compare)
//   VNOTES_WRITE=1 VNOTES_PYTHON=/tmp/vn-venv/bin/python npx vitest run src/test/vnotesProblemsPydata.test.ts   (regenerate)
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PYDATA_VISUALS } from "../site/content/vnotes/problems/pydata-visuals";
import verified from "../site/content/vnotes/problems/pydata-verified.json";
import { pydataBlocks } from "../site/lib/vnotes/problems/pyNote";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const mdFiles = Object.keys(import.meta.glob("../site/content/python/*.md")).map((p) => p.split("/").pop()!.replace(/\.md$/, ""));
const DATA = mdFiles.filter((s) => s.startsWith("pandas-") || s.startsWith("numpy-")).sort();
type Out = { kind: string; columns?: string[]; rows?: unknown[][]; values?: unknown[] };
const V = verified as unknown as { python: string; pandas: string; numpy: string; exercises: Record<string, { inputs: Record<string, Out>; results: { call: string; output: Out }[] }> };

function pandasPython(): { bin: string | null; reason: string } {
  for (const bin of [process.env.VNOTES_PYTHON, "python3"].filter(Boolean) as string[]) {
    try {
      execFileSync(bin, ["-c", "import pandas, numpy"], { stdio: "ignore" });
      return { bin, reason: "" };
    } catch { /* try the next one */ }
  }
  return { bin: null, reason: "no Python with pandas+numpy (set VNOTES_PYTHON); stored JSON checked against the spec only" };
}
const PY = pandasPython();

describe("Pandas/NumPy visual specs", () => {
  it("one spec per pandas-/numpy- exercise (16)", () => {
    expect(DATA).toHaveLength(16);
    expect(Object.keys(PYDATA_VISUALS).sort()).toEqual(DATA);
  });

  it("the stored CPython run matches the spec: same exercises, calls, input shapes; versions recorded", () => {
    expect(V.python).toMatch(/^3\.\d+/);
    expect(V.pandas).toMatch(/^\d+\.\d+/);
    expect(V.numpy).toMatch(/^\d+\.\d+/);
    expect(Object.keys(V.exercises).sort()).toEqual(DATA);
    for (const [slug, spec] of Object.entries(PYDATA_VISUALS)) {
      const run = V.exercises[slug];
      expect(run.results.map((r) => r.call)).toEqual(spec.visuals.map((v) => v.call));
      for (const i of spec.inputs) {
        const shown = run.inputs[i.name];
        if (i.kind === "dataframe") expect(shown).toMatchObject({ kind: "dataframe", columns: i.columns, rows: expect.any(Array) });
        if (i.kind === "dataframe") expect(shown.rows).toHaveLength(i.rows.length);
        else expect(shown).toMatchObject({ kind: "array", values: i.values });
      }
      for (const r of run.results) expect(["dataframe", "array"]).toContain(r.output.kind);
      expect(pydataBlocks(slug), slug).not.toBeNull();
    }
  });

  it("outputs agree with the exercises' own visible-test expectations (spot checks)", () => {
    const out = (slug: string, i = 0) => V.exercises[slug].results[i].output;
    expect(out("pandas-groupby-agg").rows!.map((r) => r[0])).toEqual(["B", "A", "C"]);
    expect(out("pandas-group-share-transform").rows!.map((r) => r[5])).toEqual([1, 1, 2, 1]);
    expect(out("pandas-monthly-pivot")).toMatchObject({ columns: ["category", "2024-01", "2024-02"], rows: [["books", 12, 5], ["toys", 0, 7]] });
    expect(out("pandas-rolling-store-average").rows!.map((r) => r[3])).toEqual(["10.0", "15.0", "40.0", "50.0", "75.0"]);
    expect(out("numpy-group-sum-bincount").values).toEqual([4, 0, 4, 0]);
    expect(out("numpy-vectorised-zscore").values).toEqual([...Array(9).fill(false), true]);
  });

  it.skipIf(!PY.bin)(`equals a fresh CPython run of the reference solutions${PY.bin ? "" : ` (skipped: ${PY.reason})`}`, () => {
    const out = JSON.parse(execFileSync(PY.bin!, [here("../../scripts/vnotes_pydata_verify.py"), here("../site/content/python")], { input: JSON.stringify(PYDATA_VISUALS), maxBuffer: 16 << 20 }).toString());
    if (process.env.VNOTES_WRITE) writeFileSync(here("../site/content/vnotes/problems/pydata-verified.json"), `${JSON.stringify(out, null, 1)}\n`);
    expect(out.exercises).toEqual(V.exercises);
    console.info(`pydata verified with Python ${out.python}, pandas ${out.pandas}, numpy ${out.numpy}`);
  }, 120_000);
});
