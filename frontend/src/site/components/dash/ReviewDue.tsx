import { Link } from "react-router-dom";
import type { DueItem } from "../../lib/learning/contract";
import { reviewDueCounts } from "../../lib/revision";
import { ButtonLink } from "../ui";
import { Rule } from "../ledger";

/** Where both links go: /review starts a session of everything due (ReviewPage handles `start=due`). */
export const REVIEW_SESSION_HREF = "/review?start=due";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Dashboard card: "N questions due for review", from the learner model's due items (lib/revision.ts, the one due selector).
 * `ready` is false on the server and until the model has loaded after mount; the card then shows a dash, never a guess.
 */
export function ReviewDueCard({ due, ready }: { due: readonly DueItem[]; ready: boolean }) {
  const c = reviewDueCounts(due);
  const extra = [c.overdue > 0 && `${c.overdue} overdue`, c.lessons > 0 && plural(c.lessons, "lesson review")].filter(Boolean).join(" · ");
  return (
    <section aria-labelledby="review-due-h" data-testid="review-due-card" className="mt-8">
      <Rule weight="heavy" />
      <h2 id="review-due-h" className="df-sheet__title pt-3">{!ready ? "Due for review" : c.questions > 0 ? `${plural(c.questions, "question")} due for review` : "Nothing due for review"}</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {!ready ? "—" : c.questions > 0 ? `Re-solve them from memory to keep them. ${extra}` : c.lessons > 0 ? `${plural(c.lessons, "lesson review")} due on Daily Learning.` : "Solved and missed questions come back here on their review day."}
      </p>
      {ready && (
        <div className="mt-3">
          {c.questions > 0
            ? <ButtonLink to={REVIEW_SESSION_HREF} size="sm">Start review session</ButtonLink>
            : <Link to={c.lessons > 0 ? "/daily#revision" : "/review"} className="font-mono text-xs font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">{c.lessons > 0 ? "Open the revision schedule" : "Open the review queue"}</Link>}
        </div>
      )}
    </section>
  );
}

/** A gentle line in the daily-goal area when questions are due and today's goal is not met yet. Renders nothing otherwise. */
export function ReviewNudge({ due, ready, goalMet }: { due: readonly DueItem[]; ready: boolean; goalMet: boolean }) {
  const { questions } = reviewDueCounts(due);
  if (!ready || questions === 0 || goalMet) return null;
  return (
    <p className="mt-3 max-w-md border-l-2 border-ink pl-3 text-sm text-ink-muted" data-testid="review-nudge">
      {plural(questions, "question")} due for review. A few minutes now keeps them fresh, and keeps your streak going.{" "}
      <Link to={REVIEW_SESSION_HREF} className="font-medium text-ink underline underline-offset-2">Review now</Link>
    </p>
  );
}
