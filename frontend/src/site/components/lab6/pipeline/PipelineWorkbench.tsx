/**
 * /lab/pipeline working area, built on the pipeline facade (lib/lab/pipeline) and the one stage runner (lib/lab/runner.ts):
 * pick a scenario, use the bundled messy sample or upload a CSV (size cap from UPLOAD_LIMITS), inspect the raw rows, write the
 * Transform (SQL or Python) and the Analyse query, run, cancel. The stage list renders only the StageResult values the runner hands
 * back through onStage; the finished run is recorded with recordStages (only the learner-written stages, Transform and Analyse, and
 * no cancelled stage, kept by recordableResults; idle and runtime failures dropped by record.ts). Each stage that settles, and the
 * run's verdict, is announced in a polite live region (role="status").
 */
import { useEffect, useRef, useState } from "react";
import { STAGE_ORDER, type StageResult } from "../../../lib/lab/contract";
import { idleResult, runPipeline } from "../../../lib/lab/runner";
import { pipeRef, recordStages } from "../../../lib/lab/record";
import { friendlyPyError } from "../../../lib/pyErrors";
import {
  UPLOAD_LIMITS, UploadError, browserRuntimes, buildStages, errorHelpTarget, loadScenario, parseUpload, recordableResults,
  type LoadedScenario, type PipeLang, type PipelineSource, type ScenarioSummary,
} from "../../../lib/lab/pipeline";
import { Button } from "../../ui";
import { SchemaEyebrow } from "../../ledger";
import { LabEditor, ResultGrid, Verdict } from "../shared/LabUi";
import { recordHintStage } from "../shared/evidence";
import { STAGE_LABEL, StageList, stageStatusText, type StageHelp } from "./StageList";
import { StageDetail } from "./StageDetail";

const idle = (): StageResult[] => STAGE_ORDER.map((s) => idleResult(s));
const KB = (n: number) => `${Math.round(n / 1024)} KB`;

export function PipelineWorkbench({ list }: { list: ScenarioSummary[] }) {
  const [id, setId] = useState(list[0]?.id ?? "");
  const [loaded, setLoaded] = useState<LoadedScenario | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [source, setSource] = useState<PipelineSource | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [lang, setLang] = useState<PipeLang>("sql");
  const [code, setCode] = useState<Record<PipeLang, string>>({ sql: "", python: "" });
  const [analyse, setAnalyse] = useState("");
  const [results, setResults] = useState<StageResult[]>(idle);
  const [running, setRunning] = useState(false);
  const [recorded, setRecorded] = useState<number | null>(null);
  const [showRef, setShowRef] = useState<"no" | "confirm" | "yes">("no");
  /** Lines for the polite live region: one per settled stage, then the verdict. Appended, so each is announced once. */
  const [announced, setAnnounced] = useState<string[]>([]);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    setLoaded(null);
    setLoadError(null);
    setResults(idle());
    setShowRef("no");
    setUploadMsg(null);
    loadScenario(id).then(
      (l) => {
        if (!live) return;
        setLoaded(l);
        setSource(l.sample);
        setCode({ sql: l.scenario.starter.sql, python: l.scenario.starter.python });
        setAnalyse(l.scenario.analyse.starter);
      },
      (e: unknown) => live && setLoadError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
      ctrl.current?.abort();
    };
  }, [id]);

  const onFile = async (file: File | undefined) => {
    if (!file || !loaded) return;
    setUploadMsg(null);
    // Refuse before reading when the size alone is over the cap.
    if (file.size > UPLOAD_LIMITS.maxBytes) {
      setUploadMsg(`The file is ${KB(file.size)}; the limit is ${KB(UPLOAD_LIMITS.maxBytes)}. Nothing was read.`);
      return;
    }
    try {
      const src = parseUpload(loaded, await file.text(), file.name);
      setSource(src);
      setResults(idle());
      setUploadMsg(`Using ${src.name}: ${src.rows.length.toLocaleString("en-US")} rows, ${src.columns.length} columns.`);
    } catch (e) {
      setUploadMsg(e instanceof UploadError ? e.message : `The file could not be read: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const run = async () => {
    if (!loaded || !source || running) return;
    const c = new AbortController();
    ctrl.current = c;
    setRunning(true);
    setRecorded(null);
    setResults(idle());
    setAnnounced([]);
    try {
      const stages = buildStages(loaded, { transform: { lang, code: code[lang] }, analyse }, browserRuntimes());
      const final = await runPipeline(stages, source, {
        signal: c.signal,
        onStage: (r) => {
          setResults((prev) => prev.map((x) => (x.stage === r.stage ? r : x)));
          if (r.status === "passed" || r.status === "failed") setAnnounced((a) => [...a, `${STAGE_LABEL[r.stage]}: ${stageStatusText(r)}`]);
        },
      });
      setResults(final);
      setRecorded(recordStages(loaded.scenario.id, recordableResults(final)));
      const stop = final.find((r) => r.status === "failed");
      setAnnounced((a) => [...a, stop ? `The run stopped at ${STAGE_LABEL[stop.stage]}.` : "Every stage passed its checks."]);
    } finally {
      setRunning(false);
      ctrl.current = null;
    }
  };

  const helpFor = (r: StageResult): StageHelp | null => {
    const t = errorHelpTarget(r, lang);
    if (!t) return null;
    return { engine: t.engine, message: t.engine === "python" ? friendlyPyError(t.message) : t.message };
  };

  const sc = loaded?.scenario;
  const allPassed = results.every((r) => r.status === "passed");

  return (
    <div className="space-y-10" data-testid="pipeline-workbench">
      <section aria-labelledby="pipe-scenario" className="rule-heavy pt-4">
        <h2 id="pipe-scenario" className="font-display text-xl font-bold text-ink">1. Source</h2>
        <div role="radiogroup" aria-label="Scenario" className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
          {list.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={id === s.id} disabled={running} onClick={() => setId(s.id)} data-testid={`pipe-scenario-${s.id}`}
              className={`border-b-2 py-1 text-sm ${id === s.id ? "border-[color:rgb(var(--color-ink))] text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}>
              {s.title}
            </button>
          ))}
        </div>
        {loadError && <p role="alert" className="mt-3 font-mono text-sm text-danger">ERROR: the scenario could not be loaded: {loadError}</p>}
        {!loaded && !loadError && <p className="mt-3 text-sm text-ink-muted" aria-busy>Loading the dataset and building the messy sample...</p>}
        {loaded && source && (
          <div className="mt-4 space-y-3">
            <p className="font-mono text-xs text-ink-muted" data-testid="pipe-source">
              {source.kind === "sample" ? "Bundled messy sample" : "Your upload"}: {source.name} · {source.rows.length.toLocaleString("en-US")} rows · {source.columns.length} columns · {KB(source.bytes)}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {source.kind === "upload" && <Button variant="secondary" size="sm" onClick={() => { setSource(loaded.sample); setUploadMsg(null); setResults(idle()); }} disabled={running}>Use the bundled sample</Button>}
              <label className="text-sm text-ink">
                <span className="mr-2">Upload a CSV with the same columns</span>
                <input type="file" accept=".csv,text/csv" disabled={running} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} data-testid="pipe-upload" className="text-xs" />
              </label>
            </div>
            <p className="text-xs text-ink-muted">Up to {KB(UPLOAD_LIMITS.maxBytes)} and {UPLOAD_LIMITS.maxRows.toLocaleString("en-US")} rows. The file stays in your browser. Columns: <span className="font-mono">{sc!.source.columns.map((c) => c.name).join(", ")}</span>.</p>
            {uploadMsg && <p role="status" className="text-sm text-ink" data-testid="pipe-upload-msg">{uploadMsg}</p>}
            <ResultGrid columns={source.columns} rows={source.rows.slice(0, 12)} total={source.rows.length} caption={`Raw rows (first ${Math.min(12, source.rows.length)}); every cell is text`} label="Raw source rows" testId="pipe-source-rows" />
          </div>
        )}
      </section>

      {loaded && sc && (
        <section aria-labelledby="pipe-code" className="rule-heavy pt-4">
          <h2 id="pipe-code" className="font-display text-xl font-bold text-ink">2. Transform and analyse</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1" role="radiogroup" aria-label="Transform language">
            {(["sql", "python"] as const).map((l) => (
              <button key={l} type="button" role="radio" aria-checked={lang === l} disabled={running} onClick={() => setLang(l)} data-testid={`pipe-lang-${l}`}
                className={`border-b-2 py-1 font-mono text-sm ${lang === l ? "border-[color:rgb(var(--color-ink))] text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}>
                {l === "sql" ? "SQL" : "Python"}
              </button>
            ))}
          </div>
          <p className="mt-2 max-w-3xl text-sm text-ink-muted">
            {lang === "sql" ? <>Your SELECT reads the staging table <span className="font-mono">{sc.source.name}</span> (the rows Validate passed on, all text) and returns the target columns.</> : <>Your code reads <span className="font-mono">{sc.source.name}.csv</span> and assigns the cleaned DataFrame to <span className="font-mono">result</span>. The first Python run downloads the runtime (about 10 MB).</>}
          </p>
          <div className="mt-3">
            <LabEditor key={`${id}-${lang}`} value={code[lang]} onChange={(v) => setCode((c) => ({ ...c, [lang]: v }))} label={`Transform (${lang === "sql" ? "SQL" : "Python"})`} language={lang} height={240} />
          </div>
          <SchemaEyebrow className="mb-1 mt-5">Analyse</SchemaEyebrow>
          <p className="max-w-3xl text-sm text-ink">{sc.analyse.prompt}</p>
          <div className="mt-2">
            <LabEditor key={`${id}-analyse`} value={analyse} onChange={setAnalyse} label="Analyse query (SQL)" language="sql" height={140} />
          </div>
          <div className="mt-3">
            {showRef === "no" && <Button variant="ghost" size="sm" onClick={() => setShowRef("confirm")} data-testid="pipe-ref-ask">Show the reference transform and query</Button>}
            {showRef === "confirm" && (
              <div className="text-sm">
                <p className="text-ink">Show the reference? A pass after this counts as assisted.</p>
                <div className="mt-2 flex gap-2">
                  <Button variant="secondary" size="sm" data-testid="pipe-ref-yes" onClick={() => { setShowRef("yes"); recordHintStage(pipeRef(sc.id, "transform"), 4); recordHintStage(pipeRef(sc.id, "analyse"), 4); }}>Yes, show it</Button>
                  <Button variant="ghost" size="sm" onClick={() => setShowRef("no")}>Not yet</Button>
                </div>
              </div>
            )}
            {showRef === "yes" && (
              <div className="space-y-2" data-testid="pipe-reference">
                <pre className="overflow-x-auto border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink">{sc.reference[lang]}</pre>
                <pre className="overflow-x-auto border border-surface-border bg-surface-raised p-3 font-mono text-xs text-ink">{sc.analyse.reference}</pre>
              </div>
            )}
          </div>
        </section>
      )}

      {loaded && sc && (
        <section aria-labelledby="pipe-run" className="rule-heavy pt-4">
          <h2 id="pipe-run" className="font-display text-xl font-bold text-ink">3. Run</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button onClick={run} disabled={running || !source} data-testid="pipe-run">{running ? "Running..." : "Run the pipeline"}</Button>
            <Button variant="secondary" onClick={() => ctrl.current?.abort()} disabled={!running} data-testid="pipe-cancel">Cancel</Button>
          </div>
          <div role="status" aria-live="polite" className="sr-only" data-testid="pipe-live">
            {announced.map((line, i) => <p key={i}>{line}</p>)}
          </div>
          {!running && recorded !== null && (
            <div className="mt-3" data-testid="pipe-outcome">
              <Verdict ok={allPassed}>{allPassed ? "Every stage passed its checks" : "The run stopped at a failed stage"}</Verdict>
              <p className="mt-1 font-mono text-xs text-ink-faint">{recorded} stage result{recorded === 1 ? "" : "s"} recorded as attempts.</p>
            </div>
          )}
          <div className="mt-4">
            <StageList results={results} helpFor={helpFor} detail={(r) => <StageDetail r={r} notes={sc.notes} />} />
          </div>
        </section>
      )}
    </div>
  );
}
