/**
 * Phase 5: hint quality rules. Pure functions over `ExerciseDef`-shaped items, shared by the unit tests
 * (src/test/siteHintQuality.test.ts) and the report script (scripts/qa/hint-quality-report.ts), so the report and the gate cannot
 * disagree. Nothing here is a runtime dependency of the app.
 *
 * Rule ids (each has a pass and a fail fixture in siteHintQuality.test.ts):
 *   Q.leak       a hint of level 1 to 4 (stages 1 to 3) gives the reference solution away (definition below)
 *   Q.duplicate  the same hint text, or the same bullet, appears on more than one item (unless allowed with a reason)
 *   Q.missing    an item that has authored hints lacks a stage (1 concept, 2 approach, 3 structure at level 3, 4 solution) or the explanation
 *   Q.order      stage text does not get more specific: stage 3 is much shorter than stage 2
 *   Q.short      a hint is below the minimum length for the item's difficulty (too thin to help)
 *   Q.generic    a stage 1 hint is the converter's template ("This question practises ...") or a generic opener
 */
import { stageOfLevel } from "./hintStages";
import type { Difficulty, ExerciseDef } from "../../workspace/types";

export const QUALITY = {
  leak: {
    /** A solution statement (SQL: one `;`-terminated statement; Python: one code line) at least this long, after normalising, quoted whole in a hint. */
    statementChars: 20,
    /** Two or more distinct solution lines at least this long quoted in one hint. */
    pairChars: 10,
    pairCount: 2,
    /**
     * Share of the solution's ordered token pairs (word/number bigrams, e.g. "left join", "join orders") that the hint's CODE (fences and inline
     * code spans, each span on its own) repeats. Pairs, not single tokens: a pitfall that names `JOIN` and `orders` is not a copy, a skeleton is.
     */
    coverage: 0.8,
    /** Overlap is only judged for solutions with at least this many distinct pairs (shorter ones are covered by the statement rules). */
    minSolutionPairs: 4,
  },
  /** Whole hints of at least `minChars`; single lines (bullets, approach steps) outside code fences only from `minLineChars`. */
  duplicate: { minChars: 25, minLineChars: 40 },
  /** Minimum words in a level 2 to 4 hint by difficulty. */
  minWords: { Easy: 3, Medium: 4, Hard: 5 } as Record<Difficulty, number>,
  /** A later level may be shorter than the previous one only down to this fraction of its word count. */
  orderTolerance: 0.5,
  genericOpener: { maxWords: 12 },
} as const;

export const GENERIC_STAGE1 = /^this (?:exercise|question) practises\b/i;
export const GENERIC_OPENER = /^(?:think about|consider|use the|try to|remember to)\b/i;

/** Lower case, markdown marks removed, whitespace and spacing around punctuation collapsed, trailing `;` or `.` dropped. */
export const normText = (s: string): string =>
  s.toLowerCase().replace(/[`*_]/g, "").replace(/\s+/g, " ").replace(/\s*([(),;=<>+\-*/:\[\]{}.])\s*/g, "$1").replace(/[;.]+$/, "").trim();

const stripComments = (code: string, sql: boolean): string => (sql ? code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--.*$/gm, "") : code.replace(/#.*$/gm, ""));

/** The solution broken into statements: SQL by `;`, other code by line. Normalised, empty and trivial ones dropped. */
export function solutionStatements(solution: string, sql: boolean): string[] {
  const code = stripComments(solution, sql);
  const parts = sql ? code.split(";") : code.split("\n");
  return [...new Set(parts.map(normText).filter((x) => x.length >= QUALITY.leak.pairChars))];
}

const TOKEN = /[a-z_][a-z0-9_]*|\d+(?:\.\d+)?/g;
const tokenSeq = (s: string): string[] => s.toLowerCase().match(TOKEN) ?? [];
export const tokensOf = (s: string): Set<string> => new Set(tokenSeq(s));
const pairsOf = (spans: string[]): Set<string> => {
  const out = new Set<string>();
  for (const sp of spans) { const t = tokenSeq(sp); for (let i = 0; i + 1 < t.length; i++) out.add(`${t[i]} ${t[i + 1]}`); }
  return out;
};

/** Code spans in a hint: fenced blocks and inline `code`. Prose is not code, so describing an idea in words does not count as overlap. */
export function codeSpans(hint: string): string[] {
  const out: string[] = [];
  for (const m of hint.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) out.push(m[1]);
  const rest = hint.replace(/```[\s\S]*?```/g, " ");
  for (const m of rest.matchAll(/`([^`\n]+)`/g)) out.push(m[1]);
  return out;
}

export interface LeakVerdict {
  leaks: boolean;
  /** Which part of the definition fired. */
  by: "whole" | "statement" | "lines" | "overlap" | null;
  /** Share of the solution's token pairs repeated in the hint's code (0 when the hint has no code). */
  coverage: number;
}

/**
 * Leak: the hint gives the reference solution away. True when ANY of
 *   whole      the normalised solution is inside the normalised hint (what `leaksSolution` checked)
 *   statement  one solution statement of >= QUALITY.leak.statementChars is quoted whole
 *   lines      >= QUALITY.leak.pairCount distinct solution lines of >= QUALITY.leak.pairChars are quoted
 *   overlap    the hint's code repeats >= QUALITY.leak.coverage of the solution's ordered token pairs (solutions of >= minSolutionPairs pairs)
 */
export function leakVerdict(hint: string, solution: string | undefined, sql: boolean): LeakVerdict {
  const none: LeakVerdict = { leaks: false, by: null, coverage: 0 };
  const sol = solution?.trim();
  if (!sol) return none;
  const h = normText(hint);
  const whole = normText(stripComments(sol, sql));
  if (whole.length >= 12 && h.includes(whole)) return { leaks: true, by: "whole", coverage: 1 };
  const stmts = solutionStatements(sol, sql);
  const quoted = stmts.filter((x) => h.includes(x));
  if (quoted.some((x) => x.length >= QUALITY.leak.statementChars)) return { leaks: true, by: "statement", coverage: 0 };
  if (quoted.length >= QUALITY.leak.pairCount) return { leaks: true, by: "lines", coverage: 0 };
  const sPairs = pairsOf([stripComments(sol, sql)]);
  const hPairs = pairsOf(codeSpans(hint));
  const coverage = sPairs.size >= QUALITY.leak.minSolutionPairs && hPairs.size ? [...sPairs].filter((t) => hPairs.has(t)).length / sPairs.size : 0;
  if (coverage >= QUALITY.leak.coverage) return { leaks: true, by: "overlap", coverage };
  return { leaks: false, by: null, coverage };
}

/** Words and code tokens (blanks `___` do not count). */
export const wordCount = (s: string): number => (s.match(/[A-Za-z0-9][A-Za-z0-9_'.-]*/g) ?? []).length;

export type Rule = "leak" | "duplicate" | "missing" | "order" | "short" | "generic";
export interface Violation { rule: Rule; id: string; where: string; key: string; detail: string }

export interface Item { ex: Pick<ExerciseDef, "id" | "domain" | "difficulty" | "hints" | "solution" | "topic"> }

const vkey = (id: string, where: string) => `${id}@${where}`;
const isSql = (ex: Pick<ExerciseDef, "domain">) => ex.domain === "sql";
const textHints = (ex: Pick<ExerciseDef, "hints">) => [...ex.hints].filter((h) => h.level >= 1 && h.level <= 4 && h.body.trim()).sort((a, b) => a.level - b.level);
/** An item "claims hints" when it has an authored hint at level 2 to 4 (level 1 alone is the converter's concept line). */
export const claimsHints = (ex: Pick<ExerciseDef, "hints">): boolean => textHints(ex).some((h) => h.level >= 2);

export function leakViolations(ex: Item["ex"]): Violation[] {
  return textHints(ex).flatMap((h) => {
    const v = leakVerdict(h.body, ex.solution?.code, isSql(ex));
    return v.leaks ? [{ rule: "leak" as const, id: ex.id, where: `L${h.level}`, key: vkey(ex.id, `L${h.level}`), detail: `stage ${stageOfLevel(h.level)}, ${v.by}${v.by === "overlap" ? ` ${(v.coverage * 100).toFixed(0)}%` : ""}` }] : [];
  });
}

export function missingViolations(ex: Item["ex"]): Violation[] {
  if (!claimsHints(ex)) return [];
  const lv = new Set(textHints(ex).map((h) => h.level));
  const out: Violation[] = [];
  const add = (where: string, detail: string) => out.push({ rule: "missing", id: ex.id, where, key: vkey(ex.id, where), detail });
  if (!lv.has(1)) add("stage1", "no concept hint (level 1)");
  if (!lv.has(2)) add("stage2", "no approach hint (level 2)");
  if (!lv.has(3)) add("stage3", "no structure hint (level 3)");
  if (!ex.solution?.code?.trim()) add("stage4", "no reference solution");
  if (!ex.solution?.explanation?.trim()) add("explanation", "no explanation of why the solution works");
  return out;
}

export function genericViolations(ex: Item["ex"]): Violation[] {
  return textHints(ex).flatMap((h) => {
    const t = h.body.trim();
    const hit = (h.level === 1 && GENERIC_STAGE1.test(t)) || (GENERIC_OPENER.test(t) && wordCount(t) < QUALITY.genericOpener.maxWords);
    return hit ? [{ rule: "generic" as const, id: ex.id, where: `L${h.level}`, key: vkey(ex.id, `L${h.level}`), detail: h.level === 1 ? "template concept line" : "generic opener" }] : [];
  });
}

export function shortViolations(ex: Item["ex"]): Violation[] {
  const min = QUALITY.minWords[ex.difficulty];
  return textHints(ex).filter((h) => h.level >= 2 && wordCount(h.body) < min)
    .map((h) => ({ rule: "short" as const, id: ex.id, where: `L${h.level}`, key: vkey(ex.id, `L${h.level}`), detail: `${wordCount(h.body)} words, minimum ${min} for ${ex.difficulty}` }));
}

/**
 * Specificity must not drop from approach to structure: stage 3 (levels 3 and 4 together) keeps at least `orderTolerance` of stage 2's words.
 * Stage 1 is a one-line concept and stage 4 is the solution; both are exempt.
 */
export function orderViolations(ex: Item["ex"]): Violation[] {
  const hs = textHints(ex);
  const s2 = hs.filter((h) => h.level === 2), s3 = hs.filter((h) => h.level === 3 || h.level === 4);
  if (!s2.length || !s3.length) return [];
  const a = wordCount(s2.map((h) => h.body).join(" ")), b = wordCount(s3.map((h) => h.body).join(" "));
  if (b >= Math.ceil(a * QUALITY.orderTolerance)) return [];
  return [{ rule: "order", id: ex.id, where: "stage3", key: vkey(ex.id, "stage3"), detail: `stage 3 has ${b} words after ${a} in stage 2` }];
}

export interface DuplicateAllow { text: string; reason: string }

/** Hint-level and bullet-level text that more than one item carries. The converter's level-1 template is judged by Q.generic, not here. */
export function duplicateViolations(items: Item["ex"][], allow: DuplicateAllow[] = []): Violation[] {
  const allowed = new Set(allow.map((a) => normText(a.text)));
  const seen = new Map<string, { id: string; where: string }[]>();
  const note = (text: string, id: string, where: string, min: number = QUALITY.duplicate.minChars) => {
    const k = normText(text);
    if (k.length < min || allowed.has(k)) return;
    const arr = seen.get(k) ?? [];
    if (!arr.some((x) => x.id === id && x.where === where)) arr.push({ id, where });
    seen.set(k, arr);
  };
  for (const ex of items) {
    for (const h of textHints(ex)) {
      if (h.level === 1 && GENERIC_STAGE1.test(h.body.trim())) continue;
      note(h.body, ex.id, `L${h.level}`);
      // Lines of prose only: a code line such as `JOIN orders o ON ...` is repeated by questions that share a join, which is not a copied hint.
      for (const line of h.body.replace(/```[\s\S]*?```/g, "\n").split("\n")) {
        const l = line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim();
        if (l && l !== h.body.trim()) note(l, ex.id, `L${h.level}`, QUALITY.duplicate.minLineChars);
      }
    }
  }
  const out: Violation[] = [];
  for (const [text, where] of seen) {
    const ids = new Set(where.map((w) => w.id));
    if (ids.size < 2) continue;
    for (const w of where) out.push({ rule: "duplicate", id: w.id, where: w.where, key: vkey(w.id, w.where), detail: `shared with ${ids.size - 1} other item(s): "${text.slice(0, 70)}"` });
  }
  return out;
}

export function analyse(items: Item["ex"][], allow: DuplicateAllow[] = []): Violation[] {
  const per = items.flatMap((ex) => [...leakViolations(ex), ...missingViolations(ex), ...genericViolations(ex), ...shortViolations(ex), ...orderViolations(ex)]);
  const all = [...per, ...duplicateViolations(items, allow)];
  const seen = new Set<string>();
  return all.filter((v) => { const k = `${v.rule}|${v.key}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ── baseline allowlist ──────────────────────────────────────────────────────────────────────────────────────────────
export interface Baseline { version: 1; leak: string[]; duplicate: string[]; missing: string[]; order: string[]; short: string[]; generic: string[]; duplicateAllow: DuplicateAllow[] }
export const emptyBaseline = (): Baseline => ({ version: 1, leak: [], duplicate: [], missing: [], order: [], short: [], generic: [], duplicateAllow: [] });

/** An entry is a key, or a key with one `*` (e.g. `daily:*@explanation`) standing for any characters. */
const matches = (entry: string, key: string): boolean => {
  if (!entry.includes("*")) return entry === key;
  const [pre, suf] = entry.split("*");
  return key.startsWith(pre) && key.endsWith(suf) && key.length >= pre.length + suf.length;
};

export interface Gate { fresh: Violation[]; stale: { rule: Rule; entry: string }[]; allowed: Violation[] }

/** Compare current violations with the baseline: `fresh` are not allowed (the test fails), `stale` entries match nothing (delete them). */
export function gate(violations: Violation[], base: Baseline): Gate {
  const fresh: Violation[] = [], allowed: Violation[] = [];
  const used = new Set<string>();
  for (const v of violations) {
    const e = (base[v.rule] ?? []).find((x) => matches(x, v.key));
    if (e) { allowed.push(v); used.add(`${v.rule}|${e}`); } else fresh.push(v);
  }
  const stale: Gate["stale"] = [];
  for (const rule of ["leak", "duplicate", "missing", "order", "short", "generic"] as Rule[]) for (const entry of base[rule] ?? []) if (!used.has(`${rule}|${entry}`)) stale.push({ rule, entry });
  return { fresh, stale, allowed };
}
