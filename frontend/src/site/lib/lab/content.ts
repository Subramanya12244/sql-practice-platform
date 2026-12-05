/**
 * The one loader for Phase 6 stage 2 content (contract: lib/lab/contract.ts "Stage 2 content").
 * Debugging challenges are `content/debug/py-*.json` and `sql-*.json` only: `content/debug/scenarios.json` is an older,
 * unrelated file (the Debug Studio scenarios). Lazy: each item is its own chunk, loaded on demand. Lists are file names only (no content in the index chunk).
 */
import type { CaseStudyDoc, DebugChallengeDoc } from "./contract";

const caseFiles = import.meta.glob("../../content/cases/*.json", { import: "default" }) as Record<string, () => Promise<CaseStudyDoc>>;
const debugFiles = import.meta.glob(["../../content/debug/py-*.json", "../../content/debug/sql-*.json"], { import: "default" }) as Record<string, () => Promise<DebugChallengeDoc>>;

const slugOf = (k: string) => k.split("/").pop()!.replace(/\.json$/, "");

export const caseIds = (): string[] => Object.keys(caseFiles).map(slugOf).sort();
export const debugIds = (): string[] => Object.keys(debugFiles).map(slugOf).sort();

export async function loadCase(id: string): Promise<CaseStudyDoc> {
  const f = caseFiles[`../../content/cases/${id}.json`];
  if (!f) throw new Error(`Unknown case study "${id}"`);
  return f();
}

export async function loadDebug(id: string): Promise<DebugChallengeDoc> {
  const f = debugFiles[`../../content/debug/${id}.json`];
  if (!f) throw new Error(`Unknown debugging challenge "${id}"`);
  return f();
}

/** Fill a CaseTask.finding template from the learner's own passing result ({r<row>c<col>}, {rows}). Missing cells stay visible as "?". */
export function fillFinding(template: string, rows: unknown[][]): string {
  return template
    .replace(/\{rows\}/g, String(rows.length))
    .replace(/\{r(\d+)c(\d+)\}/g, (_, r: string, c: string) => {
      const v = rows[Number(r)]?.[Number(c)];
      return v === undefined ? "?" : v === null ? "NULL" : String(v);
    });
}
