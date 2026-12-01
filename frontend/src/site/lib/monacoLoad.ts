/**
 * Loads Monaco from the CDN with a time limit, and lets a failed load be retried.
 *
 * Why this exists: @monaco-editor/react starts @monaco-editor/loader, which keeps ONE module-level promise for the whole page life.
 * If its first load fails (CDN blocked, offline, slow) that promise stays rejected for good and the editor shows "Loading..." forever;
 * a later retry cannot work because the loader never starts a second attempt. So the editors do not mount <Editor> until this module
 * has put Monaco on `window.monaco`. The library loader then finds it there and never touches the network itself.
 *
 * Nothing here caches a rejection: a failed or timed-out attempt is forgotten, the next call starts a new one.
 */
import { useCallback, useEffect, useState } from "react";
import { recordDiagnostic } from "./diagnostics";

/** Same pinned version and path the library loader would use by default (node_modules/@monaco-editor/loader config). */
export const MONACO_VS = "https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs";
/** How long one attempt may take before the learner gets the message and the plain editor. */
export const MONACO_TIMEOUT_MS = 10_000;
export const MONACO_LOAD_MESSAGE = "The code editor could not be loaded from its content delivery network. Check your connection and retry.";

type MonacoWindow = Window & { monaco?: { editor?: unknown }; require?: unknown; define?: unknown };
const win = (): MonacoWindow | null => (typeof window === "undefined" ? null : (window as MonacoWindow));

let loadedByUs = false;
/** True once Monaco is available to the page. */
export function monacoReady(): boolean {
  return loadedByUs || !!win()?.monaco?.editor;
}

/** One attempt. Rejects on script error, on an AMD load error, and when `signal` aborts (the script is then removed). */
type Attempt = (signal: AbortSignal) => Promise<void>;

const loadFromCdn: Attempt = (signal) =>
  new Promise<void>((resolve, reject) => {
    const w = win();
    if (!w) return reject(new Error("No window"));
    // A failed earlier attempt can leave a half-initialised AMD loader behind; start from a clean one.
    delete w.require;
    delete w.define;
    const script = document.createElement("script");
    const cleanup = () => { signal.removeEventListener("abort", onAbort); };
    const onAbort = () => { script.remove(); cleanup(); reject(new Error("Monaco load timed out")); };
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    script.src = `${MONACO_VS}/loader.js`;
    script.async = true;
    script.onerror = () => { script.remove(); cleanup(); reject(new Error(`Failed to load ${script.src}`)); };
    script.onload = () => {
      const req = w.require as undefined | (((deps: string[], ok: (m: unknown) => void, err: (e: unknown) => void) => void) & { config(c: unknown): void });
      if (!req) { cleanup(); return reject(new Error("Monaco loader did not start")); }
      req.config({ paths: { vs: MONACO_VS } });
      req(["vs/editor/editor.main"], () => { cleanup(); resolve(); }, (e) => { cleanup(); reject(e instanceof Error ? e : new Error(String(e))); });
    };
    document.body.appendChild(script);
  });

let attempt: Attempt = loadFromCdn;
/** Tests only: replace the network step. Pass null to restore. Also forgets any state from earlier calls. */
export function setMonacoLoaderForTest(fn: Attempt | null, opts: { timeoutMs?: number } = {}) {
  attempt = fn ?? loadFromCdn;
  timeoutMs = opts.timeoutMs ?? MONACO_TIMEOUT_MS;
  inflight = null;
  loadedByUs = false;
}

let timeoutMs = MONACO_TIMEOUT_MS;
let inflight: Promise<void> | null = null;

/** Start loading Monaco (or join the load already running). Resolves when it is usable, rejects on failure or timeout. */
export function loadMonaco(): Promise<void> {
  if (monacoReady()) return Promise.resolve();
  if (!inflight) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    // The deadline is enforced here too, so an attempt that ignores the signal cannot hang the editor.
    const deadline = new Promise<never>((_, reject) => ctrl.signal.addEventListener("abort", () => reject(new Error("Monaco load timed out")), { once: true }));
    const p: Promise<void> = Promise.race([attempt(ctrl.signal), deadline]).then(
      () => { clearTimeout(timer); loadedByUs = true; },
      (err) => {
        clearTimeout(timer);
        // The raw loader/script error stays in the diagnostics log, never on screen.
        recordDiagnostic({
          category: "APPLICATION_ERROR", feature: "sql_practice", code: "EDITOR_CDN_LOAD", severity: "warn", recoverable: true,
          userMessage: MONACO_LOAD_MESSAGE, technicalMessage: err instanceof Error ? err.message : String(err),
          suggestedAction: "Check your connection and press Retry. A plain text editor is available meanwhile.",
        });
        throw err;
      },
    );
    inflight = p;
    // Forget the attempt as soon as it settles, success or failure, so a retry always starts fresh.
    const forget = () => { if (inflight === p) inflight = null; };
    p.then(forget, forget);
  }
  return inflight;
}

export type MonacoStatus = "loading" | "ready" | "failed";

/** Status of the Monaco load for one editor, with a Retry that really starts a new attempt. */
export function useMonacoLoad(): { status: MonacoStatus; retry: () => void } {
  const [status, setStatus] = useState<MonacoStatus>(() => (monacoReady() ? "ready" : "loading"));
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (monacoReady()) { setStatus("ready"); return; }
    let live = true;
    setStatus("loading");
    loadMonaco().then(() => { if (live) setStatus("ready"); }, () => { if (live) setStatus("failed"); });
    return () => { live = false; };
  }, [round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  return { status, retry };
}
