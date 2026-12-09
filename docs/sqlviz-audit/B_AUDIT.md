# B audit: SQL parsing and query structure (stage 1, read-only)

- Agent: B. Date: 2026-12-07. Worktree `sql-practice-platform-sqlnext`, branch `sqlviz/next-gen`.
- Scope: `pgsql-ast-parser` 12.0.2 coverage and source locations; alternative parsers; `lib/sqlAst.ts`, `lib/sqlClauses.ts`, `lib/queryGraph.ts`, `lib/visualize.ts`, `lib/visual/classic/*`; interface design (see `B_INTERFACES.md`).
- **Status (resume notes):** the audit is complete. No source file was edited. Nothing was committed. All scripts are throwaway files in `/private/tmp/claude-501/s/043377805808/scratchpad/sB/`.

## Method

All commands ran from `frontend/`. Each script is named below with its result.

| Script | What it does | Command |
|---|---|---|
| `sB/cov.ts` | Parses 108 probe queries (the construct list in the brief, plus edge cases) with `parse(sql, { locationTracking: true })`. Also round-trips each one through `toSql` and parses it again. | `npx vite-node /private/tmp/claude-501/s/043377805808/scratchpad/sB/cov.ts` |
| `sB/loc.ts`, `sB/loc2.ts` | Dumps every `_location` in the AST and prints the source text it covers. Checks UTF-16 against UTF-8 offsets. | `npx vite-node …/sB/loc.ts` |
| `sB/corpus.ts` | Parses every distinct `referenceQuery` / `solution` / `mySolution` in `public/data/q/*.json` (174 queries) with both `pgsql-ast-parser` and `libpg-query`. | `npx vite-node …/sB/corpus.ts` |
| `sB/cmt.ts`, `sB/cmt2.ts` | Isolates the comment-lexing failure. | `npx vite-node …/sB/cmt.ts` |
| `sB/existing.ts` | Runs `parseSelect`, `analyze`, `buildGraphs`, `findSubqueries`, `findWindowItems`, `detectApproaches` and `visualize` (with a stub runner that records the SQL issued) on 11 complex queries. | `npx vite-node …/sB/existing.ts` |
| `sB/real.ts` | Runs today's `visualize()` against real Northwind (`public/data/northwind.sql`) in PGlite 0.5.10 (Node). | `npx vite-node …/sB/real.ts` |
| `sB/pgl.ts`, `sB/pgl2.ts` | Checks PGlite's version. Gets the analysed parse tree through `debug_print_parse` on `EXPLAIN` (the query is not executed). | `npx vite-node …/sB/pgl2.ts` |
| `sB/alt/test.mjs`, `sB/alt/loc.mjs`, `sB/alt/bench.mjs` | Coverage, locations and speed of `libpg-query@18.3.0` and `node-sql-parser@5.4.0`. Both are installed only in the scratch folder (`npm install --ignore-scripts`). | `node test.mjs ../queries.inc` |

## Parser coverage: `pgsql-ast-parser` 12.0.2

`cov.ts` result: **`TOTAL 108 OK 82`**. All 82 successes round-trip through `toSql`. Detail:

| Construct | Result | Evidence (`cov.ts` key: outcome) |
|---|---|---|
| CTE: single, multiple, chained | parses | `cte_single`, `cte_multi`, `cte_chained`: ok (`type: "with"`) |
| CTE inside a subquery (nested `WITH`) | parses | `cte_nested_with`: ok |
| **`WITH RECURSIVE` without a column list** (the common form) | **fails** | `cte_recursive`: `Syntax error at line 1 col 22` (at `AS`). The real question q197 fails the same way. |
| `WITH RECURSIVE t(n) AS …` (with a column list) | parses | `cte_recursive_collist`: ok (`type: "with recursive"`, `bind` is the `union all` node) |
| `AS [NOT] MATERIALIZED` | fails | `cte_materialized`, `cte_not_materialized`: col 11 |
| **UNION / INTERSECT / EXCEPT inside a CTE body** (non-recursive) | **fails** for INTERSECT/EXCEPT | `set_in_cte`: col 39 |
| Subqueries: scalar (SELECT and WHERE), IN, NOT IN, EXISTS, NOT EXISTS, ANY, ALL, SOME, correlated, 3-level nested, FROM (derived), HAVING, ORDER BY, row-value IN | parse | `sub_*`: all ok except below |
| `FROM (SELECT …)` without an alias (allowed since PostgreSQL 16) | fails | `sub_from_noalias`: `Unexpected end of input`. PGlite (PostgreSQL 18.6) accepts it (`pgl.ts`: `ok: SELECT * FROM (SELECT 1 AS a)`). |
| Joins: INNER, plain, LEFT [OUTER], RIGHT, FULL OUTER, CROSS, comma, USING, self, multi-condition, chain of 3 | parse | `join_*`: ok |
| `NATURAL JOIN` | fails | `join_natural`: col 22 |
| Parenthesised join `a JOIN (b JOIN c ON …) ON …` | fails | `join_paren`: col 40 |
| GROUP BY, ordinal GROUP BY, HAVING, `FILTER (WHERE …)`, `COUNT(DISTINCT)`, `string_agg(… ORDER BY …)`, `percentile_cont … WITHIN GROUP` | parse | `group_*`, `agg_*`, `percentile`: ok |
| CASE: simple, searched, nested, inside an aggregate | parse | `case_*`: ok |
| Windows: `RANK/ROW_NUMBER/LAG/LEAD/NTILE/PERCENT_RANK/FIRST_VALUE` with PARTITION BY and ORDER BY, `FILTER … OVER`, window over an aggregate | parse | `win_rank`, `win_rownum`, `win_lag`, `win_ntile`, `win_filter`, `win_over_agg`: ok |
| **Window frames**: `ROWS BETWEEN`, `RANGE BETWEEN`, `RANGE … INTERVAL`, `GROUPS`, `EXCLUDE`, short form `ROWS UNBOUNDED PRECEDING` | **all fail** | `win_frame_*`: 6 of 6 fail. Real questions q150, q151, q156 and q199 fail. |
| **Named window** `WINDOW w AS (…)` / `OVER w` | **fails** | `win_named`: col 26. Real questions q151, q153 and q156 fail. |
| UNION, UNION ALL, UNION with trailing ORDER BY/LIMIT | parse (semantics wrong, see B-04) | `set_union`, `set_union_all`, `set_order_limit`: ok |
| **INTERSECT [ALL], EXCEPT [ALL], mixed operators, parenthesised branches** | **fail** | `set_intersect*`, `set_except*`, `set_mixed`, `set_precedence`, `set_paren`: all fail. Real question q204 fails. |
| UNION inside a subquery | parses | `set_in_subquery`: ok |
| DISTINCT, DISTINCT ON | parse | `distinct`, `distinct_on`: ok (`distinct` is an array of exprs) |
| LATERAL (CROSS JOIN, LEFT JOIN … ON true, comma) | parse | `lateral*`: ok (from item `type: "statement"`, `lateral: true`, re-emitted by `toSql`) |
| **GROUPING SETS** | **fails** | `grouping_sets`: col 70 |
| ROLLUP, CUBE, GROUPING() | parse as plain function calls | `rollup`, `cube`, `grouping_fn`: ok, but `groupBy[0]` is `type: "call"`, function `ROLLUP` (`loc.ts`). The parser has no grouping-set semantics. |
| `::` casts, `CAST`, `EXTRACT`, `date_trunc`, `date_part`, `INTERVAL`, `age`, `CURRENT_DATE`, `NOW()`, `to_char`, `COALESCE`, `NULLIF`, `BETWEEN`, `ILIKE`, `E''`, `U&''`, `\|\|`, arrays, `generate_series`, VALUES in FROM, quoted and schema-qualified names | parse | ok |
| `IS [NOT] DISTINCT FROM` | fails | `is_distinct`: col 41 |
| `FETCH FIRST n ROWS ONLY` | parses, but is turned into `LIMIT` | `fetch`: `toSql` gives `LIMIT (5)` |
| `FETCH … WITH TIES` | fails | `fetch_ties`: col 68 |
| `TABLE t`, `EXPLAIN …` | fail | `table_stmt`, `explain` |
| `$$…$$` literal, adjacent string literals `'a' 'b'` | fail | `cmt2.ts` |
| **`'` inside a block comment** | **fails** | `cmt2.ts`: `"SELECT 1 /* it's */" => FAIL invalid syntax at line 1 col 15`. A `--` comment is fine. Real questions q57 and q58 fail on their trailing `/* … CONCAT('a', NULL, 'b') … */` notes. |

**Real question corpus** (`corpus.ts`):

```
{ queries: 174, pgsqlAstParserOk: 164, libpgQueryOk: 173,
  features: { cte: 54, 'window fn': 19, frame: 4, 'named window': 3, filter: 3, exists: 2, recursive: 1, lateral: 1, 'intersect/except': 1 } }
q150 frame | q151 frame+named window | q153 named window | q156 frame+named window | q197 recursive
q199 frame | q204 INTERSECT/EXCEPT | q57, q58 apostrophe in block comment | q190 CREATE TABLE AS (not a SELECT: correctly out of scope)
LPQ FAIL q71…:mySolution: syntax error at or near "on"
```

`libpg-query` rejects only one query: the learner's own wrong attempt in q71 (`cross join products p on …`). PostgreSQL rejects that query too.

## Source locations

`parse(sql, { locationTracking: true })` adds `_location: { start, end }` to almost every node. Offsets are **UTF-16 code-unit offsets** into the input string, half-open. They match JS `String.slice` and Monaco offsets. `loc2.ts`: in `SELECT 'café' AS x, city …`, `city` is at `{ start: 20, end: 24 }`, and JS `indexOf` also gives 20. `queryGraph.ts:51` already turns `locationTracking` on and slices the learner's own text (`queryGraph.ts:56-59`).

Known defects, from `loc.ts` / `loc2.ts`. A range normaliser that uses tokens is required.

| Defect | Example (`[start,end]` → covered text) |
|---|---|
| A bare table alias is outside the table's range. A bare alias is a plain string with no location. | `FROM products p` → `from[0] [81,89] "products"`; the root SELECT ends before ` p` (`sub_scalar_select` root `0-84/86`). With `AS`, the alias is inside: `"t1 AS a" [18,25]`. |
| A trailing `)` is dropped. | `x IN (1, 2)` → `"x IN (1, 2"`; `NOT (a > 1)` → `"NOT (a > 1"`; IN-subquery binary → `"customer_id IN (SELECT customer_id FROM orders"` |
| A scalar subquery select-item starts after `(` but ends after `)`. | `columns[1] [29,75] "SELECT AVG(unit_price) FROM products) AS avg_p"`. The inner `select` node itself is clean: `[29,65]`. |
| A join from-item starts at the join keyword. | `from[1] [83,132] "JOIN customers c ON …"` (useful for the JOIN clause range) |
| A LATERAL item's `statement` range includes the parentheses, and the outer item includes the keywords. | `from[1] <statement> [50,146] "CROSS JOIN LATERAL (…"`, `statement [69,146] "(SELECT …)"` |
| `FETCH FIRST … ONLY` is recorded as a limit, and its location covers the whole phrase. | `limit [48,71] "FETCH FIRST 5 ROWS ONLY"` |
| Comments are skipped correctly; offsets stay in the original text. | `-- top\nSELECT …`: root `7-28/35`. `multiline`: the JOIN after `-- note` is at `[38,62]`. |

`libpg-query` gives **start-only** offsets (`location`) in **UTF-8 bytes**, not UTF-16 (`alt/loc.mjs`: `city@21` in the scan, while JS `indexOf` is 20). End offsets must come from `scanSync` tokens (`start`/`end`, also bytes), with a byte-to-UTF-16 map.

## Findings

| ID | Area | Severity | Finding | Evidence | Reuse / change |
|---|---|---|---|---|---|
| B-01 | Parser coverage | High | `pgsql-ast-parser` rejects required constructs: `WITH RECURSIVE` without a column list, every window frame, named windows, INTERSECT/EXCEPT anywhere, GROUPING SETS. It also rejects NATURAL JOIN, parenthesised joins, MATERIALIZED, IS DISTINCT FROM, FETCH WITH TIES, unaliased derived tables and `$$` literals. | `cov.ts`: `TOTAL 108 OK 82` (table above) | Change: rule 5 is met ("audit proves it inadequate for a required construct"). See decision D-1. |
| B-02 | Parser coverage, real content | High | 10 of 174 real question queries do not parse, so no diagram is drawn for them today. Of those 10, 7 are SELECTs with frames, named windows, recursion or INTERSECT, and 2 have an apostrophe in a block comment. `libpg-query` parses 173 of 174. The one it rejects is invalid in PostgreSQL too. | `corpus.ts` output above. `queryGraph.ts:52-53` returns `{ ok: false }` on any parse error. | Change (D-1). |
| B-03 | Lexer bug | High | An apostrophe inside `/* … */` breaks the lexer. Learners write comments such as "don't". `sqlClauses.maskComments` (same length, newlines kept) works around it. Exception: nested block comments, which PostgreSQL allows and `maskComments` does not handle (`cmt2.ts`: masked `/* x /* nested */ y */` fails). | `cmt2.ts`: `"SELECT 1 /* it's */" => FAIL … masked: ok`. `sqlClauses.ts:79-93`. | Reuse `maskComments` before any `pgsql-ast-parser` call. Add nesting support if `pgsql-ast-parser` stays the primary parser. |
| B-04 | AST semantics | High | The AST is silently wrong for set-operation tails. A trailing ORDER BY/LIMIT of a UNION is attached to the right branch, but PostgreSQL applies it to the whole union. FETCH FIRST is normalised to LIMIT. ROLLUP/CUBE are ordinary calls. | `loc.ts` `union_order`: `right <select> [33,81] "SELECT city FROM suppliers ORDER BY city LIMIT 5"`. `toSql`: `(SELECT …) UNION (SELECT … ORDER BY city LIMIT (5))`. Already noted in `sqlAst.ts:80-82` and `sqlClauses.ts:250-257`. | Change: the block builder must not trust these nodes. `libpg-query` puts `sortClause`/`limitCount` on the set-operation `SelectStmt` (PostgreSQL grammar). |
| B-05 | Locations | Medium | `pgsql-ast-parser` locations are present and use UTF-16, but their ends are inconsistent (alias, `)`, `(`). Highlighting needs a token-based normaliser that extends ranges over balanced parentheses and bare aliases. | "Source locations" table above | Change: `parse/ranges.ts` (stage 2). |
| B-06 | Alternative: `libpg-query` | Info | It is PostgreSQL 18's own grammar, the same major as the engine (`select version()` → `PostgreSQL 18.6 (PGlite 0.5.10)`). MIT licence. Maintained: 18.3.0 was published 2026-11-26. Size: `libpg-query.wasm` 1,700,781 B raw / **326,184 B gzip** / 240,077 B brotli, plus JS 17,255 + 4,583 B gzip. It has a sync API after `loadModule()` (`parseSync`, `scanSync`). Speed: parse + scan of q199 (650 chars) takes 0.456 ms per call; `pgsql-ast-parser` takes 1.611 ms on a 350-char query. Locations are start-only UTF-8 bytes. The CSP already allows wasm (`scripts/build-site.mjs:141,157` `'wasm-unsafe-eval'`). | `npm view libpg-query …`, `alt/test.mjs` (`libpg-query ok 108 / 108`), `alt/bench.mjs` (`lpq loadModule ms 2.4`, `parse+scan per call ms 0.456`), gzip/brotli sizes measured with `gzip -9c`/`brotli -c` | Recommended as the structure parser. Lazy-loaded, never in the entry chunk (D-1). |
| B-07 | Alternative: `node-sql-parser` 5.4.0 | Info | Apache-2.0, published 2026-01-12, PostgreSQL build 57,587 B gzip. 91 of 108 parse. It fails RANGE/GROUPS/EXCLUDE frames, FILTER, INTERSECT ALL / EXCEPT ALL, GROUPING SETS, FETCH, FOR UPDATE and VALUES. It is a multi-dialect approximation, not the PostgreSQL grammar. | `alt/test.mjs` failure list | Rejected. |
| B-08 | Other alternatives | Info | `sql-parser-cst` 0.46.1 is GPL-2.0-or-later: rejected for a client bundle. `@supabase/pg-parser` 0.1.7 is also libpg_query WASM but pre-1.0 (5.25 MB unpacked). `pg-query-emscripten` 5.1.0 was last published 2024-09-04 (stale). `@pgsql/parser` 1.6.6 is a multi-version bundle (7.48 MB unpacked). | `npm view <pkg> version license dist.unpackedSize time.modified` | Rejected. `libpg-query` is the maintained single-version build. |
| B-09 | Zero-dependency option: PGlite's own analysed tree | Info | `SET debug_print_parse = on; SET client_min_messages = log;` then `EXPLAIN <sql>` returns PostgreSQL's analysed Query tree as a LOG notice, without executing the query. It took 7.0 ms and was 12,920 chars for the sample. It holds resolved range-table entries, `:varlevelsup 1` (true correlation), `:frameOptions 3093` and 11 `:location` fields. The format is internal (`nodeToString`), stable only while PGlite is pinned. It is async, needs the dataset loaded, and has start-only locations. | `pgl2.ts`: `ms 7.0 notices 1 len [ 12920 ]`, `varlevelsup 1: true frameOptions: [ ':frameOptions 3093' ] locations: 11` | Optional for C. It can **verify** B's correlation and output-column resolution against the engine. It does not replace the editor-time parser. |
| B-10 | Visualizer: template or syntax? | High | The stage list is a **fixed 9-step template**: FROM, WHERE, GROUP BY, HAVING, window, SELECT, DISTINCT, ORDER BY, LIMIT. It is gated by which **top-level** clauses a **lexical clause splitter** finds. No AST is involved. Stage SQL is built by joining strings from the learner's clause text (`buildQuery`), so the rows are real but the structure is one level deep. Teaching copy is keyed by clause kind (`teach.ts` `RAIL`). | `visualize.ts:122-321` (fixed sequence; `parseSelect` at :123). `sqlClauses.ts:122-177` (`scanTopLevel` + `CLAUSE_RE`), `:180-189` (`buildQuery`). `teach.ts:24-28`. | Change: stages must come from the block model (D-2). Keep the "derived SQL from the learner's own text" principle and the final run of the exact query (`visualize.ts:317`). |
| B-11 | Three readers that disagree | High | Three readers parse the same query. (1) The AST, used only for the side panels: `analyze()` for structure counts and `buildGraphs()` for diagrams. (2) The clause splitter, which drives stages. (3) The text scanners in `relations.ts`, `windows.ts`, `aggregate.ts`, `order.ts` and `rowTrace.ts` (`aliasOf` regex), which drive teaching data. They disagree (B-14, B-18). The query is parsed 3 to 4 times per visualize, and nothing is cached. | `VizViewClassic.tsx:103` (`buildGraphs`), `:112` (`visualize`, `analyze`, `EXPLAIN` in parallel). `rowTrace.ts:44-58` (`TABLE_RE`). `relations.ts:160-196`. `windows.ts:66-90`. | Change: one cached `QueryAnalysis` per text, consumed by every layer. |
| B-12 | CTEs | High | Only a top-level WITH is handled. It is kept as a verbatim prefix (`p.with`). CTE bodies never get stages. `rowTrace` fetches each used CTE's relation only (at most 6). A nested WITH inside parentheses is opaque. A recursive CTE hides its anchor and recursive step: the real run shows `from [executed] out=9 > select [executed] out=9 > order by [parsed]`. | `sqlClauses.ts:113-120` (`splitWith`), `visualize.ts:76` (prefix re-used in COUNT), `rowTrace.ts:390-404`, `sqlClauses.ts:434-437`, `sqlAst.ts:70-79` (top-level `bind` only). `real.ts` `recursive`. | Change: CTE blocks with their own clause lists; recursive anchor and step blocks (D-2). |
| B-13 | Subqueries | High | Subqueries are opaque text inside the outer clause. The WHERE stage runs the whole predicate, correlated subquery included, as one filter. `findSubqueries` is a text scanner (outermost only). Correlation is detected in one of two ways. One is a regex heuristic (`isCorrelated`). The other is the error message of a failed stand-alone run (`/missing FROM-clause\|FROM-clause entry\|invalid reference/`). Neither comes from scope resolution. | `existing.ts` `correlated` issued SQL (the WHERE stage contains the whole `(SELECT AVG(p2.unit_price) … WHERE p2.category_id = p.category_id)`). `relations.ts:160-196`. `sqlClauses.ts:209-225`. `rowTrace.ts:409-415`. | Change: subquery blocks with `outerRefs` from scope resolution (D-3). |
| B-14 | Window detection bug | **Critical** | `parseSelect.windows` uses `/\b(\w+)\s*\([^()]*\)\s+over\s*\(([^()]*)\)/gi`, which misses any OVER spec with nested parentheses. Then `grouped` becomes true and an **executed-labelled** stage "Aggregation without GROUP BY" claims 100 → 1 rows, while the query returns 100 rows. `classic/windows.ts` reads the same query correctly, so two readers disagree. | `sqlClauses.ts:175`, `visualize.ts:139`. `real.ts` `nested_window`: `group by [executed] in=100 out=1 :: Aggregation without GROUP BY`, `final rows=100`. `existing.ts`: `findWindowItems: [{"fn":"sum","partition":["date_trunc('month', order_date)"],…}]` | Fix in stage 2, even before the block model lands: base `grouped` on `findWindowItems`, or on the AST. Add a regression test. |
| B-15 | DISTINCT ON | High | `parseSelect` keeps `DISTINCT ON (…)` inside `clauses.select`. As a result the SELECT stage already de-duplicates (89 rows), and the DISTINCT stage builds `SELECT DISTINCT DISTINCT ON …`, which fails. The failure is silent and the stage is shown as "parsed". | `sqlClauses.ts:154-158`, `visualize.ts:272`. `existing.ts` issued: `SELECT COUNT(*) FROM ( SELECT DISTINCT DISTINCT ON (customer_id) …`. `real.ts`: `select [executed] out=89`, `distinct [parsed] in=89 out=-`. | Change: DISTINCT ON is its own clause (`distinct-on`) in the clause list. |
| B-16 | GROUPING SETS | Medium | The GROUP BY stage builds `SELECT GROUPING SETS (…), COUNT(*) …`, which is a syntax error. The error text then blames a SELECT alias. | `visualize.ts:188,201`. `real.ts` `grouping_sets`: `ERROR: syntax error at or near "(" (if GROUP BY uses a SELECT alias, …)`. | Registry: GROUPING SETS / ROLLUP / CUBE are `structure-only` until C proves a stage query. |
| B-17 | LATERAL | Medium | `joinSteps` counts the right side alone with `SELECT COUNT(*) FROM LATERAL (…) x`, which cannot run. `rightRows` is missing, and the unmatched counts are meaningless for LATERAL. | `visualize.ts:93-101`. `existing.ts` issued SQL. `real.ts` `lateral`: `joins=[{"l":91,"res":99}]` (no `r`). | Change: a `lateral` block kind with an outer-ref edge. Its per-row stages are C's. |
| B-18 | Derived table seen as a comma join | Medium | `/,/.test(source.replace(/\([^()]*\)/g, ""))` strips only the innermost parentheses. `FROM (SELECT customer_id AS cid, COUNT(*) …) AS t` is therefore labelled `FROM (comma join)`, `specOf` returns null, and no ctid trace is made. | `sqlClauses.ts:172`. `existing.ts` `from_sub`: `joins:["FROM (comma join):(SELECT customer_id AS cid, COUNT(*) AS "]`. `rowTrace.ts:63-64`. | Change: FROM items come from the AST. |
| B-19 | Highlight ranges | Medium | A step's highlight range is one range per clause kind of the **main** block. Window and DISTINCT fall back to the whole SELECT list. Nothing inside a CTE or subquery can be highlighted. | `components/visual/classic/useClassicStep.ts:16-18`. `sqlClauses.ts:14` (`ranges` keyed by clause name). | Change: every `LogicalClause` and `ExecutionStage` carries a `SourceRange` (B_INTERFACES §3, §7). |
| B-20 | `queryGraph.ts` | Medium | A good base: it uses the real AST and parser locations, slices the learner's own text, is lazy-loaded and fails honestly. Limits: only a top-level WITH (`:87`). FROM subqueries are opaque nodes (`:156`). WHERE/SELECT subqueries are counted, not expanded (`:169-176`, `:209`). The window node has no range (`:205`). There are no correlation edges. It also fails on every B-01 construct. | `queryGraph.ts` line refs. `existing.ts`: `buildGraphs: FAIL …` for recursive, frame, INTERSECT-in-CTE, GROUPING SETS. | Reuse its principles. In stage 2, re-derive `FlowGraph`/`RelGraph` from the block model, keeping the exported types so `QueryDiagram` and the notes tests keep working. |
| B-21 | Stage type | Medium | `Stage.clause` has no `cte` or `subquery` value, yet `TeachKind` has both. The stage model cannot express nested blocks. | `visualize.ts:38-56`, `classic/contract.ts:22` | Change: `ExecutionStage` (B_INTERFACES §7). Keep `Stage` for the existing classic path until D migrates. |
| B-22 | Volatile detection | Low | `volatileFunctions` is a regex over comment- and string-stripped text. It is correct for its list but does not see `random` written as a quoted identifier, or functions in a nested WITH it fails to strip. | `sqlAst.ts:31-36` | Reuse for now. Stage 2 detects volatility from AST call nodes (`FuncCall.funcname`), with the same list. |
| B-23 | Workspace safety boundary | Info | The graded-workspace SQL policy classifies statements with `pgsql-ast-parser`. It is a safety boundary unrelated to visualization. | `workspace/adapters/sql/policy.ts:10,499` | Do not touch. `pgsql-ast-parser` stays a dependency. |
| B-24 | Performance | Medium | Every parser is lazy-loaded (`sqlAst.ts:64`, `queryGraph.ts:50`). That is good. But each visualize parses the same text 3 to 4 times, and nothing is cached or cancelled. | `VizViewClassic.tsx:100-113` | Change: one `analyzeSql(text)`: LRU-cached by exact text, cancellable, debounced by the caller (A). |
| B-25 | Approach tagging | Low | `detectApproaches` and `complexity` are regex-based. `(?<!\bas\s*)\(\s*select` is wrong for `IN (SELECT`. They feed the comparison engine and the tutor. | `sqlClauses.ts:192-245` | Later: derive from `QueryAnalysis.features`. Out of B's stage-2 critical path. |

## Decisions recorded

- **D-1 (parser).** Recommend adding `libpg-query@18.3.0` (MIT) as the **structure parser** for the visualizer and the editor analysis. It is the only option that covers every required construct, and it uses the same grammar as the engine (PostgreSQL 18). The decision is the coordinator's and the owner's to approve, as rule 8 requires.
  - **Cost:** 326,184 B gzip of wasm plus about 22 KB gzip of JS. It is loaded only when the visualizer or editor analysis first needs it: never in the entry chunk, so `check:bundle` is unaffected. For scale, the question page already downloads PGlite (`pglite.wasm` 10,498,455 B raw).
  - **Kept:** `pgsql-ast-parser` stays for the workspace policy (B-23) and as the **fallback backend** when the wasm cannot load. In fallback, the registry reports every B-01 construct as `parser-unavailable`, never as wrong output.
  - **Not chosen:**
    - Keeping `pgsql-ast-parser` alone with text workarounds. That needs splitting INTERSECT with `parseSetOperation`, masking frames, and injecting column lists into `WITH RECURSIVE`. It is regex surgery, which rule 5 forbids, and the equivalence is not proven.
    - `node-sql-parser` (B-07).
    - GPL `sql-parser-cst` (B-08).
  - **If the owner refuses the dependency:** visualize only what `pgsql-ast-parser` parses (with `maskComments`, B-03). Report recursive CTEs without a column list, frames, named windows, INTERSECT/EXCEPT and GROUPING SETS as unsupported. That is honest but leaves 7 real questions without structure.
- **D-2 (stages).** Stages come from blocks and their logical clause lists, not from a fixed template over the main SELECT.
- **D-3 (correlation).** Correlation comes from scope resolution in the AST: a column reference that resolves to a relation of an enclosing block. Engine error messages may confirm it; they are not the source. B-09 can verify it.

## Reusable as-is

- `sqlClauses.maskComments` (same-length comment blanking; fixes B-03 for `pgsql-ast-parser`).
- `sqlClauses.parseSetOperation` / `SetTree`: a correct PostgreSQL set-operation precedence reader with ranges, kept for the classic path. The block builder gets the same tree from the AST.
- `sqlAst.volatileFunctions` (list and semantics). `relations.parseCtes` / `cteUseOrder` semantics: "a CTE nothing reads is never evaluated", plus dependency order. The block model reproduces both from the AST.
- `queryGraph.ts` principles (slice the user's text by location, logical order labelled as not physical, honest failure) and its exported `FlowGraph`/`RelGraph` types.
- `vizSource.ts` (which query is shown) and `classic/contract.ts` (`TableSnapshot`, `TeachCard`) are unaffected by parsing.
- `order.ts`, `aggregate.ts`, `windows.ts`: the teaching logic (ties, NULL placement, worked aggregates) stays. In stage 2 their inputs (sort keys, agg calls, window items) can be fed from the AST clause details instead of re-reading text.
- `pgsql-ast-parser` for `workspace/adapters/sql/policy.ts`.

## Needs architectural change

1. One parser adapter that returns a normalised, backend-neutral AST view with **UTF-16 source ranges**. Backends: `libpg-query` (primary) and `pgsql-ast-parser` (fallback).
2. A block model with recursive CTE, subquery, LATERAL and set-operation blocks, with parent and child links, dependency edges and correlation edges.
3. A logical clause list per block, with ranges and typed details. It replaces `parseSelect` as the source of stages, while `parseSelect` stays for the existing classic code until D migrates.
4. Scope resolution for aliases, CTE names, output aliases and outer references. A needs it for completion, E for explanations, C for correlation.
5. A supported-syntax registry plus typed fallback reasons, so "unsupported" is decided once.
6. A shared `ExecutionStage` model (with C). Every stage has a block id, a clause, inputs, an output, SQL or derivation, and a label: executed / derived / illustrative.
7. A single cached and cancellable `analyzeSql()` entry point.

## Stage 2 proposal

### Files B would own (all new unless noted)

```
frontend/src/site/lib/sqlviz/types.ts              the interfaces in B_INTERFACES.md (shared, B owns; changes via coordinator)
frontend/src/site/lib/sqlviz/parse/backend.ts      ParserBackend interface, lazy loader, fallback selection
frontend/src/site/lib/sqlviz/parse/libpgQuery.ts   libpg-query adapter (raw PG parse tree to NodeView)
frontend/src/site/lib/sqlviz/parse/pgsqlAst.ts     pgsql-ast-parser adapter (maskComments first), fallback
frontend/src/site/lib/sqlviz/parse/ranges.ts       byte-to-UTF-16 map, token-based end computation, paren/alias range normaliser
frontend/src/site/lib/sqlviz/parse/statements.ts   statement splitting and statementAt(offset)
frontend/src/site/lib/sqlviz/structure/blocks.ts   QueryBlock builder
frontend/src/site/lib/sqlviz/structure/clauses.ts  LogicalClause lists (logical and textual order)
frontend/src/site/lib/sqlviz/structure/scope.ts    scopes, column resolution, outer refs, scopeAt() for A
frontend/src/site/lib/sqlviz/structure/graph.ts    dependency graph, CTE topological order, unused CTEs
frontend/src/site/lib/sqlviz/registry.ts           supported-syntax registry and fallback reasons
frontend/src/site/lib/sqlviz/analyze.ts            analyzeSql(): cache (LRU by exact text + backend + schema version), AbortSignal
frontend/src/site/lib/sqlviz/compat.ts             toStructure() / toFlowGraph() adapters so sqlAst.analyze and queryGraph consumers keep their shapes
frontend/src/test/sqlvizParse.test.ts, sqlvizBlocks.test.ts, sqlvizScope.test.ts, sqlvizRegistry.test.ts, sqlvizRanges.test.ts
frontend/package.json                              + "libpg-query": "18.3.0" (only after D-1 approval)
```

Existing files B would edit only minimally, and only after D-1 is approved:
- `lib/visualize.ts:139` and `lib/sqlClauses.ts:175`: the B-14 fix (window detection). This is a one-line logic change plus a test, owned jointly with C.

### Interfaces B needs from others

- **A:** debounce of 300 to 400 ms before `analyzeSql`. The editor text with UTF-16 offsets. The schema catalog in the shape `SchemaCatalog` (B_INTERFACES §5), from `schema.json` / `browserDb.getKeys`. B never invents columns.
- **C:** `SchemaCatalog` for the active dataset, from PGlite `information_schema`, with types. Execution of `ExecutionStage`s with `StageResult`. Optional engine verification (B-09) of `outerRefs` and block output columns. The error `position` carried across the worker (shared with A-18).
- **D:** consumes `QueryAnalysis`, `ExecutionStage` and `SourceRange`. No requirement on B beyond the stable block ids (B_INTERFACES §2).
- **E:** consumes `ExplanationInput` (B_INTERFACES §8), which covers E's section-6 list.
- **F:** the 20 ground-truth queries in `F_CASES.md` become `sqlvizBlocks.test.ts` fixtures (block count, kinds, outer refs, registry verdict).

### Acceptance checks B will run in stage 2

- `TZ=UTC npx vitest run src/test/sqlvizParse.test.ts src/test/sqlvizBlocks.test.ts src/test/sqlvizScope.test.ts src/test/sqlvizRegistry.test.ts src/test/sqlvizRanges.test.ts`
- Corpus test: every SELECT in `public/data/q/*.json` analyses with `status !== "error"` on the `libpg-query` backend. Every block range slices to balanced parentheses.
- Fallback test: with the wasm loader forced to fail, each B-01 construct returns `Fallback { code: "parser-unavailable" }`, not a wrong block tree.
- Existing tests unchanged and passing: `siteQueryGraph`, `siteVisualize`, `siteSqlPracticeVizData`, `siteClassic*`, `siteVisualSetOps`.

## Open questions

1. **D-1 approval.** May `libpg-query@18.3.0` be added (326 KB gzip wasm, lazy)? If not, which constructs may be shown as unsupported?
2. **Where the parser runs.** In the main thread (lazy chunk; sync `parseSync` at about 0.5 ms per typical query, fits debounced editor analysis), or inside the PGlite worker (no main-thread wasm, but async for completion)? B recommends the main thread.
3. **Vite asset handling** for `libpg-query.wasm`. This is unverified in a browser build. It must be checked with a private build (`DF_DIST=dist-site-sB`) in stage 2 before relying on it, including the service worker (`public/sw.js`) caching rules.
4. Should C use B-09 (`debug_print_parse`) as an engine cross-check of correlation and output columns, or is AST scope resolution enough?
5. Statements with several queries (`;`): should the visualizer analyse the statement at the cursor, or keep "one statement at a time"? A proposes `statementAt(offset)`.
