/**
 * Python problem note builder (Agent C): `buildPythonNote(exercise, task | null, extras?)`. Pure.
 * - task null (provider load, prerender): only the exercise's public Markdown sections are used, never `exercise.task`
 *   (which may still hold the solution when the caller did not redact). No solution, hidden tests or explanation (PY-015).
 * - task given (browser, after `loadExerciseTask(slug)`): adds the reference solution (spoiler), its explanation (spoiler)
 *   and the logic visual (control flow from the solution's structure + an execution trace precomputed in CPython).
 * Pandas/NumPy notes carry before → after visuals whose outputs were produced by running the reference solution in CPython
 * (pydata-verified.json); they show data, not code, so they are in the prerendered note too.
 */
import type { PyExercise } from "../../pyExercises";
import type { PythonTask } from "../../tasks";
import type { ArrayBlock, Cell, CodeAnnotation, DataFrameBlock, FlowBlock, FlowEdge, FlowNode, NoteBlock, NoteSection, NoteSubject, Operand, TraceBlock, VisualNote } from "../types";
import { noteId } from "../types";
import { sections as mdSections } from "../../notes/content";
import { PYDATA_VISUALS, type PyDataSpec } from "../../../content/vnotes/problems/pydata-visuals";
import verified from "../../../content/vnotes/problems/pydata-verified.json";
import { clip, inline, mdBlocks, mdParts, plain, step } from "./md";

/** Subject of an exercise. Decision recorded in docs/roadmap/VISUAL_NOTES_C_NOTES.md: prefix first, then category. */
export function pySubjectOf(e: Pick<PyExercise, "slug" | "category">): NoteSubject {
  if (e.slug.startsWith("pandas-")) return "pandas";
  if (e.slug.startsWith("numpy-")) return "numpy";
  if (e.category === "etl") return "data-engineering";
  return "python";
}

export interface PyTrace { call: string; result: string; steps: { line: number; vars: Record<string, string>; note?: string }[]; totalSteps: number }
export interface PyNoteExtras { trace?: PyTrace | null }

type VerifiedOut =
  | { kind: "dataframe"; columns: string[]; index: Cell[]; index_name: string | null; rows: Cell[][]; dtypes: string[] }
  | { kind: "array"; values: (number | boolean)[] | (number | boolean)[][]; dtype: string; shape: number[] }
  | { kind: "value"; repr: string };
interface VerifiedFile { python: string; pandas: string; numpy: string; exercises: Record<string, { inputs: Record<string, VerifiedOut>; results: { call: string; output: VerifiedOut }[] }> }
const VERIFIED = verified as unknown as VerifiedFile;

export const PY_REQUIRED_SECTIONS = ["problem", "objective", "concepts", "data", "approach", "examples", "mistakes", "takeaways"] as const;

function operand(v: VerifiedOut, name?: string): Operand | null {
  if (v.kind === "dataframe") {
    const b: DataFrameBlock = { type: "dataframe", columns: v.columns, index: v.index, rows: v.rows, dtypes: v.dtypes };
    if (name) b.name = name;
    if (v.index_name) b.caption = `index: \`${v.index_name}\``;
    return b;
  }
  if (v.kind === "array") {
    const num = (x: number | boolean) => (typeof x === "boolean" ? (x ? 1 : 0) : x);
    const values = (Array.isArray(v.values[0]) ? (v.values as (number | boolean)[][]).map((r) => r.map(num)) : (v.values as (number | boolean)[]).map(num)) as ArrayBlock["values"];
    const b: ArrayBlock = { type: "array", values, dtype: v.dtype, caption: `shape (${v.shape.join(", ")}${v.shape.length === 1 ? "," : ""})${v.dtype === "bool" ? " · 1 = True, 0 = False" : ""}` };
    if (name) b.name = name;
    return b;
  }
  return null;
}

/** Before → operation → after blocks from the verified CPython run, or null when the spec or its verified run is missing. */
export function pydataBlocks(slug: string, spec: PyDataSpec | undefined = PYDATA_VISUALS[slug], run = VERIFIED.exercises[slug]): NoteBlock[] | null {
  if (!spec || !run || run.results.length !== spec.visuals.length) return null;
  const inputs = spec.inputs.map((i) => operand(run.inputs[i.name], i.name)).filter((x): x is Operand => !!x);
  if (inputs.length !== spec.inputs.length) return null;
  const blocks: NoteBlock[] = [];
  spec.visuals.forEach((vis, i) => {
    const r = run.results[i];
    const out = r && r.call === vis.call ? operand(r.output) : null;
    if (out) blocks.push({ type: "transform", inputs, op: vis.op, opLang: "python", output: out, caption: vis.caption });
  });
  return blocks.length === spec.visuals.length ? blocks : null;
}

/** "call  ->  result" lines → a two-column table; anything else stays a text block. */
export function exampleBlocks(md: string): NoteBlock[] {
  const out: NoteBlock[] = [];
  for (const part of mdParts(md)) {
    if (part.kind !== "code") { out.push(...mdBlocks(part.kind === "para" ? part.text : "")); continue; }
    const lines: string[] = [];
    for (const raw of part.code.split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      if (/^->/.test(l) && lines.length) lines[lines.length - 1] += `  ${l}`;
      else lines.push(l);
    }
    const arrows = lines.map((l) => l.split(/\s+->\s+/));
    if (lines.length && arrows.every((a) => a.length === 2 && a[0] && a[1])) {
      out.push({ type: "table", columns: ["Call", "Returns"], rows: arrows.map((a) => [a[0], a[1]]), caption: "From the exercise's Examples section." });
    } else out.push({ type: "code", lang: "text", code: part.code, caption: "From the exercise's Examples section." });
  }
  return out.filter((b) => b.type !== "prose" || b.md);
}

/** Hints that name a wrong way to do it ("not truthiness", "avoid …", "instead of …"). */
const CAUTION = /\b(not|don't|do not|never|avoid|instead|rather than|beware|careful)\b/i;

/** Python solution: line notes from the code structure. */
export function annotatePython(code: string): CodeAnnotation[] {
  const out: CodeAnnotation[] = [];
  code.split("\n").forEach((raw, i) => {
    const l = raw.trim();
    let m: RegExpExecArray | null;
    let note: string | null = null;
    let tone: CodeAnnotation["tone"];
    if ((m = /^def\s+(\w+)\s*\(/.exec(l))) { note = `function \`${m[1]}\``; tone = "definition"; }
    else if ((m = /^class\s+(\w+)/.exec(l))) { note = `class \`${m[1]}\``; tone = "definition"; }
    else if (/^@\w/.test(l)) { note = "decorator"; tone = "advanced"; }
    else if (/^(for|async for)\b/.test(l)) note = "loop over the items";
    else if (/^while\b/.test(l)) note = "loop until the condition is false";
    else if (/^if\b/.test(l)) { note = "branch"; tone = "definition"; }
    else if (/^try:/.test(l)) { note = "guarded block"; tone = "warning"; }
    else if (/^except\b/.test(l)) { note = "error handling"; tone = "warning"; }
    else if (/^raise\b/.test(l)) { note = "reject invalid input"; tone = "warning"; }
    else if (/^with\b/.test(l)) note = "context manager: cleanup is automatic";
    else if (/^yield\b/.test(l)) { note = "yield one item (generator)"; tone = "advanced"; }
    else if (/^return\b/.test(l) && raw.search(/\S/) <= 4) { note = "result"; tone = "result"; }
    if (note) out.push({ line: i + 1, note, ...(tone ? { tone } : {}) });
  });
  return out.slice(0, 12);
}

/** Control flow of the solution: statements that change the flow (def, loops, branches, try, return, raise, yield). */
export function pythonFlow(code: string, maxNodes = 12): FlowBlock | null {
  const rows = code.split("\n").map((raw, i) => ({ line: i + 1, indent: raw.search(/\S/), text: raw.trim() })).filter((r) => r.text && !r.text.startsWith("#") && r.indent >= 0);
  const KEY = /^(def|class|for|async for|while|if|elif|else|try|except|finally|with|return|raise|yield)\b/;
  const picked = rows.filter((r) => KEY.test(r.text) && !/^(import|from)\b/.test(r.text));
  if (picked.length < 2) return null;
  const shown = picked.slice(0, maxNodes);
  const nodes: FlowNode[] = shown.map((r, i) => {
    const kw = KEY.exec(r.text)![1];
    const label = clip(r.text.replace(/:\s*$/, ""), 46);
    const shape: FlowNode["shape"] = kw === "if" || kw === "elif" || kw === "while" ? "diamond" : kw === "return" || kw === "yield" ? "pill" : "box";
    const tone: FlowNode["tone"] = kw === "def" || kw === "class" ? "definition" : kw === "return" ? "result" : kw === "raise" || kw === "except" ? "warning" : kw === "for" || kw === "while" || kw === "yield" ? "advanced" : undefined;
    return { id: `n${i}`, label, sub: `line ${r.line}`, shape, ...(tone ? { tone } : {}) };
  });
  const edges: FlowEdge[] = shown.slice(1).map((_, i) => ({ from: `n${i}`, to: `n${i + 1}` }));
  // Loops: the last flow statement inside the loop body goes back to the loop header.
  shown.forEach((r, i) => {
    if (!/^(for|async for|while)\b/.test(r.text)) return;
    let last = -1;
    for (let j = i + 1; j < shown.length && shown[j].indent > r.indent; j++) last = j;
    edges.push({ from: `n${last >= 0 ? last : i}`, to: `n${i}`, label: "next item", dashed: true });
  });
  return { type: "flow", direction: "down", nodes, edges, caption: `Control flow of the reference solution (statements that branch, loop or return${picked.length > shown.length ? `; first ${shown.length} of ${picked.length}` : ""}).` };
}

type Ex = Pick<PyExercise, "slug" | "title" | "difficulty" | "description" | "topic" | "code" | "concepts" | "category" | "skill" | "time" | "space" | "body">;

export function buildPythonNote(exercise: Ex, task: PythonTask | null, extras: PyNoteExtras = {}): VisualNote {
  const e = exercise;
  const subject = pySubjectOf(e);
  const sx = mdSections(e.body);
  const checks: string[] = [];
  const missing: string[] = [];
  const explained = new Set<string>();
  const miss = (s: string, t: string) => { explained.add(s); missing.push(t); };
  const sections: NoteSection[] = [];
  let k = 0;
  const sec = (s: Omit<NoteSection, "kicker">) => sections.push({ ...s, kicker: String(++k) });
  const full = !!task && !task.redacted && !!task.solution.trim();

  // 1 Scenario + problem
  const problem: NoteBlock[] = [];
  if (sx.Scenario) problem.push(...mdBlocks(sx.Scenario));
  if (sx.Problem) problem.push(...mdBlocks(sx.Problem, { codeLang: "python" }));
  problem.push({ type: "margin", md: `${e.code ? `${e.code} · ` : ""}${e.difficulty} · ${e.category}${e.skill ? ` · ${e.skill}` : ""}`, tone: "graphite" });
  if (sx.Problem) sec({ id: "problem", heading: "Scenario and problem", blocks: problem });
  else miss("problem", "problem statement");

  // 2 Objective
  if (sx.Objective) sec({ id: "objective", heading: "Objective", blocks: [{ type: "callout", tone: "result", title: "Goal", md: inline(sx.Objective.replace(/\n+/g, " ")) }] });
  else miss("objective", "objective");

  // 3 Concepts
  if (e.concepts.length) {
    sec({ id: "concepts", heading: "Concepts involved", blocks: [{
      type: "mindmap", center: e.title,
      branches: [
        { label: "Concepts", tone: "definition", children: e.concepts },
        ...(e.skill ? [{ label: "Skill", tone: "result" as const, children: [e.skill] }] : []),
        ...(e.time || e.space ? [{ label: "Complexity", tone: "advanced" as const, children: [e.time && `time ${e.time}`, e.space && `space ${e.space}`].filter(Boolean) as string[] }] : []),
      ],
      caption: "From the exercise's front matter.",
    }] });
  } else miss("concepts", "concepts (front matter has none)");

  // 4 Data structures: input / output
  const io = [sx["Input format"] && { term: "Input", md: inline(sx["Input format"].replace(/\n+/g, " ")), tone: "definition" as const }, sx["Output format"] && { term: "Output", md: inline(sx["Output format"].replace(/\n+/g, " ")), tone: "result" as const }].filter(Boolean) as { term: string; md: string; tone: "definition" | "result" }[];
  if (io.length) sec({ id: "data", heading: "Data structures involved", blocks: [{ type: "glossary", items: io }, { type: "doodle", name: subject === "pandas" ? "dataframe" : subject === "numpy" ? "array" : subject === "data-engineering" ? "pipeline" : "stack", tone: "definition" }] });
  else miss("data", "input/output format");

  // 5 Pandas / NumPy visual (verified)
  if (subject === "pandas" || subject === "numpy") {
    const vis = pydataBlocks(e.slug);
    if (vis) {
      sec({ id: "visual", heading: subject === "pandas" ? "DataFrame before → after" : "Arrays before → after", layout: "wide", blocks: vis });
      checks.push(`${subject} output verified by running the reference solution in CPython ${VERIFIED.python} (pandas ${VERIFIED.pandas}, numpy ${VERIFIED.numpy})`);
    } else miss("visual", `${subject} before/after visual (no verified spec)`);
  }

  // 6 Approach from hints
  const hints = mdParts(sx.Hints ?? "").flatMap((p) => (p.kind === "ordered" || p.kind === "unordered" ? p.items : p.kind === "para" ? [p.text] : []));
  if (hints.length) sec({ id: "approach", heading: "Approach", blocks: [{ type: "steps", items: hints.map((h) => step(h)) }, { type: "margin", md: "Steps come from the exercise's hints.", tone: "graphite" }] });
  else miss("approach", "approach (no hints)");

  // 7 Examples
  if (sx.Examples) sec({ id: "examples", heading: "Examples", blocks: exampleBlocks(sx.Examples) });
  else miss("examples", "examples");

  // 8 Mistakes: cautionary hints + constraints
  const cautions = hints.filter((h) => CAUTION.test(h));
  const constraints = mdParts(sx.Constraints ?? "").flatMap((p) => (p.kind === "ordered" || p.kind === "unordered" ? p.items : p.kind === "para" ? [p.text] : []));
  const mistakes: NoteBlock[] = cautions.map((c) => ({ type: "callout", tone: "warning", md: inline(c) }));
  if (constraints.length) mistakes.push({ type: "prose", md: "**Constraints that are easy to break:**" }, { type: "bullets", style: "check", tone: "warning", items: constraints.map(inline) });
  if (mistakes.length) {
    sec({ id: "mistakes", heading: "Common mistakes and edge cases", tone: "warning", blocks: [...mistakes, { type: "margin", md: "Derived from the exercise's constraints and hints.", tone: "warning" }] });
  } else miss("mistakes", "common mistakes (nothing derivable from constraints or hints)");

  // 9 Takeaways
  if (sx["Why it matters"]) sec({ id: "takeaways", heading: "Key takeaways", tone: "result", blocks: [{ type: "callout", tone: "result", title: "Why it matters", md: inline(sx["Why it matters"].replace(/\n+/g, " ")) }] });
  else miss("takeaways", "why it matters");

  // 10+ Solution material, only with the full task (browser)
  if (full) {
    const sol = task!.solution.replace(/\s+$/, "");
    sec({ id: "solution", heading: "Reference solution", spoiler: true, blocks: [{ type: "code", lang: "python", code: sol, spoiler: true, annotations: annotatePython(sol), caption: "Reference solution; notes follow its structure." }] });
    if (task!.explanation?.trim()) sec({ id: "explanation", heading: "Why it works", spoiler: true, blocks: mdBlocks(task!.explanation, { codeLang: "python" }) });
    if (subject === "python" || subject === "data-engineering") {
      const logic: NoteBlock[] = [];
      const flow = pythonFlow(sol);
      if (flow) logic.push(flow);
      const t = extras.trace;
      if (t) {
        const trace: TraceBlock = { type: "trace", code: sol, spoiler: true, steps: t.steps.map((s) => ({ line: s.line, vars: s.vars, ...(s.note ? { note: s.note } : {}) })), caption: `\`${t.call}\` → \`${t.result}\`, recorded by running the solution in CPython${t.totalSteps > t.steps.length ? ` (first ${t.steps.length} of ${t.totalSteps} steps)` : ""}.` };
        logic.push(trace);
        checks.push(`execution trace recorded in CPython (${t.totalSteps} steps)`);
      }
      if (logic.length) sec({ id: "logic", heading: "How the solution runs", layout: "wide", spoiler: true, blocks: logic });
    }
  }

  const present = new Set(sections.map((s) => s.id));
  const absent = PY_REQUIRED_SECTIONS.filter((s) => !present.has(s));
  if (!absent.length) checks.push("all required sections built from the exercise's own sections");
  const needsReview = !present.has("mistakes") || !present.has("problem");
  const status: VisualNote["validation"]["status"] = needsReview ? "needs-review" : absent.length || missing.length ? "partial" : "complete";
  return {
    version: 1, id: noteId("python", e.slug), kind: "python", subject, title: e.title,
    summary: clip(plain(e.description || sx.Objective || e.title), 200),
    difficulty: (["Easy", "Medium", "Hard"].includes(e.difficulty) ? e.difficulty : undefined) as VisualNote["difficulty"],
    topic: e.topic || e.category,
    source: { problemId: e.code || undefined, problemSlug: e.slug, topicId: e.topic || undefined },
    tags: [...new Set([...e.concepts, e.category, e.skill].filter(Boolean))],
    related: [{ href: `/practice/python/${e.slug}`, label: `Practise ${e.code || e.title}`, kind: "problem" }],
    sections,
    validation: { status, checks, missing: [...missing, ...absent.filter((s) => !explained.has(s)).map((s) => `section ${s}`)] },
  };
}
