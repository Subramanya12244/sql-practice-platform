import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {
  FileCode2,
  FileText,
  FileSpreadsheet,
  FileJson,
  Folder,
  Plus,
  Trash2,
  Play,
  FlaskConical,
  RotateCcw,
  Loader2,
  X,
  Terminal,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Edit3,
  Eraser,
  Square,
  Bug,
} from "lucide-react";
import { runPython, stopPython, resetPython, isPythonWarmed, PY_TIMEOUT_MS, type PyResult } from "../lib/pyRunner";
import { Icon } from "./Icon";
import { runPythonTask, type TaskResult, type TestCounts } from "../lib/tasks";
import { PyTestResult } from "./practice-motion/PyResult";
import { ResultArrival, VerdictFlash } from "./practice-motion/SqlRunFx";
import { verdictOf, withHeavyWork, type Verdict } from "./practice-motion/logic";
import type { PythonTask } from "../lib/tasks";
import { persistableFiles, validateVirtualPath, validateWorkspaceFiles, VFS_LIMITS } from "../lib/virtualFs";
import { PyDatasetPicker } from "./PyDatasetPicker";
import { IconButton, Skeleton, buttonClass } from "./ui";
import { HelpTooltip } from "../help/HelpTooltip";
import { useHelpExample } from "../help/exampleBridge";
import { explainPythonFailure, taskFailureFeedback } from "../workspace/adapters/python/failure";
import type { FeedbackItem } from "../workspace/types";
import { PY_START_MESSAGE, notAnAttemptPhase } from "../lib/pyStart";
import type { HelpExample } from "../help/types";
import { errorMarkOf, type PyErrorMark } from "../lib/pyMarkers";
import { ShareButton, SharedCodeBanner, SharedCodeNotice, useShareIntake } from "./ShareCode";
import type { EditorApi } from "../lib/editor/api";
import EditorWorkbench, { WorkbenchAccessory } from "./editorTools/EditorWorkbench";
import type { ToolContext } from "../lib/editorTools/types";
import { publishTestResults, publishTestSpec } from "../lib/testExplorer/store";
import { fromTaskCounts } from "../lib/testExplorer/pyTests";

const CodeEditor = lazy(() => import("./CodeEditor"));
/** Debug Studio: its chunk (and the Python recorder adapter) downloads only when the learner presses Debug. */
const DebugStudio = lazy(() => import("./debug/DebugStudio"));

export interface WorkspaceFile {
  name: string;
  content: string;
  readOnly?: boolean;
}

export interface PythonWorkspaceProps {
  slug: string;
  title: string;
  task?: PythonTask | null;
  defaultFiles?: WorkspaceFile[];
  onSolved?: () => void;
  onCheckResult?: (result: TaskResult & { counts?: Record<string, TestCounts> }, code: string) => void;
  onRunResult?: (result: { ok: boolean; ms?: number; error?: string; stdout?: string }, code: string) => void;
  externalCode?: { name: string; content: string; ts: number } | null;
  height?: number;
  className?: string;
  mode?: "exercise" | "project";
  /** Turns on share links (Share button, and opening a `#share=` link here). Names the page in the link, e.g. `py:two-sum`. */
  shareContext?: string;
  /** Told when the Debug Studio opens or closes (the page may relax a sticky layout so the studio stays reachable). */
  onDebugOpenChange?: (open: boolean) => void;
}

function getFileIcon(name: string) {
  if (name.endsWith(".py")) return <FileCode2 className="h-4 w-4 text-ink-muted" />;
  if (name.endsWith(".json")) return <FileJson className="h-4 w-4 text-ink-muted" />;
  if (name.endsWith(".csv")) return <FileSpreadsheet className="h-4 w-4 text-ink-muted" />;
  return <FileText className="h-4 w-4 text-ink-faint" />;
}

/** The diagnoser's reading of a failed run or check: what it is, where, and what to look at. Same text the workspace panel shows. */
function FailureHelp({ items }: { items: FeedbackItem[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-2 space-y-1.5 border-l-2 border-danger pl-3 font-sans text-xs text-ink" data-testid="py-failure-help">
      <p className="font-semibold">Why it failed</p>
      {items.slice(0, 3).map((f, i) => (
        <p key={i} className="text-ink-muted"><span className="font-semibold text-ink">{f.category}{f.line ? `, line ${f.line}` : ""}.</span> {f.message}{f.suggestion ? ` ${f.suggestion}` : ""}</p>
      ))}
    </div>
  );
}

export function PythonWorkspace({
  slug,
  title,
  task,
  defaultFiles,
  onSolved,
  onCheckResult,
  onRunResult,
  externalCode,
  height = 540,
  className = "",
  mode: _mode = "exercise",
  shareContext,
  onDebugOpenChange,
}: PythonWorkspaceProps) {
  const storageKey = `sqlp.py.workspace.${slug}`;
  const draftKey = `sqlp.py.draft.${slug}`;

  // The first render always uses the defaults, the same files the prerendered page shows. Reading saved files here instead made
  // the first client render differ from the server HTML, and React threw hydration errors #418/#423/#425. The saved workspace
  // (or draft) loads in the effect below, right after mount.
  const [files, setFiles] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (defaultFiles && defaultFiles.length > 0) {
      defaultFiles.forEach((f) => {
        initial[f.name] = f.content;
      });
    } else {
      initial["solution.py"] = task?.starter ?? "# Write your Python solution here\n";
      initial["main.py"] = `# Interactive script testing\nfrom solution import *\n\nprint("Workspace initialized.")\n`;
    }
    return initial;
  });

  const [activeFile, setActiveFile] = useState<string>("solution.py");
  const [openTabs, setOpenTabs] = useState<string[]>(["solution.py", "main.py"]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [clientReady, setClientReady] = useState(false);
  useEffect(() => setClientReady(true), []);
  // Load the saved workspace (or the single-file draft) after mount. This effect is declared before the externalCode effect, so
  // an example loaded on mount still lands on top of the saved files.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) setFiles(parsed as Record<string, string>);
        return;
      }
      const draft = localStorage.getItem(draftKey);
      // An emptied solution is a saved state too: only a missing draft (null) means "nothing saved".
      if (draft !== null) {
        setFiles({
          "solution.py": draft,
          "main.py": `# Interactive script testing\nfrom solution import *\n\nprint("Workspace initialized.")\n`,
        });
      }
    } catch {
      /* ignore */
    }
    // Mount only, as the old initializer was: a slug change without a remount kept the files then too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // On phones the explorer would leave the editor ~150px wide: start collapsed (it stays one tap away).
  useEffect(() => {
    if (window.matchMedia?.("(max-width: 639px)").matches) setSidebarOpen(false);
  }, []);
  const [newFileName, setNewFileName] = useState("");
  const [isCreatingFile, setIsCreatingFile] = useState(false);

  // Execution state
  const [busy, setBusy] = useState<"run" | "check" | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<"uninitialized" | "ready" | "running" | "failed" | "restarting">(() =>
    isPythonWarmed() ? "ready" : "uninitialized"
  );
  // What Retry repeats after Python failed to start.
  const lastAction = useRef<"run" | "check">("run");
  const [stdin, setStdin] = useState("");
  const [activeBottomTab, setActiveBottomTab] = useState<"output" | "tests" | "stdin">("output");
  const [terminalOutput, setTerminalOutput] = useState<string>("");
  const [testResult, setTestResult] = useState<(TaskResult & { counts?: Record<string, TestCounts> }) | null>(null);
  const [lastMs, setLastMs] = useState<number | null>(null);
  // The last run's error location: which file, which line, and the exact token range when Python reported one (audit A-19).
  const [errorMark, setErrorMark] = useState<PyErrorMark | null>(null);
  // "Why it failed": the Python adapter's diagnoser (lib/visual/pyDiagnose) on this run's real error. Display only; grading is unchanged.
  const [failureHelp, setFailureHelp] = useState<FeedbackItem[]>([]);
  const [fullScreen, setFullScreen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  // The page may change its layout while the studio is open (PythonPracticePages drops its sticky column so the studio stays reachable).
  const debugChangeRef = useRef(onDebugOpenChange);
  debugChangeRef.current = onDebugOpenChange;
  useEffect(() => { debugChangeRef.current?.(debugOpen); }, [debugOpen]);
  const [editorApi, setEditorApi] = useState<EditorApi | null>(null);
  const editorHostRef = useRef<HTMLDivElement>(null);
  // The whole workspace hosts the editor workbench (its palette shortcuts act while focus is anywhere inside it).
  const testsKey = `py:${slug}`;
  const rootRef = useRef<HTMLDivElement>(null);
  // Bumped by the workbench's "Reload editor now" so a new engine preference applies (files live in state, so nothing is lost).
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [copied, setCopied] = useState(false);
  // Phase 4 motion (practice-motion): `fxOn` turns arrivals on after the learner first runs or switches a tab (the first render
  // never animates), `seq` counts finished runs, `fileSeq` file switches, `verdict` the last check verdict.
  const [fxOn, setFxOn] = useState(false);
  const [seq, setSeq] = useState(0);
  const [fileSeq, setFileSeq] = useState(0);
  const [verdict, setVerdict] = useState<{ n: number; kind: Verdict }>({ n: 0, kind: "none" });
  const firstFile = useRef(true);
  useEffect(() => {
    if (firstFile.current) { firstFile.current = false; return; }
    setFileSeq((n) => n + 1);
    setFxOn(true);
  }, [activeFile]);

  // Debounced persistence
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();
  const updateFileContent = (name: string, content: string) => {
    setFiles((prev) => {
      const next = { ...prev, [name]: content };
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        try {
          localStorage.setItem(storageKey, JSON.stringify(persistableFiles(next)));
          if (name === "solution.py") {
            localStorage.setItem(draftKey, content);
          }
        } catch {
          /* ignore */
        }
      }, 500);
      return next;
    });
  };

  // Help "Try Example": goes into its own help_example.py tab. solution.py and every other learner file stay untouched,
  // and graded checks only ever read solution.py, so the example is never part of a submission.
  const loadHelpExample = (example: HelpExample) => {
    const name = "help_example.py";
    if (!(name in files) && Object.keys(files).length >= VFS_LIMITS.MAX_FILES) {
      alert(`Cannot create more than ${VFS_LIMITS.MAX_FILES} files. Delete a file you no longer need, then try the example again.`);
      return;
    }
    updateFileContent(name, example.code.endsWith("\n") ? example.code : `${example.code}\n`);
    setOpenTabs((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setActiveFile(name);
    setActiveBottomTab("output");
  };
  useHelpExample("python", "the Python workspace", { isDirty: () => false, load: loadHelpExample, ready: clientReady });

  // External code restore sync
  useEffect(() => {
    if (externalCode && externalCode.ts) {
      updateFileContent(externalCode.name, externalCode.content);
      setActiveFile(externalCode.name);
      if (!openTabs.includes(externalCode.name)) {
        setOpenTabs((prev) => [...prev, externalCode.name]);
      }
    }
  }, [externalCode]);

  // Share links (ShareCode.tsx): one file travels. It opens into the file it came from (solution.py when that name is not
  // usable here), directly when that file is untouched, otherwise only after the learner chooses. Nothing runs.
  const filesNow = useRef(files);
  filesNow.current = files;
  const intake = useShareIntake(shareContext ? "python" : null);
  const [shareAsk, setShareAsk] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const shareTarget = (file?: string) => {
    if (!file || !file.endsWith(".py")) return "solution.py";
    try { validateVirtualPath(file); } catch { return "solution.py"; }
    return file in filesNow.current || Object.keys(filesNow.current).length < VFS_LIMITS.MAX_FILES ? file : "solution.py";
  };
  const starterOf = (name: string) =>
    defaultFiles?.length ? defaultFiles.find((f) => f.name === name)?.content
      : name === "solution.py" ? task?.starter ?? "# Write your Python solution here\n" : undefined;
  const openShared = (code: string, file: string, note: string) => {
    updateFileContent(file, code);
    setOpenTabs((prev) => (prev.includes(file) ? prev : [...prev, file]));
    setActiveFile(file);
    setShareNote(note);
  };
  useEffect(() => {
    const inc = intake.incoming;
    if (!inc) return;
    const file = shareTarget(inc.file);
    const mine = filesNow.current[file];
    if (mine === inc.code) {
      setActiveFile(file);
      intake.finish();
      setShareNote(`The shared code is already in ${file}.`);
    } else if ((!inc.ctx || inc.ctx === shareContext) && (mine === undefined || !mine.trim() || mine === starterOf(file))) {
      openShared(inc.code, file, `Opened the shared code in ${file}. Nothing has run; press Run Script when you are ready.`);
      intake.finish();
    } else {
      setShareAsk(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intake.incoming]);

  // PY-020: a dataset table becomes a data file; the workspace limits decide, and the reason is shown when they refuse.
  const addDatasetFile = (name: string, csv: string): string | null => {
    if (!(name in files) && Object.keys(files).length >= VFS_LIMITS.MAX_FILES) return `Cannot create more than ${VFS_LIMITS.MAX_FILES} files. Delete a file you no longer need.`;
    try {
      validateWorkspaceFiles({ ...files, [name]: csv });
    } catch (err) {
      return (err as Error).message;
    }
    updateFileContent(name, csv);
    return null;
  };

  const handleCreateFile = () => {
    const raw = newFileName.trim();
    if (!raw) {
      setIsCreatingFile(false);
      return;
    }
    const fileName = raw.includes(".") ? raw : `${raw}.py`;
    try {
      validateVirtualPath(fileName);
      if (Object.keys(files).length >= VFS_LIMITS.MAX_FILES) {
        alert(`Cannot create more than ${VFS_LIMITS.MAX_FILES} files.`);
        setIsCreatingFile(false);
        return;
      }
      // Existence, not truthiness: an existing file whose content is "" must not be re-created over (J2).
      if (!Object.prototype.hasOwnProperty.call(files, fileName)) {
        // Save the new (empty) file right away, as rename and delete do; it used to vanish on reload until it was edited.
        setFiles((prev) => {
          const next = { ...prev, [fileName]: "" };
          try {
            localStorage.setItem(storageKey, JSON.stringify(persistableFiles(next)));
          } catch {
            /* storage blocked: the file stays for this visit */
          }
          return next;
        });
        setOpenTabs((prev) => (prev.includes(fileName) ? prev : [...prev, fileName]));
        setActiveFile(fileName);
      }
    } catch (err) {
      alert((err as Error).message);
    }
    setNewFileName("");
    setIsCreatingFile(false);
  };

  const handleDeleteFile = (fileName: string) => {
    if (fileName === "solution.py") return; // Keep primary file
    if (!confirm(`Delete ${fileName}?`)) return;
    setFiles((prev) => {
      const next = { ...prev };
      delete next[fileName];
      try {
        localStorage.setItem(storageKey, JSON.stringify(persistableFiles(next)));
      } catch {
        /* ignore */
      }
      return next;
    });
    setOpenTabs((prev) => prev.filter((t) => t !== fileName));
    if (activeFile === fileName) {
      setActiveFile("solution.py");
    }
  };

  const handleCloseTab = (name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = openTabs.filter((t) => t !== name);
    setOpenTabs(next);
    if (activeFile === name) {
      setActiveFile(next[next.length - 1] ?? "solution.py");
    }
  };

  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");

  const handleStartRename = (fileName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (fileName === "solution.py") return;
    setRenamingFile(fileName);
    setRenameValue(fileName);
  };

  const handleFinishRename = (oldName: string) => {
    const raw = renameValue.trim();
    if (!raw || raw === oldName) {
      setRenamingFile(null);
      return;
    }
    const nextName = raw.includes(".") ? raw : `${raw}.py`;
    try {
      validateVirtualPath(nextName);
      // Existence, not truthiness: renaming onto an existing empty file used to replace it silently (J2).
      if (Object.prototype.hasOwnProperty.call(files, nextName) && nextName !== oldName) {
        alert(`A file named "${nextName}" already exists.`);
        setRenamingFile(null);
        return;
      }
      setFiles((prev) => {
        const next = { ...prev };
        const content = next[oldName] ?? "";
        delete next[oldName];
        next[nextName] = content;
        try {
          localStorage.setItem(storageKey, JSON.stringify(persistableFiles(next)));
        } catch {
          /* ignore */
        }
        return next;
      });
      setOpenTabs((prev) => prev.map((t) => (t === oldName ? nextName : t)));
      if (activeFile === oldName) {
        setActiveFile(nextName);
      }
    } catch (err) {
      alert((err as Error).message);
    }
    setRenamingFile(null);
  };

  const handleResetWorkspace = () => {
    if (!confirm("Reset workspace to initial starter files? This will reset all files in this problem.")) return;
    const initial: Record<string, string> = {};
    if (defaultFiles && defaultFiles.length > 0) {
      defaultFiles.forEach((f) => {
        initial[f.name] = f.content;
      });
    } else {
      initial["solution.py"] = task?.starter ?? "# Write your Python solution here\n";
      initial["main.py"] = `# Interactive script testing\nfrom solution import *\n\nprint("Workspace initialized.")\n`;
    }
    setFiles(initial);
    setActiveFile("solution.py");
    setOpenTabs(["solution.py", "main.py"]);
    setTerminalOutput("");
    setTestResult(null);
    setErrorMark(null);
    resetPython();
    setRuntimeStatus("uninitialized");
    try {
      localStorage.setItem(storageKey, JSON.stringify(persistableFiles(initial)));
      if (initial["solution.py"]) {
        localStorage.setItem(draftKey, initial["solution.py"]);
      }
    } catch {
      /* ignore */
    }
  };

  const handleClearOutput = () => {
    setTerminalOutput("");
    setTestResult(null);
    setErrorMark(null);
    setFailureHelp([]);
  };

  // Execution: Script Mode (runs active file or main.py directly)
  const runScript = async () => {
    lastAction.current = "run";
    setBusy("run");
    setRuntimeStatus("running");
    setActiveBottomTab("output");
    setErrorMark(null);
    setFailureHelp([]);

    const activeCode = files[activeFile] ?? "";
    const otherFiles: Record<string, string> = { ...files };

    setFxOn(true);
    const r = await withHeavyWork("py-run", () => runPython(activeCode, undefined, PY_TIMEOUT_MS, stdin, otherFiles));
    setSeq((n) => n + 1);
    if (!r.ok && r.phase !== "load") setVerdict((v) => ({ n: v.n + 1, kind: "bad" }));
    setTerminalOutput([r.stdout, r.error].filter(Boolean).join("\n") || "(no output)");
    setLastMs(r.ms ?? null);
    if (!r.ok && r.phase === "code") setErrorMark(errorMarkOf(r, { ranFile: activeFile, sources: { ...otherFiles, [activeFile]: activeCode } }));
    // Only an error raised by this file's own code is explained (a frame in another file would point at the wrong source).
    if (!r.ok && r.phase === "code" && r.error && [...r.error.matchAll(/File "([^"]*)"/g)].pop()?.[1] === "<exec>") {
      setFailureHelp(explainPythonFailure({ code: activeCode, errorText: r.error, line: r.errorLine }));
    }
    setRuntimeStatus(r.phase === "load" ? "failed" : "ready");
    // Python not starting (or the learner pressing Stop) is not a run of this code: nothing is recorded.
    if (!notAnAttemptPhase(r.phase)) onRunResult?.(r, activeCode);
    setBusy(null);
  };

  // Execution: Function Challenge Mode (grades solution.py through test harness)
  const checkTests = async () => {
    if (!task) return;
    lastAction.current = "check";
    setBusy("check");
    setRuntimeStatus("running");
    setActiveBottomTab("tests");
    setErrorMark(null);
    setFailureHelp([]);

    const solutionCode = files["solution.py"] ?? "";
    const otherFiles: Record<string, string> = { ...files };

    // Check if starter is completely untouched raising NotImplementedError
    if (/raise\s+NotImplementedError/.test(solutionCode) && !/def\s+\w+.*:[\s\S]+(return|yield)/.test(solutionCode)) {
      setTestResult({
        ok: false,
        message: "Starter function raises NotImplementedError. Implement your logic before checking tests.",
        output: "NotImplementedError: function has not been implemented yet.",
        ms: 0,
      });
      publishTestResults(testsKey, fromTaskCounts({ ok: false, message: "Starter function raises NotImplementedError. Implement your logic before checking tests.", ms: 0 }));
      setFxOn(true);
      setVerdict((v) => ({ n: v.n + 1, kind: "bad" }));
      setBusy(null);
      return;
    }

    let phase: string | undefined;
    let failed: PyResult | undefined;
    setFxOn(true);
    const res = await withHeavyWork("py-check", () => runPythonTask(
      task,
      solutionCode,
      (c, t) =>
        runPython(c, t, PY_TIMEOUT_MS, stdin, otherFiles).then((r) => {
          phase = r.phase;
          failed = r;
          return r;
        }),
      { count: true }
    ));
    setSeq((n) => n + 1);
    if (!notAnAttemptPhase(res.phase)) setVerdict((v) => ({ n: v.n + 1, kind: verdictOf({ correct: res.ok }) }));

    // A start failure has no verdict: the banner explains it, and "Tests Incomplete" would blame the learner's code.
    setTestResult(notAnAttemptPhase(res.phase) ? null : res);
    // The Tests tool (editorTools/TestsTool) shows the graded run as a summary (failures by name, passes and hidden results counted).
    if (!notAnAttemptPhase(res.phase)) publishTestResults(testsKey, fromTaskCounts(res));
    setLastMs(res.ms ?? null);
    // The graded code runs as solution.py; a location in another workspace file marks that file.
    const last = failed as PyResult | undefined; // assigned in the runner callback above
    const mark = last && !last.ok && (last.phase === "code" || last.phase === "tests") ? errorMarkOf(last, { ranFile: "solution.py", sources: { ...otherFiles, "solution.py": solutionCode } }) : null;
    if (mark) setErrorMark(mark);
    if (!res.ok && phase !== "load" && phase !== "timeout" && phase !== "stopped") {
      const help = taskFailureFeedback({ code: solutionCode, tests: task.tests, message: res.message, output: res.output, phase });
      setFailureHelp(help);
      // A runtime error inside the learner's own function while the tests ran: mark that line (never a line of the tests).
      if (!mark) { const l = help.find((f) => f.line)?.line; if (l) setErrorMark({ file: "solution.py", line: l }); }
    }
    setRuntimeStatus(res.phase === "load" ? "failed" : "ready");
    // A start failure or a Stop is not an attempt: no statistics, history, mistake or revision entry.
    if (!notAnAttemptPhase(res.phase)) onCheckResult?.(res, solutionCode);
    if (res.ok) {
      onSolved?.();
    }
    setBusy(null);
  };

  const resetStarter = () => {
    if (!confirm("Reset solution.py to the original starter code?")) return;
    const starter = task?.starter ?? "# Write your solution here\n";
    updateFileContent("solution.py", starter);
    try {
      localStorage.setItem(draftKey, starter);
    } catch {
      /* ignore */
    }
  };

  const copyCode = async () => {
    const text = files[activeFile] ?? "";
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const currentContent = files[activeFile] ?? "";
  // Share the task's tests with the Tests tool so it can rerun them one by one (ungraded). Keyed per workspace, not per file: the
  // tests always grade solution.py, whichever file is open.
  useEffect(() => {
    if (!task?.tests) { publishTestSpec(testsKey, null); return; }
    publishTestSpec(testsKey, {
      tests: task.tests,
      hidden: task.hidden,
      mainFile: "solution.py",
      stdin,
      program: () => ({ code: filesNow.current["solution.py"] ?? "", files: { ...filesNow.current } }),
    });
    return () => publishTestSpec(testsKey, null);
  }, [testsKey, task, stdin]);
  const editorLanguage: "python" | "sql" = activeFile.endsWith(".sql") ? "sql" : "python";
  // Editor workbench (components/editorTools): the palette's host actions reuse this workspace's own handlers.
  const toolCtx: ToolContext = {
    host: "python",
    language: editorLanguage,
    editorApi,
    source: currentContent,
    docKey: `py:${slug}:${activeFile}`,
    files,
    activeFile,
    actions: {
      run: () => { if (!busy) void runScript(); },
      ...(task && !task.redacted ? { submit: () => { if (!busy) void checkTests(); } } : {}),
      ...(activeFile.endsWith(".py") ? { debug: () => setDebugOpen((v) => !v) } : {}),
      reset: handleResetWorkspace,
    },
  };

  return (
    <div
      ref={rootRef}
      aria-label={`Python workspace: ${title}`}
      data-help="py-workspace"
      className={`relative flex flex-col overflow-hidden border border-surface-border bg-surface-raised ${
        fullScreen ? "fixed inset-0 z-50" : ""
      } ${className}`}
      style={{ height: fullScreen ? "100vh" : debugOpen ? undefined : height }}
    >
      {/* Top Workspace Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border px-3 py-2 text-xs">
        {/* A fixed flex-basis and no inner wrap: whether the controls on the right wrap under this group no longer depends on the length of the status text, so a Run (which changes the text) cannot re-wrap the toolbar and shift the editor. */}
        <div className="flex min-w-0 flex-[1_1_14rem] flex-nowrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? "Hide File Explorer" : "Show File Explorer"}
            aria-label={sidebarOpen ? "Hide file explorer" : "Show file explorer"}
            aria-expanded={sidebarOpen}
            className="p-1 text-ink-muted transition-colors hover:bg-hover/5 hover:text-ink"
          >
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>
          <span className="flex items-center gap-1.5 font-semibold text-ink">
            <Folder className="h-4 w-4 text-ink-muted" />
            <span className="hidden sm:inline">Workspace</span>
          </span>
          {lastMs !== null && <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-ink-muted">{lastMs} ms</span>}
          {busy ? (
            <span className="inline-flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap font-mono text-ink-muted">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{isPythonWarmed() ? "Running" : "Starting Python"}</span>
            </span>
          ) : runtimeStatus === "ready" ? (
            <span className="inline-flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap font-mono text-ink-muted"><span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden />Ready</span>
          ) : runtimeStatus === "failed" ? (
            <span className="min-w-0 truncate font-mono text-danger">Python did not start</span>
          ) : runtimeStatus === "restarting" ? (
            <span className="min-w-0 truncate font-mono text-ink-muted">Restarting</span>
          ) : (
            <span className="min-w-0 truncate font-mono text-ink-muted">Python 3.13</span>
          )}
          <HelpTooltip id="pyodide" label="What is Pyodide and where does my code run?" />
        </div>

        <div className="flex min-w-0 flex-none flex-wrap items-center gap-1.5">
          {shareContext && (
            <ShareButton build={() => ({ lang: "python", code: files[activeFile] ?? "", ctx: shareContext, file: activeFile })} labelClass="hidden lg:inline" />
          )}
          <IconButton label="Copy file code" onClick={copyCode} className="h-8 w-8">
            {copied ? <Check className="h-3.5 w-3.5 animate-pop text-success" /> : <Copy className="h-3.5 w-3.5" />}
          </IconButton>
          <IconButton label="Reset starter" onClick={resetStarter} className="h-8 w-8">
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label={fullScreen ? "Exit full screen" : "Full screen"}
            onClick={() => setFullScreen((v) => !v)}
            className="h-8 w-8"
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </IconButton>
          <IconButton
            label="Reset workspace to default"
            onClick={handleResetWorkspace}
            className="h-8 w-8"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>

          <span className="mx-1 h-4 w-px bg-surface-border" />

          {/* Script Mode Run Button */}
          <button
            type="button"
            onClick={runScript}
            disabled={!!busy}
            title="Execute active file in script mode"
            data-help="py-run"
            className={buttonClass("secondary", "sm", "shrink-0 whitespace-nowrap !min-h-[32px] text-xs")}
          >
            {busy === "run" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            <span>Run Script</span>
          </button>

          <button
            type="button"
            onClick={() => setDebugOpen((v) => !v)}
            disabled={!activeFile.endsWith(".py")}
            aria-pressed={debugOpen}
            title="Replay a recorded run of the active file step by step"
            className={buttonClass("ghost", "sm", "shrink-0 whitespace-nowrap !min-h-[32px] text-xs")}
          >
            <Bug className="h-3.5 w-3.5" aria-hidden />
            <span>Debug</span>
          </button>
          <EditorWorkbench ctx={toolCtx} hostRef={rootRef} testsDocKey={testsKey} onReloadEditor={() => setEditorEpoch((n) => n + 1)} />

          {/* Function Challenge Mode Test Button (when task is present) */}
          {task && (
            <button
              type="button"
              onClick={checkTests}
              disabled={!!busy || task.redacted}
              title={task.redacted ? "Loading the checks for this problem…" : "Grade solution.py with test harness"}
              data-help="py-check"
              className={buttonClass("primary", "sm", "shrink-0 whitespace-nowrap !min-h-[32px] text-xs")}
            >
              {busy === "check" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}
              <span>Check Tests</span>
            </button>
          )}
          <HelpTooltip id="check-tests" label="How do trying code and testing it differ?" />

          {busy && (
            <button
              type="button"
              onClick={() => {
                stopPython();
                setBusy(null);
                setTerminalOutput((prev) => `${prev}\nExecution stopped by user.`);
              }}
              title="Stop the running code"
              className={buttonClass("danger", "sm", "shrink-0 whitespace-nowrap !min-h-[32px] text-xs")}
            >
              <Square className="h-3 w-3 fill-current" aria-hidden />
              Stop
            </button>
          )}
        </div>
      </div>

      <SharedCodeBanner incoming={shareAsk ? intake.incoming : null} error={intake.error}
        note={`It opens in ${shareTarget(intake.incoming?.file)}.${intake.incoming?.ctx && intake.incoming.ctx !== shareContext ? " It was shared from a different exercise." : ""}`}
        onOpen={() => {
          const inc = intake.incoming;
          if (inc) { const file = shareTarget(inc.file); openShared(inc.code, file, `Opened the shared code in ${file}. Nothing has run; press Run Script when you are ready.`); }
          setShareAsk(false);
          intake.finish();
        }}
        onKeep={() => { setShareAsk(false); intake.finish(); }} />
      <SharedCodeNotice text={shareNote} onClose={() => setShareNote(null)} />

      {/* Main Workspace Body */}
      <div className="flex min-h-0 flex-1">
        {/* Left Side: File Explorer */}
        {sidebarOpen && (
          <aside data-help="py-files" className="w-48 shrink-0 border-r border-surface-border p-2 text-xs">
            <div className="mb-2 flex items-center justify-between text-ink-faint">
              <span className="font-semibold uppercase tracking-wider text-[10px]">Files</span>
              <button
                type="button"
                onClick={() => setIsCreatingFile(true)}
                title="New file"
                className="p-0.5 hover:bg-hover/10 hover:text-ink"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {isCreatingFile && (
              <div className="mb-2 flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="name.py"
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateFile();
                    if (e.key === "Escape") setIsCreatingFile(false);
                  }}
                  onBlur={handleCreateFile}
                  className="w-full border border-ink bg-surface px-1.5 py-0.5 text-xs text-ink outline-none"
                />
              </div>
            )}

            <ul className="space-y-0.5">
              {Object.keys(files).map((name) => {
                const isActive = activeFile === name;
                return (
                  <li
                    key={name}
                    onClick={() => {
                      if (renamingFile !== name) {
                        setActiveFile(name);
                        if (!openTabs.includes(name)) setOpenTabs((prev) => [...prev, name]);
                      }
                    }}
                    className={`group flex cursor-pointer items-center justify-between px-2 py-1 transition-colors duration-fast ${
                      isActive ? "bg-hover/10 font-semibold text-ink shadow-[inset_2px_0_0_rgb(var(--color-ink))]" : "text-ink-muted hover:bg-hover/5 hover:text-ink"
                    }`}
                  >
                    {renamingFile === name ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleFinishRename(name);
                          if (e.key === "Escape") setRenamingFile(null);
                        }}
                        onBlur={() => handleFinishRename(name)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full border border-ink bg-surface px-1 py-0.5 text-xs text-ink outline-none"
                      />
                    ) : (
                      <>
                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                          {getFileIcon(name)}
                          <span className="truncate">{name}</span>
                        </span>
                        {name !== "solution.py" && (
                          <span className="flex items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => handleStartRename(name, e)}
                              title={`Rename ${name}`}
                              className="p-0.5 hover:text-ink"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteFile(name);
                              }}
                              title={`Delete ${name}`}
                              className="p-0.5 hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <PyDatasetPicker onAdd={addDatasetFile} />
          </aside>
        )}

        {/* Center: Editor + Tabs + Output Panel */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Tab Strip */}
          <div className="scroll-fade-x flex items-center gap-1 border-b border-surface-border px-2">
            {openTabs.map((name) => {
              const isActive = activeFile === name;
              return (
                <div
                  key={name}
                  onClick={() => setActiveFile(name)}
                  className={`flex cursor-pointer select-none items-center gap-1.5 border-b-2 px-3 py-2 text-xs transition-[background-color,border-color,color] duration-fast ${
                    isActive
                      ? "border-ink font-semibold text-ink"
                      : "border-transparent text-ink-muted hover:bg-hover/5 hover:text-ink"
                  }`}
                >
                  {getFileIcon(name)}
                  <span>{name}</span>
                  {openTabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => handleCloseTab(name, e)}
                      title="Close tab"
                      className="p-0.5 hover:bg-hover/10"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Monaco Code Editor */}
          <div ref={editorHostRef} className="min-h-0 flex-1 overflow-hidden" data-help="py-editor">
            {/* The editor is lazy-loaded: React's server renderer cannot suspend, so prerender and the first client render show the same skeleton and the editor mounts after. */}
            {!clientReady ? <Skeleton className="h-full rounded-none" /> : (
            <ResultArrival nonce={fileSeq} kind="fade">
            <Suspense fallback={<Skeleton className="h-full rounded-none" />}>
              <CodeEditor
                key={editorEpoch}
                value={currentContent}
                onChange={(v) => updateFileContent(activeFile, v)}
                onRun={task ? checkTests : runScript}
                height={fullScreen ? 500 : 280}
                label={`${activeFile} editor`}
                language={activeFile.endsWith(".py") ? "python" : "sql"}
                errorLine={errorMark?.file === activeFile ? errorMark.line : null}
                errorRange={errorMark?.file === activeFile ? errorMark.range ?? null : null}
                errorMessage={errorMark?.message || testResult?.message || "Execution error"}
                docKey={`py:${slug}:${activeFile ?? "main"}`}
                onEditorApi={setEditorApi}
              />
            </Suspense>
            </ResultArrival>
            )}
          </div>
          <WorkbenchAccessory editorApi={editorApi} language={editorLanguage} hostRef={rootRef} />

          {/* Bottom Resizable Output Panel */}
          <div className="flex h-52 shrink-0 flex-col border-t border-[color:var(--color-border-strong)]">
            {/* Output Panel Header */}
            <div className="flex items-center justify-between gap-2 border-b border-surface-border px-3 py-1.5 text-xs">
              <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  data-help="py-output-tab"
                  onClick={() => { setFxOn(true); setActiveBottomTab("output"); }}
                  className={`flex items-center gap-1 px-2 py-1 font-medium transition-colors ${
                    activeBottomTab === "output" ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" /> Output
                </button>
                {task && (
                  <button
                    type="button"
                    data-help="py-tests-tab"
                    onClick={() => { setFxOn(true); setActiveBottomTab("tests"); }}
                    className={`flex items-center gap-1 px-2 py-1 font-medium transition-colors ${
                      activeBottomTab === "tests" ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    <FlaskConical className="h-3.5 w-3.5" /> Tests
                    {testResult && (
                      <span className={`ml-1 text-[10px] ${testResult.ok ? "text-success" : "text-danger"}`}>
                        {testResult.ok ? <Icon icon={Check} size="inline" label="Tests passed" /> : <Icon icon={X} size="inline" label="Tests failed" />}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  data-help="py-stdin-tab"
                  onClick={() => { setFxOn(true); setActiveBottomTab("stdin"); }}
                  className={`flex items-center gap-1 px-2 py-1 font-medium transition-colors ${
                    activeBottomTab === "stdin" ? "font-semibold text-ink shadow-[inset_0_-2px_0_rgb(var(--color-ink))]" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Stdin {stdin ? `(${stdin.split("\n").length})` : ""}
                </button>
              </div>

              <button
                type="button"
                onClick={handleClearOutput}
                className="flex min-h-6 shrink-0 items-center gap-1 text-[11px] text-ink-faint hover:text-ink transition-colors"
                title="Clear output and test results"
              >
                <Eraser className="h-3 w-3" /> Clear
              </button>
            </div>

            {/* Output Panel Content */}
            <div className="relative flex-1 overflow-auto p-3 font-mono text-xs text-ink" role="region" aria-label="Console Output" data-help="py-console">
              <VerdictFlash kind={verdict.kind} nonce={verdict.n} />
              {runtimeStatus === "failed" && !busy && (
                <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 border-l-2 border-danger bg-danger-dim px-3 py-2 font-sans text-xs text-danger">
                  <span className="min-w-0 flex-1">{PY_START_MESSAGE}</span>
                  <button type="button" onClick={() => void (lastAction.current === "check" && task ? checkTests() : runScript())} className={buttonClass("secondary", "sm", "shrink-0")}>Retry</button>
                </div>
              )}
              {activeBottomTab === "output" && (
                <pre key={seq} className={`whitespace-pre-wrap font-mono leading-relaxed ${fxOn ? "pm-fade" : ""}`}>
                  {terminalOutput || <span className="text-ink-faint">Press &ldquo;Run Script&rdquo; to execute the active file.</span>}
                </pre>
              )}
              {activeBottomTab === "output" && <FailureHelp items={failureHelp} />}

              {activeBottomTab === "tests" && (
                <div className={`space-y-2 ${fxOn ? "pm-fade" : ""}`}>
                  {testResult ? (
                    <ResultArrival nonce={verdict.n} kind={testResult.ok ? "ok" : "err"}>
                      <div className="space-y-2">
                        <PyTestResult result={testResult}>
                          {!testResult.ok && <FailureHelp items={failureHelp} />}
                        </PyTestResult>
                      </div>
                    </ResultArrival>
                  ) : (
                    <p className="text-ink-muted">Press &ldquo;Check Tests&rdquo; to run the test harness against solution.py.</p>
                  )}
                </div>
              )}

              {activeBottomTab === "stdin" && (
                <div className="flex h-full flex-col">
                  <p className="mb-1 text-[11px] text-ink-faint">
                    Lines entered here are provided to Python&apos;s <code>input()</code> during script execution:
                    <HelpTooltip id="stdin-input" label="What is the Stdin tab for?" className="ml-1" />
                  </p>
                  <textarea
                    value={stdin}
                    onChange={(e) => setStdin(e.target.value)}
                    placeholder="Enter standard input lines here..."
                    className="flex-1 resize-none border border-[color:var(--color-border-strong)] bg-surface p-2 font-mono text-xs text-ink outline-none focus:border-ink"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {debugOpen && (
        <Suspense fallback={<div role="status" className="h-24 shrink-0 border-t border-surface-border bg-surface-overlay motion-safe:animate-pulse"><span className="sr-only">Loading the Debug Studio</span></div>}>
          <DebugStudio language="python" source={currentContent} editorApi={editorApi} docKey={`py:${slug}`} files={files} activeFile={activeFile} stdin={stdin}
            hostRef={editorHostRef} onClose={() => setDebugOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
