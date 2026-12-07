/**
 * "What to revise" as a plain list, for pages that show it outside the review queue (`/history`, the personal report). It reads the
 * one revision schedule (`lib/revision.ts` `scheduledItems`, the same items `/review` and the Mistake Notebook use) and adds titles
 * and links with `describeItem`. It decides nothing itself: before audit C-03 `/history` and the report ran their own rule
 * (`sqlRevision` in lib/extras.ts: unsolved, helped, 3+ errors) and could disagree with `/review`.
 *
 * A separate module so that `lib/extras.ts`, which the home page imports, does not pull the revision engine into that bundle.
 */
import { byUrgency, scheduledItems, type DueInputs } from "./revision";
import { describeItem, type SessionItem } from "./revisionSession";

export interface RevisionRow extends SessionItem {
  /** Due on or before today (the review queue's "Due now"); otherwise scheduled for a later day. */
  dueNow: boolean;
}

/** Due items first (most urgent first, as on /review), then upcoming ones by date. `limit` caps the list. */
export function revisionList(i: DueInputs, today: string, limit = 100): RevisionRow[] {
  const items = scheduledItems(i, today);
  const due = items.filter((d) => d.due <= today).sort(byUrgency);
  const later = items.filter((d) => d.due > today).sort((a, b) => a.due.localeCompare(b.due) || byUrgency(a, b));
  const meta = { index: i.index, exercises: i.exercises };
  const rows: RevisionRow[] = [];
  for (const d of [...due, ...later]) {
    const s = describeItem(d, meta);
    if (s) rows.push({ ...s, dueNow: d.due <= today });
    if (rows.length >= limit) break;
  }
  return rows;
}
