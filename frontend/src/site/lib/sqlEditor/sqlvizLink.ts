/**
 * Connects the editor to B's parser-backed analysis (lib/sqlviz/scope.ts `scopeAt`, lib/sqlviz/analyze.ts `analyzeSql`) when those
 * modules exist, without a static import: `import.meta.glob` resolves to an empty map while they are absent, and to lazy loaders
 * (separate chunks) once they land. Until then the editor uses its lexical scope and marks engine errors only.
 */
import type { CursorScope, Diagnostic, SchemaCatalog } from "../sqlviz/types";
import { setAnalyzer, setScopeProvider } from "./languageService";

type ScopeModule = { scopeAt?: (sql: string, offset: number, schema?: SchemaCatalog) => CursorScope; preloadParser?: () => Promise<unknown> };
type AnalyzeModule = { analyzeSql?: (sql: string, opts?: { schema?: SchemaCatalog; signal?: AbortSignal }) => Promise<{ diagnostics: Diagnostic[] }>; preloadParser?: () => Promise<unknown> };

const scopeMods = import.meta.glob<ScopeModule>("../sqlviz/scope.ts");
const analyzeMods = import.meta.glob<AnalyzeModule>("../sqlviz/analyze.ts");

let started = false;
export function connectSqlviz() {
  if (started) return;
  started = true;
  const loadScope = Object.values(scopeMods)[0];
  const loadAnalyze = Object.values(analyzeMods)[0];
  // Called on the learner's first focus or edit (attach.ts), then deferred to idle: the parser backend is large (lazy wasm) and
  // completion works without it meanwhile.
  const later = (fn: () => void) => (typeof window !== "undefined" && "requestIdleCallback" in window ? (window as Window & { requestIdleCallback(cb: () => void): number }).requestIdleCallback(fn) : setTimeout(fn, 1500));
  later(() => {
    void loadAnalyze?.().then((m) => {
      if (m.analyzeSql) setAnalyzer((sql, opts) => m.analyzeSql!(sql, opts));
      void m.preloadParser?.().catch(() => undefined);
    }).catch(() => undefined);
    void loadScope?.().then((m) => { if (m.scopeAt) setScopeProvider(m.scopeAt); }).catch(() => undefined);
  });
}
