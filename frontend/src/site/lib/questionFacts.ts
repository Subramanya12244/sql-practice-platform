/**
 * Read-only facts from a SQL practice question (public/data/q/*.json, or a content override with the same shape), for the
 * explanation engine (lib/visual/classic/explain). Owner: agent E.
 *
 * Nothing is paraphrased or inferred. Every string is the author's own text, trimmed. The expected-output column table
 * (`| Column | Description |`) is parsed, cell for cell. When a field is missing or cannot be parsed, it is left empty:
 * the explanation then says less, it never fills the gap.
 */
import type { Question } from "../types";

export interface ExpectedColumn {
  name: string;
  description: string;
}

export interface QuestionFacts {
  number?: number;
  title: string;
  problem: string;
  objective: string;
  /** The author's explanation of the reference solution. */
  why: string;
  pitfalls: string[];
  watchOutFor: string;
  takeaway: string;
  tables: string[];
  /** From the first `| Column | Description |` table of expectedOutput, in order. Empty when there is none. */
  expectedColumns: ExpectedColumn[];
  /** Header of the sample-rows table that follows it, when present. */
  sampleColumns: string[];
  sortRequired: boolean;
  orderBy: { column: string; desc: boolean }[];
}

/** Split one markdown table row into its cells. `\|` stays a literal pipe inside a cell. */
export function tableCells(line: string): string[] {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "\\" && t[i + 1] === "|") { cur += "|"; i++; continue; }
    if (t[i] === "|") { cells.push(cur.trim()); cur = ""; continue; }
    cur += t[i];
  }
  cells.push(cur.trim());
  return cells;
}

const isRule = (line: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line.trim());
/** Markdown emphasis and code marks are removed from a cell; the words are kept as written. */
const plainCell = (s: string) => s.replace(/`([^`]*)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, "$1$2").trim();

/** Every markdown table in the text, as rows of cells (header first, the --- rule dropped). */
export function markdownTables(md: string): string[][][] {
  const out: string[][][] = [];
  let cur: string[][] | null = null;
  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("|")) {
      if (isRule(line)) continue;
      (cur ??= []).push(tableCells(line).map(plainCell));
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function expectedColumnsOf(expectedOutput: string | undefined): { columns: ExpectedColumn[]; sampleColumns: string[] } {
  const tables = markdownTables(expectedOutput ?? "");
  const idx = tables.findIndex((t) => t.length >= 2 && /^column( name)?$/i.test(t[0][0] ?? "") && /^description$/i.test(t[0][1] ?? ""));
  const columns = idx < 0 ? [] : tables[idx].slice(1).filter((r) => r[0]).map((r) => ({ name: r[0], description: r[1] ?? "" }));
  const sample = idx >= 0 ? tables[idx + 1] : tables[0];
  return { columns, sampleColumns: sample && sample !== tables[idx] ? sample[0] : [] };
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function questionFacts(q: Partial<Question> | null | undefined): QuestionFacts | undefined {
  if (!q) return undefined;
  const exp = expectedColumnsOf(q.expectedOutput);
  return {
    number: typeof q.number === "number" ? q.number : undefined,
    title: str(q.title),
    problem: str(q.problem),
    objective: str(q.objective),
    why: str(q.why),
    pitfalls: Array.isArray(q.pitfalls) ? q.pitfalls.map(str).filter(Boolean) : [],
    watchOutFor: str(q.watchOutFor),
    takeaway: str(q.takeaway),
    tables: Array.isArray(q.tables) ? q.tables.map(str).filter(Boolean) : [],
    expectedColumns: exp.columns,
    sampleColumns: exp.sampleColumns,
    sortRequired: Boolean(q.sortRequired),
    orderBy: Array.isArray(q.orderBy) ? q.orderBy.filter((o) => o && typeof o.column === "string").map((o) => ({ column: o.column, desc: Boolean(o.desc) })) : [],
  };
}
