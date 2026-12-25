/**
 * Engine-independent state of the DataForge SQL language service: B's parser-backed providers (set by sqlvizLink.ts once they
 * load) and the scope lookup both editor adapters use. No Monaco or CodeMirror import, so the Monaco glue (languageService.ts)
 * and the CodeMirror adapter (lib/editor/cm) share one copy without either engine reaching the other's chunk.
 */
import type { CursorScope, Diagnostic, SchemaCatalog } from "../sqlviz/types";
import type { EditorCatalog } from "./catalog";
import type { ScopeInput } from "./completion";
import { endsJoinTarget } from "./joinSuggest";
import { liteScopeAt } from "./scopeLite";

export type ScopeProvider = (sql: string, offset: number, schema?: SchemaCatalog) => CursorScope;
export type Analyzer = (sql: string, opts: { schema?: SchemaCatalog; signal?: AbortSignal }) => Promise<{ diagnostics: Diagnostic[] }>;

let scopeProvider: ScopeProvider | null = null;
let analyzer: Analyzer | null = null;
/** B's parser-backed `scopeAt` (lib/sqlviz/scope.ts) once it is loaded. Until then, and when it can only answer lexically, the local lexical scope is used. */
export function setScopeProvider(p: ScopeProvider | null) { scopeProvider = p; }
/** B's `analyzeSql`, for parse-time markers. Without it, only engine errors are marked. */
export function setAnalyzer(a: Analyzer | null) { analyzer = a; }
/** The analyzer, when loaded (read at call time: it arrives after the editor mounts). */
export function getAnalyzer(): Analyzer | null { return analyzer; }

export function scopeFor(sql: string, offset: number, catalog: EditorCatalog | null): ScopeInput {
  if (scopeProvider) {
    try {
      const s = scopeProvider(sql, offset, catalog ?? undefined);
      if (s.confidence !== "lexical") return s;
    } catch {
      /* fall through to the lexical scope */
    }
  }
  return liteScopeAt(sql, offset, catalog ?? undefined);
}

/** Positions where a typed space should open the suggestion list (FROM items, after ON, after clause keywords). */
export const SPACE_TRIGGERS = new Set(["from", "join", "on", "select", "where", "by", "and", "or", "having", ","]);

/**
 * True when a space typed just before `offset` should open the suggestion list (both engines use this rule): after a clause
 * keyword, and after a finished `JOIN t [alias]` (where the foreign-key `ON ...` suggestions apply).
 */
export function spaceTriggers(text: string, offset: number): boolean {
  const before = text.slice(Math.max(0, offset - 40), offset - 1).trimEnd();
  const last = (/([A-Za-z_]+|,)$/.exec(before)?.[1] ?? "").toLowerCase();
  if (SPACE_TRIGGERS.has(last)) return true;
  return /\bjoin\s/i.test(text.slice(Math.max(0, offset - 120), offset)) && endsJoinTarget(text, offset - 1);
}

/** True when the caret sits right after `::` (both engines open the type list there). */
export function castTriggers(text: string, offset: number): boolean {
  return text.slice(Math.max(0, offset - 2), offset) === "::" && text[offset - 3] !== ":";
}
