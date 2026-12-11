/**
 * Shapes of the generated Knowledge Library index (content/klib/generated/*.json, written by `npm run klib:index`).
 * Types only. E's search reads `KlibSearchFile`; the hub embeds `KlibSummary`; subject pages embed a lite list.
 */
import type { Difficulty, KlibSubject, LibraryEntry, LibraryKind } from "./types";

export const KLIB_INDEX_VERSION = 1;

/** Coverage of one target topic by real entries. `klib`: new concept notes; `existing`: theory that already existed. */
export interface TopicCoverage { id: string; title: string; order: number; klib: string[]; existing: string[] }

export interface KlibSubjectFile {
  version: number;
  subject: KlibSubject;
  entries: LibraryEntry[];
  topics: TopicCoverage[];
}

/** One search document: a LibraryEntry without the link lists (fill them with [] to get a LibraryEntry back). */
export type SearchEntry = Omit<LibraryEntry, "prerequisites" | "related" | "estMinutes" | "progressKey">;
export interface KlibSearchFile { version: number; entries: SearchEntry[] }

/** What a list row needs: small enough to embed every entry of a subject in a page. */
export interface EntryLite {
  id: string;
  kind: LibraryKind;
  title: string;
  subject: KlibSubject;
  category: string;
  difficulty?: Difficulty;
  summary: string;
  href: string;
  topics: string[];
  estMinutes?: number;
  progressKey?: string;
}

export interface ConceptLite { id: string; title: string; subject: KlibSubject; category: string; difficulty: Difficulty; summary: string; href: string; estMinutes: number }

export interface KlibSummary {
  version: number;
  total: number;
  byKind: Record<LibraryKind, number>;
  subjects: {
    id: KlibSubject;
    label: string;
    blurb: string;
    total: number;
    byKind: Record<LibraryKind, number>;
    /** Topic coverage counts: topics with a concept note, with existing theory only, and with nothing yet. */
    coverage: { topics: number; klib: number; existing: number; missing: number };
  }[];
  /** Published concept notes (newest library content), compact. */
  concepts: ConceptLite[];
  /** Per subject, the first Beginner theory entries with no prerequisites: honest "start here" suggestions (structure, not popularity). */
  foundations: EntryRef[];
}

/** A resolved link target for an entry id (title and page), embedded with pages that link to other entries. */
export interface EntryRef { id: string; title: string; href: string; kind: LibraryKind; subject: KlibSubject }

/** Page data of /knowledge-library/:subject. */
export interface KlibSubjectPage {
  subject: KlibSubject;
  label: string;
  blurb: string;
  entries: EntryLite[];
  topics: TopicCoverage[];
  /** Titles of topic-coverage ids that belong to another subject's list. */
  refs: Record<string, EntryRef>;
}
