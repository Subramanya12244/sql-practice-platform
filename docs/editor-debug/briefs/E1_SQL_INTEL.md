# E1: SQL editor intelligence (completion, signature help, hover)

Read `COMMON.md` first. Phase 2 §6.1 and §6.3 of the owner brief.

## Owns
`frontend/src/site/lib/sqlEditor/completion.ts`, `keywords.ts`, `hover.ts` (if present), `service.ts`, `scopeLite.ts` (additive), new `lib/sqlEditor/signature.ts`, new `lib/sqlEditor/joinSuggest.ts`, `lib/editor/cm/sql.ts` (fill the `sqlExtras(getCatalog)` hook; keep the existing exports), `lib/sqlEditor/languageService.ts` (Monaco providers: completion, hover, new `registerSignatureHelpProvider` registered once in `installSqlLanguage`). Tests `src/test/sqlIntel*.test.ts`.

## Build (on the existing pure modules; read `completion.ts`, `scopeLite.ts`, `catalog.ts`, `keywords.ts` first; extend, do not rewrite)
1. Context-aware completion: tables/views after FROM/JOIN; columns of in-scope relations after SELECT/WHERE/GROUP BY/ORDER BY/HAVING/ON; alias- and CTE-qualified columns (`o.` → columns of o; CTE inferred columns from its SELECT list); window keywords after `OVER (` (PARTITION BY, ORDER BY, ROWS/RANGE/GROUPS BETWEEN, UNBOUNDED PRECEDING, CURRENT ROW, …); PostgreSQL types after `::` and `CAST(… AS`; operators where relevant. Degrade gracefully on incomplete SQL (never throw, never block).
2. Foreign-key join suggestions: after `JOIN <table>` + space/`ON`, offer `ON a.fk = b.pk` snippets built from catalog keys (EditorCatalog has keys when the live catalog is present; check `catalog.ts`). Only from real FK metadata.
3. Ambiguity: when a bare column exists in more than one in-scope relation, its completion detail says "ambiguous: in o, c" and inserting it inserts the qualified form? No: offer both `o.col` and `c.col` entries and mark the bare one ambiguous.
4. Signature help: PostgreSQL functions (`PG_FUNCTIONS` in keywords.ts; add signatures/short docs for common aggregates, window functions, string/date/math functions if missing) shown while the caret is inside the call's parentheses with the active parameter highlighted. Monaco: signature help provider (trigger `(` `,`). CodeMirror: a tooltip StateField in `sqlExtras` (no new dependency), keyboard-dismissable (Escape), not hover-only.
5. Hover: column → type, source relation, nullability/PK/FK when known; table → column count + keys; CTE name → its definition preview (first lines); function → signature + one-line doc; plus a one-sentence educational explanation for keywords like HAVING, DISTINCT ON, window frames. Same text in both engines (one pure function, e.g. `hoverInfo(text, offset, catalog)`).
6. Performance: completion must stay synchronous and cheap (target p95 ≤ 150 ms on a 200-line query; add a micro-benchmark test that asserts a generous bound and logs the real time).
7. Tests: completion positions (FROM, JOIN, SELECT list, qualified, CTE columns, window, `::`), FK join snippet only with keys, ambiguity marking, signature active parameter, hover texts, incomplete SQL robustness. Keep existing `sqlEditor*` and `editorCodeMirror` tests green.
