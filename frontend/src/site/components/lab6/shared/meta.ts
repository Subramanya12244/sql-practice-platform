/**
 * Metadata for the Phase 6 case-study and debugging pages: everything a page may prerender, and nothing that gives an answer away.
 * Reference SQL, fixed code, hints, explanations, root causes, symptoms, findings and mistake categories are never part of it; they
 * load after mount from the content chunk (lib/lab/content.ts). Pure and type-only on the contract, so it is safe in any chunk.
 */
import type { CaseStudyDoc, DebugChallengeDoc, LabDifficulty } from "../../../lib/lab/contract";
import type { PageData } from "../../../types";

export interface CaseTaskMeta {
  id: string;
  title: string;
  prompt: string;
  difficulty: LabDifficulty;
}

export interface CaseIndexEntry {
  id: string;
  title: string;
  dataset: string;
  tables: string[];
  tasks: number;
  difficulties: LabDifficulty[];
}

export interface CaseMeta extends CaseIndexEntry {
  problem: string;
  objectives: string[];
  taskList: CaseTaskMeta[];
}

export interface DebugIndexEntry {
  id: string;
  title: string;
  lang: DebugChallengeDoc["lang"];
  dataset: string | null;
  difficulty: LabDifficulty;
}

export interface DebugMeta extends DebugIndexEntry {
  brief: string;
}

/** Page data the lab routes add. PageData (types.ts) is owned elsewhere, so these optional fields ride on it through a cast. */
export interface LabPageData {
  labCases?: CaseIndexEntry[];
  labCase?: CaseMeta;
  labDebugs?: DebugIndexEntry[];
  labDebug?: DebugMeta;
}
export type WithLab = PageData & LabPageData;

export const caseIndexEntry = (d: CaseStudyDoc): CaseIndexEntry => ({
  id: d.id,
  title: d.title,
  dataset: d.dataset,
  tables: [...d.tables],
  tasks: d.tasks.length,
  difficulties: d.tasks.map((t) => t.difficulty),
});

export const caseMeta = (d: CaseStudyDoc): CaseMeta => ({
  ...caseIndexEntry(d),
  problem: d.problem,
  objectives: [...d.objectives],
  taskList: d.tasks.map((t) => ({ id: t.id, title: t.title, prompt: t.prompt, difficulty: t.difficulty })),
});

export const debugIndexEntry = (d: DebugChallengeDoc): DebugIndexEntry => ({
  id: d.id,
  title: d.title,
  lang: d.lang,
  dataset: d.dataset ?? null,
  difficulty: d.difficulty,
});

export const debugMeta = (d: DebugChallengeDoc): DebugMeta => ({ ...debugIndexEntry(d), brief: d.brief });

export const casePath = (id: string) => `/lab/cases/${id}`;
export const debugPath = (id: string) => `/lab/debug/${id}`;
export const datasetHref = (slug: string) => `/datasets/${slug}`;

export const plural = (n: number, w: string) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
