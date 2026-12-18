/**
 * Dual-format topic status (Agent D). The single mapping from a handwritten note file to its release status, the learner
 * label and the per-category progress counts. Pure and synchronous: the index script (`npm run klib:index`) uses it to write
 * `dual.json` and `dual-progress.json`; the registry uses it when it loads a note; pages read only the generated files.
 *
 *   published     note file exists, status "published" AND review.content and review.visual both "passed"
 *   in-review     note file exists, status "review", or "published" with a review incomplete or changes requested
 *   draft         note file exists, status "draft"
 *   not-started   no note file
 *
 * Learner-facing label: "Handwritten notes" (published) or "Coming soon" (everything else). Neither label says a note is
 * being written, nor gives a date. Drafts are never counted as published.
 */
import type { HandwrittenNote, HwSourceType } from "./types";

export type TopicStatus = "published" | "in-review" | "draft" | "not-started";
export type FileStatus = HandwrittenNote["status"];
type ReviewLike = { content?: string; visual?: string };
export type NoteStatusLike = { status: string; review?: ReviewLike | null };

/** The note's effective file status: "published" only when both reviews passed; a published file without them is "review". */
export function releaseStatus(n: NoteStatusLike): FileStatus {
  if (n.status === "published") return n.review?.content === "passed" && n.review?.visual === "passed" ? "published" : "review";
  return n.status === "review" ? "review" : "draft";
}

/** Internal status of a topic from its note file (null/undefined = no file). */
export function topicStatus(n: NoteStatusLike | null | undefined): TopicStatus {
  if (!n) return "not-started";
  const s = releaseStatus(n);
  return s === "published" ? "published" : s === "draft" ? "draft" : "in-review";
}

export const LEARNER_LABEL = { published: "Handwritten notes", unpublished: "Coming soon" } as const;
/** What a learner sees for a topic: only two labels exist. */
export const learnerLabel = (s: TopicStatus): string => (s === "published" ? LEARNER_LABEL.published : LEARNER_LABEL.unpublished);

/** Progress categories, in display order. Every printed source belongs to exactly one (by its source type). */
export const DUAL_CATEGORIES: readonly { id: HwSourceType; label: string }[] = [
  { id: "day", label: "Daily Lessons" },
  { id: "note", label: "Theory Notes" },
  { id: "guide", label: "SQL Guides" },
  { id: "lesson", label: "SQL Lessons" },
  { id: "pattern", label: "SQL Patterns" },
  { id: "map", label: "Mind Maps" },
  { id: "shortcut", label: "Shortcuts" },
  { id: "cheatsheet", label: "Cheat Sheets" },
];

/** Learner counts of one category (all a production page needs). */
export interface LearnerCounts { id: HwSourceType; total: number; published: number }
/** Maintainer counts of one category (preview and dev builds only). review + draft + notStarted + published = total. */
export interface MaintainerCounts { id: HwSourceType; review: number; draft: number; notStarted: number }
/** content/klib/generated/dual-progress.json. Two top-level keys so a production bundle can tree-shake `maintainer`. */
export interface DualProgressFile { learner: LearnerCounts[]; maintainer: MaintainerCounts[] }

/**
 * Counts per category from the in-scope printed sources and the note files. Each source id counts once (duplicates in the
 * input are ignored); a note without an in-scope source is ignored (the inventory reports it as a problem).
 */
export function buildDualProgress(sources: readonly { sourceId: string }[], notes: readonly ({ sourceId: string } & NoteStatusLike)[]): DualProgressFile {
  const noteById = new Map(notes.map((n) => [n.sourceId, n]));
  const seen = new Set<string>();
  const acc = new Map(DUAL_CATEGORIES.map((c) => [c.id, { total: 0, published: 0, review: 0, draft: 0, notStarted: 0 }]));
  for (const { sourceId } of sources) {
    if (seen.has(sourceId)) continue;
    seen.add(sourceId);
    const a = acc.get(sourceId.slice(0, sourceId.indexOf(":")) as HwSourceType);
    if (!a) continue;
    a.total++;
    const s = topicStatus(noteById.get(sourceId));
    if (s === "published") a.published++;
    else if (s === "in-review") a.review++;
    else if (s === "draft") a.draft++;
    else a.notStarted++;
  }
  return {
    learner: DUAL_CATEGORIES.map(({ id }) => ({ id, total: acc.get(id)!.total, published: acc.get(id)!.published })),
    maintainer: DUAL_CATEGORIES.map(({ id }) => { const a = acc.get(id)!; return { id, review: a.review, draft: a.draft, notStarted: a.notStarted }; }),
  };
}

/** Completion percent (published / total), one decimal, rounded down so it never overstates; 0 for an empty category. */
export function completionPct(published: number, total: number): number {
  return total > 0 ? Math.floor((published * 1000) / total) / 10 : 0;
}

/** File name of a published note's public copy in content/klib/generated (flat: build-klib-index writes top-level files). */
export const publicNoteFile = (sourceId: string): string => `hw-${sourceId.replace(":", "--")}.json`;

/**
 * The learner-facing copy of a published note: no author, no reviewer, no review notes (agent ids and review comments never
 * reach a production build). The review states stay so `releaseStatus` still reads "published".
 */
export function publicNote(n: HandwrittenNote): HandwrittenNote {
  return { ...n, author: "", review: { content: n.review.content, visual: n.review.visual } };
}
