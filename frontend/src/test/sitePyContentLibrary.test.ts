// @vitest-environment node
// PY-012 (pandas/NumPy problems), PY-018 (money not as floats), PY-019 (early stages have enough warm-up problems).
// Every new or migrated problem is executed for real: reference solution + visible + hidden tests pass, the starter fails.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getExerciseStage, parseExercise } from "../site/lib/pyExercises";

const venvPython = path.resolve(__dirname, "../../../.venv-daily/bin/python");
const PYTHON = process.env.DAILY_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");
const files = Object.entries(import.meta.glob<string>("../site/content/python/*.md", { eager: true, query: "?raw", import: "default" }));
const all = files.map(([p, raw]) => parseExercise(raw, p.split("/").pop()!.replace(/\.md$/, "")));
const num = (code: string) => Number(code.replace("PY-", ""));
const run = (code: string) => {
  const r = spawnSync(PYTHON, ["-c", code], { encoding: "utf8", timeout: 60_000 });
  return { ok: r.status === 0, err: (r.stderr || r.stdout || "").trim().split("\n").slice(-1)[0] };
};
const uses = (e: (typeof all)[number], re: RegExp) => re.test(e.task!.solution);

describe("PY-012: pandas and NumPy practice", () => {
  const lib = all.filter((e) => uses(e, /^\s*(import|from) (pandas|numpy)\b/m));
  it("has 14 or more problems that really use pandas or NumPy (it was 4 of 150)", () => {
    expect(lib.length).toBeGreaterThanOrEqual(14);
    expect(all.filter((e) => e.topic === "python-pandas").length).toBeGreaterThanOrEqual(10);
    expect(all.filter((e) => e.topic === "python-numpy").length).toBeGreaterThanOrEqual(4);
  });
  it("covers the requested themes: dtypes, merge validation, groupby/transform, dedupe, resample, idempotent writes", () => {
    const slugs = all.map((e) => e.slug).join(" ");
    for (const s of ["fix-dtypes", "merge-validate", "group-share-transform", "dedupe-latest", "daily-resample", "idempotent-upsert"]) expect(slugs, s).toContain(s);
  });
  it("every new problem has hidden tests with boundary cases (an empty input or an error path) and its own assertions", () => {
    for (const e of all.filter((x) => num(x.code) >= 151)) {
      const hidden = e.task!.hidden ?? "";
      expect(hidden.split("\n").filter((l) => /assert|raise|except/.test(l)).length, e.slug).toBeGreaterThanOrEqual(5);
      expect(/iloc\[0:0\]|\[\]|empty|ValueError|\(\)|\{\}/.test(hidden), `${e.slug} has no boundary case`).toBe(true);
    }
  });
});

describe("PY-018: money is not taught as floats", () => {
  it("has several Decimal or integer-cents problems, and the migrated reconciliation problems use Decimal", () => {
    expect(all.filter((e) => uses(e, /Decimal|cents/)).length).toBeGreaterThanOrEqual(6);
    for (const slug of ["cart-line-total", "sales-by-month", "currency-normalise-orders"]) {
      const e = all.find((x) => x.slug === slug)!;
      expect(e.task!.solution, slug).toMatch(/Decimal/);
      expect(e.task!.solution, slug).not.toMatch(/round\(/);
    }
  });
  it("the migrated solutions round half up on exact decimal values (float round(1.005, 2) gives 1.0)", () => {
    const cart = all.find((x) => x.slug === "cart-line-total")!.task!;
    const month = all.find((x) => x.slug === "sales-by-month")!.task!;
    expect(run(`${cart.solution}\nassert cart_total([{'price': 1.005, 'qty': 1}]) == 1.01\nassert cart_total([{'price': 0.285, 'qty': 1}]) == 0.29`).err).toBe("");
    expect(run(`${month.solution}\nassert monthly_totals([('2024-01-01', 1.005)]) == {'2024-01': 1.01}`).err).toBe("");
  });
  it("the python-variables-data-types note tells the learner to keep money as Decimal or cents", () => {
    const note = Object.values(import.meta.glob<string>("../site/content/notes/python/python-variables-data-types.md", { eager: true, query: "?raw", import: "default" }))[0];
    expect(note).toMatch(/### Money/);
    expect(note).toMatch(/integer cents/);
  });
});

describe("PY-019: warm-up problems in the thin stages", () => {
  it("stages 1, 5, 6 and 10 each have at least 5 problems (they had 4, 3, 4, 3)", () => {
    for (const st of [1, 5, 6, 10]) expect(all.filter((e) => getExerciseStage(e) === st).length, `stage ${st}`).toBeGreaterThanOrEqual(5);
  });
});

describe("new and migrated problems run for real", () => {
  const targets = all.filter((e) => num(e.code) >= 151 || ["cart-line-total", "sales-by-month", "currency-normalise-orders"].includes(e.slug));
  it("covers 23 problems", () => expect(targets.length).toBe(23));
  it("reference solution passes visible + hidden tests, and the starter fails", () => {
    const bad: string[] = [];
    for (const e of targets) {
      const t = e.task!;
      const good = run(`${t.solution}\n${t.tests}\n${t.hidden ?? ""}`);
      if (!good.ok) bad.push(`${e.slug}: solution fails: ${good.err}`);
      if (run(`${t.starter}\n${t.tests}`).ok) bad.push(`${e.slug}: starter passes`);
    }
    expect(bad).toEqual([]);
  }, 600_000);
});
