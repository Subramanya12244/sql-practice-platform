/**
 * Checks every explanation must pass (run by the tests over every generated document, and usable in dev builds):
 * - every item has a source label;
 * - every number outside backtick code spans and authored quotes is one of the item's `nums` (no invented figures);
 * - no sentence claims a physical execution order or strategy unless the item is labelled "plan".
 */
import type { ExplainDoc, ExplainItem } from "./types";

/** Phrases that state how or when PostgreSQL runs something. Allowed only in "plan" items. */
export const PHYSICAL_CLAIMS: { re: RegExp; why: string }[] = [
  { re: /\bruns? first\b/i, why: "a subquery or CTE is not guaranteed to run first" },
  { re: /\b(?:subquer\w*|ctes?|with)\b[^.;]*\b(?:executes?|is executed|is evaluated|runs?|is computed) (?:first|before)\b/i, why: "when a subquery or CTE runs is the planner's choice" },
  { re: /\bmateriali[sz]/i, why: "materialisation is a plan property" },
  { re: /\bcomputed once\b|\bevaluated once\b(?! per outer row)/i, why: "evaluated-once is a plan property (InitPlan)" },
  { re: /\bstored as a table\b|\bnot stored\b/i, why: "storage of a CTE is a plan property" },
  { re: /\bbuilds? [^.]* first\b/i, why: "WITH does not build anything first" },
];

/** "for each outer row" / "per outer row" is allowed only as logical meaning: the same sentence must say "Logically". */
const PER_ROW = /\b(?:for each|once per|per|again for each) outer row\b/i;

export interface GuardProblem { itemId: string; problem: string }

const stripCode = (t: string) => t.replace(/`[^`]*`/g, " ");

export function checkItem(it: ExplainItem): GuardProblem[] {
  const out: GuardProblem[] = [];
  if (!it.label) out.push({ itemId: it.id, problem: "no source label" });
  let body = stripCode(it.text);
  if (it.quote) body = body.split(it.quote).join(" ");
  const allowed = new Set(Object.values(it.nums ?? {}).map((n) => n.toLocaleString("en-US")));
  for (const m of body.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const raw = m[0].replace(/,$/, "");
    if (!allowed.has(raw)) out.push({ itemId: it.id, problem: `number ${raw} is not in nums` });
  }
  if (it.label !== "plan") {
    for (const c of PHYSICAL_CLAIMS) if (c.re.test(body)) out.push({ itemId: it.id, problem: `physical claim (${c.why})` });
    for (const sentence of body.split(/(?<=[.!?])\s+/)) if (PER_ROW.test(sentence) && !/\blogically\b/i.test(sentence) && !/\bsampled outer rows?\b/i.test(sentence)) out.push({ itemId: it.id, problem: "per-outer-row claim without 'Logically'" });
  }
  return out;
}

export function checkDoc(doc: ExplainDoc): GuardProblem[] {
  const out: GuardProblem[] = [];
  const ids = new Set<string>();
  for (const s of doc.sections) for (const it of s.items) {
    if (ids.has(it.id)) out.push({ itemId: it.id, problem: "duplicate id" });
    ids.add(it.id);
    out.push(...checkItem(it));
  }
  return out;
}

/** The same phrase check for plain copy strings (stepCopy, teach cards). */
export function physicalClaims(text: string): string[] {
  const body = stripCode(text);
  const hits = PHYSICAL_CLAIMS.filter((c) => c.re.test(body)).map((c) => c.why);
  for (const sentence of body.split(/(?<=[.!?])\s+/)) if (PER_ROW.test(sentence) && !/\blogically\b/i.test(sentence)) hits.push("per-outer-row claim without 'Logically'");
  return hits;
}
