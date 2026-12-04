import { Link } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import type { AssessmentResult } from "../../lib/learning/contract";
import { assessmentTotals, passedOf, type ScoredItem } from "../../lib/learning/assess";
import { Markdown } from "../Markdown";
import { Button, ButtonLink, Difficulty } from "../ui";
import { HeatBar, Rule, RowCount, SchemaEyebrow } from "../ledger";

export interface ItemMeta { title: string; path: string }

/** Everything the results screen shows. Presentational: the numbers come from `summariseAssessment` and the stored events. */
export interface AssessResultsProps {
  result: AssessmentResult;
  /** Planned items that were never opened to a result (time ran out, or Finish now). */
  unreached: number;
  timedOut: boolean;
  meta: (ref: string) => ItemMeta;
  topicLabel: (topic: string) => string;
  /** Mastery state label of a topic right now (after this run's events), when the model is ready. */
  stateLabel?: (topic: string) => string | undefined;
  /** Explanations are still being loaded for incorrect items. */
  loadingExplanations?: boolean;
  onAgain: () => void;
}

const clock = (sec: number | null) => (sec === null ? "time unknown" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);

export function AssessResults({ result, unreached, timedOut, meta, topicLabel, stateLabel, loadingExplanations, onAgain }: AssessResultsProps) {
  const t = assessmentTotals(result.items as ScoredItem[]);
  const items = result.items as ScoredItem[];
  const missed = items.filter((i) => !passedOf(i));
  return (
    <div data-testid="assess-results" className="pb-16">
      <Rule weight="heavy" />
      <section aria-labelledby="ar-score" className="pt-3">
        <SchemaEyebrow table="assessment" column="result" type="items" />
        <h2 id="ar-score" className="mt-3 font-display text-xl font-bold text-ink">Results</h2>
        {t.total === 0 ? (
          <p className="mt-2 max-w-xl text-sm text-ink-muted">
            No item was answered, so there is nothing to score and mastery did not change.{timedOut ? " Time ran out before the first submission." : ""}{unreached > 0 ? ` ${unreached} planned ${unreached === 1 ? "item was" : "items were"} not reached.` : ""}
          </p>
        ) : (
          <>
            <p className="mt-4 font-mono text-figure tabular-nums text-ink" aria-label={`${t.correct} of ${t.total} correct on the first try`}>
              <span aria-hidden="true">{t.correct}<small className="text-ink-muted">/{t.total}</small></span>
            </p>
            <p className="mt-1 font-mono text-xs text-ink-muted">
              items correct on the first try · {t.passed} passed eventually{t.retried ? ` (${t.retried} needed more than one try)` : ""} · {t.clean} without a hint{t.assisted ? ` · ${t.assisted} with hints` : ""}
              {unreached > 0 ? ` · ${unreached} not reached` : ""}{timedOut ? " · time ran out" : ""}
            </p>
            <p className="mt-2 max-w-xl text-xs text-ink-muted">Correct means your first submission passed. A pass after more tries is shown as passed eventually: it does not count as correct for your topic scores or mastery.</p>
            {unreached > 0 && <p className="mt-2 max-w-xl text-xs text-ink-muted">Items you did not reach are not counted as wrong and do not change mastery.</p>}
          </>
        )}
      </section>

      {result.byTopic.length > 0 && (
        <section aria-labelledby="ar-topics" className="mt-10">
          <Rule weight="heavy" />
          <h2 id="ar-topics" className="mt-3 font-display text-lg font-bold text-ink">By topic</h2>
          <ul className="mt-3">
            {result.byTopic.map((b) => (
              <li key={b.topic} className="rule-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_auto]">
                <span className="min-w-0 text-sm font-medium text-ink">{topicLabel(b.topic)}</span>
                <HeatBar className="order-3 col-span-2 sm:order-none sm:col-span-1" value={b.correct} max={b.total} label={`${topicLabel(b.topic)}: ${b.correct} of ${b.total} correct`} showValue valueText={`${b.correct}/${b.total}`} />
                <span className="text-right font-mono text-xs text-ink-muted">{stateLabel?.(b.topic) ? `now ${stateLabel(b.topic)!.toLowerCase()}` : ""}</span>
              </li>
            ))}
          </ul>
          <RowCount count={result.byTopic.length} noun="topic" className="mt-3" />
        </section>
      )}

      {result.items.length > 0 && (
        <section aria-labelledby="ar-items" className="mt-10">
          <Rule weight="heavy" />
          <h2 id="ar-items" className="mt-3 font-display text-lg font-bold text-ink">Items and explanations</h2>
          <ol className="mt-3">
            {items.map((it, n) => {
              const m = meta(it.ref);
              const late = !it.ok && passedOf(it);
              return (
                <li key={it.ref} className="rule-row py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-xs text-ink-faint">{String(n + 1).padStart(2, "0")}</span>
                    {it.ok ? <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> : late ? <CheckCircle2 className="h-4 w-4 text-ink-muted" aria-hidden /> : <XCircle className="h-4 w-4 text-danger" aria-hidden />}
                    <span className={`font-mono text-xs font-semibold ${it.ok ? "text-success" : late ? "text-ink-muted" : "text-danger"}`}>{it.ok ? "Correct" : late ? `Passed after ${it.attempts ?? "several"} tries` : "Incorrect"}</span>
                    <Link to={m.path} className="min-w-0 text-sm font-medium text-ink underline underline-offset-2">{m.title}</Link>
                    <Difficulty level={it.difficulty} />
                    <span className="text-xs text-ink-muted">{topicLabel(it.topic)}</span>
                    <span className="ml-auto font-mono text-xs text-ink-faint">{clock(it.sec)}</span>
                  </div>
                  {!it.ok && (
                    <div className="mt-3 max-w-3xl border-l-2 border-[color:var(--color-border-strong)] pl-4">
                      <p className="font-mono text-[11px] uppercase tracking-wide text-ink-faint">Why the answer works</p>
                      {it.explanation ? <Markdown source={it.explanation} className="mt-1 text-sm" /> : (
                        <p className="mt-1 text-sm text-ink-muted">{loadingExplanations ? "Loading the explanation." : "This item has no written explanation. Open it to see its reference solution."}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <RowCount count={result.items.length} noun="item" className="mt-3" />
        </section>
      )}

      <section aria-labelledby="ar-next" className="mt-10">
        <Rule weight="heavy" />
        <h2 id="ar-next" className="mt-3 font-display text-lg font-bold text-ink">Recommended next steps</h2>
        {result.next.length > 0 ? (
          <ul className="mt-3">
            {result.next.map((r) => (
              <li key={r.id} className="rule-row py-3">
                <Link to={r.to} className="text-sm font-medium text-ink underline underline-offset-2">{r.title}</Link>
                <p className="mt-0.5 max-w-2xl text-sm text-ink-muted">{r.why}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 max-w-xl text-sm text-ink-muted">No recommendation for these topics yet. The recommender needs more attempts before it can say anything useful.</p>
        )}
        <RowCount count={result.next.length} noun="step" className="mt-3" />
        {missed.length > 0 && (
          <p className="mt-4 max-w-2xl text-sm text-ink-muted">
            The {missed.length === 1 ? "item" : `${missed.length} items`} you missed {missed.length === 1 ? "is" : "are"} in the list above; open one to retry it, or
            {" "}<Link to="/review" className="text-ink underline underline-offset-2">review what is due</Link>.
          </p>
        )}
      </section>

      <div className="mt-10 flex flex-wrap gap-2">
        <Button onClick={onAgain}>New assessment</Button>
        <ButtonLink to="/dashboard" variant="secondary">Back to dashboard</ButtonLink>
      </div>
    </div>
  );
}
