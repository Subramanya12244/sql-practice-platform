/**
 * Dual-format library: the format layer of a Knowledge Library entry (Agent B). `LibraryEntry` (lib/klib/types.ts, lead) is
 * not changed: the index builder adds `formats` to the entries of the subject files when a published handwritten note exists,
 * typed here as `LibraryEntryWithFormats`. The packed search file does not carry it; search badges call `formatsOf(id)`
 * (sync, from the tiny generated dual.json). One search result per entry: the format is a badge, never a second result.
 */
import type { LibraryEntry } from "../klib/types";
import type { MindMap, ShortcutCategory } from "../learning";
import { handwrittenHref, printedHref } from "./hrefs";
import { statusOf } from "./registry";

export interface EntryFormats {
  printed: { href: string };
  /** Present only when the handwritten note is published (never for draft/review, even in a preview build). */
  handwritten?: { href: string; status: "published" };
}

export type LibraryEntryWithFormats = LibraryEntry & { formats?: EntryFormats };

/** Formats of a printed source id from the committed status list; null when the id is not a dual source. */
export function formatsOf(entryId: string): EntryFormats | null {
  const printed = printedHref(entryId);
  if (!printed) return null;
  return statusOf(entryId) === "published"
    ? { printed: { href: printed }, handwritten: { href: handwrittenHref(entryId), status: "published" } }
    : { printed: { href: printed } };
}

/**
 * The printed side of Study both, loaded by G's `loadPrinted(sourceId)` (lib/dual/printedSource.ts) from the existing
 * loaders. `md` is the body the printed page renders; `map` / `shortcut` the raw JSON sources.
 */
export interface DualPrinted {
  sourceId: string;
  format: "md" | "mindmap" | "shortcut-json";
  title: string;
  href: string;
  md?: string;
  map?: MindMap;
  shortcut?: ShortcutCategory;
}
