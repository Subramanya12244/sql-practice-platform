/**
 * The two item runners of the practice assessment. Both reuse the existing graders and never fake a run: SQL uses
 * `PracticePanel` (PGlite, result-row comparison), Python uses `runPythonTask` with the same CodeEditor as the Python
 * assessment page (Pyodide, visible and hidden tests). Hints and solutions are not offered here.
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { Loader2, FlaskConical } from "lucide-react";
import type { SubmitResult } from "../../../types";
import type { Question } from "../../types";
import { loadQuestion } from "../../lib/data";
import { completeExercise, recordMistake } from "../../lib/progress";
import { classifyPyMistake } from "../../lib/mistakes";
import { loadExercise, type PyExercise } from "../../lib/pyExercises";
import { recordPyAttempt, splitHints } from "../../lib/pyPractice";
import { runPython } from "../../lib/pyRunner";
import { runPythonTask } from "../../lib/tasks";
import { LIMITS, describeCheck } from "../../lib/pyAssessment";
import { track } from "../../lib/activity";
import { InlineMarkdown, Markdown } from "../Markdown";
import { SchemaPanel } from "../SchemaPanel";
import { Button, Difficulty, Skeleton } from "../ui";
import { codeKey } from "./assessSession";
import type { SchemaTable } from "../../types";

const PracticePanel = lazy(() => import("../PracticePanel"));
const CodeEditor = lazy(() => import("../CodeEditor"));

const readCode = (slug: string): string | null => { try { return localStorage.getItem(codeKey(slug)); } catch { return null; } };
const writeCode = (slug: string, v: string) => { try { localStorage.setItem(codeKey(slug), v); } catch { /* storage blocked */ } };

export function SqlItem({ slug, schema, onAttempt }: { slug: string; schema?: SchemaTable[]; onAttempt: (passed: boolean) => void }) {
  const [q, setQ] = useState<Question | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setQ(null); setFailed(false);
    loadQuestion(slug).then((x) => live && setQ(x), () => live && setFailed(true));
    return () => { live = false; };
  }, [slug]);
  if (failed) return <p role="alert" className="py-8 text-sm text-danger">This question could not be loaded. Check your connection and reload the page; your assessment is saved.</p>;
  if (!q) return <Skeleton className="mt-6 h-96" />;
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <article className="min-w-0">
        <h3 className="font-display text-2xl font-bold text-ink">{q.title}</h3>
        <div className="mt-2"><Difficulty level={q.difficulty} /></div>
        <Markdown source={q.problem} className="mt-4" />
        {q.objective && <p className="mt-4 border-l-2 border-ink bg-surface-soft px-4 py-3 text-sm text-ink"><strong>Task:</strong> <InlineMarkdown source={q.objective} /></p>}
        {q.expectedOutput && <Markdown source={q.expectedOutput} className="mt-4 text-sm" />}
        {schema && <div className="mt-6"><SchemaPanel schema={schema} highlight={q.tables} /></div>}
      </article>
      <div className="min-w-0">
        <Suspense fallback={<Skeleton className="h-[580px]" />}>
          <PracticePanel key={q.slug} question={q} fresh onSolved={(r: SubmitResult) => onAttempt(r.correct)} />
        </Suspense>
      </div>
    </div>
  );
}

export function PyItem({ slug, onAttempt }: { slug: string; onAttempt: (passed: boolean) => void }) {
  const [ex, setEx] = useState<PyExercise | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; limit: boolean; visible?: [number, number]; hidden?: [number, number] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setEx(null); setMsg(null); setFailed(false);
    loadExercise(slug).then((e) => { if (!live) return; if (!e) { setFailed(true); return; } setEx(e); setCode(readCode(slug) ?? e.task?.starter ?? ""); }, () => live && setFailed(true));
    return () => { live = false; };
  }, [slug]);

  async function check() {
    if (!ex?.task || busy) return;
    setBusy(true);
    const r = await runPythonTask(ex.task, code, (c, t) => runPython(c, t), { count: true });
    if (r.phase) {
      // Python did not start or the check was stopped: it did not count, so nothing is recorded.
      setMsg({ ok: false, limit: false, text: "The Python runtime did not start, so this check did not count. Check your connection and try again." });
      setBusy(false);
      return;
    }
    const outcome = describeCheck(r.message, r.ok);
    const v = r.counts?.visible, h = r.counts?.hidden;
    setMsg({ ok: r.ok, limit: outcome.kind === "limit", text: outcome.text, ...(v ? { visible: [v.passed, v.total] as [number, number] } : {}), ...(h ? { hidden: [h.passed, h.total] as [number, number] } : {}) });
    recordPyAttempt(slug, r.ok, new Date().toISOString(), code); // a normal attempt event; the assess event is written when the item closes
    // Audit C-08: a failed graded check goes to the mistake notebook, as on the practice page (same call, same category rule).
    if (!r.ok && code.trim()) recordMistake({ ref: `py:${slug}`, kind: "python", topic: ex.category || "other", category: classifyPyMistake(r.message), graded: true });
    track("python_submitted", `py:${slug}`, { passed: r.ok, assessment: true });
    if (r.ok) completeExercise(`py:${slug}`);
    onAttempt(r.ok);
    setBusy(false);
  }

  if (failed) return <p role="alert" className="py-8 text-sm text-danger">This exercise could not be loaded. Check your connection and reload the page; your assessment is saved.</p>;
  if (!ex) return <Skeleton className="mt-6 h-96" />;
  const body = splitHints(ex.body).body.replace(/\n## Why it matters[\s\S]*$/, "");
  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <article className="min-w-0">
        <h3 className="font-display text-2xl font-bold text-ink"><span className="mr-2 font-mono text-sm font-normal text-ink-faint">{ex.code}</span>{ex.title}</h3>
        <div className="mt-2"><Difficulty level={ex.difficulty} /></div>
        <Markdown source={body} className="mt-4 text-sm" />
      </article>
      <div className="min-w-0 space-y-3">
        <div className="overflow-hidden border border-surface-border">
          <Suspense fallback={<Skeleton className="h-[380px] rounded-none" />}>
            <CodeEditor value={code} onChange={(v) => { setCode(v); writeCode(slug, v); }} onRun={check} height={380} label="Python editor" language="python" />
          </Suspense>
          <div className="flex flex-wrap items-center gap-2 border-t border-surface-border px-4 py-3">
            <Button onClick={check} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FlaskConical className="h-4 w-4" aria-hidden />} Check</Button>
            <span className="text-xs text-ink-faint">Cmd or Ctrl plus Enter. Stops after {LIMITS.seconds} s.</span>
          </div>
        </div>
        {msg && (
          <div role="status" className={`px-3 py-2 text-sm ${msg.ok ? "bg-success-dim text-success" : msg.limit ? "bg-warn-dim text-warn" : "bg-danger-dim text-danger"}`}>
            <p className="font-medium">{msg.ok ? "Passed. " : msg.limit ? "Resource limit. " : "Not passed. "}{msg.text}</p>
            {(msg.visible || msg.hidden) && (
              <ul className="mt-1 space-y-0.5 text-xs" aria-label="Test results">
                {msg.visible && <li>Visible examples: {msg.visible[0]} of {msg.visible[1]} passed</li>}
                {msg.hidden && <li>Hidden edge cases: {msg.hidden[0]} of {msg.hidden[1]} passed (inputs are not shown)</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
