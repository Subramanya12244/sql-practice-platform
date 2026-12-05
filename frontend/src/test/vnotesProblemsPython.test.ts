// @vitest-environment node
// Visual Notes (Agent C): Python problem notes for all 170 exercises. The prerender-safe note (task null) must never contain
// the reference solution, hidden tests or explanation (PY-015); the with-solution note adds them as spoiler sections.
// Execution traces (py-traces.json) are re-generated with the local CPython and compared.
// Regenerate list metadata and traces:  VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsPython.test.ts
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { parseExercise, redactExercise, type PyExercise } from "../site/lib/pyExercises";
import type { PythonTask } from "../site/lib/tasks";
import { metaOf, type TraceBlock, type VisualNote } from "../site/lib/vnotes/types";
import { PY_REQUIRED_SECTIONS, buildPythonNote, exampleBlocks, pySubjectOf, pythonFlow, type PyTrace } from "../site/lib/vnotes/problems/pyNote";
import { loadPythonTrace, pythonProvider } from "../site/lib/vnotes/providers/python";
import storedMeta from "../site/content/vnotes/problems/py-meta.json";
import storedTraces from "../site/content/vnotes/problems/py-traces.json";

const raw = import.meta.glob("../site/content/python/*.md", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const exercises: PyExercise[] = Object.entries(raw).map(([p, text]) => parseExercise(text, p.split("/").pop()!.replace(/\.md$/, ""))).sort((a, b) => a.slug.localeCompare(b.slug));
const notes = new Map<string, VisualNote>();
const TRACES = (storedTraces as unknown as { python: string; traces: Record<string, PyTrace>; skipped: Record<string, string> });
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

function python(): string | null {
  try {
    execFileSync("python3", ["-c", "import sys; assert sys.version_info >= (3, 10)"], { stdio: "ignore" });
    return "python3";
  } catch {
    return null;
  }
}
const PY = python();

beforeAll(() => {
  for (const e of exercises) notes.set(e.slug, buildPythonNote(redactExercise(e), null));
  if (process.env.VNOTES_WRITE) {
    writeFileSync(here("../site/content/vnotes/problems/py-meta.json"), `${JSON.stringify(exercises.map((e) => metaOf(notes.get(e.slug)!)))}\n`);
    if (PY) {
      const out = execFileSync(PY, [here("../../scripts/vnotes_py_traces.py"), here("../site/content/python")], { env: { ...process.env, PYTHONHASHSEED: "0" }, maxBuffer: 64 << 20 }).toString();
      writeFileSync(here("../site/content/vnotes/problems/py-traces.json"), `${JSON.stringify(JSON.parse(out))}\n`);
    }
  }
});

describe("Python problem notes (170), prerender-safe (task null)", () => {
  it("one note per exercise with the subject mapping", () => {
    expect(notes.size).toBe(170);
    const subjects: Record<string, number> = {};
    for (const e of exercises) {
      const n = notes.get(e.slug)!;
      expect(n).toMatchObject({ id: `python:${e.slug}`, kind: "python", title: e.title, source: { problemSlug: e.slug } });
      subjects[n.subject] = (subjects[n.subject] ?? 0) + 1;
    }
    console.info("Python note subjects", subjects);
    // 4 of the 28 etl exercises are pandas-* (prefix wins).
    expect(subjects).toEqual({ pandas: 12, numpy: 4, "data-engineering": 24, python: 130 });
    expect(pySubjectOf({ slug: "pandas-x", category: "etl" })).toBe("pandas");
  });

  it("contains no reference solution, hidden tests or explanation (PY-015), even when the caller passes an unredacted exercise", () => {
    for (const e of exercises) {
      const t = e.task!;
      expect(t, e.slug).toBeTruthy();
      for (const note of [notes.get(e.slug)!, buildPythonNote(e, null)]) {
        const json = JSON.stringify(note);
        expect(json.includes(JSON.stringify(t.solution.trim()).slice(1, -1)), `${e.slug} solution`).toBe(false);
        if (t.hidden && t.hidden.trim().length > 20) expect(json.includes(JSON.stringify(t.hidden.trim()).slice(1, -1)), `${e.slug} hidden`).toBe(false);
        if (t.explanation && t.explanation.trim().length > 20) expect(json.includes(JSON.stringify(t.explanation.trim()).slice(1, -1)), `${e.slug} explanation`).toBe(false);
        expect(note.sections.some((s) => s.spoiler || ["solution", "explanation", "logic"].includes(s.id))).toBe(false);
        expect(json.includes('"type":"trace"')).toBe(false);
      }
    }
  });

  it("required sections and honest status", () => {
    const counts: Record<string, number> = {};
    for (const n of notes.values()) {
      const key = `${n.subject}:${n.validation.status}`;
      counts[key] = (counts[key] ?? 0) + 1;
      const ids = new Set(n.sections.map((s) => s.id));
      if (n.validation.status === "complete") {
        expect(PY_REQUIRED_SECTIONS.every((s) => ids.has(s)), n.id).toBe(true);
        expect(n.validation.missing).toEqual([]);
      } else expect(n.validation.missing.length, n.id).toBeGreaterThan(0);
      if (n.subject === "pandas" || n.subject === "numpy") expect(ids.has("visual"), n.id).toBe(true);
    }
    console.info("Python note status", counts);
    expect(Object.entries(counts).filter(([k]) => !k.endsWith(":complete"))).toEqual([]);
  });

  it("every note is specific: statement and approach differ between exercises", () => {
    const keys = [...notes.values()].map((n) => JSON.stringify(n.sections.filter((s) => s.id === "problem" || s.id === "approach")));
    expect(new Set(keys).size).toBe(170);
  });

  it("examples: 'call -> result' lines become a table, anything else stays text", () => {
    expect(exampleBlocks("```\nf([1, 2])  ->  3\nf([])  ->  0\n```")).toEqual([{ type: "table", columns: ["Call", "Returns"], rows: [["f([1, 2])", "3"], ["f([])", "0"]], caption: "From the exercise's Examples section." }]);
    expect(exampleBlocks("```\np = P([1]); p.peek()  ->  1; next(p)  ->  1\n```")[0].type).toBe("code");
    const tables = [...notes.values()].filter((n) => n.sections.find((s) => s.id === "examples")!.blocks.some((b) => b.type === "table")).length;
    console.info(`examples as table: ${tables} of 170`);
  });

  it("list() metadata equals metaOf(note); load() returns the redacted note", async () => {
    expect(await pythonProvider.list()).toEqual(exercises.map((e) => metaOf(notes.get(e.slug)!)));
    expect(storedMeta).toHaveLength(170);
    for (const slug of ["average-ignoring-none", "pandas-groupby-agg", "numpy-moving-sum", "apply-cdc-change-log"]) expect(await pythonProvider.load(slug)).toEqual(notes.get(slug));
    expect(await pythonProvider.load("nope")).toBeNull();
    expect(await pythonProvider.load("../x")).toBeNull();
  });
});

describe("Python problem notes with the full task (browser path)", () => {
  it("adds the solution and explanation as spoilers, and the logic visual for Python subjects", async () => {
    let flows = 0;
    let traces = 0;
    for (const e of exercises) {
      const task = e.task as PythonTask;
      const n = buildPythonNote(redactExercise(e), task, { trace: await loadPythonTrace(e.slug) });
      const sol = n.sections.find((s) => s.id === "solution")!;
      expect(sol.spoiler).toBe(true);
      expect(sol.blocks[0]).toMatchObject({ type: "code", lang: "python", spoiler: true, code: task.solution.replace(/\s+$/, "") });
      if (task.explanation?.trim()) expect(n.sections.find((s) => s.id === "explanation")?.spoiler).toBe(true);
      const logic = n.sections.find((s) => s.id === "logic");
      if (n.subject === "pandas" || n.subject === "numpy") expect(logic).toBeUndefined();
      else if (logic) {
        expect(logic.spoiler).toBe(true);
        if (logic.blocks.some((b) => b.type === "flow")) flows++;
        const tr = logic.blocks.find((b): b is TraceBlock => b.type === "trace");
        if (tr) {
          traces++;
          const lines = tr.code.split("\n").length;
          for (const s of tr.steps) expect(s.line, e.slug).toBeLessThanOrEqual(lines);
        }
      }
    }
    console.info(`logic visuals: ${flows} control-flow diagrams, ${traces} traces`);
    expect(traces).toBe(Object.keys(TRACES.traces).length);
  });

  it("control flow comes from the solution's own statements", () => {
    const f = pythonFlow("def f(xs):\n    total = 0\n    for x in xs:\n        if x > 0:\n            total += x\n    return total\n")!;
    expect(f.nodes.map((n) => n.label)).toEqual(["def f(xs)", "for x in xs", "if x > 0", "return total"]);
    expect(f.edges).toContainEqual({ from: "n2", to: "n1", label: "next item", dashed: true });
  });
});

describe("execution traces (py-traces.json)", () => {
  it("cover only plain-Python exercises and reference real solution lines", () => {
    const bySlug = new Map(exercises.map((e) => [e.slug, e]));
    for (const [slug, t] of Object.entries(TRACES.traces)) {
      const e = bySlug.get(slug)!;
      expect(e, slug).toBeDefined();
      expect(slug.startsWith("pandas-") || slug.startsWith("numpy-")).toBe(false);
      // ast.unparse normalises spacing and quotes, so compare without them.
      const norm = (x: string) => x.replace(/\s+/g, "").replace(/"/g, "'");
      expect(norm(e.task!.tests).includes(norm(t.call)), `${slug}: call comes from the visible tests`).toBe(true);
      const lines = e.task!.solution.split("\n").length;
      for (const s of t.steps) expect(s.line).toBeLessThanOrEqual(lines);
    }
    console.info(`traces: ${Object.keys(TRACES.traces).length}, skipped: ${Object.keys(TRACES.skipped).length} (Python ${TRACES.python})`);
  });

  it.skipIf(!PY)("equal a fresh CPython run (skipped when no python3 >= 3.10 is on PATH)", () => {
    const out = JSON.parse(execFileSync(PY!, [here("../../scripts/vnotes_py_traces.py"), here("../site/content/python")], { env: { ...process.env, PYTHONHASHSEED: "0" }, maxBuffer: 64 << 20 }).toString());
    if (out.python.split(".").slice(0, 2).join(".") !== TRACES.python.split(".").slice(0, 2).join(".")) {
      console.info(`trace comparison skipped: stored with Python ${TRACES.python}, local is ${out.python} (line events differ between versions)`);
      return;
    }
    expect(out.traces).toEqual(TRACES.traces);
  }, 120_000);
});
