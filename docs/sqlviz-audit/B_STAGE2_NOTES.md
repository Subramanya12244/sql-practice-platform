# B stage 2 notes: parsing and structure

## CP1 done (2026-12-07)

`frontend/src/site/lib/sqlviz/types.ts` exists. It typechecks with `npx tsc --noEmit -p tsconfig.json`: no errors in `sqlviz`.

Exports:

- **Primitives:** `SourceRange`, `SqlRange`, `LineCol`, `ExprRef`, `BlockId`, `ScopeId`, `StageId`, `ParserBackendId`.
- **Labels:** `SourceLabel` (`executed | derived | illustrative | plan | parsed | authored`) and `StageLabel` (`executed | derived | illustrative`).
- **Analysis:** `SchemaCatalog`, `AnalyzeOptions`, `StatementKind`, `ReadOnlyVerdict`, `StatementInfo`, `Diagnostic`, `Token`, `QueryAnalysis`.
- **Blocks:** `BlockKind`, `QueryBlock`, `BlockContext`, `CteInfo`, `OuterRef`, `OutputColumn`.
- **Clauses:** `ClauseKind`, `LOGICAL_ORDER`, `LogicalClause`, `ClauseDetail`, `GroupKey`, `FromItem`, `JoinInfo`, `Conjunct`, `SelectItem`, `AggregateCall`, `WindowSpec`, `WindowCall`, `FrameSpec`, `FrameBound`, `SortKey`.
- **Graph:** `DepEdgeKind`, `DepEdge`, `DependencyGraph`.
- **Scope:** `RelationKind`, `ScopeColumn`, `ScopeRelation`, `Scope`, `ColumnRefResolution`, `CursorScope`.
- **Registry:** `SyntaxFeatureId`, `SupportStatus`, `SupportLevel`, `SyntaxFeature`, `SyntaxUse`, `SupportVerdict`, `FallbackReason`, `Fallback`.
- **Stages (shared with C):** `StageStep`, `StageInput`, `EquivalenceRef`, `StageExec`, `ExecutionStage`, `StageResult`.
- **Explanation (for E):** `BlockModel`, `ExplanationInput`.

Differences from `B_INTERFACES.md`:

- `SourceLabel` is added, as the coordinator asked.
- `QueryAnalysis.status` gains `limited`. It means the fallback parser was used.
- `StatementInfo` gains a `readOnly` field of type `ReadOnlyVerdict`, for C's safety policy.
- `GroupKey` is new. It resolves ordinal and alias group keys.
- `SyntaxFeature` gains `status` (`tested | partial | unsupported`) and `test`.
- `CteInfo` gains `dataModifying`.
- `SelectItem` gains `range`.
- `JoinInfo` gains `range`. `keywordRange` is now optional.

## CP2 done (2026-12-07)

The analyzer meets every F_CASES structure expectation and the parse/fallback count over the 174 real question queries.

```
TZ=UTC npx vitest run src/test/sqlvizParse src/test/sqlvizCasesAnalyze.test.ts src/test/sqlvizExecStages.test.ts
 Test Files  7 passed (7)
      Tests  248 passed (248)
```

The last full run of these files, plus the dependent suites (`siteClauses`, `sqlvizExecStages`, `siteVisualRowFlow`, `siteClassicVisualizerData`), gave 283 passed (283). `npx tsc --noEmit -p tsconfig.json` reports no errors in `sqlviz` or `sqlClauses` files.

B's test files:

- `src/test/sqlvizParse.test.ts`:
  - F_CASES structure in short form (F's full check is `sqlvizCasesAnalyze.test.ts`, 34/34);
  - block model details: GROUP BY ordinal/alias, window specs and named windows, DISTINCT ON, every subquery kind with correlation, LATERAL, set operation with its trailing ORDER BY/LIMIT, recursive anchor/step;
  - one join clause per JOIN;
  - statement kind and read-only verdicts, multi-statement, `statementAt`, cache and abort;
  - the corpus count.
- `src/test/sqlvizParseRegistry.test.ts`: one probe per registry entry (77 tests). Each checks that the feature is detected and that the status matches the entry's level.
- `src/test/sqlvizParseScope.test.ts`: `scopeAt` on complete, incomplete and multi-statement text, and the lexical fallback.
- `src/test/sqlvizParseFallback.test.ts`: libpg-query load failure gives status `limited` with the `limited-structure` diagnostic, and the corpus through the fallback backend.
- `src/test/sqlvizParseLegacy.test.ts`: the legacy fixes B-14 and B-15 in `sqlClauses.ts`.

### Real question corpus (`public/data/q`, 174 queries; measured 2026-12-07)

| Backend | ok | partial | limited | unsupported | error |
|---|---|---|---|---|---|
| libpg-query 18.3.0 | 162 | 3 | 0 | 8 | 1 |
| pgsql-ast-parser fallback | 0 | 0 | 167 | 7 | 0 |

How to read these numbers:

- **libpg-query `partial`:** q195, q203 and q208 use a set-returning function in FROM, which the registry marks structure-only.
- **libpg-query `unsupported`:** the DML/DDL questions q184–q191.
- **libpg-query `error`:** q71's `mySolution`, a learner draft that PostgreSQL rejects.
- **Fallback:** it never reports `ok`.
  - q190 (`CREATE TABLE AS`) does not parse in pgsql-ast-parser. It comes back `limited`, kind `unknown`, readOnly `false`, so it is never executed.
  - pgsql-ast-parser accepts q71's draft, which PostgreSQL rejects, so it shows as `limited` (outline only).

### Browser verification of the lazy wasm (2026-12-07)

I ran a private build: `DF_DIST=dist-site-sB node scripts/build-site.mjs` (exit 0). The directory has since been deleted.

- The entry `site-*.js` has no reference to the parser.
- The lazy `analyze-*.js` chunk (72 KB) dynamically imports the libpg-query glue (48 KB) and a `?url` chunk.
- The wasm is emitted as `assets/libpg-query-*.wasm`: 1,700,781 B raw, 324,037 B gzip.

I served the build locally (127.0.0.1, no accounts) and called `analyzeSql` on a correlated EXISTS query in each browser:

| Browser | backend | status | blocks | correlated |
|---|---|---|---|---|
| Chrome (Playwright, channel chrome) | `libpg-query` | `ok` | `main`, `main/where:0` | `main/where:0` |
| Firefox (Playwright) | `libpg-query` | `ok` | `main`, `main/where:0` | `main/where:0` |
| WebKit (Playwright) | `libpg-query` | `ok` | `main`, `main/where:0` | `main/where:0` |

## API status

Import from `lib/sqlviz/index.ts`, and only through a dynamic `import()`. The parser loads on first use.

| API | File | Status |
|---|---|---|
| types | `lib/sqlviz/types.ts` | done (CP1) |
| libpg-query adapter: `loadPgParser`, `parserLoadError`, `setPgParserLoaderForTests` | `lib/sqlviz/backend.ts` | done. Tested in node and in Chrome, Firefox and WebKit (above). |
| `analyzeSql` (async, LRU 32), `analyzeLoaded` (sync, needs the parser loaded), `peekAnalysis`, `preloadParser` (returns the backend id), `toLineCol`, `statementInfo` | `lib/sqlviz/analyze.ts`, `build.ts`, `text.ts` | done (CP2) |
| `scopeAt(sql, offset, schema?)`, `statementAt(sql, offset)` | `lib/sqlviz/scope.ts` | done, tested |
| `SYNTAX_REGISTRY`, `featureLevel`, `fallbackMessage` | `lib/sqlviz/registry.ts` | done. Every entry is backed by `sqlvizParseRegistry.test.ts`. |
| `stageSkeleton` | none | Not needed. C derives stages from the block model in `lib/visual/exec/derive.ts`. |

What "tested" means in the registry: B has tested that the feature is detected, its structure, and the support verdict. Whether C's stages execute a `full` feature is tested in C's suites.

How `scopeAt` decides its answer (`CursorScope.confidence`):

- `parsed`: the SQL with a placeholder identifier at the cursor parses.
- `repaired`: it parses after removing an unfinished clause at the end of the text, after closing parentheses, or with nothing after the cursor.
- `last-good`: the last parsed analysis, used only when the text before the cursor is unchanged.
- `lexical`: tokens only (FROM/JOIN names and aliases, WITH names). Nothing is resolved.

All ranges are offsets into the caller's full SQL text. A cursor in the whitespace after a statement belongs to that statement. Columns come from the schema catalog or from the query's own derived relations; otherwise they are `null`.

## Fixes from other agents' reports

- **Duplicate join clauses (reported by E and by C, note 1). Fixed 2026-12-07.** Every `JOIN … ON` produced two `join` clauses. `addFromItem` emitted the clause while the condition was still `none`, then `resolveJoinCondition` added a second one. The fix (`build.ts` `resolveJoinCondition`): complete the existing clause instead of adding one.
  - Regression test: "one join clause per JOIN" in `sqlvizParse.test.ts`. It checks every join form, every F case and all 174 corpus queries.
  - I checked that it catches the bug: with the fix disabled, 5 tests fail; with it, they pass.
  - **E:** you can drop `withoutRepeatedClauses` from `explain/index.ts`. **C/D:** no deduplication needed.
- **GROUP BY `<name>` resolution (C, note 2, and C's follow-up request). Fixed 2026-12-07.** `GroupKey` (types.ts) now follows PostgreSQL's `findTargetlistEntrySQL92` and resolves only what is provable:

  | Case | `via` | `resolvedExpr` | Column ref status |
  |---|---|---|---|
  | Bare name that is an input column of this level (wins over an alias of the same name) | `"input"` | the key itself | `resolved` |
  | No input column has the name, all input columns are known, and an output alias matches | `"alias"` | the select item's expression | `output-alias` |
  | The name is an input column of two relations | none | none | `ambiguous` (PostgreSQL rejects it) |
  | Input columns unknown (no schema) and an alias matches | none | none (plus the new field `aliasCandidate { selectItemIndex, expr }`) | `unchecked` |

  More rules:
  - Only a bare name can name an output alias. Inside an expression (`GROUP BY lower(region)`, `ORDER BY n + 1`), the name is an input or outer column.
  - A bare GROUP BY name that matches an alias but no local input column is the alias, even if an outer query has that column.
  - The key is always in `columnRefs` now.
  - Tests are in `sqlvizParse.test.ts` "block model details": input wins, alias, ambiguous, no schema, alias vs outer column, expression vs bare, ORDER BY.
  - I checked the PostgreSQL behaviour in PGlite (2026-12-07):
    - `SELECT country AS city … GROUP BY city` groups by `customers.city`: the query fails with "customers.country must appear in the GROUP BY clause";
    - `… AS c … GROUP BY c` works;
    - a name in two relations fails with `column reference "city" is ambiguous`;
    - `GROUP BY lower(region)` with `region` an alias fails with `column "region" does not exist`;
    - `ORDER BY n + 1` with `n` an alias fails with `column "n" does not exist`.
  - **For C:** `rootShape()` calls `analyzeSql(sql)` without a schema, so alias keys come back with only `aliasCandidate`. You have two exact options:
    1. Pass the dataset's `SchemaCatalog` (`analyzeSql(sql, { schema })`). Then `resolvedExpr` is set in every provable case.
    2. Keep running the key as written, and on `column "<name>" does not exist`, retry with `aliasCandidate.expr`. PostgreSQL uses the alias exactly when no input column has the name.

## Legacy callers (`lib/sqlClauses.ts`, B-owned)

These callers still use `parseSelect`/`buildQuery`: `visualize.ts`, `visual/rowTrace.ts`, `visual/classic/{rowTrace,windows,aggregate,teach}.ts`, `tutor.ts`, `visual/explain.ts`, `sqlAst.ts` and the workspace adapter.

- **B-14 (window detection):** `parseSelect().windows` now comes from a balanced token scan. It handles nested parentheses in the arguments and in the OVER spec, `FILTER (WHERE …)` before OVER, and `OVER w` expanded from the WINDOW clause. The format is unchanged: `NAME() OVER (spec)`. C's `visualize.ts` already reads windows from the analyzer (`rootShape`); this fixes the fallback path, `tutor.ts` and `sqlAst` counts.
- **B-15 (DISTINCT ON):** `parseSelect` takes `DISTINCT ON (keys)` out of `clauses.select`, as it already did for plain DISTINCT. It sets `distinct: true` and a new optional field `distinctOn: "(keys)"`. `buildQuery` turns a leading `DISTINCT ` into the query's `DISTINCT ON (keys)`. When the caller passes no ORDER BY, it also adds the query's own ORDER BY, because the row kept per key depends on it. As a result:
  - the SELECT stage no longer de-duplicates;
  - the DISTINCT stage no longer builds `DISTINCT DISTINCT ON …`.
  - I tested the generated SQL text. I did not run the stages against a database.
  - **For C (`visualize.ts` around line 335):** the DISTINCT stage title and explanation ("identical across every selected column") are wrong for DISTINCT ON. When `p.distinctOn` is set, word it as "keeps the first row per `<keys>` in ORDER BY order". The counts are already right.
- **Ordinal GROUP BY:** handled by C's `rootShape` (C-01) from the analyzer's resolved keys. No legacy change was needed.

## Guest edits

- 2026-12-07, `frontend/package.json` (dependencies): added one line, `"libpg-query": "18.3.0",`, before `"lucide-react"`. I re-read the file immediately before editing. Then I ran `npm install`, which updated `package-lock.json`.
  - Justification and size are in `B_AUDIT.md` (decision S1): PostgreSQL 18 grammar, MIT licence. The measured gzip size of the wasm is above.
  - The wasm is loaded lazily and stays out of the entry chunk.
  - F separately changed the `check:bundle` script line in the same file; that edit is not mine.

## Open questions

- **F/E interface mismatch, not caused by B:** `src/test/sqlvizCasesExplain.test.ts` fails 32/32 with `TypeError: Cannot read properties of undefined (reading 'filter')` at `explain/index.ts:70`. F's test calls `explainQuery({ sql, blocks: analysis })`, but E's `explainQuery(input: BlockModel)` takes the analysis itself. F or E should align the call.
