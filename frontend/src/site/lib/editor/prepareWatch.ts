/**
 * The pre-run SQL check (lib/sqlEditor/sqlCheck.ts) for an editor that is not Monaco: the CodeMirror adapter (lib/editor/cm).
 * Same rules as Monaco's `watchPrepareChecks` (lib/sqlEditor/languageService.ts):
 * - `delay` ms after the last edit, never per keystroke and never on page load;
 * - only for editors bound to a page database (`dataset()`); the executor module loads with the first check;
 * - a skipped check (database not loaded, run in flight, lock busy) is retried a few times and on the next focus or `poke`;
 * - results for text that changed since are dropped; nothing is marked where the last run's engine error already is;
 * - when the parser reports, diagnostics it already explains are dropped (`dedupeAgainstParser`);
 * - dispose clears this owner's diagnostics;
 * - when a diagnostic has a code quickFixes.ts can fix (`PREPARE_FIX_CODES`) and the host reports a document `version`, the fixes
 *   module is loaded and the same list is published again with versioned, opt-in fixes (never for text that has changed since).
 */
import { checkSql, dedupeAgainstParser, type CheckDiagnostic, type KnownRange, type PrepareExecutor } from "../sqlEditor/sqlCheck";
import { PREPARE_FIX_CODES } from "../sqlEditor/sqlLint";
import type { ErrorContext } from "../errorHelp";
import type { QuickFix } from "./api";

/** A published pre-run diagnostic: fixes and the version they were computed for are attached when quickFixes.ts has some. */
export type PublishedPrepareDiagnostic = CheckDiagnostic & { fixes?: QuickFix[]; version?: number };

export interface PrepareWatchHost {
  getText(): string;
  /** The page database to check against, or null (no checks). */
  dataset(): string | null;
  /** The parser's current syntax errors and whether they were computed for exactly this text. */
  parser(text: string): { ranges: KnownRange[]; active: boolean };
  /** Where the last run's engine error is marked (no pre-run diagnostic goes there). */
  engine(): KnownRange[];
  hint(): ErrorContext;
  publish(list: PublishedPrepareDiagnostic[]): void;
  /** The editor's document version (EditorApi.getVersion). Without it no quick fixes are attached: a fix needs a version check. */
  version?(): number;
}

export interface PrepareWatcher {
  /** Call on every document change. */
  changed(): void;
  /** Call when the editor gains focus. */
  focused(): void;
  /** Re-check soon if the last check was skipped, or the dataset changed. */
  poke(): void;
  /** Call when the parser's diagnostics change. */
  parserChanged(): void;
  dispose(): void;
}

const overlaps = (a: KnownRange, b: KnownRange) => a.from < Math.max(b.to, b.from + 1) && b.from < Math.max(a.to, a.from + 1);

export function createPrepareWatch(host: PrepareWatchHost, delay = 800): PrepareWatcher {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | null = null;
  let pending = false;
  let retries = 0;
  let disposed = false;
  let current: CheckDiagnostic[] = [];
  let executor: { dataset: string; run: PrepareExecutor } | null = null;
  let loading: string | null = null;

  const publish = (list: CheckDiagnostic[]) => {
    const engine = host.engine();
    current = engine.length ? list.filter((d) => engine.every((e) => !overlaps(d, e))) : list;
    host.publish(current);
    attachFixes(current);
  };
  // Opt-in fixes (quickFixes.ts), loaded with the first fixable diagnostic; dropped when the list or the text has moved on.
  const attachFixes = (list: CheckDiagnostic[]) => {
    const version = host.version?.();
    if (version === undefined || !list.some((d) => d.code && PREPARE_FIX_CODES.has(d.code))) return;
    const text = host.getText();
    const catalog = host.hint().catalog ?? null;
    void import("../sqlEditor/quickFixes").then((m) => {
      if (disposed || current !== list || host.getText() !== text || host.version?.() !== version) return;
      const withFixes = m.withPrepareFixes(list, text, catalog);
      if (withFixes.some((d) => d.fixes)) host.publish(withFixes.map((d) => (d.fixes ? { ...d, version } : d)));
    }).catch(() => undefined);
  };
  const schedule = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void run(), ms); };
  const currentExecutor = (): PrepareExecutor | null => {
    const dataset = host.dataset();
    if (!dataset) return null;
    if (executor?.dataset === dataset) return executor.run;
    if (loading !== dataset) {
      const want = (loading = dataset);
      void import("../prepareCheck").then((m) => {
        if (!disposed && host.dataset() === want) { executor = { dataset: want, run: m.prepareExecutor(want) }; if (pending) schedule(0); }
      }).catch(() => undefined).finally(() => { if (loading === want) loading = null; });
    }
    return async () => null; // skipped until the executor has loaded
  };
  const run = async () => {
    if (disposed) return;
    const exec = currentExecutor();
    if (!exec) { if (current.length) publish([]); pending = false; return; }
    const text = host.getText();
    if (!text.trim() || text.length > 40_000) { pending = false; publish([]); return; }
    ctrl?.abort();
    const c = (ctrl = new AbortController());
    const parser = host.parser(text);
    let out: CheckDiagnostic[] | null = null;
    try {
      out = await checkSql(text, exec, { parser: parser.ranges, parserActive: parser.active, hint: host.hint(), signal: c.signal });
    } catch {
      out = null;
    }
    if (disposed || c.signal.aborted || host.getText() !== text) return;
    if (!out) {
      pending = true;
      if (retries++ < 3) schedule(1500);
      return;
    }
    pending = false;
    publish(out);
  };

  return {
    changed() { retries = 0; pending = true; schedule(delay); },
    focused() { if (pending) schedule(200); },
    poke() { pending = true; retries = 0; schedule(200); },
    parserChanged() {
      if (!current.length) return;
      const text = host.getText();
      const parser = host.parser(text);
      const next = dedupeAgainstParser(current, parser.ranges, parser.active, text);
      if (next.length !== current.length) publish(next);
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      ctrl?.abort();
      if (current.length) host.publish([]);
      current = [];
    },
  };
}
