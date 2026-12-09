# A audit: SQL editor experience (stage 1, read-only)

- Agent: A (editor experience). Date: 2026-12-07. Base: `main` `262eab0` (worktree `sql-practice-platform-sqlnext`, branch `sqlviz/next-gen`).
- Scope: Monaco loader, CDN, CSP and themes; language features; layout and panels; schema metadata; live check of completion on the question page.
- No source edits and no commits. One temporary probe script (`frontend/.tmp-sA-live.mjs`) was run and then deleted.
- Paths below are relative to `frontend/` unless they start with `docs/`.

## Method

- Code read: `src/site/lib/monacoLoad.ts`, `src/site/lib/monacoTheme.ts`, `src/components/SqlEditor.tsx`, `src/site/components/CodeEditor.tsx`, `src/site/components/EditorFallback.tsx`, `src/site/components/PracticePanel.tsx`, `src/site/components/WorkspaceSide.tsx`, `src/site/pages/QuestionPage.tsx`, `src/site/pages/PlaygroundPage.tsx`, `src/site/workspace/ExerciseWorkspace.tsx`, `src/site/workspace/panels/EditorPanel.tsx`, `src/site/lib/browserDb.ts`, `src/site/lib/datasets.ts`, `src/site/lib/sqlRunner.ts`, `src/utils/formatSql.ts`, `scripts/build-site.mjs`.
- Live check: Chrome (`channel: "chrome"`) through Playwright, anonymous, read-only.
  - URL: https://dataforge.dataforge-learn.workers.dev/questions/q01-product-revenue.
  - Desktop 1440 x 900 and mobile 390 x 844.
  - Raw results: `/private/tmp/claude-501/s/043377805808/scratchpad/sA/live-results.json`.
  - Screenshots, all in `/private/tmp/claude-501/s/043377805808/scratchpad/sA/`:
    - `desktop-cte-inner-o-dot.png`
    - `desktop-cte-outer-r-dot.png`
    - `desktop-unbound-alias-s-dot.png`
    - `desktop-error-marker.png`
    - `desktop-schema-tools.png`
    - `mobile-390-top.png`
    - `mobile-390-editor.png`
    - `mobile-390-tools.png`
  - Completion was probed by setting the model text through `monaco.editor.getEditors()[0]`, placing the cursor and running `editor.action.triggerSuggest`. The probe then read the rows of the suggest widget and its `aria-setsize` (the total count).
- Size measurements: `echo '<import>' | npx esbuild --bundle --minify --format=esm | gzip -c | wc -c`, run from `frontend/`.

## Where the editor lives

There are two editor components, and they behave differently.

| Component | File | Used by | SQL completion | Toolbar |
|---|---|---|---|---|
| `SqlEditor` | `src/components/SqlEditor.tsx` | `PracticePanel` (question page, playground, learn lessons, mock interviews, tutor, scenarios, custom questions, review sessions, assessments) | Yes: keywords, tables, `table.column`, alias-dot columns | Run All, Run Selection, Submit, Format, comment, copy, clear, reset, result target |
| `CodeEditor` | `src/site/components/CodeEditor.tsx` | `/workspace` (`workspace/panels/EditorPanel.tsx:7`), Query Visualizer page, daily lessons, labs, assessments (Python), DataStudio, Debug Lab, Solution Comparison | No SQL provider. It registers a Python provider only (`CodeEditor.tsx:12-39`). | None. Ctrl/Cmd+Enter only. |

- Both load Monaco through `useMonacoLoad` (`monacoLoad.ts:100`). Both fall back to the accessible `EditorFallback` textarea on load failure.
- Both use `useEditorAppearance` for Theme Studio colours and fonts.

## Findings

Severity: High = wrong or misleading for learners, or blocks a brief requirement. Medium = missing capability the brief asks for. Low = polish or hygiene.

| ID | Area | Severity | Finding | Evidence | Reuse / change |
|---|---|---|---|---|---|
| A-01 | Loader | Low (good) | Monaco loads from a pinned jsdelivr URL. The loader has a 10 s timeout, a retry that starts a fresh attempt, and a diagnostics record. It puts Monaco on `window.monaco`, so `@monaco-editor/react`'s own loader never fetches anything. | `monacoLoad.ts:15` (`monaco-editor@0.55.1/min/vs`), `:17` (`10_000`), `:69-95`. Live: 13 jsdelivr requests, all `200`, all under `monaco-editor@0.55.1`; `.monaco-editor` visible 3,797 ms after `domcontentloaded`. | Reuse as-is. |
| A-02 | CSP | Low (good) | The CSP allows jsdelivr only under the pinned Monaco path and the pinned Pyodide path. The path is read from the source constant, so a version bump cannot leave the policy behind. | `scripts/build-site.mjs:145-162`. Live header: `script-src ... https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/ ...; worker-src 'self' blob:`. | Reuse. Stage 2 adds no new origin. |
| A-03 | CDN | Low | Two hygiene gaps. The CDN script has no Subresource Integrity attribute. The type-only `monaco-editor` package installed for typings is 0.57.0, while the runtime is 0.55.1. | `monacoLoad.ts:39-46` (no `integrity`). `package-lock.json:6117-6122` (`monaco-editor` 0.57.0, `"peer": true`). Runtime imports of `monaco-editor`: none (grep shows only `import type` / `typeof import`). | Optional: pin `monaco-editor` to 0.55.1 as a devDependency so the typings match the runtime. SRI on an AMD loader that pulls more chunks only covers `loader.js`, so it is of limited value. |
| A-04 | Highlighting | Medium | Both editors use Monaco's generic `sql` Monarch grammar, which comes from T-SQL. It does not know PostgreSQL keywords such as `ILIKE` and `LATERAL`. The `pgsql` grammar lacks `RECURSIVE`, `FILTER` and `GROUPING`. Neither knows `ROLLUP` or `CUBE`. | Live: `getLanguageId()` = `"sql"`. Keyword presence in the local `monaco-editor` 0.57 definitions (`esm/vs/languages/definitions/{sql,pgsql}`): `ILIKE sql:0 pgsql:1`, `LATERAL sql:0 pgsql:1`, `FILTER sql:1 pgsql:0`, `RECURSIVE sql:1 pgsql:0`, `GROUPING sql:1 pgsql:0`, `ROLLUP 0/0`, `CUBE 0/0`. | Change: register a DataForge PostgreSQL Monarch grammar (language id `dfsql`, or an override of `sql`) with one keyword list shared with completion. |
| A-05 | Theme | Low | The forge and Theme Studio Monaco themes do not set the bracket-pair colours or the bracket-match colours. `bracketPairColorization` is on, so nested parentheses show Monaco's default gold, orchid and blue, outside the Theme Studio palette. | `monacoTheme.ts:81-105` and `:161-180`: no `editorBracketHighlight.*` or `editorBracketMatch.*` key (grep count 0). `SqlEditor.tsx:491`, `CodeEditor.tsx:114`. Visible in `desktop-cte-outer-r-dot.png` (pink `(` after `SUM`). | Change: add the bracket keys from the theme's colours in `defineForgeThemes` and `studioThemeData`. Extend `siteMonacoTheme.test.ts` contrast checks to cover them. |
| A-06 | Completion: schema | Medium | The schema-aware provider exists only in `SqlEditor`. It knows tables and columns only after PGlite has booted, which happens on first pointer or focus in the panel. Before that, completion offers keywords only. The static Northwind `schema.json` is already in the page data but is not used. `CodeEditor` (workspace, visualizer page, labs) has no SQL schema completion at all. | `PracticePanel.tsx:136-139` (`getSchemas` after `getDb`), `:258-259` (boot on interaction). `QuestionPage` page data has `schema` (`routes.tsx:199`). Live: provider tables appeared 6,660 ms after the first click in the editor. `CodeEditor.tsx:94` registers Python only. | Change: one provider module used by both editors, fed by a schema source that can start from `schema.json` and switch to the live catalog. |
| A-07 | Completion: aliases | High | Aliases are found with a whole-document regex (`aliasMap`). It is scope-blind and misses several forms: comma joins, quoted names, and subquery aliases. It also takes `EXTRACT(YEAR FROM col)` as a table. Aliases from every scope are merged, and a later one overwrites an earlier one. | `SqlEditor.tsx:106-116`. Node run of the same function: `FROM orders o, customers c` gives `{"orders","o"}` (no `c`); `FROM "orders" o` gives `{}`; `FROM (SELECT 1) t JOIN orders o` has no `t`; `EXTRACT(YEAR FROM order_date)` gives `{"order_date":"order_date",...}`. No unit test covers `aliasMap` (grep in `src/test`: none). | Replace with B's scope analysis (see stage 2). |
| A-08 | Completion: unbound alias | High | When `x.` does not resolve, the provider falls back to the first table whose name *starts with* `x`. It then offers columns from a table that is not in the query. | `SqlEditor.tsx:224-226`. Live `SELECT s.\| FROM orders o`: 3 rows, all `shippers.*` (`company_name`, `phone`, `shipper_id`). Screenshot `desktop-unbound-alias-s-dot.png`. | Remove the prefix fallback. Offer nothing, or a diagnostic hint, for an unbound qualifier. |
| A-09 | Completion: CTE | High | CTE names and CTE columns are unknown. After `r.` on a CTE alias the widget says "No suggestions." The CTE name `rev` is not offered in `FROM`. Aliases inside the CTE body do resolve, because they are base tables. | Live `cte_outer_alias_r_dot`: total 0, "No suggestions." (`desktop-cte-outer-r-dot.png`). `cte_name_in_from_prefix_re`: 8 rows, none of them `rev`. `cte_inner_alias_o_dot`: 14 `orders` columns. `cte_inner_alias_od_dot`: 5 `order_details` columns. | Needs B's scope: the CTE name as a relation, and its output columns where they can be derived. |
| A-10 | Completion: subquery alias | High | Derived-table aliases resolve to nothing. | Live `SELECT t.\| FROM (SELECT product_id, SUM(quantity) AS qty FROM order_details GROUP BY product_id) t`: total 0. | Needs B's scope (derived-table output columns). |
| A-11 | Completion: scope | High | Bare completion offers every keyword, every table and every `table.column` of the database (131 items), whatever is in `FROM`. It inserts table-qualified names even when the table has an alias. In PostgreSQL, `products.product_name` with `FROM products p` is an error ("invalid reference to FROM-clause entry for table"). So completion can insert SQL that fails. | `SqlEditor.tsx:238-265`. Live `SELECT \|`: total 131, including `categories.*` though `FROM` is empty. `SELECT pr\| FROM products p`: offers `products.product_name` and others (alias `p` ignored). `JOIN customers c ON \|`: the same 131 generic items. | Change: scope-correct columns. Insert the alias-qualified name when an alias exists, and the bare name when it is unambiguous. |
| A-12 | Completion: joins | Medium | There are no join-condition suggestions. FK metadata exists (`getKeys`, `describeWith`, `schema.json` `fk`) but completion does not use it. | Live `join_on_blank`: generic list only. FK sources: `browserDb.ts:108-127`, `datasets.ts:90-125`, `public/data/schema.json` (e.g. `orders.customer_id` to `customers.customer_id`). | Change: after `JOIN <t> <a> ON`, offer FK-derived `a.col = b.col` predicates for relations in scope. Use real FKs only, and fall back to same-name key columns only when labelled as such. |
| A-13 | Completion: keywords | Medium | The keyword list is a fixed array of 54 entries. It includes `SELF JOIN`, which is not SQL. It misses `RECURSIVE`, `LATERAL`, `FILTER`, `WINDOW`, `GROUPING SETS`, `DISTINCT ON`, `INTERSECT`, `EXCEPT`, `FETCH` and `NULLS FIRST`. It is not clause-aware (for example, `HAVING` is offered right after `SELECT`). | `SqlEditor.tsx:24-79`. Live `SEL\|`: `SELF JOIN \| SQL` offered. | Replace with a clause-aware keyword source shared with the grammar (A-04). |
| A-14 | Completion: registration | Medium | The provider is registered on the *global* `sql` language. Each `SqlEditor` instance disposes and re-registers it on every `schemas` change. Two instances on one page would give duplicate suggestions, and the provider would read the schema of whichever instance registered last. The provider also serves `CodeEditor` SQL models on the same page. | `SqlEditor.tsx:198-203`, `:294-300`. | Change: register once per page, and look up per-model context (schema, dataset) in a `WeakMap<ITextModel, Ctx>`. |
| A-15 | Formatting | Medium | Formatting is a toolbar button only. No `DocumentFormattingEditProvider` is registered, so Shift+Alt+F and the command palette's Format Document do nothing. Undo after formatting works (one undo restores the text). | `SqlEditor.tsx:338-346`. Live: `formatActionSupported=false`, `formatShiftAltF_changed=false`, `afterUndo` = original text. | Change: register a formatting provider (whole document and selection) that calls the same formatter. Bind Shift+Alt+F and Cmd/Ctrl+Shift+F. |
| A-16 | Formatting quality | Medium | The "river" post-processor in `formatStandardSql` does not handle nested queries. In a CTE body it keeps sql-formatter's tabular padding and breaks the select list. Function names stay lower case. Malformed SQL leaves the text unchanged (the formatter throws and a toast is shown). | `utils/formatSql.ts:29-49`. Live output for the CTE input: `WITH rev AS (\n     SELECT    o.order_id,\n     sum(od.unit_price * od.quantity) total\n     FROM      orders o ...`. Malformed `select from where (` stayed unchanged. | Change: make the river pass depth-aware, or use an indent style without river post-processing inside parentheses. Add `functionCase: "upper"`. Extend `src/test/formatSql.test.ts` and `siteFormatSql.test.ts` with CTE and subquery cases. |
| A-17 | Formatting size | Medium | `format(..., { language: "postgresql" })` pulls in every sql-formatter dialect. | esbuild + gzip: `format` = 76,325 B; `formatDialect` + `postgresql` = 19,955 B. That saves about 56 KB gzip from the lazy `PracticePanel` chunk. (It is not in the entry bundle: `SqlEditor` is reached only through `lazy(() => import("../components/PracticePanel"))`, `QuestionPage.tsx:32`.) | Change: switch to `formatDialect(sql, { dialect: postgresql, ... })`. Lock the output with the existing format tests. |
| A-18 | Markers | High | PGlite worker errors lose PostgreSQL's `position`. Markers come from a heuristic: the first quoted identifier in the message, if it appears exactly once in the SQL. So there is no marker when the name repeats, or when the message has no quoted name. The marker lands on the first occurrence of the failed statement text. | `sqlRunner.ts:110-121` (comment: "Errors from the worker lose PostgreSQL's `position`"), `:149`. `SqlEditor.tsx:314-331` (`indexOf(errorMarker.sql)`). Live: `SELECT nme FROM customers` marks `nme`; `SELECT nme, nme FROM customers` gives **no marker**; `column c.nam does not exist` gives **no marker**; `syntax error at or near "FORM"` marks `FORM`; `COUNT(*` missing `)` marks `FROM`. (`desktop-error-marker.png`) | Needs C: carry the real `position` (and `internalPosition` / `hint` / `detail`) across the worker. Then A maps it, with the statement offset, to a range. Also add parse-time markers from B's parser (debounced) for syntax errors before Run. |
| A-19 | Markers in workspace | Medium | `CodeEditor` marks a whole line (`errorLine`), not a token range. | `CodeEditor.tsx:62-69`. `workspace/adapters/sql/adapter.ts:84` derives the line from the same position. | Change: accept a range; same source as A-18. |
| A-20 | Shortcuts | Medium | Cmd/Ctrl+Enter (run all) and Cmd/Ctrl+Shift+Enter (run selection) work in the editor, and one press runs once. A second *window-level* listener also runs the query when focus is anywhere on the page, including text fields such as the Discuss comment box. There is no format shortcut (A-15), and no "run statement at cursor". `CodeEditor` binds only Cmd/Ctrl+Enter. | `SqlEditor.tsx:280-288` (Monaco commands), `:302-311` (window `keydown`). Live: exec-history count 6, then 7 after Meta+Enter in the editor, then 8 after Meta+Enter with focus on the page `h1`. | Change: scope the window listener to the panel (or to when the focus target is not an editable element outside the panel). Add format and run-current-statement commands. Show the shortcuts in a discoverable list. |
| A-21 | Editor basics | Low (good) | Bracket matching, bracket-pair colourisation, current-line highlight on focus, comment toggle (`--`), word wrap and a font remeasure after web-font load are in place. Motion-free caret and scroll on the site. | Live raw options: `matchBrackets:"always"`, `renderLineHighlight:"all"`, `bracketPairColorization.enabled:true`, `wordBasedSuggestions:"off"`, mono font `"JetBrains Mono"...`. `monacoTheme.ts:114-122`. | Reuse. |
| A-22 | A11y | Low | `EditorPanel` tells users that Ctrl+M releases Tab. `SqlEditor` (question page) does not. | `workspace/panels/EditorPanel.tsx:39`. No "Ctrl+M" string in `SqlEditor.tsx` or `PracticePanel.tsx`. | Add the hint to the shortcut list (A-20). |
| A-23 | Layout: question page | Medium | The question page is a fixed two-column CSS grid (`1fr` / `1.15fr` at `lg`). The question column cannot be resized or collapsed. Inside `PracticePanel`, the editor/results split is vertical and resizable (58/42, saved as `df-practice-split`), but neither pane can be collapsed. The Schema & tools side panel has a fixed 320 px width. At 1440 px, opening it squeezes the editor to about 285 px and wraps the toolbar to three rows. | `QuestionPage.tsx:224`, `:464`. `PracticePanel.tsx:307-342` (`PanelGroup` vertical, no `collapsible`), `:345` (`sm:w-80`). Live: one resize handle ("Resize editor and results"), sizes `58.0`/`42.0`; `sidePanelWidth=320`; `desktop-schema-tools.png`. | Change: one horizontal `PanelGroup` (question, editor+results, tools) with collapsible panes and saved sizes. The vertical group gets collapsible results. Use the same `react-resizable-panels` 2.1.9 (already a dependency). |
| A-24 | Layout: workspace | Low (good) | `/workspace` already has a horizontal resizable split with saved sizes, collapsible panes ("Hide problem", per-pane toggles) and a tab layout below 1024 px. The editor inside is `CodeEditor` without schema or toolbar. | `ExerciseWorkspace.tsx:51`, `:58`, `:108-125`. `panels/chrome.tsx:5` (`min-width: 1024px`). | Reuse the pattern. Give its SQL editor the shared SQL language service. |
| A-25 | Layout: playground | Low | The playground puts a 320 px schema/ER side column next to `PracticePanel` (fixed height 620 px). It reads the live catalog through `describeDataset`, which includes PK/FK. `PracticePanel` separately fetches `getSchemas` (no keys) for completion. The same catalog is read twice in two shapes. | `PlaygroundPage.tsx:204`, `:86`, `:226`, `:267`. `PracticePanel.tsx:286` (`h-[620px]` when not `fill`). | Change: one schema source (`SchemaTable` with keys) for explorer and completion. |
| A-26 | Schema explorer | Medium | The question page's explorer (`WorkspaceSide` Schema tab) is empty until PostgreSQL has started, although the Northwind schema is in the page data. "Insert" appends to the end of the SQL, not at the cursor. | `WorkspaceSide.tsx:63` ("The schema appears once PostgreSQL has started (click into the editor)."). `PracticePanel.tsx:348` (`onInsert` appends to `current`). Live mobile `mobile-390-tools.png` shows that message. | Change: show `schema.json` immediately and swap in the live catalog. Insert at the cursor through the editor API. |
| A-27 | Mobile 390 px | Medium | There is no horizontal overflow (document width 390). The toolbar wraps to three rows (about 190 px), leaving a 242 px Monaco box. The Tools panel covers the whole editor as an overlay. Monaco's mobile support is limited, and there is no learner-chosen plain editor except on load failure. | Live: `docWidth=390`, `monacoBox.height=242`, `mobileToolsBox` 356 x 680 over the editor. `mobile-390-editor.png`, `mobile-390-tools.png`. `PracticePanel.tsx:286` (`h-[680px]` below `lg`), `:345` (`absolute inset-0`). | Change: compact single-row toolbar with an overflow menu below `sm`; tabs (Editor / Results / Schema) instead of a vertical split below `md`; an optional plain editor preference. |
| A-28 | Theme Studio | Low (good) | Monaco themes follow Theme Studio colours (generated theme per colour set, capped at 60) and user code fonts and weights. The forge palette is pinned by a contrast test. | `monacoTheme.ts:144-218`, `src/test/siteMonacoTheme.test.ts`, `SqlEditor.tsx:150-165`. | Reuse. New colours (A-05, scope diagnostics) go through `studioThemeData`. |
| A-29 | Parser readiness for completion | Info | `pgsql-ast-parser` cannot parse half-typed SQL. With a placeholder identifier at the cursor it parses CTE and derived-table cases, with `_location` offsets. | Node: `SELECT o. FROM orders o` gives FAIL "Syntax error at line 1 col 16"; `SELECT o.__df_cursor FROM orders o` gives OK `{"start":0,"end":32}`; `WITH rev AS (...) SELECT r.__df_cursor FROM rev r` gives OK; `... JOIN customers c ON ` gives FAIL "Unexpected end of input"; `SELECT t.x FROM (SELECT 1 AS x) t` gives OK. Bundle: `pgsql-ast-parser` `parse` = 43,610 B gzip. | The completion pipeline must be tolerant: placeholder insertion, then clause repair, then the last good parse, then a token-level fallback (see stage 2). The parser must be lazy (not in the entry bundle). |

## Live completion record (q01, anonymous, desktop)

The cursor position is `|`. "Total" is the suggest widget's `aria-setsize`.

| Case | Text | Total | What was offered | Correct? |
|---|---|---|---|---|
| Table prefix | `SELECT * FROM ord\|` | 23 | `order_details`, `orders` and all their `table.column` items | Partly: columns are noise in `FROM`. |
| Blank select | `SELECT \|` | 131 | All keywords, all 8 tables, all `table.column` items | No: not scoped to `FROM`. |
| CTE inner `o.` | `... JOIN order_details od ON od.order_id = o.\|` | 14 | `orders` columns | Yes. |
| CTE inner `od.` | `... od.\|` | 5 | `order_details` columns | Yes. |
| CTE outer `r.` | `SELECT r.\| FROM rev r` | 0 | "No suggestions." | No: should be `order_id`, `total`. |
| CTE name in FROM | `FROM re\|` | 8 | Columns such as `orders.required_date`, plus `ROW_NUMBER`; no `rev` | No. |
| CTE column bare | `SELECT to\| FROM rev r` | 2 | `employees.title_of_courtesy`, `employees.reports_to` | No: should be `total`, and nothing from `employees`. |
| Derived table | `SELECT t.\| FROM (SELECT product_id, SUM(quantity) AS qty ...) t` | 0 | Nothing | No: should be `product_id`, `qty`. |
| Scope with alias | `SELECT pr\| FROM products p` | 14 | `products`, `products.*`, `PARTITION BY` | No: inserts `products.x`, which is invalid with alias `p`. |
| Join ON | `FROM orders o JOIN customers c ON \|` | 131 | Generic list | No join predicate. |
| `AS` alias | `SELECT c.\| FROM customers AS c` | 10 | `customers` columns | Yes. |
| Unbound `s.` | `SELECT s.\| FROM orders o` | 3 | `shippers` columns | No: `s` is not bound. |
| Unbound `x.` | `SELECT x.\| FROM orders o` | 0 | Nothing | Yes. |
| Keyword prefix | `... SEL\|` | 15 | `SELECT`, `SELF JOIN`, `suppliers.*` | No: `SELF JOIN` is not SQL. |
| Lower case | `select * from orders o where o.\|` | 14 | `orders` columns | Yes. |

## Schema metadata: sources today

| Source | Shape | Has PK/FK | When available | Used by |
|---|---|---|---|---|
| `public/data/schema.json` (Northwind, 8 tables) | `SchemaTable[]` (`name`, `columns[{name,type,pk,notNull,fk}]`) | Yes | In page data before any DB boot (`routes.tsx:199`, `:266-284`; `lib/data.ts:41`) | `SchemaPanel` on the question page, visual notes |
| `getSchemas(dataset)` (`browserDb.ts:85-101`) | `TableSchema[]` (`table_name`, `columns[{name,data_type,is_nullable}]`) from `information_schema.columns`, `public`, views included | No | After PGlite boot | `PracticePanel` gives it to `SqlEditor` completion and `WorkspaceSide` |
| `getKeys(dataset)` (`browserDb.ts:108-127`) | PK map + FK list | Yes | After boot | `WorkspaceSide` |
| `describeDataset` / `describeWith` (`datasets.ts:84-125`) | `SchemaTable[]` with PK/FK, base tables only | Yes | After boot; works for built-in and custom datasets | Playground explorer and ER diagram |
| `public/data/datasets/index.json` | Table names, row counts, edge cases | No columns | Fetch | Playground dataset picker |
| `parseDdl` (`lib/vnotes/datasets/schema.ts:70`) | Regex DDL parse of `datasets/*.sql` | Yes | Build/notes time | Dataset visual notes |

How to expose this to completion without inventing anything:

1. The **live catalog** (`describeWith`: real tables, columns, types, PK/FK) is the authority for every dataset, custom ones included.
2. Before boot, a **warm start** may use `schema.json`, for Northwind only. No such check exists today; stage 2 adds a unit test that asserts `schema.json` equals the catalog of `northwind.sql` (in the node PGlite).
3. Once the live catalog arrives it replaces the warm start.
4. Derived relations (CTE, subquery, alias) get columns only from B's analysis of the user's own SQL. Columns that cannot be derived (for example `SELECT *` from a CTE over an unknown relation, or expressions without an alias) are shown as "columns unknown" rather than guessed. `?column?` is not offered.
5. Join suggestions use declared FKs only.

## Reusable as-is

- `lib/monacoLoad.ts`: loader, timeout, retry, diagnostics, test hook (A-01).
- The CSP derivation in `scripts/build-site.mjs:145-162` (A-02).
- `EditorFallback` / `EditorLoading` accessible fallback.
- `lib/monacoTheme.ts`: forge themes, Studio-generated themes, `FORGE_EDITOR_OPTIONS`, font remeasure (A-28). It needs only added keys (A-05).
- `useEditorAppearance` / `remeasureWhenReady` (Theme Studio fonts and colours).
- `SqlEditor`'s run, run-selection, result target, copy, clear and reset behaviour, and the Monaco command wiring for run.
- `react-resizable-panels` 2.1.9 usage, and the `ExerciseWorkspace` split/tabs pattern (A-24).
- `describeWith` / `getKeys` as catalog readers.
- `sql-formatter` as the formatting engine (with dialect import and post-processing fixes).

## Needs architectural change

1. **One SQL language service** for both editors, replacing the inline provider in `SqlEditor.tsx` and adding SQL support to `CodeEditor.tsx`. It registers once per page and keeps context per model (A-06, A-14).
2. **Scope-aware completion** built on B's parser and scope model instead of `aliasMap` regex. It needs tolerant parsing of incomplete SQL (A-07 to A-11, A-29).
3. **One schema source** (`SchemaTable` with keys) with a warm start and live swap, shared by completion, the explorer and the ER diagram (A-25, A-26).
4. **Real error positions** across the PGlite worker (owned by C), plus parse-time markers (A-18).
5. **IDE layout** on the question page: one horizontal resizable and collapsible group, collapsible results, resizable tools, and tabs on mobile (A-23, A-27).

## Stage 2 proposal

### Principles

- Extend Monaco. Do not add a new editor.
- No new runtime dependency is needed.
  - `pgsql-ast-parser`, `sql-formatter` and `react-resizable-panels` are already dependencies.
  - Monaco stays on the CDN, so it adds 0 B to our bundles.
- Everything new loads lazily, after Monaco is ready. The language service and the parser are a separate chunk, imported on the first editor mount.
- Analysis is debounced (250 ms idle) and cached by text hash. It never runs on every keystroke. Completion uses the cached analysis plus a cheap cursor-local fix-up.

### Files A would own

New:

- `src/site/lib/sqlEditor/languageService.ts`: `installSqlLanguage(monaco)`, called once.
  - Registers the `dfsql` Monarch grammar (or overrides the `sql` tokens) and the language configuration.
  - Registers the completion provider, the formatting providers and the hover provider (table/column type and PK/FK from the catalog only).
  - Keeps a `WeakMap<ITextModel, SqlModelContext>`.
- `src/site/lib/sqlEditor/keywords.ts`: one PostgreSQL keyword and function list with clause tags, shared by the grammar and completion. Sourced from PostgreSQL's keyword appendix, with no invented keywords.
- `src/site/lib/sqlEditor/completion.ts`: pure function `complete(text, offset, analysis, schema) => CompletionItem[]`. It holds no Monaco types and is unit-testable.
- `src/site/lib/sqlEditor/schemaSource.ts`: `useSqlSchema(dataset, warm?)` gives `{ schema: SchemaTable[]; source: "static" | "live" }`. It wraps `describeWith`, with `schema.json` as the warm start for Northwind.
- `src/site/lib/sqlEditor/markers.ts`: maps an engine error (`position`, statement offset) and parser errors to `IMarkerData[]`.
- `src/site/lib/sqlEditor/format.ts`: wraps `formatDialect` + `postgresql`; depth-aware river layout; selection formatting.
- `src/site/lib/sqlEditor/shortcuts.ts`: the command table (run all, run selection, run statement at cursor, format, comment, toggle results/schema). It also feeds the visible shortcut list.
- `src/site/components/sql-ide/IdeLayout.tsx`: horizontal `PanelGroup` (question, editor+results, tools) with collapsible panes, `autoSaveId`, keyboard-operable handles, and tabs below `md`.
- `src/site/components/sql-ide/SchemaExplorer.tsx`: built from the current `WorkspaceSide` Schema tab. It fed from `schemaSource`, inserts at the cursor, and shows PK/FK badges.
- Tests:
  - `src/test/sqlEditorCompletion.test.ts` (every live case above as a fixture, plus the F_CASES queries);
  - `src/test/sqlEditorFormat.test.ts`;
  - `src/test/sqlEditorMarkers.test.ts`;
  - `src/test/sqlSchemaSource.test.ts` (asserts `schema.json` equals the node PGlite catalog of `northwind.sql`);
  - `e2e/sql-editor-ide.spec.ts`.

Changed:

- `src/components/SqlEditor.tsx`: remove the inline provider, `SQL_KEYWORDS` and `aliasMap`; call `installSqlLanguage`; set the per-model context; scope the window shortcut; add the format command; accept a marker range.
- `src/site/components/CodeEditor.tsx`: for `language="sql"`, use the same service (optional `dataset` / `schema` prop).
- `src/site/workspace/panels/EditorPanel.tsx`: pass `dataset` through for SQL.
- `src/site/lib/monacoTheme.ts`: bracket colours and the scope-diagnostic colour (A-05).
- `src/utils/formatSql.ts`: dialect import and depth-aware layout. The existing tests stay green; outputs that change on purpose are listed.
- `src/site/components/PracticePanel.tsx`: layout only (collapsible results, tools as a resizable panel, mobile tabs). No change to run, submit, grading or history logic.
- `src/site/pages/QuestionPage.tsx`: grid replaced by `IdeLayout` at `lg`. The visualize tab content stays D's.
- `src/site/components/WorkspaceSide.tsx`: Schema tab replaced by `SchemaExplorer`.

A does not own:

- `components/visual/classic/*`, `lib/visual/classic/*`, `VizViewClassic` (D);
- the parser adapter and scope analyser (B);
- `sqlRunner`, `browserDb` and the worker (C);
- explanation sources (E).

### Interface needed from B (parser and scope)

This should be added to `B_INTERFACES.md` or reconciled with it.

```ts
/** Lazy module, e.g. src/site/lib/sqlviz/parse/scope.ts. Pure, no DOM, no Monaco. */
export interface SqlRange { start: number; end: number }            // 0-based UTF-16 offsets into the editor text

export type RelationKind = "table" | "cte" | "derived" | "function" | "lateral";
export interface ScopeColumn { name: string; origin?: { relation: string; column: string }; derived: boolean } // derived = computed in user SQL
export interface ScopeRelation {
  kind: RelationKind;
  name: string;                 // table or CTE name as written (case-folded per PG rules; quoted kept exact)
  alias: string | null;
  /** Visible columns. null = cannot be determined (e.g. SELECT * over unknown); never guessed. */
  columns: ScopeColumn[] | null;
  range: SqlRange;              // where it is introduced
}
export type ClauseKind = "select" | "from" | "join-on" | "where" | "group-by" | "having" | "order-by" | "window" | "with" | "values" | "other";
export interface CursorScope {
  clause: ClauseKind;
  /** Relations visible at the cursor, innermost scope first, including outer scopes for correlated references. */
  visible: ScopeRelation[][];
  /** CTE names visible at the cursor (WITH of this and enclosing queries; RECURSIVE self-reference included). */
  ctes: { name: string; columns: string[] | null; recursive: boolean; range: SqlRange }[];
  /** `x.` before the cursor: the qualifier text and what it resolves to (null = unbound). */
  qualifier: { text: string; resolved: ScopeRelation | null } | null;
  /** How the scope was obtained, so the UI can be honest. */
  confidence: "parsed" | "repaired" | "last-good" | "lexical";
}
export interface SqlAnalysis {
  ok: boolean;
  statements: { range: SqlRange; ast: unknown }[];
  errors: { message: string; range: SqlRange }[];   // syntax errors with location, for parse-time markers
}
/** Debounced, cached by text. */
export function analyzeSql(text: string): SqlAnalysis;
/**
 * Tolerant: tries the text with a placeholder identifier at `offset`, then a repaired tail
 * (close open parens, drop dangling ON/AND), then the last good analysis, then a lexical fallback.
 * `schema` resolves base-table columns; B never invents columns.
 */
export function scopeAt(text: string, offset: number, schema: { name: string; columns: { name: string }[] }[]): CursorScope;
/** Statement containing `offset` (for "run statement at cursor" and marker offsets). */
export function statementAt(text: string, offset: number): SqlRange | null;
```

### Interfaces needed from C (execution)

- `ExecuteResult` error fields carried across the PGlite worker: `error_position` (1-based, from PostgreSQL), `internal_position`, `internal_query`, `hint` and `detail`. They are exact, not heuristic.
- `errorPositionFromMessage` stays only as a labelled fallback (`position_source: "engine" | "heuristic"`). The marker then says whether the location is exact.
- The offset of the executed text within the editor text, for run-selection and run-statement. A computes it, but C must not trim or rewrite the SQL before execution without returning the shift. Today the workspace adapter already returns a `shift` (`workspace/adapters/sql/adapter.ts:84`).

### Interfaces needed from D (visualizer) and E (explanations)

- D: a `highlightRange(range: SqlRange, kind: "stage" | "block")` call on the editor, for timeline-to-code linking.
  - A exposes `editorBridge.reveal(range)` and `editorBridge.decorate(ranges, className)` from `SqlEditor`.
  - This replaces the current `highlightInEditor` in `lib/vizHistory.ts`. A will keep the old export working.
- D and E: placement of the visualize and explanation panes inside `IdeLayout`. A provides the slots; D and E own the content.

### Acceptance checks A will run in stage 2

- `TZ=UTC npx vitest run src/test/sqlEditorCompletion.test.ts src/test/sqlEditorFormat.test.ts src/test/sqlEditorMarkers.test.ts src/test/sqlSchemaSource.test.ts src/test/formatSql.test.ts src/test/siteFormatSql.test.ts src/test/siteMonacoTheme.test.ts`.
- On a private build (`DF_DIST=dist-site-sa`, port 58A-range), Playwright Chrome repeats every row of the live completion record above. Expected results:
  - `r.` gives `order_id`, `total`;
  - `t.` gives `product_id`, `qty`;
  - unbound `s.` gives nothing;
  - `FROM re` offers `rev`;
  - `SELECT pr` with `FROM products p` inserts `p.product_name`;
  - `ON` offers `c.customer_id = o.customer_id`;
  - Shift+Alt+F formats;
  - Meta+Enter outside the panel does not run;
  - `nme, nme` marks the first `nme` (needs C).
- At 390 px: no horizontal overflow, editor at least 50% of the viewport height in the Editor tab, all toolbar actions reachable.
- `npm run check:bundle` stays within 285,000 B JS and 47,000 B CSS. The language service chunk must not appear in the entry graph.

## Open questions

1. **Language id.** Register a new `dfsql` id, or override the tokens of the built-in `sql`? An override affects every SQL model on the page, which is what we want, but it couples us to Monaco internals. `dfsql` is cleaner, but every `defaultLanguage="sql"` call site needs updating.
2. **Mobile editor.** Should learners at 390 px be able to choose the plain textarea editor as a saved preference (Monaco's touch editing is limited)? Or keep Monaco and only improve the layout?
3. **Error positions.** Can C restore PostgreSQL's `position` through `PGliteWorker`? If it cannot, the heuristic stays, labelled "approximate", and parse-time markers from B carry more weight.
4. **Window-level Run shortcut.** It was added on purpose for the fallback textarea. Is limiting it to the practice panel acceptable to the owner, given that it currently runs SQL from the Discuss comment box?
5. **Formatting output change.** A depth-aware river layout changes formatted output for nested queries. Are intentional changes to `formatSql` snapshots acceptable, if they are listed in the stage 2 report?
6. **Question-page layout.** Should the question column become collapsible and resizable at `lg` (an IDE feel), or stay a reading column with only the editor side resizable? This is a design decision shared with D.
7. **Custom datasets.** Completion for user-uploaded datasets can use only the live catalog, with no warm start. Is "schema loads after the database starts" acceptable there?
