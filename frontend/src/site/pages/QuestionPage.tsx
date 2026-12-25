import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RelatedConcepts } from "../components/klib/RelatedConcepts";
import { sendTo } from "../lib/handoff";
// The classic visualizer (about 215 KB) loads only when the Visualize tab renders it (F-03).
const VizViewClassic = lazy(() => import("../components/VizViewClassic").then((m) => ({ default: m.VizViewClassic })));
import { ClassicExplainPanel } from "../components/visual/classic/ClassicExplainPanel";
import { WorkspaceLink } from "../components/WorkspaceLink";
import { ClassicStaleNotice } from "../components/visual/classic/ClassicStaleNotice";
import { lastSuccessful, sameSql, vizSource, type VizPin } from "../lib/visual/classic/vizSource";
import { addSession, getExecs, getSessions, highlightInEditor, type ExecRecord, type VizSession } from "../lib/vizHistory";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Icon } from "../components/Icon";
import { HintLadder } from "../components/HintLadder";
import { SolveTimer } from "../components/SolveTimer";
import { SessionHistory } from "../components/SessionHistory";
import { Comments, CommunitySolutions } from "../components/Community";
import { usePage } from "../SiteApp";
import { InlineMarkdown, Markdown } from "../components/Markdown";
import { Container, buttonClass } from "../components/ui";
import { SchemaEyebrow } from "../components/ledger";
import { DifficultyGlyph, SolvedStamp } from "../components/practice-motion/Glyphs";
import { ShareButton } from "../components/ShareButton";
import { SchemaPanel } from "../components/SchemaPanel";
import { SITE_NAME, Seo, breadcrumbs, canonical, clip, faqPage } from "../lib/seo";
import { getProgress, markRevealed, recordHint, useProgress } from "../lib/progress";
import { SOLUTION_LEVEL, stageOfLevel } from "../lib/learning/hintStages";
import { overrideKey, useContent } from "../lib/contentOverrides";
import { track } from "../lib/activity";
import { EditorSkeleton } from "../components/practice-motion/EditorSkeleton";
import { IdeLayout } from "../components/sql-ide/IdeLayout";
import { OnboardingSlot } from "../components/sql-ide/OnboardingSlot";
import { TimerSlot } from "../components/practice-motion/TimerSlot";
import "../components/practice-motion/practiceMotion.css";

const PracticePanel = lazy(() => import("../components/PracticePanel"));

type Tab = "description" | "hints" | "visualize" | "history" | "solution" | "discuss" | "interview";

function Section({ id, title, children, first }: { id: string; title: string; children: React.ReactNode; first?: boolean }) {
  return (
    <section aria-labelledby={id} className={first ? "" : "mt-8"}>
      <h2 id={id} className="mb-3 border-t border-surface-border pt-3 font-display text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** `moved` is true once the learner has changed tab: from then on a panel that becomes visible fades in. The first render never animates. */
function Panel({ id, active, children, moved = false }: { id: Tab; active: Tab; children: React.ReactNode; moved?: boolean }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={active !== id} className={moved && active === id ? "pm-panel-in" : undefined}>
      {children}
    </div>
  );
}

function PrevNext({ q, dir }: { q?: { slug: string; number: number; title: string }; dir: "prev" | "next" }) {
  const Icon = dir === "prev" ? ArrowLeft : ArrowRight;
  const label = dir === "prev" ? "Previous question" : "Next question";
  if (!q) return <span className="p-2 text-ink-faint opacity-40"><Icon className="h-4 w-4" aria-hidden /></span>;
  return (
    <Link to={`/questions/${q.slug}`} className="border border-surface-border p-2 text-ink-muted hover:bg-hover/5 hover:text-ink" aria-label={`${label}: Q${q.number} ${q.title}`} title={`Q${q.number} ${q.title}`}>
      <Icon className="h-4 w-4" aria-hidden />
    </Link>
  );
}

export function QuestionPage() {
  const { data } = usePage();
  const q = data.question!;
  const progress = useProgress();
  const [mounted, setMounted] = useState(false);
  const content = useContent();
  const override = content.overrides.get(overrideKey("sql", q.number));
  const [justSolved, setJustSolved] = useState(false);
  const [tab, setTab] = useState<Tab>("description");
  // The approach and the solution are rendered only after the learner opens them, so neither is in the prerendered HTML or the DOM before then.
  const [approachOpen, setApproachOpen] = useState(false);
  const [solutionOpen, setSolutionOpen] = useState(false);
  // Motion state (practice-motion): the learner has changed tab at least once, and a successful run has not been visualized yet.
  const [tabMoved, setTabMoved] = useState(false);
  const [vizFresh, setVizFresh] = useState(false);
  const goTab = (t: Tab) => {
    setTabMoved(true);
    if (t === "visualize") setVizFresh(false);
    setTab(t);
  };
  const navigate = useNavigate();
  const histKey = `q${q.number}`;
  const [execs, setExecs] = useState<ExecRecord[]>([]);
  const [sessions, setSessions] = useState<VizSession[]>([]);
  // The Visualize panel shows the newest successful run (see lib/visual/classic/vizSource.ts); `pin` is an explicit pick that lasts until the next run.
  const [vizStarted, setVizStarted] = useState(false);
  const [vizPin, setVizPin] = useState<VizPin | null>(null);
  useEffect(() => {
    setExecs(getExecs(histKey));
    setSessions(getSessions(histKey));
    setVizStarted(false);
    setVizPin(null);
    setVizFresh(false);
    // A new question starts clean: no verdict, opened solution or tab carried over from the previous one.
    setJustSolved(false);
    setApproachOpen(false);
    setSolutionOpen(false);
    setTab("description");
    track("sql_opened", histKey);
  }, [histKey]);
  const latest = execs[0]?.sql ?? progress.questions[q.number]?.lastSql ?? "";
  // PracticePanel records each run and submit in the execution history; refresh the list.
  const onRan = useCallback((_sql?: string, result?: { success: boolean }) => {
    setExecs(getExecs(histKey));
    if (result?.success) setVizFresh(true);
  }, [histKey, q.number]);
  const viz = vizSource({ execs, draft: progress.questions[q.number]?.lastSql, started: vizStarted, pin: vizPin });
  const pinTo = (sql: string) => {
    const newest = execs[0];
    setVizStarted(true);
    // The newest successful run is what an unpinned panel follows; anything else is pinned until the next execution.
    setVizPin(newest && sameSql(sql, lastSuccessful(execs)?.sql) ? null : { sql, after: newest?.at ?? "" });
  };
  const visualizeNow = (sql: string) => {
    pinTo(sql);
    goTab("visualize");
  };
  const panelRef = useRef<HTMLDivElement>(null);

  // Load the editor bundle only once its slot is near the viewport, so reading
  // the question (and Google's render of it) doesn't pay for Monaco.
  useEffect(() => {
    const el = panelRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      setMounted(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
          idle(() => setMounted(true));
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    setJustSolved(false);
    setTab("description");
    setApproachOpen(false);
    setSolutionOpen(false);
  }, [q.number]);

  const pos = data.index.findIndex((x) => x.number === q.number);
  const prev = data.index[pos - 1];
  const next = data.index[pos + 1];
  const related = q.related.map((n) => data.index.find((x) => x.number === n)).filter(Boolean);
  const topic = data.topics.find((t) => t.slug === q.topic);
  const path = `/questions/${q.slug}`;
  const solved = !!progress.questions[q.number]?.solvedAt;

  const jsonLd: object[] = [
    breadcrumbs([
      { name: "Home", path: "/" },
      { name: q.topicLabel, path: `/topics/${q.topic}` },
      { name: `Q${q.number} ${q.title}`, path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      name: `${q.title} — SQL practice question`,
      description: clip(q.objective || q.problem, 300),
      url: canonical(path),
      learningResourceType: "Practice problem",
      educationalLevel: q.difficulty,
      teaches: q.concepts,
      inLanguage: "en",
      isAccessibleForFree: true,
      provider: { "@type": "Organization", name: SITE_NAME },
    },
  ];
  if (q.followups.length) jsonLd.push(faqPage(q.followups));

  const tabs: { id: Tab; label: string }[] = [
    { id: "description", label: "Description" },
    { id: "hints", label: "Hints" },
    { id: "visualize", label: "Visualize query" },
    { id: "history", label: "History" },
    { id: "solution", label: "Solution" },
    { id: "discuss", label: "Discuss" },
    ...(q.followups.length ? [{ id: "interview" as Tab, label: "Interview Q&A" }] : []),
  ];

  return (
    <Container wide className="pt-4">
      <Seo
        title={`Q${q.number}: ${q.title} — ${q.topicLabel} SQL Practice`}
        description={clip(`${q.objective || q.problem} Practice this ${q.topicLabel} SQL question free with solution and explanation.`)}
        path={path}
        type="article"
        jsonLd={jsonLd}
        image={`/og/${q.slug}.png`}
      />

      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <nav aria-label="Breadcrumb" className="w-full text-xs text-ink-faint">
          <Link to="/questions" className="font-mono hover:text-ink">questions</Link>
          <span className="mx-1.5 font-mono">/</span>
          <Link to={`/topics/${q.topic}`} className="hover:text-ink">{q.topicLabel}</Link>
        </nav>
        <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
          <span className="mr-2 font-mono text-ink-faint">Q{String(q.number).padStart(2, "0")}</span>
          {q.title}
        </h1>
        <DifficultyGlyph level={q.difficulty} />
        <WorkspaceLink id={`sql:${q.slug}`} />
        {solved && (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wide text-accent-muted">
            <SolvedStamp /> Solved
          </span>
        )}
        {!override?.disabled && <TimerSlot><SolveTimer meta={{ kind: "sql", ref: `sql:${q.number}`, difficulty: q.difficulty, topic: q.topic }} /></TimerSlot>}
        <a
          href="#editor"
          className={`${buttonClass("primary", "sm")} lg:hidden`}
          onClick={(e) => {
            // On phones the editor (and the share-link reader with it) mounts only once it scrolls near. Following the link
            // would replace a `#share=…` hash before that, and the shared query would be lost: scroll there and keep the hash.
            if (!window.location.hash.startsWith("#share=")) return;
            e.preventDefault();
            document.getElementById("editor")?.scrollIntoView({ block: "start" });
          }}
        >
          Jump to the editor
        </a>
        <nav className="ml-auto flex items-center gap-1" aria-label="Question navigation">
          <PrevNext q={prev} dir="prev" />
          <PrevNext q={next} dir="next" />
        </nav>
      </header>

      {/* Laptop and up: a fixed-height IDE whose two panes resize (mouse or keyboard), collapse and scroll on their own (A, S10). Phones: stacked, with a section switcher. */}
      <OnboardingSlot className="mt-2" />
      <IdeLayout storageKey="df-question-split" className="mt-3 lg:h-[calc(100dvh-9.75rem)] lg:min-h-[560px]" leftId="question-pane" rightId="editor" leftLabel="Problem" rightLabel="Editor" sections={[{ id: "pp-results", label: "Results" }]} defaultLeft={46}
        left={
        <section id="question-pane" className="flex min-h-0 flex-1 scroll-mt-28 flex-col overflow-hidden border border-surface-border bg-surface" aria-label="Question">
          <div role="tablist" aria-label="Question sections" className="scroll-fade-x flex shrink-0 gap-0.5 overflow-x-auto border-b border-surface-border px-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                onClick={() => goTab(t.id)}
                className={`relative whitespace-nowrap border-b-2 px-2.5 py-2.5 text-[13px] font-medium transition-colors ${
                  tab === t.id ? "border-ink font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {t.label}
                {t.id === "visualize" && vizFresh && tab !== "visualize" && <span className="pm-dot" aria-hidden data-testid="pm-viz-fresh" />}
              </button>
            ))}
          </div>

          {/* Every panel stays in the HTML (search engines read it); only the active one is shown. The approach and the solution are the exception: they are rendered only once opened. */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <Panel id="description" active={tab} moved={tabMoved}>
              <p className="font-mono text-xs text-ink-muted" aria-label="Concepts">{q.concepts.slice(0, 6).join(" · ")}</p>
              <Markdown source={q.problem} className="mt-4 text-ink" />
              {q.objective && (
                <div className="mt-4 border-y border-surface-border py-3 text-sm text-ink">
                  <SchemaEyebrow className="mb-1">Task</SchemaEyebrow>
                  <p><strong className="sr-only">Task:</strong> <InlineMarkdown source={q.objective} /></p>
                </div>
              )}
              <p className="mt-4 text-sm text-ink-muted">
                <strong className="text-ink">Tables:</strong>{" "}
                {q.tables.map((t, i) => (
                  <span key={t}>
                    <code className="font-mono text-ink">{t}</code>
                    {i < q.tables.length - 1 ? ", " : ""}
                  </span>
                ))}
              </p>
              {q.expectedOutput && (
                <div className="mt-6">
                  <SchemaEyebrow as="h2" className="mb-2">Expected output</SchemaEyebrow>
                  <Markdown source={q.expectedOutput} className="text-sm" />
                </div>
              )}
              {((data.notes?.length ?? 0) > 0 || (data.patterns?.length ?? 0) > 0 || !!data.klibRelated?.page?.length) && (
                <div className="mt-6 border-t border-surface-border pt-3 text-sm">
                  <SchemaEyebrow>Learn the concepts</SchemaEyebrow>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {data.notes?.map((n) => <Link key={n.slug} to={`/notes/${n.slug}`} className="pq-link">{n.title}</Link>)}
                    {data.patterns?.map((p) => <Link key={p.slug} to={`/patterns/${p.slug}`} className="pq-link">Pattern: {p.title}</Link>)}
                  </p>
                  {/* agent E (klib): Knowledge Library concept notes for this question, from its notes/topic/concepts (additive). */}
                  <RelatedConcepts links={data.klibRelated?.page} className="mt-2" />
                </div>
              )}
              {data.schema && (
                <div className="mt-6">
                  <SchemaPanel schema={data.schema} highlight={q.tables} />
                </div>
              )}
              <p className="mt-6 text-sm text-ink-muted">
                Stuck? Try the{" "}
                <button type="button" className="pq-link font-medium" onClick={() => goTab("hints")}>hints</button>{" "}
                before the solution.
              </p>
            </Panel>

            <Panel id="hints" active={tab} moved={tabMoved}>
              <HintLadder q={q} notes={data.notes ?? []} />
              {q.pitfalls.length > 0 && (
                <Section id="pitfalls" title="Common pitfalls">
                  <ul className="list-disc space-y-2 pl-5 text-sm text-ink-muted">
                    {q.pitfalls.map((p, i) => <li key={i}><Markdown source={p} /></li>)}
                  </ul>
                </Section>
              )}
            </Panel>

            <Panel id="visualize" active={tab} moved={tabMoved}>
              {tab === "visualize" && (
                <div className={`space-y-3 ${tabMoved ? "pm-fade" : ""}`}>
                  <ClassicStaleNotice status={viz.status} reason={viz.reason} />
                  {execs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <button type="button" onClick={() => pinTo(execs[0].sql)} className={buttonClass("primary", "sm")}>
                        {viz.sql ? "Visualize my latest query" : "Visualize my query"}
                      </button>
                      {viz.sql && viz.lastSuccessfulSql && !sameSql(viz.sql, viz.lastSuccessfulSql) && (
                        <button type="button" onClick={() => pinTo(viz.lastSuccessfulSql!)} className={buttonClass("secondary", "sm")}>
                          Show my last successful run
                        </button>
                      )}
                      <span className="text-xs text-ink-faint">{`Last ${execs[0].kind}${execs[0].ok ? "" : " (failed)"} · attempt ${execs[0].attempt} · ${new Date(execs[0].at).toLocaleTimeString()}`}</span>
                    </div>
                  )}
                  {viz.sql && (
                    <Suspense fallback={<p role="status" data-testid="classic-loading" className="text-sm text-ink-muted">Visualizing…</p>}>
                      <VizViewClassic
                        key={viz.sql}
                        sql={viz.sql}
                        onClause={(r) => highlightInEditor(viz.sql!, r)}
                        onDone={(summary) => {
                          const attempt = execs.find((e) => e.sql === viz.sql)?.attempt ?? getProgress().questions[q.number]?.attempts ?? 0;
                          addSession(histKey, { sql: viz.sql!, attempt, dataset: "northwind", ...summary });
                          setSessions(getSessions(histKey));
                        }}
                      />
                    </Suspense>
                  )}
                  {(viz.sql ?? latest).trim() && <ClassicExplainPanel ctx={{ lang: "sql", code: viz.sql ?? latest, topic: q.topic, prompt: q.title }} exec={execs.find((e) => e.sql === (viz.sql ?? latest))} />}
                </div>
              )}
            </Panel>

            <Panel id="history" active={tab} moved={tabMoved}>
              {tab === "history" && (
                <div className="space-y-6 text-sm">
                  <SessionHistory sessionRef={`sql:${q.number}`} />
                  <section>
                    <h2 className="font-display text-lg font-bold text-ink">Execution history</h2>
                    {!execs.length && <p className="mt-1 text-ink-muted">Nothing yet — runs and submits for this question appear here.</p>}
                    <ul className="mt-2 space-y-2">
                      {execs.slice(0, 20).map((e, i) => (
                        <li key={i} className="border-b border-surface-border py-2">
                          <p className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={e.kind === "submit" ? (e.correct ? "font-semibold text-success" : "font-semibold text-danger") : e.ok ? "text-ink-muted" : "text-danger"}>
                              {e.kind === "submit" ? <span className="inline-flex items-center gap-1"><Icon icon={e.correct ? Check : X} size="inline" />submit</span> : e.ok ? `run · ${e.rows ?? 0} ${e.rows === 1 ? "row" : "rows"}` : "run · error"}
                            </span>
                            <span className="text-ink-faint">attempt {e.attempt} · {new Date(e.at).toLocaleString()}</span>
                            <button type="button" onClick={() => visualizeNow(e.sql)} className="pq-link ml-auto">Visualize</button>
                          </p>
                          <code className="mt-1 block truncate text-xs text-ink">{e.sql.replace(/\s+/g, " ")}</code>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h2 className="font-display text-lg font-bold text-ink">Visualizations</h2>
                    {!sessions.length && <p className="mt-1 text-ink-muted">Visualizations you open are saved here, linked to the attempt they came from.</p>}
                    <ul className="mt-2 space-y-2">
                      {sessions.map((s) => (
                        <li key={s.id} className="border-b border-surface-border py-2">
                          <p className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            <span className="font-medium text-ink">{s.structure}</span>
                            <span>attempt {s.attempt} · {new Date(s.at).toLocaleString()}</span>
                            {s.planRoot && <span>plan: {s.planRoot}{s.planCost !== undefined ? ` (cost ${s.planCost.toFixed(1)})` : ""}</span>}
                            <button type="button" onClick={() => visualizeNow(s.sql)} className="pq-link ml-auto">Reopen</button>
                          </p>
                          <code className="mt-1 block truncate text-xs text-ink">{s.sql.replace(/\s+/g, " ")}</code>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              )}
            </Panel>

            <Panel id="solution" active={tab} moved={tabMoved}>
              <Section id="approach" title="Approach" first>
                <details key={`approach-${q.number}`} className="border border-surface-border bg-surface-raised p-4" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) setApproachOpen(true); }}>
                  <summary className="cursor-pointer font-medium text-ink">Show the approach</summary>
                  {approachOpen && <Markdown source={q.approach} className="mt-3 text-sm" />}
                </details>
              </Section>
              <Section id="solution-sql" title="Solution">
                <details
                  key={`solution-${q.number}`}
                  className="border border-surface-border bg-surface-raised p-4"
                  onToggle={(e) => {
                    if ((e.currentTarget as HTMLDetailsElement).open) {
                      setSolutionOpen(true);
                      // Both are no-ops once the question is solved: looking afterwards changes nothing that was earned.
                      markRevealed(q.number);
                      recordHint(q.number, SOLUTION_LEVEL, stageOfLevel(SOLUTION_LEVEL));
                    }
                  }}
                >
                  <summary className="cursor-pointer font-medium text-ink">Reveal the solution</summary>
                  {solutionOpen && (
                    <>
                      <Markdown source={"```sql\n" + q.solution + "\n```"} className="mt-3 text-sm" />
                      {q.why && <Markdown source={q.why} className="mt-4 text-sm" />}
                    </>
                  )}
                </details>
              </Section>
              {q.hadMistakes && q.myMistakes.length > 0 && (
                <Section id="real-mistakes" title="Mistakes made while solving this">
                  <div className="border border-warn/40 bg-warn-dim p-4">
                    <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-warn">
                      <AlertTriangle className="h-4 w-4" aria-hidden /> Real first-attempt errors — learn from them
                    </p>
                    <ul className="list-disc space-y-2 pl-5 text-sm text-ink">
                      {q.myMistakes.map((m, i) => <li key={i}><Markdown source={m} /></li>)}
                    </ul>
                  </div>
                </Section>
              )}
              {q.takeaway && (
                <Section id="takeaway" title="Key takeaway">
                  <p className="border-y border-surface-border py-3 text-ink"><InlineMarkdown source={q.takeaway} /></p>
                </Section>
              )}
              <CommunitySolutions number={q.number} />
            </Panel>

            <Panel id="discuss" active={tab} moved={tabMoved}>
              <Comments number={q.number} />
              {related.length > 0 && (
                <Section id="related" title="Related questions">
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {related.map((r) => r && (
                      <li key={r.slug}>
                        <Link to={`/questions/${r.slug}`} className="pq-link">Q{r.number} · {r.title}</Link>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {topic && (
                <p className="mt-6 text-sm"><Link to={`/topics/${topic.slug}`} className="pq-link">All {topic.label} questions →</Link></p>
              )}
            </Panel>

            {q.followups.length > 0 && (
              <Panel id="interview" active={tab} moved={tabMoved}>
                <h2 className="font-display text-lg font-bold text-ink">Interview follow-up questions</h2>
                <div className="mt-4 space-y-5">
                  {q.followups.map((f, i) => (
                    <div key={i}>
                      <h3 className="font-semibold text-ink">{f.question.replace(/^\d+\.\s*/, "")}</h3>
                      <Markdown source={f.answer} className="mt-1.5 text-sm text-ink-muted" />
                    </div>
                  ))}
                </div>
              </Panel>
            )}
          </div>
        </section>
        }
        right={
        <div ref={panelRef} id="editor" className="flex min-h-0 flex-1 scroll-mt-28 flex-col gap-3 lg:overflow-y-auto">
          {override?.disabled ? (
            <p role="status" className="border border-warn/40 bg-warn-dim p-4 text-sm text-ink">This question is temporarily unavailable while it is being reviewed. <Link to="/questions" className="pq-link">Choose another question</Link>.</p>
          ) : mounted ? (
            <Suspense fallback={<EditorSkeleton />}>
              <PracticePanel key={q.slug} question={q} fill onRan={onRan} shareContext={`q:${q.slug}`} onSolved={(r) => {
                if (r.correct) setJustSolved(true);
                setExecs(getExecs(histKey));
              }} />
            </Suspense>
          ) : (
            <EditorSkeleton />
          )}
          <div className="flex shrink-0 flex-wrap gap-2 text-xs">
            <Link to={`/ai-tutor?q=${q.slug}`} className="border border-surface-border px-2.5 py-1.5 text-ink-muted hover:text-ink">Open in query helper</Link>
            <Link to={`/visual-notes/sql/${q.slug}`} className="border border-accent px-2.5 py-1.5 font-medium text-ink hover:bg-hover/5">Visual notes</Link>
            <Link to={`/study-notes?add=${q.slug}`} className="border border-surface-border px-2.5 py-1.5 text-ink-muted hover:text-ink">Study notes (PDF)</Link>
            <button type="button" className={`border px-2.5 py-1.5 hover:text-ink ${vizFresh ? "border-accent text-ink" : "border-surface-border text-ink-muted"}`}
              onClick={() => { setVizStarted(true); setVizPin(null); goTab("visualize"); }}>
              Visualize ↗ tab
            </button>
            {solved && (
              <button type="button" className="border border-surface-border px-2.5 py-1.5 text-ink-muted hover:text-ink"
                onClick={() => { sendTo({ tool: "compare", a: progress.questions[q.number]?.lastSql ?? "", b: q.solution, labelA: "Your query", labelB: "Reference solution" }); navigate("/solution-comparison"); }}>
                Compare with the reference
              </button>
            )}
          </div>
          {(justSolved || solved) && (
            <div className="flex shrink-0 flex-wrap items-center gap-3 border-y border-surface-border px-1 py-3 text-sm text-ink">
              <SolvedStamp />
              <span className="font-semibold text-ink">{justSolved ? "Nice — solved!" : "You solved this one."}</span>
              <ShareButton kind="question" title={q.title} number={q.number} />
              {next && (
                <Link to={`/questions/${next.slug}`} className="pq-link ml-auto inline-flex items-center gap-1 font-medium">
                  Next question <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              )}
            </div>
          )}
        </div>
        }
      />
    </Container>
  );
}
