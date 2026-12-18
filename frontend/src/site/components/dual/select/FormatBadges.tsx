/**
 * Format availability of a library entry (Agent G): "✓ Printed" for every printed source of the dual library and
 * "✓ Handwritten notes" only when a handwritten note is servable in this build; otherwise "Coming soon" (Agent D: the two
 * learner labels of lib/dual/status.ts, never a date) (published; a VITE_DF_DUAL_PREVIEW=1 build also
 * shows draft/review notes and labels the badge "preview"). Entries that are not dual sources (Visual Notes, library concept
 * notes, datasets, tools) show no format badge. Glyph + word, never colour alone. Synchronous (generated status list), so the
 * server render and hydration agree.
 */
import { Link } from "react-router-dom";
import { DUAL_PREVIEW, hasPublished } from "../../../lib/dual/registry";
import { handwrittenHref, printedHref } from "../../../lib/dual/hrefs";
import { formatsOf } from "../../../lib/dual/formats";
import { LEARNER_LABEL } from "../../../lib/dual/status";

export interface DualAvailability { printed: boolean; handwritten: boolean; preview: boolean }

/** Null when the id is not a printed source of the dual library. */
/** From B's `formatsOf` (published notes only); a preview build adds its draft/review notes, labelled as preview. */
export function availabilityOf(id: string): DualAvailability | null {
  const f = formatsOf(id);
  if (!f) return null;
  const preview = !f.handwritten && DUAL_PREVIEW && hasPublished(id);
  return { printed: true, handwritten: !!f.handwritten || preview, preview };
}
export type FormatFilter = "" | "handwritten" | "printed";
export const FORMAT_FILTERS: readonly { id: Exclude<FormatFilter, "">; label: string }[] = [
  { id: "handwritten", label: "Has handwritten notes" },
  { id: "printed", label: "Printed only" },
];
export const isFormatFilter = (v: string | null | undefined): v is FormatFilter => v === "" || v === "handwritten" || v === "printed";
/** Format filter predicate: "handwritten" = a handwritten note is available; "printed" = a printed source without one. */
export function matchesFormat(id: string, f: FormatFilter): boolean {
  if (!f) return true;
  const a = availabilityOf(id);
  if (!a) return false;
  return f === "handwritten" ? a.handwritten : !a.handwritten;
}

export function FormatBadges({ id, className = "" }: { id: string; className?: string }) {
  const a = availabilityOf(id);
  if (!a) return null;
  return (
    <span className={`dfmt ${className}`} data-testid="dual-formats" data-formats={a.handwritten ? "printed handwritten" : "printed"}>
      <span className="dfmt__b"><span aria-hidden="true">✓ </span>Printed</span>
      {a.handwritten
        ? <span className="dfmt__b" data-hw=""><span aria-hidden="true">✓ </span>{LEARNER_LABEL.published}{a.preview ? " (preview)" : ""}</span>
        : <span className="dfmt__b" data-soon=""><span className="sr-only">Handwritten notes: </span>{LEARNER_LABEL.unpublished}</span>}
    </span>
  );
}

/**
 * Agent D: the two actions of a library row whose handwritten note is available ("Open handwritten notes", "Read original
 * theory"). Rendered OUTSIDE the row link (no nested anchors); nothing for other entries (their row opens the printed page
 * and the badge says "Coming soon"). Each target is at least 44 x 44 px (library.css `.dfa`).
 */
export function FormatActions({ id, title }: { id: string; title: string }) {
  const a = availabilityOf(id);
  const printed = printedHref(id);
  if (!a?.handwritten || !printed) return null;
  return (
    <span className="dfa" data-testid="dual-actions" data-entry={id}>
      <Link to={handwrittenHref(id)} className="dfa__a" data-action="handwritten" aria-label={`Open handwritten notes: ${title}`}>Open handwritten notes</Link>
      <Link to={printed} className="dfa__a" data-action="printed" aria-label={`Read original theory: ${title}`}>Read original theory</Link>
    </span>
  );
}
