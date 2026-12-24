/// <reference lib="webworker" />
import { validateWorkspaceFiles, VirtualFsError } from "./virtualFs";
import { friendlyPyError } from "./pyErrors";
import { withTimeout } from "./withTimeout";
import { heapBytesOf } from "./pyHeap";
import { pickErrorLocation, type PyRawErrorInfo } from "./pyMarkers";
import { PY_MARKER_PROBE } from "./pyMarkerProbe";

/**
 * Python sandbox: Pyodide (CPython compiled to WebAssembly) in its own worker.
 * - No server involved: code never reaches FastAPI or any backend.
 * - Filesystem is Pyodide's in-memory FS, not the user's disk.
 * - Imports that bridge to JavaScript/network (js, pyodide.http, micropip…) are blocked.
 * - The page enforces a wall-clock limit by terminating this worker.
 */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";

interface Pyodide {
  loadPackagesFromImports(code: string, opts?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<void>;
  runPython(code: string, opts?: { globals?: unknown }): unknown;
  runPythonAsync(code: string, opts?: { globals?: unknown }): Promise<unknown>;
  globals: { get(name: string): (...a: unknown[]) => unknown };
  setStdout(o: { batched: (s: string) => void }): void;
  setStderr(o: { batched: (s: string) => void }): void;
}

let py: Promise<Pyodide> | null = null;
/** The interpreter once it has started: the syntax check uses only this, so it never starts (downloads) Python itself. */
let ready: Pyodide | null = null;
/** True while a run is in progress: a syntax check is then skipped, never interleaved with the learner's program. */
let running = false;

type PyFn = (...a: unknown[]) => unknown;
/** The marker probe's functions (lib/pyMarkerProbe.ts), loaded into a private namespace once per interpreter. */
let probe: { syntax: PyFn; markOwn: PyFn; errorInfo: PyFn } | null = null;

/**
 * Audit C-13: the package loader's progress lines ("Loading numpy, pandas", "numpy already loaded from default channel", "No new
 * packages to load") are not the learner's output, so they stay out of stdout. Loader errors go to the console; a failed load
 * still rejects and is reported as a "load" failure below.
 */
const LOADER_QUIET = { messageCallback: () => {}, errorCallback: (m: string) => console.warn(m) };

/**
 * Starting Pyodide (and downloading numpy/pandas) needs the CDN. A request that hangs must end as a "could not start" failure well
 * inside the page's 90 s run limit (which would otherwise report it as a runaway loop). The failed promise is dropped so a retry starts over.
 */
const START_LIMIT_MS = 60_000;

/** Same value as TRACE_MARK in lib/visual/pyTrace.ts (a worker cannot import that module without pulling in UI code). */
const TRACE_MARK = "\u001eDFTRACE\u001e";

const GUARD = `
import sys, importlib.abc
_BLOCKED = {"js", "pyodide_js", "pyodide.http", "pyodide.ffi", "micropip", "pyodide.webloop", "socket", "urllib.request", "http.client", "ssl"}
class _Block(importlib.abc.MetaPathFinder):
    def find_spec(self, name, path, target=None):
        if name in _BLOCKED or any(name.startswith(b + ".") for b in _BLOCKED):
            raise ImportError(f"'{name}' is disabled in this sandbox (no network or browser access)")
        return None
for _m in list(sys.modules):
    if _m in _BLOCKED or any(_m.startswith(b + ".") for b in _BLOCKED):
        del sys.modules[_m]
sys.meta_path.insert(0, _Block())
`;

const MODULE_CLEANUP = `
import sys as _s, importlib as _il
_base = getattr(_s, "_df_initial_modules", None)
if _base is None:
    _base = frozenset(set(_s.modules.keys()) | set(_s.stdlib_module_names) | set(_s.builtin_module_names))
    _s._df_initial_modules = _base

for _m in list(_s.modules.keys()):
    if _m in _base or _m.startswith("_") or _m == "sys" or _m == "builtins":
        continue
    _mod = _s.modules.get(_m)
    if _mod is None:
        continue
    _file = getattr(_mod, "__file__", None)
    if _file and _file.startswith("/lib/python3"):
        continue
    del _s.modules[_m]

_il.invalidate_caches()
`;

const SETUP_DIR = `
import os as _os, tempfile as _tf, sys as _s, pathlib as _pl
_d = _tf.mkdtemp(prefix="run-")
_base_dir = _pl.Path(_d).resolve()
_os.chdir(_d)
if _d not in _s.path:
    _s.path.insert(0, _d)
`;

const TEARDOWN_DIR = `
import shutil as _sh, os as _os, sys as _s
try:
    if _d in _s.path:
        _s.path.remove(_d)
    _sh.rmtree(_d, ignore_errors=True)
except Exception:
    pass
`;

async function boot(): Promise<Pyodide> {
  const mod = (await import(/* @vite-ignore */ `${PYODIDE}pyodide.mjs`)) as { loadPyodide: (o: { indexURL: string }) => Promise<Pyodide> };
  const p = await mod.loadPyodide({ indexURL: PYODIDE });
  // Snapshot baseline standard library and built-in modules on the sys module for clean module unloading between runs.
  await p.runPythonAsync(`
import sys as _s
_s._df_initial_modules = frozenset(
    set(_s.modules.keys()) | set(_s.stdlib_module_names) | set(_s.builtin_module_names)
)
`);
  try {
    const hp = p.globals.get("dict")() as unknown as { get(name: string): PyFn };
    p.runPython(PY_MARKER_PROBE, { globals: hp });
    probe = { syntax: hp.get("_df_syntax"), markOwn: hp.get("_df_mark_own"), errorInfo: hp.get("_df_error_info") };
  } catch (err) {
    console.warn("Python error markers unavailable:", err); // runs still work; only the token markers are missing
  }
  ready = p;
  return p;
}

/** The learner's error location from the exception Python stored, or undefined. Never throws: a marker is optional. */
function errorLocationOf(err: unknown, phase: "code" | "tests", runDir: string | null, files: Record<string, string> | undefined) {
  const type = (err as { type?: unknown })?.type;
  if (!probe || typeof type !== "string") return undefined;
  try {
    const json = probe.errorInfo(type, phase, runDir ?? undefined); // JS null would arrive as JsNull
    if (typeof json !== "string") return undefined;
    const info = JSON.parse(json) as PyRawErrorInfo;
    return pickErrorLocation(info, { runDir, files: files ? Object.keys(files) : undefined, phase }) ?? undefined;
  } catch {
    return undefined;
  }
}

interface SyntaxRequest { kind: "syntax"; id: number; code: string }

/** Answers a syntax check at once (it is not queued behind runs): only when Python is already loaded and nothing is running. */
function handleSyntax({ id, code }: SyntaxRequest) {
  if (!ready || !probe || running) {
    self.postMessage({ kind: "syntax", id, status: "skipped" });
    return;
  }
  try {
    const json = probe.syntax(code);
    if (typeof json !== "string") {
      self.postMessage({ kind: "syntax", id, status: "ok" });
      return;
    }
    self.postMessage({ kind: "syntax", id, status: "error", error: JSON.parse(json) });
  } catch {
    self.postMessage({ kind: "syntax", id, status: "skipped" });
  }
}

let queue: Promise<void> = Promise.resolve();
/** Runs received and not finished yet. */
let pending = 0;

self.onmessage = (e: MessageEvent<{ id: number; code: string; tests?: string; stdin?: string; files?: Record<string, string> } | SyntaxRequest>) => {
  if ("kind" in e.data && e.data.kind === "syntax") {
    handleSyntax(e.data);
    return;
  }
  const run = e.data as { id: number; code: string; tests?: string; stdin?: string; files?: Record<string, string> };
  pending++;
  running = true;
  queue = queue
    .then(() => handleRun(run))
    .catch((err) => {
      self.postMessage({
        id: run.id,
        ok: false,
        phase: "load",
        stdout: "",
        error: `Worker error: ${(err as Error).message ?? err}`,
      });
    })
    .finally(() => {
      pending--;
      running = pending > 0;
    });
};

async function handleRun(data: { id: number; code: string; tests?: string; stdin?: string; files?: Record<string, string> }) {
  const { id, code, tests, stdin, files } = data;
  let out = "";
  const write = (s: string) => {
    // The tracer's result line (one JSON line, often 10-130 KB) must never be cut by the cap that protects against runaway prints.
    if (out.length < 20000 || s.includes(TRACE_MARK)) out += s + "\n";
  };

  // Validate virtual filesystem structure and quotas before running.
  if (files) {
    try {
      validateWorkspaceFiles(files);
    } catch (err) {
      if (err instanceof VirtualFsError) {
        self.postMessage({ id, ok: false, phase: "code", stdout: "", error: `VirtualFS Error: ${err.message}` });
        return;
      }
      throw err;
    }
  }

  let p: Pyodide;
  try {
    py ??= boot();
    p = await withTimeout(py, START_LIMIT_MS, `Starting Python took longer than ${START_LIMIT_MS / 1000}s`);
  } catch (err) {
    py = null; // allow retry on next attempt if initialization failed
    self.postMessage({
      id,
      ok: false,
      phase: "load",
      stdout: "",
      error: `Python could not start: ${(err as Error).message ?? err}`,
    });
    return;
  }

  p.setStdout({ batched: write });
  p.setStderr({ batched: write });

  // Packages (pandas, numpy…) are fetched from Pyodide's own CDN before the guard applies.
  // Each source is scanned on its own, and only Python files among `files`: Pyodide's import finder parses the text with
  // `ast` and finds nothing at all when the parse fails, so data files (CSV, JSON) joined into the code hid `import pandas`.
  const sources = [code, tests ?? "", ...Object.entries(files ?? {}).filter(([name]) => name.endsWith(".py")).map(([, text]) => text)].filter((s) => s.trim());
  try {
    await withTimeout(sources.reduce((chain, s) => chain.then(() => p.loadPackagesFromImports(s, LOADER_QUIET)), Promise.resolve()), START_LIMIT_MS, `Downloading Python packages took longer than ${START_LIMIT_MS / 1000}s`);
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      phase: "load",
      stdout: out,
      error: `Failed to load required packages: ${(err as Error).message ?? err}`,
    });
    return;
  }

  const ns = p.globals.get("dict")();
  // The run's temporary directory: tracebacks name the workspace files by their path under it.
  let runDir: string | null = null;

  try {
    await p.runPythonAsync(GUARD, { globals: ns });
    await p.runPythonAsync(MODULE_CLEANUP, { globals: ns });
    await p.runPythonAsync(`import sys as _s, io as _io\n_s.stdin = _io.StringIO(${JSON.stringify(stdin ?? "")})`, { globals: ns });
    await p.runPythonAsync(SETUP_DIR, { globals: ns });
    const dir = await p.runPythonAsync("_d", { globals: ns });
    runDir = typeof dir === "string" ? dir : null;

    if (files && Object.keys(files).length > 0) {
      const fileData = JSON.stringify(files);
      await p.runPythonAsync(
        `import json as _j, pathlib as _pl\nfor _name, _content in _j.loads(${JSON.stringify(fileData)}).items():\n    _target = (_base_dir / _name).resolve()\n    if not _target.is_relative_to(_base_dir):\n        raise PermissionError(f"Path traversal outside virtual workspace forbidden: {_name}")\n    if len(_target.parts) > len(_base_dir.parts) + 1:\n        _target.parent.mkdir(parents=True, exist_ok=True)\n    _target.write_text(_content, encoding="utf-8")`,
        { globals: ns }
      );
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      phase: "load",
      stdout: out,
      error: `Python initialization error: ${(err as Error).message ?? err}`,
    });
    return;
  }

  let phase: "code" | "tests" = "code";
  try {
    await p.runPythonAsync(code, { globals: ns });
    if (tests) {
      phase = "tests";
      // The tests are compiled as "<exec>" too: remember which "<exec>" code is the learner's, so a marker never lands on a test line.
      try {
        probe?.markOwn(ns);
      } catch {
        /* markers are optional */
      }
      await p.runPythonAsync(tests, { globals: ns });
    }
    self.postMessage({ id, ok: true, stdout: out, heapBytes: heapBytesOf(p) });
  } catch (err) {
    const msg = String((err as Error).message ?? err);
    // Keep the last line (the exception) prominent; trim Pyodide's internal frames.
    const lines = friendlyPyError(msg).split("\n");
    // Line of the learner's code that raised (tracebacks name it "<exec>"), only for the code phase.
    const at = phase === "code" ? [...msg.matchAll(/File "<exec>", line (\d+)/g)].pop()?.[1] : undefined;
    // The exact token range (Python 3.11+ positions) in the learner's code or workspace file, read from the exception itself.
    const errorLocation = errorLocationOf(err, phase, runDir, files);
    self.postMessage({ id, ok: false, phase, stdout: out, error: lines.slice(-16).join("\n").trim(), errorLine: at ? Number(at) : undefined, errorLocation, heapBytes: heapBytesOf(p) });
  } finally {
    try {
      probe?.markOwn();
    } catch {
      /* ignore */
    }
    // Teardown ephemeral directory and clean sys.path.
    try {
      await p.runPythonAsync(TEARDOWN_DIR, { globals: ns });
    } catch {
      /* ignore cleanup error */
    }
  }
}
