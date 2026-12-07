import { useEffect, useMemo, useState } from "react";
import { Timer } from "lucide-react";
import type { AssessmentSpec, Domain, ItemRef, Topic, TopicMastery } from "../../lib/learning/contract";
import { ASSESS_RULES, type AssessmentHistoryRow, clampCount, fixedMixText, poolFor } from "../../lib/learning/assess";
import { MASTERY_STATE_LABEL } from "../../lib/learning/masteryModel";
import { DOMAIN_NAME, DOMAIN_ORDER } from "../../lib/learning/topics";
import { Button } from "../ui";
import { Rule, RowCount, SchemaEyebrow } from "../ledger";

const SELECT = "min-h-[36px] border border-[color:var(--color-border-strong)] bg-surface px-2 py-1 font-mono text-sm text-ink";

export interface AssessSetupProps {
  catalogue: ItemRef[];
  topics: Topic[];
  models: TopicMastery[];
  /** The learner model has been computed (weak topics are known). Until then Start waits. */
  ready: boolean;
  history: AssessmentHistoryRow[];
  onStart: (spec: AssessmentSpec) => void;
}

/**
 * Deep link into the setup (audit C-05): `?topics=sql:joins,sql:grouping` (or `?topic=`) and `?domains=sql,python` (or
 * `?domain=`). Topics without domains imply their own domains. The seed only pre-fills the form; nothing starts on its own.
 */
export function assessSeedFromSearch(search: string): { domains?: Domain[]; topics?: string[] } {
  const p = new URLSearchParams(search);
  const list = (...keys: string[]) => keys.flatMap((k) => p.getAll(k)).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
  const isDomain = (v: string): v is Domain => (DOMAIN_ORDER as readonly string[]).includes(v);
  const topics = [...new Set(list("topics", "topic"))];
  let domains = [...new Set(list("domains", "domain").filter(isDomain))];
  if (!domains.length) domains = [...new Set(topics.map((t) => t.split(":")[0]).filter(isDomain))];
  return { ...(domains.length ? { domains } : {}), ...(topics.length ? { topics } : {}) };
}

export function AssessSetup({ catalogue, topics, models, ready, history, onStart }: AssessSetupProps) {
  const [domains, setDomains] = useState<Domain[]>(["sql", "python"]);
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState(8);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [progression, setProgression] = useState<"adaptive" | "fixed">("adaptive");
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    // After mount, so the prerendered form and the first client render match.
    const seed = assessSeedFromSearch(window.location.search);
    if (seed.domains) setDomains(seed.domains);
    if (seed.topics) { setPicked(seed.topics); setSeeded(true); }
  }, []);

  const perDomain = useMemo(() => {
    const m = new Map<Domain, number>();
    for (const it of catalogue) m.set(it.domain, (m.get(it.domain) ?? 0) + 1);
    return m;
  }, [catalogue]);
  const topicItems = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of catalogue) m.set(it.topic, (m.get(it.topic) ?? 0) + 1);
    return m;
  }, [catalogue]);
  const stateOf = useMemo(() => new Map(models.map((m) => [m.topic, MASTERY_STATE_LABEL[m.state]])), [models]);

  const shownTopics = topics.filter((t) => domains.includes(t.domain) && (topicItems.get(t.id) ?? 0) > 0);
  const chosenTopics = picked.filter((id) => shownTopics.some((t) => t.id === id));
  const spec: AssessmentSpec = { domains, ...(chosenTopics.length ? { topics: chosenTopics } : {}), count, minutes, progression };
  const available = poolFor(spec, catalogue).length;
  const real = clampCount(count, available);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="grid gap-x-14 gap-y-10 pb-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <form
        aria-labelledby="as-setup"
        onSubmit={(e) => { e.preventDefault(); if (available > 0 && ready) onStart(spec); }}
      >
        <Rule weight="heavy" />
        <SchemaEyebrow className="pt-3" table="assessment" column="setup" type="options" />
        <h2 id="as-setup" className="mt-3 font-display text-xl font-bold text-ink">Set up an assessment</h2>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold text-ink">Domains</legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {DOMAIN_ORDER.map((d) => (
              <label key={d} className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" className="h-4 w-4" checked={domains.includes(d)} onChange={() => setDomains(toggle(domains, d))} />
                {DOMAIN_NAME[d]} <span className="font-mono text-xs text-ink-faint">({perDomain.get(d) ?? 0} items)</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-muted">Mix as many as you like. Pandas and NumPy items are Python exercises, run in your browser.</p>
        </fieldset>

        <details className="mt-6" open={seeded || undefined}>
          <summary className="cursor-pointer text-sm font-semibold text-ink">Narrow to topics (optional){chosenTopics.length ? `: ${chosenTopics.length} chosen` : ": all topics"}</summary>
          <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {shownTopics.map((t) => (
              <li key={t.id}>
                <label className="flex items-center gap-2 py-1 text-sm text-ink">
                  <input type="checkbox" className="h-4 w-4" checked={picked.includes(t.id)} onChange={() => setPicked(toggle(picked, t.id))} />
                  <span className="min-w-0 truncate">{t.label}</span>
                  <span className="ml-auto shrink-0 font-mono text-[11px] text-ink-faint">{stateOf.get(t.id) ?? "not started"}</span>
                </label>
              </li>
            ))}
          </ul>
          <RowCount count={shownTopics.length} noun="topic" className="mt-2" />
        </details>

        <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="text-sm font-semibold text-ink">
            <label htmlFor="as-count">Number of items</label>
            <select id="as-count" className={`${SELECT} ml-3`} value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {ASSESS_RULES.counts.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="text-sm font-semibold text-ink">
            <label htmlFor="as-timer">Timer</label>
            <select id="as-timer" className={`${SELECT} ml-3`} value={minutes ?? 0} onChange={(e) => setMinutes(Number(e.target.value) || null)}>
              <option value={0}>No timer</option>
              {ASSESS_RULES.minutes.map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </div>
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-semibold text-ink">Difficulty</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {([["adaptive", "Adaptive", "Starts from your level in these topics. A first-try pass steps up, a pass that took more tries holds, a miss steps down. Weak topics come up more."], ["fixed", "Fixed ramp", `Easy to Hard in a set mix (${fixedMixText()}), all topics equally.`]] as const).map(([v, label, desc]) => (
              <label key={v} className={`flex cursor-pointer items-start gap-3 border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink ${progression === v ? "border-ink bg-surface-overlay" : "border-[color:var(--color-border-strong)]"}`}>
                <input type="radio" name="as-progression" className="mt-1 h-4 w-4" checked={progression === v} onChange={() => setProgression(v)} />
                <span><span className="block text-sm font-medium text-ink">{label}</span><span className="mt-0.5 block text-xs text-ink-muted">{desc}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={available === 0 || !ready}>
            <Timer className="h-4 w-4" aria-hidden /> Start assessment
          </Button>
          <p role="status" className="text-xs text-ink-muted">
            {available === 0 ? "No items match these choices." : !ready ? "Reading your progress." : `${real} of ${available} matching items${real < count ? " (fewer than requested)" : ""}${minutes ? `, ${minutes} minutes` : ", no timer"}.`}
          </p>
        </div>
        <ul className="mt-6 max-w-2xl list-disc space-y-1 pl-5 text-xs text-ink-muted">
          <li>Each item is run and graded in your browser by the same checker as practice: SQL result rows, Python visible and hidden tests.</li>
          <li>No hints or solutions during the assessment. The explanation for each item you miss is shown on the results screen.</li>
          <li>An item counts as correct only when your first submission passes. You can keep trying; a later pass is shown as passed eventually and is not counted as correct for mastery.</li>
          <li>An item you never submit before time runs out is listed as not reached, not as wrong.</li>
          <li>Results are stored as attempts and change your mastery states, so the numbers on your dashboard come from the same evidence.</li>
        </ul>
      </form>

      <section aria-labelledby="as-past">
        <Rule weight="heavy" />
        <h2 id="as-past" className="mt-3 font-display text-lg font-bold text-ink">Past practice assessments</h2>
        {history.length > 0 ? (
          <ul className="mt-3">
            {history.map((h) => (
              <li key={h.sid} className="rule-row flex items-center justify-between py-2.5 text-sm">
                <span className="text-ink-muted">{new Date(h.at).toLocaleDateString()}</span>
                <span className="font-mono font-semibold text-ink">{h.correct}/{h.total} correct on the first try{h.passed > h.correct ? `, ${h.passed} passed` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-muted">None yet. They are listed from your stored attempts on this device and account.</p>}
        <RowCount count={history.length} noun="run" className="mt-3" />
      </section>
    </div>
  );
}
