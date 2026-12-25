import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AlertCircle, Bug, CheckCircle2, ChevronDown, ChevronUp, Clock, Download, GitBranch, Loader2, Rows3, Maximize2, Minimize2, PanelRight, Plus, X } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels";
import { useLiveCatalog, useStaticCatalog } from "../lib/sqlEditor/useCatalog";
import { catalogFromTableSchemas } from "../lib/sqlEditor/catalog";
import { useMediaQuery } from "./sql-ide/IdeLayout";
import { WorkspaceSide, type SideTab } from "./WorkspaceSide";
import { downloadText, safeName } from "../lib/workspace";
import { addExec } from "../lib/vizHistory";
import { Link } from "react-router-dom";
import { SqlEditor, type RunRequest } from "../../components/SqlEditor";
import type { EditorApi } from "../lib/editor/api";
import { ResultsPanel } from "../../components/ResultsPanel";
import type { ExecuteResult, ResultTab, ResultTarget, SubmitResult, TableSchema } from "../../types";
import type { Question } from "../types";
import type { PolicyOption } from "../workspace/adapters/sql/policy";
import { getDb, getSchemas, runQuery, submitQuery } from "../lib/browserDb";
import { completeExercise, getProgress, recordAttempt, recordMistake, recordSession, saveDraft, useProgress } from "../lib/progress";
import { SQL_KIND, classifySqlMistake, sqlFailureKind } from "../lib/mistakes";
import { SqlReviewPanel } from "./SqlReviewPanel";
import { noteAttempt, noteExecution } from "../lib/solveSessions";
import { explainError } from "../lib/errorHelp";
import { prefersReducedMotion } from "./Motion";
import { PlanTree, parsePlan, type PlanNode } from "./PlanTree";
import { FORGE_THEMES, defineForgeThemes } from "../lib/monacoTheme";
import { track } from "../lib/activity";
import { IconButton, Toolbar, ToolbarDivider } from "./ui";
import { HelpTooltip } from "../help/HelpTooltip";
import { markHeavyWork, useHeavyWorkBusy } from "../lib/anim/heavyWork";
import { runtimeFailureOf, stopQueries, useDbStatus, type DbStatus } from "../lib/dbStatus";
import { onTabListKeyDown } from "../lib/rovingTabs";
import { ResultArrival, VerdictBurst, VerdictFlash } from "./practice-motion/SqlRunFx";
import { staggerDelay, verdictOf, withHeavyWork, type Verdict } from "./practice-motion/logic";
import { Null, SchemaEyebrow } from "./ledger";
import { SolvedStamp } from "./practice-motion/Glyphs";
import { ShareButton, SharedCodeBanner, SharedCodeNotice, useShareIntake } from "./ShareCode";
import EditorWorkbench, { WorkbenchAccessory, WorkbenchInline } from "./editorTools/EditorWorkbench";
import type { InlineResultsProps } from "./editorTools/InlineResults";
import type { ToolContext } from "../lib/editorTools/types";
import { publishTestResults } from "../lib/testExplorer/store";
import { sqlChecksFromSubmit } from "../lib/testExplorer/sqlChecks";

/** Debug Studio: its chunk (and the SQL adapter it loads) downloads only when the learner presses Debug. */
const DebugStudio = lazy(() => import("./debug/DebugStudio"));

/** Editor + results for one question. Browser only — loaded lazily. */
export default function PracticePanel({
  question,
  onSolved,
  fresh = false,
  playground = false,
  lessonKey,
  fill = false,
  dataset = "northwind",
  datasetLabel = "Northwind",
  onRan,
  shareContext,
}: {
  question: Question;
  /** After every submit, with the exact SQL that was submitted. */
  onSolved?: (r: SubmitResult, sql: string) => void;
  /** Start from the starter query instead of the visitor's saved draft (mock interviews). */
  fresh?: boolean;
  /** Free-form querying: no Submit, nothing graded. */
  playground?: boolean;
  /** Learning-path exercise: graded, but tracked under this key instead of a question number. */
  lessonKey?: string;
  /** Stretch to the parent's height (question workspace) instead of fixed heights. */
  fill?: boolean;
  /** Which isolated database to run against (default Northwind). */
  dataset?: string;
  datasetLabel?: string;
  /** Called after every Run with the SQL and its result (playground history/export). */
  onRan?: (sql: string, result: import("../../types").ExecuteResult) => void;
  /** Turns on share links: the Share button, and (except in the Playground, whose page places shared code) opening a
   * `#share=` link here. The value names the page in the link, e.g. `q:q01-product-revenue` or `pg:northwind`. */
  shareContext?: string;
}) {
  const progress = useProgress();
  const saved = lessonKey ? undefined : progress.questions[question.number];
  const exerciseDone = lessonKey ? Boolean(progress.lessons?.[lessonKey]) : false;
  const [sql, setSql] = useState("");
  // The database (~5 MB compressed, cached after the first visit) starts on first interaction,
  // so reading a question page doesn't download it.
  const [wantDb, setWantDb] = useState(false);
  const [ready, setReady] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [dbRound, setDbRound] = useState(0); // Retry after the database failed to start
  const [schemas, setSchemas] = useState<TableSchema[]>([]);
  const [tabs, setTabs] = useState<ResultTab[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [target, setTarget] = useState<ResultTarget>("same");
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout>>();
  const [submittedSql, setSubmittedSql] = useState("");
  // Phase 4 motion: `arrival` counts results that arrived (a run), `verdict` the last verdict (a submit, or a failed run).
  // Both only drive one-shot CSS in practice-motion; neither changes what is rendered.
  const [arrival, setArrival] = useState<{ n: number; kind: "ok" | "err" | "strike" }>({ n: 0, kind: "ok" });
  const [verdict, setVerdict] = useState<{ n: number; kind: Verdict }>({ n: 0, kind: "none" });
  const busy = useHeavyWorkBusy();
  const [plan, setPlan] = useState<{ node: PlanNode | null; error?: string; busy?: boolean } | null>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [side, setSide] = useState<SideTab | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const [editorApi, setEditorApi] = useState<EditorApi | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Bumped by the workbench's "Reload editor now" so a new engine preference applies (the text lives here, so nothing is lost).
  const [editorEpoch, setEditorEpoch] = useState(0);
  // History of this problem's runs and submits (kept in this browser).
  const historyKey = lessonKey ? `lesson:${lessonKey}` : playground ? `pg:${dataset}` : `q${question.number}`;
  const [historyVersion, setHistoryVersion] = useState(0);
  /** One writer for the execution history (sqlp.exec.<key>), shown here and on the question's History tab. */
  const logRun = (kind: "run" | "submit", code: string, ok: boolean, rows?: number, correct?: boolean) => {
    addExec(historyKey, { at: new Date().toISOString(), kind, sql: code, ok, rows, correct, attempt: lessonKey || playground ? 0 : getProgress().questions[question.number]?.attempts ?? 0 });
    setHistoryVersion((v) => v + 1);
  };

  // Extra query tabs (scratch queries) per question/exercise. Tab "main" is the saved draft that
  // Submit grades by default; any tab can be run or submitted.
  const tabsKey = lessonKey ? `sqlp.qtabs.${lessonKey}` : playground ? `sqlp.qtabs.pg.${dataset}` : `sqlp.qtabs.q${question.number}`;
  const [qtabs, setQtabs] = useState<{ id: string; name: string; sql: string }[]>([]);
  const [activeQ, setActiveQ] = useState("main");
  useEffect(() => {
    try { setQtabs(JSON.parse(localStorage.getItem(tabsKey) ?? "[]")); } catch { setQtabs([]); }
    setActiveQ("main");
  }, [tabsKey]);
  const saveTabs = (next: { id: string; name: string; sql: string }[]) => {
    setQtabs(next);
    try { localStorage.setItem(tabsKey, JSON.stringify(next.slice(0, 5))); } catch { /* ignore */ }
  };
  const current = activeQ === "main" ? sql : qtabs.find((t) => t.id === activeQ)?.sql ?? "";

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [full]);

  // Restore the visitor's last draft for this question. Effects run only in the browser, after
  // hydration, so read storage directly: during hydration `saved` still comes from the
  // prerendered (empty) snapshot, and restoring from it would show the starter query.
  const restored = useRef<number | null>(null);
  useEffect(() => {
    if (restored.current === question.number) return;
    restored.current = question.number;
    const draft = lessonKey ? undefined : getProgress().questions[question.number]?.lastSql;
    setSql((!fresh && draft) || starter(question));
  }, [question, fresh, lessonKey]);

  useEffect(() => {
    if (!wantDb) return;
    let alive = true;
    setReady("loading");
    markHeavyWork("sql-boot", true); // PGlite starting up: animations stay quiet until it is ready
    getDb(dataset)
      .then(() => getSchemas(dataset))
      .then((s) => {
        if (!alive) return;
        setSchemas(s);
        setReady("ready");
      })
      .catch(() => alive && setReady("error"))
      .finally(() => markHeavyWork("sql-boot", false));
    return () => {
      alive = false;
      markHeavyWork("sql-boot", false);
    };
  }, [wantDb, dataset, dbRound]);

  const onChange = useCallback(
    (next: string) => {
      setSql(next);
      clearTimeout(draftTimer.current);
      if (!lessonKey) draftTimer.current = setTimeout(() => saveDraft(question.number, next), 600);
    },
    [question.number, lessonKey],
  );

  // Share links (ShareCode.tsx). A link never runs anything, and replaces the learner's own draft only after they choose to.
  const sqlNow = useRef(sql);
  sqlNow.current = sql;
  const intake = useShareIntake(shareContext && !playground ? "sql" : null);
  const [shareAsk, setShareAsk] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  useEffect(() => {
    const inc = intake.incoming;
    if (!inc) return;
    const draft = lessonKey ? undefined : getProgress().questions[question.number]?.lastSql;
    const mine = sqlNow.current;
    const sameContext = !inc.ctx || inc.ctx === shareContext;
    if (inc.code === mine) {
      intake.finish();
      setShareNote("The shared query is already in your editor.");
    } else if (sameContext && (!draft || draft === starter(question)) && (mine === starter(question) || !mine.trim())) {
      // Nothing of the learner's own to protect: open it, and say so (nothing has run).
      setActiveQ("main");
      onChange(inc.code);
      intake.finish();
      setShareNote("Opened the shared query. Nothing has run; press Run when you are ready.");
    } else {
      setShareAsk(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.incoming]);
  const openShared = () => {
    const inc = intake.incoming;
    if (inc) { setActiveQ("main"); onChange(inc.code); setShareNote("Opened the shared query. Nothing has run; press Run when you are ready."); }
    setShareAsk(false);
    intake.finish();
  };
  const keepMine = () => { setShareAsk(false); intake.finish(); };

  // Graded question pages run under the capability policy derived from the question's own reference query (docs/WORKSPACE_SQL_SAFETY.md):
  // a read-only question refuses DML and DDL before anything reaches the database. The Playground and lessons stay unrestricted.
  // If the policy cannot be derived the page behaves as before (it never refuses on a failure of the checker itself).
  const policies = useRef(new Map<number, Promise<{ policy: PolicyOption } | Record<string, never>>>());
  const policyOpts = useCallback(() => {
    if (playground || lessonKey || !question.referenceQuery) return Promise.resolve({});
    let p = policies.current.get(question.number);
    if (!p) {
      p = import("../workspace/adapters/sql/policy").then((m) => m.derivePolicy(question.referenceQuery)).then((d) => ({ policy: d.spec as PolicyOption })).catch(() => ({}));
      policies.current.set(question.number, p);
    }
    return p;
  }, [playground, lessonKey, question.number, question.referenceQuery]);

  // Where each result came from (Redesign 1): the editor text and query tab at the moment it was run, so a result can say it is stale.
  const [tabSources, setTabSources] = useState<Record<string, { editor: string; q: string }>>({});
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const targetRef = useRef(target);
  targetRef.current = target;
  const currentRef = useRef(current);
  currentRef.current = current;
  const activeQRef = useRef(activeQ);
  activeQRef.current = activeQ;

  /** Put a result in the active results tab ("Same tab") or a new one, and remember the editor text it came from. */
  const placeResult = useCallback((entry: Omit<ResultTab, "id" | "title">, source: { editor: string; q: string }, reuse?: string) => {
    const cur = tabsRef.current;
    const reuseId = reuse ?? (targetRef.current === "same" ? (cur.find((t) => t.id === activeTabRef.current) ?? cur[cur.length - 1])?.id : undefined);
    let id: string;
    let next: ResultTab[];
    if (reuseId) {
      id = reuseId;
      next = cur.map((t) => (t.id === reuseId ? { ...t, ...entry } : t));
    } else {
      id = crypto.randomUUID();
      next = [...cur, { id, title: `Result ${cur.length + 1}`, ...entry }];
    }
    tabsRef.current = next;
    activeTabRef.current = id;
    setTabs(next);
    setActiveTab(id);
    setTabSources((s) => ({ ...s, [id]: source }));
  }, []);

  /** A run or submit that threw (it should not): show a plain error instead of leaving the buttons disabled (AR-C). */
  const clientError = (): ExecuteResult => ({ success: false, columns: [], rows: [], error_type: "CLIENT", message: "Something went wrong before the query could finish. Your query is kept; try again." });

  const onRun = useCallback(
    async ({ sql: text, scope }: RunRequest) => {
      const source = { editor: currentRef.current, q: activeQRef.current };
      setRunning(true);
      setSubmitResult(null);
      try {
        let result: ExecuteResult;
        try {
          result = await withHeavyWork("sql-run", async () => runQuery(text, dataset, await policyOpts()));
        } catch {
          result = clientError();
        }
        // A timeout, Stop or a database that did not start says nothing about the learner's SQL: no mistake, no red verdict (AR-A).
        const interrupted = Boolean(runtimeFailureOf(result)) || result.error_type === "CLIENT";
        logRun("run", text, result.success, result.success ? result.row_count ?? result.rows.length : undefined);
        onRan?.(text, result);
        if (!lessonKey && !playground) {
          noteExecution(`sql:${question.number}`);
          // A statement the exercise refuses (READ_ONLY / SQL_POLICY) never reached the database: it is not a run error either.
          const refused = result.error_type === "READ_ONLY" || result.error_type === "SQL_POLICY";
          if (!result.success && !interrupted && !refused) recordMistake({ ref: `sql:${question.number}`, kind: "sql", topic: question.topic, category: classifySqlMistake(explainError(result.message)?.title, question.topic), graded: false });
        }
        track("sql_executed", lessonKey ? `lesson:${lessonKey}` : playground ? `playground:${dataset}` : `q${question.number}`, { ok: result.success });
        placeResult({ sql: text, scope, result, submitResult: null }, source);
        setArrival((a) => ({ n: a.n + 1, kind: result.success ? "ok" : "err" }));
        if (!result.success && !interrupted) setVerdict((v) => ({ n: v.n + 1, kind: "bad" }));
      } finally {
        setRunning(false);
      }
    },
    [dataset, onRan, lessonKey, playground, question.number, question.topic, placeResult, policyOpts],
  );

  const onExplain = useCallback(async () => {
    const body = current.replace(/--.*$/gm, "").trim().replace(/;\s*$/, "");
    setWantDb(true); // the plan needs the database; runQuery waits for it to start
    if (!body) return setPlan({ node: null, error: "Write a query first, then explain it." });
    if (body.includes(";")) return setPlan({ node: null, error: "EXPLAIN works on a single statement." });
    setPlan({ node: null, busy: true });
    try {
      const res = await withHeavyWork("sql-explain", async () => runQuery(`EXPLAIN (FORMAT JSON) ${body}`, dataset, await policyOpts()));
      setPlan(res.success ? { node: parsePlan(res.rows[0]?.[0]) } : { node: null, error: res.message ?? "Could not explain this query." });
    } catch {
      setPlan({ node: null, error: "Could not explain this query. Try again." });
    }
  }, [current, dataset, policyOpts]);

  // The plan renders under the editor panel, usually below the fold: bring it into view.
  useEffect(() => { if (plan) planRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [plan]);

  const onSubmit = useCallback(async () => {
    const sql = current;
    const source = { editor: sql, q: activeQ };
    setSubmitting(true);
    try {
      let result: SubmitResult;
      try {
        result = await withHeavyWork("sql-submit", async () => submitQuery(sql, question.referenceQuery, question.sortRequired, question.orderBy ?? null, dataset, await policyOpts()));
      } catch {
        const e = clientError();
        result = { correct: false, message: e.message ?? "", feedback: [], level_changed: false, error_type: "CLIENT" } as SubmitResult;
      }
      const failure = runtimeFailureOf(result) ?? ((result as { error_type?: string }).error_type === "CLIENT" ? "CLIENT" : null);
      if (failure) {
        // No verdict was reached (timeout, Stop, database did not start): never an attempt, never a mistake, no solve-session event,
        // and onSolved is not told (assessments and mock interviews would count it as wrong). Shown as an error, not as a verdict.
        setSubmitResult(null);
        placeResult({ sql, scope: "all", result: { success: false, columns: [], rows: [], error_type: failure, message: result.message }, submitResult: null }, source);
        setArrival((a) => ({ n: a.n + 1, kind: "err" }));
        logRun("submit", sql, false);
        return;
      }
      setSubmittedSql(sql);
      if (lessonKey) {
        if (result.correct) completeExercise(lessonKey);
      } else {
        // Classify the failure deterministically for the mistake log.
        const kind = sqlFailureKind(result);
        // false = a duplicate submit inside the dedupe window (double click): nothing below counts it again.
        const counted = recordAttempt(question.number, sql, result.correct, kind);
        if (counted && !result.correct) recordMistake({ ref: `sql:${question.number}`, kind: "sql", topic: question.topic, category: classifySqlMistake(kind, question.topic), graded: true });
        // Same grader verdict feeds the solve session: only a validated pass can end it as solved.
        if (counted && !playground) noteAttempt(`sql:${question.number}`, result.correct, Date.now(), recordSession);
      }
      setSubmitResult(result);
      // The Tests tool (editorTools/TestsTool) shows this submit's checks; hidden test rows exist only for Northwind (lib/browserDb submitQuery).
      publishTestResults(`${historyKey}:${source.q}`, sqlChecksFromSubmit(result, { sortRequired: question.sortRequired, hasHidden: dataset === "northwind" }));
      // Verdict and rows come from the same SQL: keep the rows on screen only if they were produced by exactly this text (Redesign 1).
      const act = tabsRef.current.find((t) => t.id === activeTabRef.current) ?? tabsRef.current[tabsRef.current.length - 1];
      const sameRows = act && act.result?.success && act.scope === "all" && act.sql === sql;
      if (sameRows) placeResult({ sql, scope: "all", result: act.result, submitResult: result }, source, act.id);
      else placeResult({ sql, scope: "all", result: null, submitResult: result }, source);
      setVerdict((v) => ({ n: v.n + 1, kind: verdictOf(result) }));
      // The strike: a correct submit presses the result set into the ledger (160 ms, see practiceMotion.css). A miss only flashes red.
      if (result.correct) setArrival((a) => ({ n: a.n + 1, kind: "strike" }));
      logRun("submit", sql, true, result.your_row_count ?? undefined, result.correct);
      track("sql_submitted", lessonKey ? `lesson:${lessonKey}` : `q${question.number}`, { passed: result.correct, hidden_failed: Boolean(result.hidden_failed) });
      if (lessonKey && result.correct) track("lesson_completed", `lesson:${lessonKey}`);
      onSolved?.(result, sql);
    } finally {
      setSubmitting(false);
    }
  }, [current, activeQ, question, onSolved, lessonKey, dataset, playground, placeResult, policyOpts, historyKey]);

  const onEditorChange = (next: string) => {
    if (activeQ === "main") onChange(next);
    else saveTabs(qtabs.map((t) => (t.id === activeQ ? { ...t, sql: next } : t)));
  };
  // "Fix it" under an SQL error (ResultsPanel, lib/errorFix.ts): one undoable edit in the editor. It never runs or submits.
  const editorApiRef = useRef<EditorApi | null>(null);
  const onEditorApi = useCallback((api: EditorApi | null) => { editorApiRef.current = api; setEditorApi(api); }, []);
  const applyFix = (next: string) => {
    const api = editorApiRef.current;
    if (api) { api.setValue(next); api.focus(); }
    else onEditorChange(next);
  };
  const activeResult = (tabs.find((t) => t.id === activeTab) ?? tabs[tabs.length - 1]);
  // Redesign 1: the result on screen came from other text than the editor now holds (or from another query tab).
  const activeSource = activeResult ? tabSources[activeResult.id] : undefined;
  const stale = Boolean(activeSource && !running && !submitting && (activeSource.q !== activeQ || activeSource.editor !== current));
  // Start-up progress of the real engine (with browserDb mocked it stays idle and `ready` alone decides).
  const live = useDbStatus(dataset);
  const shownReady: typeof ready = live.phase === "loading" && ready !== "idle" ? "loading" : ready === "error" && live.phase === "ready" ? "ready" : ready;
  const qIds = ["main", ...qtabs.map((t) => t.id)];
  const closeQ = (id: string) => { if (id === "main") return; saveTabs(qtabs.filter((x) => x.id !== id)); if (activeQ === id) setActiveQ("main"); };
  const errorMarker = activeResult?.result && !activeResult.result.success && activeResult.result.error_position
    ? { sql: activeResult.sql, position: activeResult.result.error_position, message: activeResult.result.message ?? "SQL error" }
    : null;
  // What completion, hover and the schema explorer may name (S13): the live catalog once PostgreSQL runs, Northwind's schema.json before.
  const describeLive = useCallback((d: string) => import("../lib/datasets").then((m) => m.describeDataset(d)), []);
  const liveCatalog = useLiveCatalog(dataset, ready === "ready", describeLive);
  const staticCatalog = useStaticCatalog(dataset);
  const fallbackCatalog = useMemo(() => (schemas.length ? catalogFromTableSchemas(schemas, null, `schemas:${dataset}`) : null), [schemas, dataset]);
  const catalog = liveCatalog ?? fallbackCatalog ?? staticCatalog;
  // Tools beside the editor (resizable) from 640 px; on a phone they cover the editor and close with X.
  const wide = useMediaQuery("(min-width: 640px)");
  const narrowToolsRef = useRef<HTMLDivElement>(null);
  // Bring the tools on screen when they open below the editor (phones); the editor itself stays where it was in the page.
  useEffect(() => { if (side && !wide) narrowToolsRef.current?.scrollIntoView({ block: "nearest" }); }, [side, wide]);
  const resultsRef = useRef<ImperativePanelHandle>(null);
  const [resultsHidden, setResultsHidden] = useState(false);
  // Editor workbench (components/editorTools): the palette's host actions reuse this panel's own handlers.
  const editorChangeRef = useRef(onEditorChange);
  editorChangeRef.current = onEditorChange;
  const toolCtx: ToolContext = {
    host: "practice",
    language: "sql",
    editorApi,
    source: current,
    docKey: `${historyKey}:${activeQ}`,
    dataset,
    // SchemaTool: undefined = still loading (the database starts on the first click inside this panel), null = no catalog.
    catalog: catalog ?? (ready === "error" ? null : undefined),
    actions: {
      run: () => { if (currentRef.current.trim()) void onRun({ sql: currentRef.current, scope: "all" }); },
      runSelection: () => {
        const sel = editorApi?.getSelectedText() ?? "";
        if (sel.trim()) void onRun({ sql: sel, scope: "selection" });
        else if (currentRef.current.trim()) void onRun({ sql: currentRef.current, scope: "all" });
      },
      ...(playground ? {} : { submit: () => { if (currentRef.current.trim()) void onSubmit(); } }),
      format: async () => {
        const source = currentRef.current;
        const { formatStandardSql } = await import("../../utils/formatSql");
        const formatted = formatStandardSql(source);
        if (currentRef.current !== source) return; // the learner kept typing: do not overwrite
        if (editorApi && editorApi.getValue() === source) editorApi.setValue(formatted); // one undoable edit
        else editorChangeRef.current(formatted);
      },
      debug: () => setDebugOpen((v) => !v),
      // Same file name as the toolbar's Download button.
      export: () => downloadText(`${playground ? `playground-${dataset}` : safeName(question.slug || `q${question.number}`)}.sql`, currentRef.current, "application/sql"),
      reset: () => { if (window.confirm("Reset to starter SQL?")) editorChangeRef.current(activeQRef.current === "main" ? starter(question) : ""); },
      toggleResults: () => { const r = resultsRef.current; if (!r) return; if (r.isCollapsed()) r.expand(); else r.collapse(); },
    },
  };
  const reloadEditor = () => {
    if (!lessonKey && activeQ === "main") saveDraft(question.number, sql); // flush the debounced draft first
    setEditorEpoch((n) => n + 1);
  };
  const lastResult = running ? null : activeResult?.result ?? null;
  const inlineResult: InlineResultsProps | null = lastResult
    ? {
        columns: lastResult.columns.map((name) => ({ name })),
        rows: lastResult.rows,
        rowCount: lastResult.row_count ?? (lastResult.truncated ? null : lastResult.rows.length),
        elapsedMs: lastResult.execution_time_ms ?? undefined,
        error: lastResult.success ? null : lastResult.message ?? "The query failed.",
        onExpand: () => resultsRef.current?.expand(),
      }
    : null;
  const tabBtn = (on: boolean) => `inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-xs font-medium transition-colors duration-fast ease-out ${on ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted hover:text-ink"}`;

  const sideNode = side && (
    <WorkspaceSide tab={side} onTab={setSide} onClose={() => setSide(null)} catalog={catalog} dbReady={ready === "ready"} dataset={dataset} datasetLabel={datasetLabel}
      historyKey={historyKey} historyVersion={historyVersion} current={current}
      onInsert={(text) => onEditorChange(/^[\w."]+$/.test(text) ? `${current.replace(/\s*$/, "")} ${text}` : `${current.replace(/\s*$/, "")}\n\n${text}\n`)}
      onReplace={onEditorChange} />
  );

  return (
    <div
      ref={rootRef}
      data-help="practice-panel"
      className={full
        ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface-raised"
        : `relative flex flex-col overflow-hidden border border-surface-border bg-surface-raised ${fill ? "lg:min-h-full lg:shrink-0" : ""}`}
      data-pm-busy={busy ? "true" : undefined}
      onPointerDownCapture={() => setWantDb(true)}
      onFocusCapture={() => setWantDb(true)}
    >
      <Toolbar label="Query workspace" className="gap-2 px-3 text-xs text-ink-muted">
        <StatusPill ready={shownReady} live={live} datasetLabel={datasetLabel} onRetry={() => setDbRound((n) => n + 1)} />
        <LastRun result={running ? null : activeResult?.result ?? null} running={running || submitting} waiting={shownReady === "loading"} />
        {(saved?.solvedAt || exerciseDone) && (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-accent-muted"><SolvedStamp decorative className="h-3.5 w-3.5" /> Solved</span>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {shownReady !== "error" && <HelpTooltip id="execution-plan" label="What is an execution plan?" />}
          {shownReady !== "error" && (
            <button type="button" onClick={() => void onExplain()} className={toolBtn(false)} title="Show how PostgreSQL will run this query">
              <GitBranch className="h-4 w-4" aria-hidden /> <span className="hidden md:inline">Explain plan</span><span className="sr-only md:hidden">Explain plan</span>
            </button>
          )}
          {shownReady !== "error" && (
            <button type="button" onClick={() => setDebugOpen((v) => !v)} aria-pressed={debugOpen} className={toolBtn(debugOpen)} title="Inspect the query stage by stage on real intermediate results">
              <Bug className="h-4 w-4" aria-hidden /> <span className="hidden md:inline">Debug</span><span className="sr-only md:hidden">Debug</span>
            </button>
          )}
          <EditorWorkbench ctx={toolCtx} hostRef={rootRef} onReloadEditor={reloadEditor} inlineResultsAvailable />
          <button type="button" onClick={() => setSide((v) => (v ? null : "schema"))} aria-pressed={!!side} className={toolBtn(!!side)} title="Schema, history, snippets and reference">
            <PanelRight className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Schema &amp; tools</span><span className="sr-only sm:hidden">Tools</span>
          </button>
          <ToolbarDivider />
          {shareContext && (
            <ShareButton build={() => ({ lang: "sql", code: current, ctx: shareContext })}
              url={playground ? () => `${window.location.origin}${window.location.pathname}?db=${encodeURIComponent(dataset)}` : undefined} />
          )}
          <IconButton label="Download query" onClick={() => downloadText(`${playground ? `playground-${dataset}` : safeName(question.slug || `q${question.number}`)}.sql`, current, "application/sql")} disabled={!current.trim()}>
            <Download className="h-4 w-4" aria-hidden />
          </IconButton>
          <IconButton label={full ? "Exit full screen" : "Full screen"} onClick={() => setFull((v) => !v)}>
            {full ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
          </IconButton>
        </span>
      </Toolbar>
      <SharedCodeBanner incoming={shareAsk ? intake.incoming : null} error={intake.error}
        note={intake.incoming?.ctx && intake.incoming.ctx !== shareContext ? "It was shared from a different page, so it may not fit this question." : undefined}
        onOpen={openShared} onKeep={keepMine} />
      <SharedCodeNotice text={shareNote} onClose={() => setShareNote(null)} />
      <div className={`relative flex min-h-0 ${full ? "flex-1" : fill ? "h-[680px] lg:h-[80vh] lg:min-h-[560px]" : "h-[620px]"}`}>
        <PanelGroup direction="horizontal" autoSaveId="df-practice-tools" className="min-h-0 flex-1">
        <Panel id="pp-main" order={1} minSize={35} className="flex min-w-0 flex-col">
          <div role="group" aria-label="Query tabs" className="scroll-fade-x flex shrink-0 items-center gap-1 overflow-x-auto border-b border-surface-border bg-surface-overlay px-2 py-1">
            {/* AC-B: a real tablist with a roving tabindex: Left/Right/Home/End move between queries, Delete closes a scratch query. */}
            <div role="tablist" aria-label="Queries" className="flex items-center gap-1" onKeyDown={(e) => onTabListKeyDown(e, qIds, activeQ, setActiveQ, closeQ)}>
              <button type="button" role="tab" data-tab-id="main" aria-selected={activeQ === "main"} tabIndex={activeQ === "main" ? 0 : -1} onClick={() => setActiveQ("main")} className={tabBtn(activeQ === "main")}>Query 1</button>
              {qtabs.map((t) => (
                <span key={t.id} role="presentation" className={tabBtn(activeQ === t.id)}>
                  <button type="button" role="tab" data-tab-id={t.id} aria-selected={activeQ === t.id} aria-keyshortcuts="Delete" tabIndex={activeQ === t.id ? 0 : -1} onClick={() => setActiveQ(t.id)}>{t.name}</button>
                  <button type="button" tabIndex={-1} aria-label={`Close ${t.name}`} className="rounded text-ink-faint hover:text-danger" onClick={() => closeQ(t.id)}><X className="h-3 w-3" aria-hidden /></button>
                </span>
              ))}
            </div>
            {qtabs.length < 4 && (
              <button type="button" aria-label="New query tab" title="New query tab" className="rounded p-1 text-ink-muted hover:bg-hover/5 hover:text-ink"
                onClick={() => { const t = { id: crypto.randomUUID(), name: `Query ${qtabs.length + 2}`, sql: "-- Scratch query\n" }; saveTabs([...qtabs, t]); setActiveQ(t.id); }}>
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="ml-auto flex shrink-0 items-center gap-0.5 pl-2">
              <button type="button" aria-expanded={!resultsHidden} aria-controls="pp-results" title={resultsHidden ? "Show results" : "Hide results"}
                className="rounded p-1 text-ink-muted hover:bg-hover/5 hover:text-ink"
                onClick={() => { const r = resultsRef.current; if (!r) return; if (r.isCollapsed()) r.expand(); else r.collapse(); }}>
                {resultsHidden ? <ChevronUp className="h-3.5 w-3.5" aria-hidden /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden />}
                <span className="sr-only">{resultsHidden ? "Show results" : "Hide results"}</span>
              </button>
              <HelpTooltip id="run-query" label="How does running a query work here?" />
              <HelpTooltip id="sql-reset-vs-clear" label="What is the difference between Reset and Clear?" />
            </span>
          </div>
          <PanelGroup direction="vertical" autoSaveId="df-practice-split" className="min-h-0 flex-1">
            <Panel defaultSize={58} minSize={25} className="flex flex-col">
              <div className="min-h-0 flex-1">
              <SqlEditor
                key={`${activeQ}:${editorEpoch}`}
                value={current}
                onChange={onEditorChange}
                onRun={onRun}
                onSubmit={playground ? undefined : onSubmit}
                running={running}
                submitting={submitting}
                onStop={() => { stopQueries(dataset); }}
                starterSql={activeQ === "main" ? starter(question) : ""}
                schemas={schemas}
                catalog={catalog}
                checkDataset={dataset}
                resultTarget={target}
                onResultTargetChange={setTarget}
                submitLabel="Submit"
                themes={{ ...FORGE_THEMES, define: defineForgeThemes }}
                errorMarker={errorMarker}
                onEditorApi={onEditorApi}
              />
              </div>
              <WorkbenchInline result={inlineResult} />
              <WorkbenchAccessory editorApi={editorApi} language="sql" hostRef={rootRef} />
            </Panel>
            <PanelResizeHandle className="group relative h-2 shrink-0 border-y border-surface-border bg-surface-overlay hover:bg-surface-soft focus-visible:outline-2" aria-label="Resize editor and results">
              <span className="absolute left-1/2 top-1/2 h-0.5 w-10 -translate-x-1/2 -translate-y-1/2 bg-ink-faint group-hover:bg-ink" aria-hidden />
            </PanelResizeHandle>
            <Panel ref={resultsRef} id="pp-results" defaultSize={42} minSize={15} collapsible collapsedSize={0} onCollapse={() => setResultsHidden(true)} onExpand={() => setResultsHidden(false)} className="relative min-h-0 scroll-mt-28 overflow-auto" data-help="query-results">
              <VerdictFlash kind={verdict.kind} nonce={verdict.n} />
              <ResultArrival nonce={arrival.n} kind={arrival.kind}>
                <ResultsPanel
                  tabs={tabs}
                  activeTabId={activeTab}
                  onSelectTab={setActiveTab}
                  onCloseTab={(id) => setTabs((prev) => prev.filter((t) => t.id !== id))}
                  loading={running || submitting}
                  hintCatalog={catalog}
                  stale={stale}
                  onApplyFix={applyFix}
                  onRerun={current.trim() ? () => void onRun({ sql: current, scope: "all" }) : undefined}
                />
              </ResultArrival>
            </Panel>
          </PanelGroup>
        </Panel>
        {side && wide && (
          <>
            <PanelResizeHandle className="w-1.5 shrink-0 border-x border-surface-border bg-surface-overlay hover:bg-surface-soft focus-visible:outline-2" aria-label="Resize editor and tools" />
            <Panel id="pp-tools" order={2} defaultSize={30} minSize={20} maxSize={60} className="min-w-0">
              {sideNode}
            </Panel>
          </>
        )}
        </PanelGroup>
      </div>
      {/* Phones (A-27): the tools open below the editor and results, in the page flow, instead of covering the editor. */}
      {side && !wide && <div ref={narrowToolsRef} data-testid="pp-tools-narrow" className={`shrink-0 scroll-mt-28 border-t border-surface-border animate-slide-in ${full ? "h-[45%]" : "h-[70vh] max-h-[560px] min-h-[320px]"}`}>{sideNode}</div>}
      {debugOpen && (
        <Suspense fallback={<div role="status" className="h-24 shrink-0 border-t border-surface-border bg-surface-overlay motion-safe:animate-pulse"><span className="sr-only">Loading the Debug Studio</span></div>}>
          <DebugStudio language="sql" source={current} editorApi={editorApi} docKey={`${historyKey}:${activeQ}`} dataset={dataset} schema={catalog}
            submitResult={submitResult} orderRequired={question.sortRequired} hostRef={rootRef} onClose={() => setDebugOpen(false)} />
        </Suspense>
      )}
      {/* A failed run's hint shows under its error in the results panel (ResultsPanel ErrorHint); the Coach explains submits. */}
      <Coach
        submit={submitResult}
        onExplain={onExplain}
      />
      {submitResult?.correct && !lessonKey && !playground && submittedSql && <div className="pm-arrive"><SqlReviewPanel sql={submittedSql} referenceSql={question.referenceQuery} sortRequired={question.sortRequired} dataset={dataset} /></div>}
      {plan && (
        <div ref={planRef} className="animate-fade-in max-h-[45vh] shrink-0 scroll-mt-20 overflow-auto border-t border-surface-border px-4 py-3" aria-live="polite">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-2"><SchemaEyebrow>Query plan</SchemaEyebrow> <HelpTooltip id="seq-scan-vs-index-scan" label="What do Seq Scan and Index Scan mean?" /></span>
            <button type="button" onClick={() => setPlan(null)} className="normal-case tracking-normal hover:text-ink">Close</button>
          </div>
          {plan.busy ? <p className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Asking PostgreSQL for the plan…</p>
            : plan.node ? <PlanTree plan={plan.node} /> : <p className="text-sm text-danger">{plan.error}</p>}
        </div>
      )}
    </div>
  );
}

const toolBtn = (on: boolean) =>
  `inline-flex min-h-[40px] items-center gap-1.5 rounded-control px-2.5 text-xs font-medium transition-colors duration-fast ${on ? "bg-hover/10 text-ink" : "text-ink-muted hover:bg-hover/5 hover:text-ink"}`;

/** Bytes downloaded as "42%" (when the announced size fits) or "2.3 MB"; empty before anything arrived. */
function loadProgress(live: DbStatus): { label: string; pct: number | null } {
  const loaded = live.loaded ?? 0;
  const total = live.total ?? 0;
  if (total > 0 && loaded <= total) { const pct = Math.round((loaded / total) * 100); return { label: `${pct}%`, pct }; }
  return { label: loaded > 0 ? `${(loaded / 1_048_576).toFixed(1)} MB` : "", pct: null };
}

/**
 * Database state as a compact pill; live region so screen readers hear "ready". While the dataset downloads (first visit, ~5.8 MB) it
 * shows how far it got; the changing number is hidden from screen readers so the region is not re-read on every chunk.
 */
function StatusPill({ ready, live, datasetLabel, onRetry }: { ready: "idle" | "loading" | "ready" | "error"; live: DbStatus; datasetLabel: string; onRetry: () => void }) {
  const p = loadProgress(live);
  const loadingText = live.stage === "download" ? "Loading database…" : live.stage === "load" ? "Preparing tables…" : "Starting PostgreSQL…";
  const slow = live.phase === "error" && /longer than/.test(live.message ?? "");
  const body = {
    idle: <><span className="h-2 w-2 rounded-full bg-ink-faint" aria-hidden /> PostgreSQL idle<span className="hidden 2xl:inline">: starts when you click into the editor</span></>,
    loading: (
      <>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {loadingText}
        {live.stage === "download" && p.label && <span aria-hidden className="tabular-nums" data-testid="db-progress">{p.label}</span>}
        {live.stage === "download" && p.pct !== null && (
          <span aria-hidden className="relative inline-block h-1 w-12 overflow-hidden bg-surface-border"><span className="absolute inset-y-0 left-0 bg-ink-muted" style={{ width: `${p.pct}%` }} /></span>
        )}
      </>
    ),
    ready: <><span className="relative flex h-2 w-2" aria-hidden><span className="absolute inset-0 animate-status-ping rounded-full bg-success" /><span className="relative h-2 w-2 rounded-full bg-success" /></span> Ready · {datasetLabel}</>,
    error: <><span className="text-danger">{slow ? "The practice database took too long to load (over 60 s). Your query is kept." : "The practice database could not start. Your query is kept."}</span> <button type="button" onClick={onRetry} className="pq-link font-semibold">Retry</button></>,
  }[ready];
  return <span role="status" className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono text-[11px] text-ink-muted">{body}</span>;
}

/** Execution time and row count of the result on screen (or its error). */
function LastRun({ result, running, waiting }: { result: import("../../types").ExecuteResult | null; running: boolean; waiting?: boolean }) {
  // Only after Run or Submit was pressed: a query waiting for the database to finish loading says so (its 8 s limit has not started).
  if (running) return <span className="inline-flex items-center gap-1.5 text-ink-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {waiting ? "Waiting for the database…" : "Running…"}</span>;
  if (!result) return null;
  if (!result.success) return <span className="inline-flex animate-fade-in items-center gap-1 font-medium text-danger"><AlertCircle className="h-3.5 w-3.5" aria-hidden /> Error</span>;
  return (
    <span key={`${result.execution_time_ms}-${result.row_count}`} className="hidden animate-fade-in items-center gap-3 tabular-nums sm:inline-flex" aria-label="Last run">
      <span className="inline-flex items-center gap-1 font-mono"><Clock className="h-3.5 w-3.5 text-ink-faint" aria-hidden />{result.execution_time_ms ?? "—"} ms</span>
      <span className="inline-flex items-center gap-1 font-mono"><Rows3 className="h-3.5 w-3.5 text-ink-faint" aria-hidden />{(result.row_count ?? 0).toLocaleString()} {result.row_count === 1 ? "row" : "rows"}</span>
    </span>
  );
}

const cell = (v: unknown) => (v === null || v === undefined ? <Null /> : typeof v === "object" ? JSON.stringify(v) : String(v));

function RowSample({
  title,
  columns,
  rows,
  count,
  tone = "missing",
  order = 0,
}: {
  title: string;
  columns: string[];
  rows: unknown[][];
  count: number;
  tone?: "missing" | "extra";
  /** Position among the samples shown together: later ones arrive a little after the first. */
  order?: number;
}) {
  if (!count) return null;
  const isMissing = tone === "missing";
  return (
    <div
      style={{ "--pm-i": staggerDelay(order, 1) } as CSSProperties}
      className={`pm-row mt-3 border-l-2 pl-3 ${isMissing ? "border-danger" : "border-secondary"}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-ink">{title}</p>
        {/* The sign and the words carry the meaning; the rule colour is a second cue. */}
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{isMissing ? "− Missing row" : "+ Unexpected row"}</span>
      </div>
      <div className="mt-1.5 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[color:var(--color-border-strong)]">
              {columns.map((c) => (
                <th key={c} className="px-2 py-1 text-left font-mono font-medium text-ink-muted">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-surface-border hover:bg-hover/5">
                {r.map((v, j) => (
                  <td key={j} className="px-2 py-0.5 font-mono text-ink">
                    {cell(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="row-count mt-1">{`(${count.toLocaleString("en-US")} ${count === 1 ? "row" : "rows"}${count > rows.length ? `, first ${rows.length} shown` : ""})`}</p>
    </div>
  );
}

/** Plain-language help under the results: what an error means, or which rows differ. */
/** Exported for tests (audit C-02). */
export function Coach({
  runError,
  submit,
  onExplain,
}: {
  runError?: { success: boolean; message?: string | null } | null;
  submit: SubmitResult | null;
  onExplain?: () => void;
}) {
  // The explanation can sit below the fold next to a tall editor: bring it into view when it appears.
  const coachRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    coachRef.current?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [runError, submit]);
  if (submit && submit.correct) {
    return (
      <div className="pm-arrive border-t border-surface-border px-4 py-3 text-sm" role="status">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 font-semibold text-success">
            <VerdictBurst><CheckCircle2 className="h-4 w-4 text-success" aria-hidden /></VerdictBurst> Query passed! All rows and columns matched expected results.
          </p>
          {(submit.execution_time_ms != null || submit.your_row_count != null) && (
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {submit.execution_time_ms != null && <span>{submit.execution_time_ms} ms</span>}
              {submit.execution_time_ms != null && submit.your_row_count != null && <span> · </span>}
              {submit.your_row_count != null && <span>{submit.your_row_count} rows</span>}
            </span>
          )}
        </div>
      </div>
    );
  }
  const message = submit && !submit.correct && submit.feedback[0] && !submit.diff ? submit.feedback[0] : runError && !runError.success ? runError.message : null;
  const help = explainError(message);
  const diff = submit && !submit.correct ? submit.diff : null;
  // A query that ran but returned other columns, or failed only the hidden test, has no row diff and no PostgreSQL error to explain:
  // show the grader's own reasons here too, so the Coach is never empty after a failed submit (audit C-02).
  const kind = submit ? sqlFailureKind(submit) : undefined;
  const reasons = !help && !diff && submit && (kind === SQL_KIND.columns || kind === SQL_KIND.hidden) ? submit.feedback.filter(Boolean).slice(0, 3) : [];
  if (!help && !diff && !reasons.length) return null;
  return (
    <div ref={coachRef} className="pm-arrive border-t border-surface-border px-4 py-3 text-sm" role="status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchemaEyebrow>Coach</SchemaEyebrow>
        <div className="flex items-center gap-2">
          {submit && (submit.execution_time_ms != null || submit.your_row_count != null) && (
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {submit.your_row_count != null && `${submit.your_row_count} rows`}
              {submit.expected_row_count != null && ` (exp ${submit.expected_row_count})`}
              {submit.execution_time_ms != null && ` · ${submit.execution_time_ms} ms`}
            </span>
          )}
          {onExplain && (
            <button
              type="button"
              onClick={onExplain}
              className="inline-flex items-center gap-1 border border-[color:var(--color-border-strong)] px-2 py-1 text-xs font-medium text-ink hover:bg-hover/10 transition-colors"
              title="Inspect query execution plan in PostgreSQL"
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden /> Explain plan
            </button>
          )}
        </div>
      </div>
      {help && (
        <p className="mt-1 text-ink">
          <strong>{help.title}.</strong> {help.fix.replace(/`/g, "")}
          {help.guide && (
            <> <Link to={`/concepts/${help.guide.slug}`} className="pq-link">Read: {help.guide.label}</Link></>
          )}
        </p>
      )}
      {reasons.length > 0 && (
        <div className="mt-1 text-ink">
          <p><strong>{kind === SQL_KIND.hidden ? "Fails the hidden test data." : "Your columns differ from the expected output."}</strong>{" "}
            {kind === SQL_KIND.hidden ? "It matches the sample rows, so look for values or ties that only work on this data." : "Compare names (use AS), number and order with the Expected output table."}</p>
          <ul className="mt-1 list-disc pl-5 text-ink-muted">{reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      {diff && (diff.missingCount || diff.extraCount ? (
        <>
          <RowSample title="Expected but missing from yours" columns={diff.columns} rows={diff.missing} count={diff.missingCount} tone="missing" />
          <RowSample title="In yours but not expected" columns={diff.columns} rows={diff.extra} count={diff.extraCount} tone="extra" order={1} />
        </>
      ) : (
        <p className="mt-1 text-ink">Same rows as expected — check the row order or the column order/names.</p>
      ))}
    </div>
  );
}

function starter(q: Question): string {
  if (q.starter) return q.starter;
  if (!q.tables.length) return "-- Query any Northwind table. Ctrl/⌘+Enter runs everything.\n\nSELECT *\nFROM customers\nLIMIT 10;\n";
  return `-- Q${q.number}: ${q.title}\n-- Tables: ${q.tables.join(", ")}\n\nSELECT\n  \nFROM ${q.tables[0] ?? ""};\n`;
}
