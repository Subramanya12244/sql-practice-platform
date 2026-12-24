/**
 * The syntax check while typing, editor-agnostic: debounce the text, ask the checker (normally `checkPythonSyntax` in
 * lib/pyRunner.ts), drop answers for text that has changed since, and hand the editor a diagnostic list. The Monaco glue in
 * components/CodeEditor.tsx and a CodeMirror linter can both use it.
 */
import { locationToDiagnostic, locationToRange, type PyDiagnostic, type PyErrorLocation, type PyRange } from "./pyMarkers";
import type { PySyntaxCheck } from "./pyRunner";

export const SYNTAX_DEBOUNCE_MS = 700;

/** One syntax error in the text that was checked: offsets (CodeMirror) and a 1-based range (Monaco) of the same place. */
export interface PySyntaxMark {
  diagnostic: PyDiagnostic;
  range: PyRange;
  location: PyErrorLocation;
}

/** The marks for a check result in `code` ([] when it compiles). Null for a skipped check: keep what is shown. */
export function syntaxMarks(code: string, r: PySyntaxCheck): PySyntaxMark[] | null {
  if (r.status === "skipped") return null;
  if (r.status === "ok" || !r.location) return [];
  const range = locationToRange(code, r.location);
  const diagnostic = locationToDiagnostic(code, r.location, r.message);
  return range && diagnostic ? [{ diagnostic, range, location: r.location }] : [];
}

export interface PySyntaxWatcher {
  /** The text changed (typing, or another file shown): check it after the debounce. */
  update(code: string): void;
  /** Check now (no debounce), e.g. after a run finished and Python is loaded. */
  flush(): void;
  dispose(): void;
}

export function createPySyntaxWatcher(opts: {
  check: (code: string) => Promise<PySyntaxCheck>;
  /** Called with the marks for `code`: [] clears. Not called for a skipped check, except `notLoaded` below. */
  onMarks: (marks: PySyntaxMark[], code: string) => void;
  delay?: number;
}): PySyntaxWatcher {
  const delay = opts.delay ?? SYNTAX_DEBOUNCE_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: string | null = null;
  let seq = 0;
  let disposed = false;

  const run = () => {
    timer = undefined;
    if (disposed || latest === null) return;
    const code = latest;
    const mine = ++seq;
    void opts.check(code).then((r) => {
      if (disposed || mine !== seq || code !== latest) return; // the text changed since: a newer check is coming
      // Python went away (Stop, reset, recycled): what is shown may no longer match the text, so clear it.
      const marks = r.status === "skipped" && r.reason === "not-loaded" ? [] : syntaxMarks(code, r);
      if (marks) opts.onMarks(marks, code);
    }, () => { /* a failed check shows nothing new */ });
  };

  return {
    update(code) {
      if (disposed) return;
      latest = code;
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    },
    flush() {
      if (disposed) return;
      clearTimeout(timer);
      run();
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
