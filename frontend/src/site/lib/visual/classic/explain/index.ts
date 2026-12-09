/**
 * The deterministic explanation engine (agent E). No AI, no network, no clock: the same input always gives the same document.
 *
 *   explainQuery(analysis, exec?, plan?, question?, options?) → ExplainDoc with sections A–G and a line index.
 *
 * - analysis: B's BlockModel (or the full QueryAnalysis).
 * - exec: C's stages, their results, and optional exact metrics per stage. Without it the document is built from the text alone
 *   (every item labelled "parsed", no row counts).
 * - plan: C's flattened EXPLAIN (Plan Mode). Without it section G is "unavailable".
 * - question: questionFacts(q) for a question page. Without it section A describes only the query.
 *
 * Every item carries a SourceLabel. Numbers come only from stages, metrics or the plan; see guard.ts.
 */
import type { BlockModel, ExplanationInput } from "../../../sqlviz/types";
import type { QuestionFacts } from "../../../questionFacts";
import { blockLabel, dependencyOrder, Exec, item, type Ctx } from "./context";
import { goalSection } from "./goal";
import { structureSection } from "./structure";
import { logicalSection } from "./logical";
import { specificsSection } from "./specifics";
import { resultSection } from "./result";
import { pitfallsSection } from "./pitfalls";
import { planSection } from "./plan";
import { lineIndex } from "./lines";
import type { ExecInput, ExplainDoc, ExplainOptions, ExplainSection, PlanInput, StageMetrics } from "./types";

export type * from "./types";
export { checkDoc, checkItem, physicalClaims, PHYSICAL_CLAIMS } from "./guard";
export { PITFALL_RULES } from "./pitfalls";

const TITLES: Record<ExplainSection["id"], [ExplainSection["key"], string]> = {
  A: ["goal", "What is being asked"], B: ["structure", "Structure of the query"], C: ["logical", "Step by step (logical order)"],
  D: ["specifics", "Joins, groups, windows and subqueries"], E: ["result", "The result"], F: ["pitfalls", "Common mistakes and risks"], G: ["plan", "Database plan"],
};

function unavailable(id: ExplainSection["id"], reason: string): ExplainSection {
  return { id, key: TITLES[id][0], title: TITLES[id][1], items: [], status: "unavailable", reason };
}

const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

/** Block labels, with "first", "second" … (in textual order) when several blocks would share one label. */
function distinctLabels(m: BlockModel): Record<string, string> {
  const ids = [...(m.textualOrder ?? []), ...Object.keys(m.blocks).filter((id) => !(m.textualOrder ?? []).includes(id))];
  const base: Record<string, string> = {};
  for (const id of ids) if (m.blocks[id]) base[id] = blockLabel(m.blocks[id], m.blocks);
  const seen: Record<string, number> = {};
  const total: Record<string, number> = {};
  for (const id of ids) if (base[id]) total[base[id]] = (total[base[id]] ?? 0) + 1;
  const out: Record<string, string> = {};
  for (const id of ids) {
    const l = base[id];
    if (!l) continue;
    if (total[l] === 1) { out[id] = l; continue; }
    const n = (seen[l] = (seen[l] ?? 0) + 1);
    out[id] = `${ORDINAL[n - 1] ?? "later"} ${l}`;
  }
  return out;
}

export function explainQuery(analysis: BlockModel, exec?: ExecInput, plan?: PlanInput, question?: QuestionFacts, options: ExplainOptions = {}): ExplainDoc {
  const order = analysis.rootId ? dependencyOrder(analysis) : [];
  const labels = distinctLabels(analysis);
  const x: Ctx = {
    m: analysis, sql: analysis.sql, exec: new Exec(exec), plan, q: question, opts: options, order,
    label: (id) => labels[id] ?? id,
  };
  if (analysis.status === "error" || analysis.status === "unsupported" || !analysis.rootId) {
    const why = analysis.fallbacks[0]?.message ?? (analysis.status === "error" ? "The query could not be parsed." : "This statement cannot be explained step by step.");
    const goal = goalSection(x);
    const pit = question ? pitfallsSection({ ...x, order: [] }) : unavailable("F", why);
    // With no blocks, F keeps only the author's notes.
    if (question) pit.items = pit.items.filter((i) => i.label === "authored");
    const err = item("B:unavailable", "B-00", why, "parsed", []);
    return {
      schemaVersion: 1, sql: analysis.sql,
      sections: [goal, { ...unavailable("B", why), items: [err] }, unavailable("C", why), unavailable("D", why), unavailable("E", why), pit.items.length ? pit : unavailable("F", why), planSection(x)],
      lines: [],
    };
  }
  return {
    schemaVersion: 1,
    sql: analysis.sql,
    sections: [goalSection(x), structureSection(x), logicalSection(x), specificsSection(x), resultSection(x), pitfallsSection(x), planSection(x)],
    lines: lineIndex(x),
  };
}

/** Convenience for callers holding B's `ExplanationInput` (metrics are an E extension C may add). */
export function explainFromInput(input: ExplanationInput & { metrics?: Record<string, StageMetrics> }, question?: QuestionFacts, options?: ExplainOptions): ExplainDoc {
  return explainQuery(input.blocks, { stages: input.stages, results: input.results, metrics: input.metrics }, input.plan as PlanInput | undefined, question, options);
}
