import type { ComponentType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { CountUp } from "./Motion";
import { Difficulty } from "./ui";
import { InlineMarkdown } from "./Markdown";
import type { QuestionSummary } from "../types";

/**
 * A measurement on a rule, not in a box (Phase 4B). Same props as `StatCard` in ui.tsx, which this replaces on the working routes:
 * a strong hairline above, the label in mono caps, the figure in mono, the hint beneath. `icon` is accepted for call-site
 * compatibility and ignored (an icon next to a figure carries nothing the label does not). A trend keeps its word and its direction glyph.
 */
export function StatCard({ label, value, hint, trend }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ComponentType<{ className?: string }>; trend?: { direction: "up" | "down" | "flat"; label: string } }) {
  const glyph = trend ? { up: "▲", down: "▼", flat: "–" }[trend.direction] : "";
  const tone = trend ? { up: "text-success", down: "text-danger", flat: "text-ink-faint" }[trend.direction] : "";
  return (
    <div className="border-t border-[color:var(--color-border-strong)] pt-2">
      <p className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">{label}</p>
      <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-ink">{typeof value === "number" ? <CountUp value={value} /> : value}</p>
      {(hint || trend) && (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
          {trend && <span className={`font-medium ${tone}`}><span aria-hidden>{glyph} </span>{trend.label}</span>}
          {hint}
        </p>
      )}
    </div>
  );
}

export interface LinkRowItem { key: string; to: string; title: ReactNode; note?: ReactNode; meta?: ReactNode }

/**
 * A ruled list of links in place of a grid of equal cards: title and note on the left, a mono key on the right, a hairline
 * between rows, the psql footer at the end. `as="ol"` when the order is meaningful.
 */
export function LinkRows({ items, noun = "row", label, as: Tag = "ul", renderLink, className = "" }: { items: LinkRowItem[]; noun?: string; label?: string; as?: "ul" | "ol"; renderLink: (item: LinkRowItem, className: string) => ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Tag aria-label={label} className="border-t-[3px] border-ink">
        {items.map((it) => (
          <li key={it.key} className="rule-b-row grid items-baseline gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              {renderLink(it, "font-semibold text-ink underline decoration-ink-faint underline-offset-4 hover:decoration-ink")}
              {it.note && <p className="mt-0.5 text-sm text-ink-muted">{it.note}</p>}
            </div>
            {it.meta && <p className="font-mono text-xs tabular-nums text-ink-faint sm:text-right">{it.meta}</p>}
          </li>
        ))}
      </Tag>
      <p data-testid="row-count" className="row-count mt-3">({items.length} {items.length === 1 ? noun : `${noun}s`})</p>
    </div>
  );
}

/**
 * Questions as ruled rows (number in the gutter, title, topic, difficulty with its word, a written "Solved") ending in the psql footer.
 * Replaces a grid of `QuestionCard` boxes on the pages that list a handful of questions. `solved` says which numbers are done.
 */
export function QuestionRows({ questions, solved, label, status, noteHref }: {
  questions: QuestionSummary[]; solved?: (q: QuestionSummary) => boolean; label?: string;
  /** Optional learner state for a row that is not solved (audit C-04): tried without a pass, or due for review. */
  status?: (q: QuestionSummary) => "tried" | "due" | undefined;
  /** Optional Visual Notes link for a row (audit C-04); null hides it. */
  noteHref?: (q: QuestionSummary) => string | null;
}) {
  return (
    <div>
      <ul aria-label={label} className="border-t-[3px] border-ink">
        {questions.map((q) => (
          <li key={q.slug} className="rule-b-row grid grid-cols-[3.5ch_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 py-3 sm:grid-cols-[3.5ch_minmax(0,1fr)_auto]">
            <span className="row-gutter" aria-label={`Question ${q.number}`}>{q.number}</span>
            <div className="min-w-0">
              <Link to={`/questions/${q.slug}`} className="font-semibold text-ink underline decoration-ink-faint underline-offset-4 hover:decoration-ink">{q.title}</Link>
              {q.problemShort && <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted"><InlineMarkdown source={q.problemShort} /></p>}
            </div>
            <p className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-ink-faint sm:col-start-3 sm:justify-end">
              <span>{q.topicLabel}</span>
              {q.hadMistakes && <span className="inline-flex items-center gap-1 text-warn"><AlertTriangle className="h-3 w-3" aria-hidden />trap</span>}
              {noteHref?.(q) && <Link to={noteHref(q)!} className="text-ink-muted underline underline-offset-2 hover:text-ink">Visual note</Link>}
              {status?.(q) === "due" && <span data-status="due" className="font-semibold text-warn">Review due</span>}
              {status?.(q) === "tried" && <span data-status="tried" className="text-ink-muted">Tried</span>}
              {solved?.(q) && <span className="font-semibold text-success"><span aria-hidden>✓ </span>Solved</span>}
              <Difficulty level={q.difficulty} />
            </p>
          </li>
        ))}
      </ul>
      <p data-testid="row-count" className="row-count mt-3">({questions.length} {questions.length === 1 ? "question" : "questions"})</p>
    </div>
  );
}
