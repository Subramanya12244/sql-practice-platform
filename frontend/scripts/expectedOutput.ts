// Expected-output sample tables of the SQL question pages, computed from the same database the learner runs on.
//
// The question files hold `expectedOutput` as markdown: a column table, then one sample table (Q50 has two), then optional notes.
// The sample rows used to come from the full public Northwind, but the in-browser database is a reduced copy, so most of them
// could not be produced by any correct query (audit SQL-001). `renderExpectedOutput` rebuilds each sample table from the first
// rows the reference query really returns on that reduced database (runRaw, the grader's own code path), keeping the table
// header, the column alignment and the number of sample rows. Shared by `build-expected-output.ts` (writes the files) and by
// `src/test/siteSqlFixExpectedOutput.test.ts` (fails when a stored sample differs from the real result).
import { runRaw, type SqlDb } from "../src/site/lib/sqlRunner";

export interface RealResult { columns: string[]; rows: unknown[][] }

/** One markdown table cell, as the results grid shows the value (NULL for null), made safe for a table row. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (v instanceof Date) {
    const iso = v.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  }
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
}

export async function realResult(db: SqlDb, referenceQuery: string): Promise<RealResult> {
  return runRaw(db, referenceQuery);
}

const isTableLine = (l: string) => l.trim().startsWith("|");

/** The sample-table body rows of an expectedOutput text: [first line index, last line index] of each, after header and separator. */
function sampleBodies(lines: string[]): [number, number][] {
  const blocks: [number, number][] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!isTableLine(lines[i])) continue;
    let j = i;
    while (j + 1 < lines.length && isTableLine(lines[j + 1])) j++;
    blocks.push([i, j]);
    i = j;
  }
  // Block 0 is always the column description table; every later block is a sample table.
  return blocks.slice(1).map(([s, e]) => [s + 2, e] as [number, number]);
}

/**
 * Notes that only say "these values are illustrative". Once the rows are real they are replaced by one true sentence.
 * Questions whose note talked about specific invented rows (a NULL row, Steven Buchanan, "illustrative only") get the same
 * sentence: the explanation it carried was about rows that are no longer in the sample.
 */
const DISCLAIMER = /^\*\(?Sample (?:values|rows)\b(?![^\n]*(?:NULL row|In standard Northwind|In Northwind))[^\n]*\b(?:illustrative|not guaranteed)\b[^\n]*\)?\*$/;
const NOTE_ABOUT_INVENTED_ROWS = new Set([41, 42, 43, 47, 51, 52, 53, 54, 56, 57, 58]);
export const REAL_SAMPLE_NOTE = "*(Sample rows: the first rows this query returns on the practice database, the same data your query runs on.)*";
/** "(Sample values are illustrative. <true statement>)": keep the true statement (Q79). */
const ILLUSTRATIVE_THEN_FACT = /^\*\(Sample values are illustrative\. (In standard Northwind, [^\n]*)\)\*$/;

export function renderExpectedOutput(q: { number: number; expectedOutput: string }, real: RealResult, columnCount = real.columns.length): string {
  const lines = q.expectedOutput.split("\n");
  const bodies = sampleBodies(lines);
  if (!bodies.length) return q.expectedOutput;
  const out = [...lines];
  // Replace from the last table to the first so earlier line indexes stay valid.
  for (const [start, end] of [...bodies].reverse()) {
    const wanted = end - start + 1;
    const shown = real.rows.slice(0, wanted).map((row) => `| ${Array.from({ length: columnCount }, (_, k) => cellText(row[k])).join(" | ")} |`);
    out.splice(start, wanted, ...shown);
  }
  let text = out.join("\n");
  // Q50 shows a "no tie" and a "tie scenario" sample. The real result is one row, so a tie sample would be invented: keep one.
  if (bodies.length > 1) {
    text = text.replace(/\*\*Sample output \(no tie\):\*\*/, "**Sample output:**").replace(/\n\*\*Sample output \(tie scenario\):\*\*\n\n(?:\|[^\n]*\n)+/, "");
  }
  return text
    .split("\n")
    .map((l) => {
      const t = l.trim();
      if (NOTE_ABOUT_INVENTED_ROWS.has(q.number) && /^\*\(.*\)\*$/.test(t)) return REAL_SAMPLE_NOTE;
      const fact = ILLUSTRATIVE_THEN_FACT.exec(t);
      if (fact) return `*(${fact[1]})*`;
      return DISCLAIMER.test(t) ? REAL_SAMPLE_NOTE : l;
    })
    .join("\n");
}
