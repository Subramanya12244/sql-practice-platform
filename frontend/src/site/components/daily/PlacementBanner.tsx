import { Link } from "react-router-dom";
import { Button, ButtonLink } from "../ui";
import { Rule } from "../ledger";
import { DAY_BY_ID, PHASE_BY_ID, dayHref } from "../../lib/daily";
import { PLACEMENT_BLOCKS, clearPlacement, pathTitle, usePlacementDraftPeek, type PlacementRecord } from "../../lib/placement";

/**
 * /daily: the placement check's recommendation, or an invitation to take it. The page passes `rec` from `usePlacement`, which is
 * null on the server and the first client render, so the prerendered HTML always holds the invitation and hydration matches.
 * A check in progress (read after mount too) adds a "resume" line.
 */
export function PlacementBanner({ rec }: { rec: PlacementRecord | null }) {
  const day = rec ? DAY_BY_ID.get(rec.day) : undefined;
  const draft = usePlacementDraftPeek();
  const resume = draft && (
    <p className="mt-2 text-sm text-ink-muted" data-testid="placement-draft">
      You have a placement check in progress (question {draft.question} of {PLACEMENT_BLOCKS.length + 1}): <Link to="/daily/placement" className="font-medium text-ink underline underline-offset-2">resume it</Link>.
    </p>
  );
  if (!rec || !day) {
    if (resume) return resume;
    return (
      <p className="border-l-2 border-ink pl-3 text-sm text-ink-muted" data-testid="placement-invite">
        Already know some Python or SQL? The <Link to="/daily/placement" className="font-medium text-ink underline underline-offset-2">placement check</Link> (7 questions) suggests where to start.
      </p>
    );
  }
  const placed = PLACEMENT_BLOCKS.filter((b) => rec.placed.includes(b.phase));
  const path = pathTitle(rec.path);
  return (
    <section aria-labelledby="placement-h" data-testid="placement-banner">
      <Rule weight="heavy" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pt-3">
        <h2 id="placement-h" className="font-display text-xl font-bold text-ink">Recommended for you: Day {day.day}</h2>
        <p className="font-mono text-xs text-ink-faint">Placement check · {rec.at.slice(0, 10)}</p>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-ink-muted">
        {day.title} · {PHASE_BY_ID.get(day.phase)?.title}.{" "}
        {placed.length ? `Placed past: ${placed.map((b) => b.label).join(", ")}. Those days stay open and are not marked completed.` : "Nothing was placed past."}
        {path ? ` Path you picked: ${path}.` : ""}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ButtonLink to={dayHref(day)} size="sm">Go to Day {day.day}</ButtonLink>
        <ButtonLink to="/daily/placement" size="sm" variant="secondary">Retake</ButtonLink>
        {/* Ignoring the result never drops a retake in progress. */}
        <Button size="sm" variant="ghost" onClick={() => clearPlacement({ draft: false })} aria-describedby="placement-ignore-note">Ignore result</Button>
        <span id="placement-ignore-note" className="text-xs text-ink-faint">Ignoring removes the recommendation and the placed-past marks.</span>
      </div>
      {resume}
    </section>
  );
}
