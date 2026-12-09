# C audit: execution and intermediate results (stage 1)

Agent C. Read-only audit; no source files changed. Paths are relative to `frontend/src/site/` unless they start with `frontend/` or `docs/`.

Status: complete. Scratch scripts (real PGlite 0.5.10 = PostgreSQL 18.6, wasm32, in node, Northwind loaded from `frontend/public/data/northwind.sql` exactly as the tests do) live in `/private/tmp/claude-501/s/043377805808/scratchpad/sC/`:

| Script | What it proves |
| --- | --- |
| `explain.ts` | EXPLAIN formats, fields, ANALYZE timing behaviour, planner statistics |
| `safety.ts`, `safety2.ts` | statement_timeout, data-changing CTE through the visualizer, row cap cost, EXPLAIN ANALYZE of DML, per-query overhead, stage-query counts |
| `proofs.ts`, `proofs2.ts` | the exact-capture derivations P1 to P13 and the batch/savepoint mode X |
| `groupby.ts` | current `visualize()` output on GROUP BY ordinal / alias, windows, correlated WHERE |

Each was run with `cd frontend && npx vite-node <script>`. Outputs are quoted below.

The Northwind copy the site ships is reduced: customers 91, orders 100, order_details 250, products 77, employees 9, shippers 3 (`pg_stat_user_tables`, and the counts in the proofs). Booting PGlite and loading it takes 2,120 ms in node (`groupby.ts`: "PGlite boot + northwind load 2120 ms").

---

## 1. Execution path today

### 1.1 Layers

1. **Worker.** `lib/pglite.worker.ts:9-23` creates one `PGlite()` per dataset. It fetches `meta.url` (default `/data/northwind.sql`) or uses `meta.sql`, then runs `db.exec(sql)`.
2. **Handle cache.** `lib/browserDb.ts:28-47`, `getDb(dataset)`, starts one `PGliteWorker` per dataset id (`id: sqlp-${dataset}`). It is cached in `handles`. `resetDb` terminates it, and the next call reloads the dataset from source.
3. **Timeout.** `lib/browserDb.ts:57-71`, `withTimeout`, races each call against `QUERY_TIMEOUT_MS = 8000`. On timeout it kills the worker (`resetDb`) and returns a TIMEOUT result. `runQuery` and `submitQuery` use it; `getSchemas` and `getKeys` do not.
4. **Transaction wrapper.** `lib/sqlRunner.ts:44-110`, `runRaw`, runs one wrapped transaction per call, serialised per `db` object by `txLocks` (lines 47-56). Inside `runRawNow`:
   1. optional policy check (lines 64-70);
   2. regex refusal of transaction control (lines 73-75);
   3. snapshot of `pg_sequences` (line 77);
   4. `BEGIN`;
   5. optional trusted setup, then `SET TRANSACTION READ ONLY` for a read-only policy (lines 81-82);
   6. `db.exec(sql, {rowMode:"array"})`, keeping the last result that has fields;
   7. `ROLLBACK`, then `setval` restore of every sequence (lines 89-96).
5. **Display cap.** `execute()` (`lib/sqlRunner.ts:125-155`) slices to `MAX_DISPLAY_ROWS = 1000` after the fact, and reports `row_count` and `truncated`.
6. **Host queue.** `components/VizViewClassic.tsx:93-97` builds its own per-component promise queue, `run(q) = runQuery(q, dataset)`. Every stage, EXPLAIN, CTE count and trace query goes through it with **no policy**.

### 1.2 How stages are executed

`lib/visualize.ts:124-320`, `visualize(sql, run)`:

- **Reading the query.** `parseSelect` (clause splitter in `lib/sqlClauses.ts`, token scanning, not the AST) cuts the query into clause texts. Each logical stage is then a *derived query* assembled with `buildQuery(p, {...})` from the learner's own clause strings.
- **FROM** (lines 146-163): `SELECT * FROM <from>`, with sample `LIMIT 20` and an exact `COUNT(*)` wrapper. For more than one join, `joinSteps` (lines 82-108) runs per join step:
  - left, right and result counts;
  - matched = `JOIN ... ON`;
  - unmatched left/right = `NOT EXISTS (SELECT 1 FROM <other> WHERE <on>)`;
  - samples of 5.
- **WHERE** (lines 167-187): kept = `... WHERE <w>`; removed = `WHERE (<w>) IS NOT TRUE`, with an exact count.
- **GROUP BY** (lines 186-207): `SELECT <group by text>, COUNT(*) AS rows_in_group ... GROUP BY <group by text>`.
- **HAVING** (lines 214-235): the same projection, with `HAVING <h>` and `HAVING (<h>) IS NOT TRUE`.
- **Window** (lines 236-254): the PARTITION BY text is pulled out **with a regex** (line 238). Partition sizes come from `GROUP BY 1`. No values or frames are computed in `visualize()`.
- **SELECT** (lines 256-268): the full SELECT without DISTINCT, ORDER BY or LIMIT; sample plus count.
- **DISTINCT:** count only. **ORDER BY and LIMIT:** text only (`source: "parsed"`).
- **Final result** (line 317): the learner's exact query, run once and unbounded (sliced at 1,000 by `execute`).
- **Set operations:** `visualizeSetOp` (lines ~341-570) runs each branch as its own query, plus counts, distinct counts, intersections and marked samples (`lib/visual/setOps.ts`).

Row-level data comes from `lib/visual/classic/rowTrace.ts` `traceRows` (the classic copy; `lib/visual/rowTrace.ts` + `lib/visual/rowFlow.ts` are the older copies still used by the workspace `VizView` and `workspace/adapters/sql/model.ts`). It runs a second set of derived SELECTs that carry `ctid::text` per table alias, or a content hash when there is no ctid, through each stage:

- joins: pairs `LIMIT 14`, unmatched `LIMIT 3`;
- WHERE: verdict column plus TRUE/FALSE/NULL counts with `COUNT(*) FILTER`;
- groups and aggregates: `aggregate.ts aggQueries`, window functions over `dense_rank`/`row_number`, capped at `AGG_ROW_LIMIT` = 50,000 input rows;
- HAVING: verdict counts;
- windows: `windows.ts windowQuery`, with the learner's window items in the same SELECT as `row_number` and `count` over the same partition and order, capped at `WIN_ROW_LIMIT` = 50,000;
- CTEs: each CTE's relation;
- subqueries: each **non-correlated** subquery run once on its own (`rowTrace.ts:408-418`);
- ORDER BY and LIMIT: `ROW_NUMBER() OVER () AS _pos`, the "position before the sort" (lines 440, 451).

### 1.3 Measured cost of one visualization (node, Northwind, `safety2.ts`)

```
viz 26 queries 51ms; trace 19 queries 68ms; distinct SQL 42/45     (3-table join + WHERE + GROUP BY + HAVING + ORDER BY + LIMIT)
viz 16 queries 39ms; trace 13 queries 33ms; distinct SQL 28/29     (CTE + join + scalar subquery + RANK window)
per-query: execute() 1.37 ms vs bare 0.16 ms
```

`VizViewClassic` adds three more kinds of work: `EXPLAIN (FORMAT JSON)`, one `COUNT(*)` per CTE and one per set-op branch (`VizViewClassic.tsx:112-131`). The browser adds a `postMessage` round trip per call (not measured here).

### 1.4 Hard-coded data and per-question datasets

- **No hard-coded data.**
  - `grep -rn "ALFKI\|'Alfreds\|rows: \[\[" lib/visual/classic components/visual/classic lib/visualize.ts components/VizViewClassic.tsx` finds nothing.
  - Every stage table comes from a query result.
  - `HIDDEN_ROWS` (`lib/sqlRunner.ts:166-178`) is grading data only and is never visualized.
- **Datasets.** All 150 question JSON files have no `dataset` field (python count: `Counter({'(none)': 150})`).
  - `VizViewClassic` defaults `dataset = "northwind"` (`VizViewClassic.tsx:58`). `QuestionPage.tsx:322` passes none.
  - The worker loads the dataset once per tab, and every run is rolled back, so the data is identical for every stage query.
  - Other datasets (`public/data/datasets/{banking,ecommerce,hr,inventory,sales}.sql`) go through `registerDataset`.

---

## 2. Safety today

| Control | Where | State |
| --- | --- | --- |
| Capability policy (parser-based) | `lib/sqlRunner.ts:64-70`, `workspace/adapters/sql/policy.ts`, `docs/WORKSPACE_SQL_SAFETY.md` | Enforced for graded runs and submits that pass `policy`. **The visualizer never passes one** (`VizViewClassic.tsx:94`). |
| DB-level READ ONLY | `lib/sqlRunner.ts:82` | Only with a `read-only` policy. Verified: `current_setting('transaction_read_only')` is `on` inside a policy run (`safety.ts`). |
| Rollback | `lib/sqlRunner.ts:78-97` | Every call. Sequences are snapshotted and restored. Verified: `order_details before/after: 250 / 250` after a data-changing CTE went through `visualize` + `traceRows`, and after `EXPLAIN ANALYZE DELETE` (`safety2.ts`). |
| Transaction control | `lib/sqlRunner.ts:73-75` | Regex refusal (COMMIT/BEGIN/END/ROLLBACK, except ROLLBACK TO). |
| Statement timeout | `lib/browserDb.ts:57-71` | 8 s per call, by killing the worker. **PostgreSQL's `statement_timeout` does nothing in PGlite.** Measured: `SET statement_timeout = 200; SELECT count(*) FROM generate_series(1, 30000000)` gave "timeout probe finished without cancel 9206 ms" (`safety.ts`). |
| Cancellation | none | PGlite 0.5.10 exposes no query cancel; `cancel` in `dist/index.d.ts` is only a mutex's (lines 336, 354). Stale work is not stopped: `visualize()` and `traceRows()` ignore the host's `alive` flags (`VizViewClassic.tsx:107-150`). |
| Row cap | `lib/sqlRunner.ts:133-136` | Post hoc. The worker materialises and transfers every row first. Measured: `SELECT * FROM generate_series(1, 2000000)` gave "success true row_count 2000000 rows returned 1000 3769 ms" (`safety.ts`). Stage samples use `LIMIT 20` in SQL; the final query and EXPLAIN do not. |
| Volatile functions | `lib/sqlAst.ts:31-36` | A regex name list; with a hit, no derived stage runs (`visualize.ts:128-133`). |
| Mutating SQL (Q184 to Q191, Daily DML) | `lib/sqlClauses.ts:132` | A plain INSERT, UPDATE, DELETE or DDL gets "Only SELECT queries can be visualized". **But**: (a) a data-changing CTE passes (finding C-02); (b) `EXPLAIN (FORMAT JSON)` runs on any statement, which is harmless; (c) the Plan tab's EXPLAIN ANALYZE button executes any statement (C-03). |

---

## 3. EXPLAIN in PGlite (measured, `explain.ts`)

Version: `PostgreSQL 18.6 (PGlite 0.5.10) on wasm32-unknown-emscripten ... 32-bit`.

- **`EXPLAIN (FORMAT JSON)` works.** The cell comes back as an already-parsed object (`typeof cell=object`), which `parsePlan` handles.
  - Node keys: `Node Type, Parallel Aware, Async Capable, Startup Cost, Total Cost, Plan Rows, Plan Width, Disabled, Sort Key, Plans, Strategy, Partial Mode, Parent Relationship, Subplan Name, Group Key, Planned Partitions, Join Type, Inner Unique, Hash Cond, Relation Name, Alias, CTE Name, Filter`.
- **`EXPLAIN (ANALYZE, FORMAT JSON)` works.**
  - It adds top-level `Planning, Planning Time, Triggers, Execution Time`.
  - Per node it adds `Actual Startup Time, Actual Total Time, Actual Rows, Actual Loops, Rows Removed by Filter, Sort Method, Sort Space Used, Hash Buckets, Hash Batches, Peak Memory Usage, Disk Usage`, plus buffer counters. BUFFERS is on by default in PG 18.
  - `TIMING OFF` gives actual rows and loops without per-node times.
  - `VERBOSE, SETTINGS, WAL` also work.
  - `EXPLAIN (GENERIC_PLAN, ...)` through `pg.query` fails ("bind message supplies 0 parameters"), because it needs the simple protocol. It is not needed.
- **Real fields, and how to label them.**
  - Always estimates: `Total Cost`, `Startup Cost`, `Plan Rows`, `Plan Width`.
  - Measured: `Actual Rows`, `Actual Loops`, `Rows Removed by Filter`, `Execution Time`.
  - `Actual Rows` is a **per-loop average and can be fractional in PG 18**. Measured: correlated count, "Index Only Scan rows=1.1 loops=91". `PlanTree.tsx:62` prints it raw and labels it "actual N rows × L loops", which reads as N total.
- **Estimates are real but uninformed.**
  - The dataset is never ANALYZEd: `pg_class reltuples: -1, relpages: 0` for customers, orders and order_details, with `last_analyze null`.
  - Example: a Seq Scan on order_details is estimated at 1,360 rows and actually returns 250.
  - These are true planner numbers for this database, but the planner is guessing. Either label them as such or run `ANALYZE` once after the dataset loads. That is a worker-init change, and it changes plans; decision for the coordinator.
- **ANALYZE timings in wasm are measured but noisy.**
  - Same query, first call `Execution 79.9 ms`, then 3.5, 1.5 and 4.2 ms on later option variants.
  - Five repeats: `[24.521, 12.003, 13.509, 36.451, 82.049]` on a shared, loaded laptop.
  - Planning time: 0.4 to 1.7 ms.
  - Timings are dominated by cold caches and host load, and they are not comparable to server PostgreSQL.
  - Show them as "measured once in this browser", never as a ranking signal. Prefer `Actual Rows` and `Loops`, which are deterministic.
- **The plan shows CTE materialisation as a fact.** `Aggregate [CTE rev] (InitPlan)` plus `CTE Scan` nodes appear for a CTE referenced twice. When the plan contains a `CTE Scan` / `Subplan Name: "CTE x"`, "PostgreSQL materialised this CTE" may be stated *from the plan*; otherwise it may not (contract rule 4).
- **EXPLAIN ANALYZE of DML.**
  - Inside a READ ONLY transaction: "cannot execute DELETE in a read-only transaction".
  - Without a policy, which is how VizViewClassic calls it: `EXPLAIN ANALYZE DELETE (no policy) success: true ... ModifyTable actual rows: 51` (rolled back, `safety2.ts`).

---

## 4. Exact stage capture: rules, equivalence, proofs

Ground rules for every derivation:

- **Same transaction state.** All runs are rolled back, so every stage query sees the same data.
- **No volatile functions.** Volatility must come from `pg_proc.provolatile`, not a name list.
- **Built from the AST.** The derived SQL is printed from the AST (B's block model + `pgsql-ast-parser` `toSql`), never spliced from clause strings (see C-01).
- **Equality means bag equality.** "Equal" in the proofs is multiset equality: `count((A) EXCEPT ALL (B)) = 0`, the reverse also 0, and `count(A) = count(B)`.
- **Substitution test.** Where a proof says "substitute", the captured relation was stored in a temp table or literal, the original query was re-run with the construct replaced, and the result was compared with the original. All of this ran inside a rolled-back transaction.

Proof output (`proofs2.ts`, verbatim):

```
P1 CTE output {"cteRows":89,"equal":true,"rowsA":30,"rowsB":30}
P2 FROM subquery {"subRows":89,"equal":true,"rowsA":10,"rowsB":10}
P3 scalar subquery {"value":"28.8663636363636364","type":"numeric","equal":true,"rowsA":25,"rowsB":25}
P4 IN list (incl. NOT IN with NULL) {"in":{"equal":true,"rowsA":47,"rowsB":47},"notIn":{"equal":true,"rowsA":0,"rowsB":0},"nullsInList":1,"notInVerdicts":[[false,2],[true,7]]}
P5 EXISTS per outer row {"verdicts":[[false,24],[true,67]],"equal":true,"rowsA":67,"rowsB":67}
P6 correlated subquery per outer row (params) {"scalarRowsChecked":6,"scalarEqual":6,"sample":[[1,1,"37.9792","37.9792"],[2,1,"37.9792","37.9792"]],"whereRowsChecked":25,"whereVerdictAgrees":25}
P7 join matched / unmatched {"parts":[[true,false,2],[true,true,100]],"inner":100,"left":102,"unmatchedLeftEqualsNotExists":{"equal":true,"rowsA":2,"rowsB":2},"matchedEqualsInner":{"equal":true,"rowsA":100,"rowsB":100},"fullJoinNonEqui":"FULL JOIN is only supported with merge-joinable or hash-joinable join conditions"}
P8 WHERE kept / removed {"verdicts":[[false,43],[true,42],[null,15]],"total":100,"kept":42,"removed":58,"partition":true}
P9 group membership + aggregates {"equal":true,"rowsA":8,"rowsB":8,"groupsOfNullableKey":1,"partitionsOfNullableKey":1}
P10 HAVING verdict {"verdicts":[[false,79],[true,10]],"equal":true,"rowsA":10,"rowsB":10}
P11 window partitions and frames {"rows":100,"rowsFrameSumMismatch":0,"rangeFrameSumMismatch":0,"tiedPeerGroups":0}
P11b frames with tied ORDER BY keys {"sameQueryFrameSumMismatch":0,"tiedPeerGroups":26,"framesDifferingInSeparateQuery":0}
P12 set-op branches {"union":{"equal":true,"rowsA":25,"rowsB":25},"intersect":{"equal":true,"rowsA":12,"rowsB":12},"except":{"equal":true,"rowsA":9,"rowsB":9},"branchRows":[91,29]}
P13 recursive CTE iterations {"equal":true,"rowsA":9,"rowsB":9,"perIteration":[[0,1],[1,5],[2,3]],"depthMismatch":0}
X batch with savepoints {"stage1Error":"division by zero","writeRefused":"cannot execute DELETE in a read-only transaction","nowConstant":true,"clockMoves":true,"afterErrorsStillUsable":3}
```

All 13 constructs were proved on Northwind; P1 to P13 are each a real run.

| # | Construct | Derivation rule | Why it is equivalent | Proof | Exactness |
| --- | --- | --- | --- | --- | --- |
| P1 | CTE output | `WITH <all CTEs up to and including k, in order> SELECT * FROM k` | A non-recursive, non-data-changing CTE denotes one relation. Inlining vs materialising changes only how it is computed, never its rows, when no volatile function is involved (PostgreSQL docs, WITH queries: inlining happens only for side-effect-free, non-volatile CTEs). | Q19-style revenue CTE: 89 rows captured; the main query re-run on the captured table gives the same 30 rows. | exact |
| P2 | FROM subquery (derived table) | `[WITH ...] SELECT * FROM (<sub>) AS a`. Not LATERAL. | A non-LATERAL derived table has no outer references, so it is a closed query; FROM evaluates it as a relation. | 89 rows captured; substituting it gives the same 10 rows. | exact. LATERAL: per outer row, as P6. |
| P3 | Scalar subquery (uncorrelated) | `[WITH ...] SELECT (<sub>)::text, pg_typeof((<sub>))`. Show the value. | An uncorrelated scalar subquery is a constant for the whole statement. A typed literal of its text form has the same value: built-in types' text output round-trips, and floats use shortest-exact output since PG 12. | `28.8663636363636364::numeric` substituted gives the same 25 rows. | exact. More than one row gives the same error as the original. |
| P4 | IN list | `[WITH ...] SELECT <sub cols> FROM (<sub>) s`, plus a per-outer-row verdict `(<lhs>) IN (<sub>)` projected in the outer FROM | `x IN (sub)` is defined as `x = ANY (sub)`. `= ANY(array)` and `<> ALL(array)` have identical three-valued semantics, including NULLs. | IN: 47 = 47. NOT IN with one NULL in the list: 0 = 0. Verdicts: 7 NULL, 2 FALSE, which shows why NOT IN returns nothing. | exact, including the NULL verdict |
| P5 | EXISTS per outer row | Project the predicate: `SELECT <outer key>, EXISTS(<sub>) AS _v FROM <outer FROM> [other WHERE conjuncts]` | The same expression evaluated against the same row bindings. WHERE keeps exactly the rows where it is TRUE; EXISTS is never NULL. | 67 TRUE, 24 FALSE; the TRUE set equals the original 67 rows. | exact |
| P6 | Correlated subquery for selected outer rows | For each chosen outer row, replace every outer reference with a typed parameter `$n::<type>` and run `SELECT (<sub>)`. Needs B's scope resolution to list the outer refs. | SQL semantics: a correlated subquery is evaluated per outer row with the outer references bound as constants. A parameter with the same value and type is that binding. | 6 of 6 scalar values equal; 25 of 25 WHERE verdicts agree (`freight > per-customer AVG`). | exact per chosen row. Needs `query(sql, params)` on `SqlDb` (PGliteWorker has it), or typed literals. |
| P7 | Join matched / unmatched | Preferred, one query: `FROM (SELECT l.*, TRUE AS __l FROM L) l FULL JOIN (SELECT r.*, TRUE AS __r FROM R) r ON <cond>`. Matched = both markers; unmatched-left = `__r IS NULL`. Fallback (non-equi conditions): `L WHERE NOT EXISTS (SELECT 1 FROM R WHERE <cond>)`. | FULL JOIN = inner pairs ∪ null-extended unmatched rows of both sides. A constant non-null marker is NULL only in null-extended rows. NOT EXISTS with WHERE cond is TRUE iff no R row makes cond TRUE, which is exactly the LEFT JOIN null-extension rule. | Matched 100 = inner 100; unmatched-left 2 = NOT EXISTS 2; 100 + 2 = LEFT JOIN 102. FULL JOIN with a non-equi condition is refused by PostgreSQL, hence the fallback. | exact. Multi-join: apply per step with the left prefix as L (as `joinSteps` already does). |
| P8 | WHERE-filtered set | kept = `... WHERE (w)`; removed = `WHERE (w) IS NOT TRUE`; verdict = `(w) AS _v` with `COUNT(*) FILTER` per TRUE/FALSE/NULL | Three-valued logic: WHERE keeps TRUE only. `IS NOT TRUE` is exactly the complement (FALSE or NULL). | 42 TRUE + 43 FALSE + 15 NULL = 100; kept 42 + removed 58 = 100. | exact |
| P9 | Group membership + aggregates | Membership: `<group keys>` and `dense_rank() OVER (ORDER BY <keys>)` per WHERE-surviving row. Aggregates: `<agg> OVER (PARTITION BY <keys>)` per member, or the original GROUP BY query. | PARTITION BY and GROUP BY both group by the type's default equality, with NULLs in one group. An aggregate over a partition equals the aggregate over the group. | Per-category SUM/COUNT by window = GROUP BY (8 = 8). Nullable key `region`: 1 group = 1 partition. | exact for numeric/int/text. Float SUM/AVG can differ in the last digits (summation order). `string_agg`/`array_agg` without ORDER BY: element order arbitrary. |
| P10 | HAVING result | `SELECT <keys>, <aggs>, (<having>) AS _keep ... GROUP BY <keys>` (same FROM/WHERE). Kept = `_keep IS TRUE`. | HAVING keeps groups where the predicate is TRUE. Projecting it in the same grouped query evaluates the same expression per group. | 10 TRUE, 79 FALSE; the TRUE set equals the original 10 groups. | exact |
| P11 | Window partitions and frames | Add `array_agg(<row key>) OVER <the identical window>` (and `row_number()` for position) **in the same SELECT** as the learner's window function. Row key: PK from `getKeys`, else ctid, else trace identity. | Window functions with identical definitions are computed by one WindowAgg over one sorted input, so both see the same partition, peer order and frame. Verified by checking each row's window SUM equals the SUM over its captured frame members. | ROWS 2 PRECEDING: 0 mismatches of 100. RANGE UNBOUNDED: 0 of 100. With 26 tied peer groups (P11b): still 0 in the same query. | exact for this run. Across separate queries, ROWS frames over tied ORDER BY keys are not guaranteed (PostgreSQL leaves peer order unspecified); P11b happened to agree, which proves nothing general. Never capture frames in a different query. |
| P12 | Set-op branches | Each branch on its own: `SELECT * FROM (<branch>) b`. Parenthesise a branch with its own ORDER BY/LIMIT. | Branches are independent closed queries. UNION/INTERSECT/EXCEPT are defined on the branch results (with NULLs equal for duplicate elimination). | UNION 25 = distinct(union all of captured branches) 25; INTERSECT 12 = 12; EXCEPT 9 = 9. | exact |
| P13 | Recursive CTE iterations | **UNION ALL only**: add `0 AS __iter` to the anchor and `<self>.__iter + 1` to the recursive term; group output by `__iter`. Cap with `WHERE __iter < N` and label it "truncated" when the cap is hit. | With UNION ALL, each iteration's working table is exactly the recursive term applied to the previous iteration's rows (PostgreSQL's documented evaluation). An extra column that no predicate and no `*` expansion reads changes nothing else. Refuse the rewrite if the recursive term uses `<self>.*` / `SELECT *`. | Q197 chain: 9 rows equal after dropping `__iter`; iterations 0:1, 1:5, 2:3; `depth` = `__iter` for all rows. | exact (UNION ALL). With **UNION** (distinct) the extra column defeats duplicate elimination, so the rewrite is NOT equivalent; label "iterations not shown". |
| X | Batch mode | Run all stage queries of one visualization inside one `BEGIN; SET TRANSACTION READ ONLY` with `SAVEPOINT`/`ROLLBACK TO` per stage | One snapshot for all stages. A failing stage does not abort the rest. Stable functions (`now()`, `current_date`) are constant within a transaction. | `division by zero` was isolated; a DELETE was refused; `now()` was constant while `clock_timestamp()` moved; the database was still usable afterwards. | makes `now()`/`current_date`/`current_timestamp` queries exact (today they are blocked as "volatile") |

Already exact in today's code (reuse): the WHERE kept/removed and verdict counts, HAVING kept/removed, CTE `COUNT(*)` with the WITH prefix (`VizViewClassic.tsx:122-126`), join `NOT EXISTS` counts, set-op branch queries, and window values in the same SELECT as `row_number` (`windows.ts:113-123`).

### 4.1 What cannot be exact, and the label to use

| Case | Why | Label |
| --- | --- | --- |
| Volatile functions (`random()`, `clock_timestamp()`, `timeofday()`, `nextval`, `gen_random_uuid()`, user functions with `provolatile = 'v'`), `TABLESAMPLE` without `REPEATABLE` | Each re-run gives other values | "Not executed: this query contains <fn>, which returns different values on every run." Show only the final result. |
| LIMIT/OFFSET or `FETCH` without an ORDER BY that orders rows totally | Which rows survive depends on the plan | "Rows kept by LIMIT are arbitrary here (no complete ORDER BY)." Counts stay exact. |
| ORDER BY with ties, then LIMIT; `row_number()` over ties; `DISTINCT ON` with a partial ORDER BY | Peer order is unspecified | Detect ties exactly with `GROUP BY <sort keys> HAVING count(*) > 1`; then "N tied rows: their order (and which one LIMIT keeps) is arbitrary". |
| ROWS frames over tied window ORDER BY keys | Frame membership among peers is unspecified | Capture in the same query (P11). Mark "frame among tied rows is this run's". |
| `string_agg`/`array_agg`/`json_agg` without an internal ORDER BY | Element order is arbitrary | "Element order not defined." |
| float SUM/AVG | Summation order | Values exact for this run; may differ in the last digits. |
| Recursive CTE with UNION (distinct) | `__iter` breaks dedup | "Iterations not shown; final rows exact." |
| "Position before the sort" (`ROW_NUMBER() OVER ()`, `rowTrace.ts:440,451`) | Physical arrival order | "Arrival order from this run's plan", or drop it. |
| LATERAL / correlated, all outer rows at once | Not a closed query | Per selected outer row via P6, at most N rows; "showing K of M outer rows". |
| Any rewrite built from clause strings | Equivalence not proven (C-01) | Do not run; "derived" only after an AST rewrite with a proof rule from this table. |

---

## 5. Performance

- **Per-call cost.** The wrapper costs about 1.2 ms per query over a bare query in node. Most of it is the `pg_sequences` snapshot plus the `setval` restore, run per call; 6 sequences exist. With roughly 45 queries per visualization that is around 55 ms of wrapper. The browser adds a worker round trip per call.
  - Batch mode (X) pays the snapshot, BEGIN and ROLLBACK once. Sequences cannot change under READ ONLY (`nextval` is refused), so no restore is needed for a read-only batch.
- **Caching.** Stage results are a pure function of (dataset id + dataset content version, normalised derived SQL), because every run is rolled back and the data never changes in a session.
  - An LRU keyed on that pair is safe. Invalidate on `resetDb` or `registerDataset` with changed content.
  - Today nothing is cached. `VizViewClassic` is remounted per query (`key={viz.sql}`, `QuestionPage.tsx:322`), so re-visualizing re-runs everything.
  - In the measured runs 42 of 45 and 28 of 29 queries were distinct, so within-run duplicates are rare. The gain is across re-visualizations and step-backs.
- **Stale runs.** PGlite cannot cancel a running statement. The only options are:
  - cooperative: check a generation token or `AbortSignal` between queries and drop the rest of the queue;
  - hard: terminate the worker (dataset reload, about 2.1 s in node).
  - Today an unmounted visualization keeps issuing its whole sequence. It holds `runRaw`'s per-db lock, which is shared with Submit, so a Submit can wait behind stale stage queries.
- **Budget.** Give each visualization a total time budget, not 8 s per query. Run stages in pedagogical order and stream results, so the first stage renders before the trace finishes.
- **Row caps.** Push caps into SQL:
  - `LIMIT n+1` on samples to detect "more";
  - an exact `COUNT(*)` in the same batch.
  - Never fetch the final result unbounded for the visualizer; reuse the run result the page already has, or `LIMIT 1001`.

---

## Findings

| ID | Area | Severity | Finding | Evidence | Reuse / change |
| --- | --- | --- | --- | --- | --- |
| C-01 | Stage SQL | High | GROUP BY by ordinal produces **wrong numbers labelled "executed"**. `GROUP BY 1` is spliced into `SELECT 1, COUNT(*) ... GROUP BY 1`, which groups by the constant: "group by [executed] in=91 out=1", "having [executed] in=1 out=1". The true answer is 21 groups and then 8. A SELECT alias errors and degrades honestly. | `lib/visualize.ts:188,217`; `groupby.ts` output | Build derived SQL from the AST (resolve ordinals and aliases to expressions); never splice clause text. |
| C-02 | Safety | High | The visualizer runs without a policy. A data-changing CTE passes `parseSelect` (the WITH prefix is not inspected), and **15 of 15** derived queries re-run the DELETE (rolled back). Data is intact only thanks to ROLLBACK. | `lib/sqlClauses.ts:113-132`; `VizViewClassic.tsx:94`; `safety2.ts`: "sample derived queries containing DELETE: 15 of 15", "order_details before/after: 250 / 250" | Gate every visualizer run with `checkSqlPolicy(sql, "read-only")` and a READ ONLY batch. |
| C-03 | EXPLAIN | High | "Run EXPLAIN ANALYZE" executes any statement, including DML (rolled back). The contract allows ANALYZE only for verified read-only statements. | `VizViewClassic.tsx:162-168`; `safety2.ts`: "EXPLAIN ANALYZE DELETE (no policy) success: true ... ModifyTable actual rows: 51" | Enable only when the read-only policy passes; run inside READ ONLY. |
| C-04 | Cancellation | Medium | No stale-run cancellation. `visualize`/`traceRows` keep querying after unmount or a new query, and they hold the shared per-db lock (Submit waits behind them). | `VizViewClassic.tsx:107-150`; `lib/sqlRunner.ts:47-56` | Stage runner with a generation token / AbortSignal checked between queries. |
| C-05 | Timeout | Medium | `statement_timeout` is ignored in PGlite. The only limit is the 8 s worker kill per call. That reloads the dataset (about 2.1 s), and by reading, the per-call timers of other in-flight callers can later kill the freshly started worker. | `safety.ts`: "finished without cancel 9206 ms"; `lib/browserDb.ts:57-71` | One budget per visualization; kill only if the current generation's query is the one running. |
| C-06 | Row cap | Medium | `MAX_DISPLAY_ROWS` is applied after the worker materialised and transferred all rows. The final visualizer run is unbounded. | `lib/sqlRunner.ts:133-136`; `visualize.ts:317`; 2M rows took 3,769 ms | LIMIT in SQL plus a separate exact count. |
| C-07 | Perf | Medium | Each stage query is its own transaction, with a sequence snapshot and restore: 1.37 ms vs 0.16 ms bare, about 45 per visualization. Stable functions differ between stages, so `now()` is blocked rather than made exact. | `lib/sqlRunner.ts:77-97`; `safety2.ts`; `sqlAst.ts:31` | Batch mode (X): one READ ONLY transaction with SAVEPOINTs. |
| C-08 | Subqueries | Medium | Correlated subqueries are never executed. They are detected by matching the error text of a failed standalone run. | `rowTrace.ts:408-418` | P6 with parameters, using B's outer-reference resolution. |
| C-09 | Volatility | Medium | Volatility is a regex name list. It misses user-defined volatile functions and TABLESAMPLE, and it blocks stable `now()`. | `lib/sqlAst.ts:31-36` | Use AST function calls plus `pg_proc.provolatile`, and the section 4.1 labels. |
| C-10 | Order trace | Low | `ROW_NUMBER() OVER ()` "position before the sort" is the plan's arrival order, shown without that label. | `rowTrace.ts:440,451` | Relabel or drop. |
| C-11 | Samples | Low | Stage samples are `LIMIT 20` without ORDER BY: an arbitrary subset. The counts are exact. | `visualize.ts:80` | Order samples by row key for stability; label "first 20 by key". |
| C-12 | Plan | Medium | Estimates come from never-analyzed tables (`reltuples -1`): an estimate of 1,360 rows vs 250 actual. | `explain.ts` | Label "planner estimate (no statistics)", or ANALYZE at worker init (coordinator decision). |
| C-13 | Plan | Medium | PG 18 `Actual Rows` is a per-loop average, can be fractional (1.1 × 91 loops), and is rendered as a total. `PlanNode` lacks `Subplan Name`, `CTE Name`, `Parent Relationship`, `Rows Removed by Filter`, `Actual Startup Time`, `Execution/Planning Time`. Wasm timings are noisy (first run 79.9 ms, repeats 12 to 82 ms). | `components/PlanTree.tsx:4-23,60-63`; `explain.ts`, `safety.ts` | Extend the type; show rows × loops as an average; label timings "this browser, one run". |
| C-14 | Concurrency | Medium (unverified in a browser) | `PGliteWorker` elects one leader across tabs (`navigator.locks.request`, `BroadcastChannel` in `node_modules/@electric-sql/pglite/dist/worker/index.js`) for the same `id`. `txLocks` is per tab, so two tabs can interleave BEGIN/ROLLBACK on one instance. | `lib/browserDb.ts:38`; `lib/sqlRunner.ts:58` | Coordinator: per-tab ids, or `PGliteWorker.transaction`. F could verify in two pages. |
| C-15 | Window stage | Low | The window PARTITION BY is read with a regex (rule 5 says parser). | `visualize.ts:238` | Use B's block model. |
| C-16 | Joins | Low | The FULL JOIN marker capture fails for non-equi conditions ("FULL JOIN is only supported with merge-joinable or hash-joinable join conditions"). | `proofs2.ts` P7 | Fall back to NOT EXISTS (as today). |
| C-17 | Data | Info | No hard-coded example tables in the stage path. All 150 questions use Northwind, which is loaded once per tab. | grep (section 1.4); python count | None. |
| C-18 | DML questions | Info | Q184 to Q191 cannot be visualized ("Only SELECT queries can be visualized"); they are still graded under `own-tables` with rollback. | `lib/sqlClauses.ts:132`; `docs/WORKSPACE_SQL_SAFETY.md` §3 | Option: visualize only the SELECT/RETURNING part, labelled "illustrative"; out of scope unless the coordinator asks. |

---

## Reusable as-is

- **Worker and connection layer:** `lib/pglite.worker.ts`, `lib/browserDb.ts` (`getDb`, `registerDataset`, `resetDb`, `getKeys` for PK row keys, `getSchemas`).
- **The wrapper:** `lib/sqlRunner.ts` `runRaw`'s per-db lock, rollback and sequence restore, policy hook, `PolicyRefusal`.
- **The policy itself:** `checkSqlPolicy`/`levelOf` in `workspace/adapters/sql/policy.ts`, as the visualizer gate.
- **Exact derived-SQL patterns already in the code:**
  - WHERE `IS NOT TRUE` and `COUNT(*) FILTER` verdicts (`visualize.ts:170-171`, `rowTrace.ts` WHERE/HAVING counts);
  - join `NOT EXISTS` counts (`visualize.ts:96-101`);
  - CTE counts with the WITH prefix (`VizViewClassic.tsx:122-126`);
  - set-op branch queries (`setOps.ts`);
  - window values in the same SELECT (`windows.ts:106-124`).
- **Plan rendering:** `components/PlanTree.tsx` `parsePlan` (handles the object cell) and `lib/visual/planExplain.ts` node help.
- **Row identity:** ctid/trace identity helpers in `lib/visual/classic/rowFlow.ts` (`ctidId`, `traceIds`, `hashContent`).

## Needs architectural change

1. **Derived SQL from the AST, not clause strings.** This is the root cause of C-01 and of all "equivalence not proven" risk. Each stage needs a derivation rule from section 4 with its exactness label.
2. **A single visualizer execution gate.** Read-only policy check, then one READ ONLY transaction per visualization with SAVEPOINT per stage (X). Today: no policy, one transaction per query.
3. **Cancellation and budget.** Generation token / AbortSignal checked between stage queries, one time budget per visualization, worker kill only for the current generation. Today: none.
4. **Correlated and LATERAL evaluation.** Per selected outer row with parameters (P6). Needs `query(sql, params)` on `SqlDb` and outer-reference resolution from B.
5. **EXPLAIN as its own typed source.** Full field set, estimated vs actual, average rows per loop, CTE/SubPlan names, ANALYZE gated to verified read-only.
6. **Caps in SQL, and a result cache** keyed by dataset version plus normalised SQL.

## Stage 2 proposal

An execution-stage runner that takes B's `ExecutionStage[]` (from `docs/sqlviz-audit/B_INTERFACES.md`, not yet written when this audit finished) and returns `StageCapture[]`.

### Files I would own (all new unless marked)

- `frontend/src/site/lib/visual/exec/derive.ts`: pure. `(stage, block model) → { sql, params?, exactness, reason }`, the rules P1 to P13 and section 4.1.
- `frontend/src/site/lib/visual/exec/exactness.ts`: volatility (AST calls plus a `pg_proc.provolatile` lookup, cached per dataset), total-order and tie detection, recursive UNION vs UNION ALL check.
- `frontend/src/site/lib/visual/exec/batch.ts`: `runStageBatch(db, items, {signal})`. One `BEGIN; SET TRANSACTION READ ONLY`, a SAVEPOINT per item, a ROLLBACK. It runs under `runRaw`'s lock.
- `frontend/src/site/lib/visual/exec/stageRunner.ts`: orchestration. Policy gate, cache, generation/abort, budget, streaming results in pedagogical order, caps (`LIMIT n+1` plus count).
- `frontend/src/site/lib/visual/exec/cache.ts`: LRU on `(datasetId, datasetVersion, normalisedSql, params)`.
- `frontend/src/site/lib/visual/exec/plan.ts`: `explain(sql, {analyze})`, which runs ANALYZE only after the read-only gate. It normalises to a typed `PlanNode` with `estimated` / `actual` groups, `rowsPerLoop`, `subplanName`, `cteName`, `executionMs`, `planningMs`.
- Tests: `frontend/src/test/sqlvizExecDerive.test.ts` (P1 to P13 as assertions on real PGlite), `frontend/src/test/sqlvizExecRunner.test.ts` (gate, savepoint isolation, abort, cache, budget), `frontend/src/test/sqlvizExecPlan.test.ts`.
- **Additive edits** (shared files, no behaviour change for existing callers):
  - `lib/sqlRunner.ts`: export `withTxLock(db, fn)` so the batch shares the same per-db lock; add an optional `query?(sql, params, opts)` to `SqlDb`.
  - `lib/browserDb.ts`: `runStages(dataset, fn, {signal, budgetMs})` with generation-aware timeout.
- **Not mine** (ask the owner): `components/PlanTree.tsx` type extension (D, or whoever owns renderers), and switching `VizViewClassic.tsx` to the runner (D/F integration).

### Output type I would provide

```ts
export type Exactness = "exact" | "exact-this-run" | "derived" | "illustrative" | "not-run";
export interface StageCapture {
  stageId: string;                 // ExecutionStage.id from B
  exactness: Exactness;
  reason?: string;                 // why not exact (section 4.1 label text)
  sql?: string; params?: unknown[];// what ran, shown to the learner
  columns: string[]; rows: unknown[][]; rowKeys?: string[];
  rowCount?: number;               // exact count when known
  truncated?: boolean;
  verdicts?: { true: number; false: number; null: number };      // WHERE / HAVING / EXISTS / IN
  join?: { matched: number; unmatchedLeft: number; unmatchedRight: number };
  frames?: { rowKey: string; frame: string[] }[];                // window, same-query capture
  iterations?: { iter: number; rows: number }[];                 // recursive UNION ALL
  perOuterRow?: { outer: unknown[]; value: unknown[][] }[];      // correlated / LATERAL, selected rows
  error?: string; ms?: number; cached?: boolean;
}
```

### What I need from B (`ExecutionStage` model)

- `id`, `kind` (cte, from-subquery, scalar-subquery, in-subquery, exists, correlated, lateral, join-step, where, group, having, window, select, distinct, order, limit, setop-branch, recursive), `blockId`, `textRange`, and a parent/child link to its block.
- The **AST node** for the stage's construct plus an AST printer (`toSql`). I build derived SQL by AST transformation only.
- **Scope resolution:** for every column reference in a subquery, whether it binds locally or to an outer block (alias, column, AST location). That is required for P6 and LATERAL.
- CTE list in definition order with the recursive flag, the `UNION` vs `UNION ALL` of recursive CTEs, the self-reference location, and whether the recursive term uses `*`.
- GROUP BY keys and window PARTITION/ORDER/frame as resolved expressions: ordinals and aliases replaced (C-01). Also the named WINDOW definitions.
- All function calls (for volatility), plus LIMIT/OFFSET/FETCH and ORDER BY keys per block (for the tie and total-order checks).

### From others

- A: nothing.
- D: renders `exactness` badges and `reason`, rows × loops as an average, and estimated vs actual.
- E: reads `StageCapture` for numbers in explanations.
- F: runs the existing visualizer specs (`sql-practice-release-matrix`, `sql-practice-visualizer-qa`, `siteClassicTeach`, `siteClassicVisualizerData`, `siteVisualRowFlow`, `siteWorkspaceSqlSafetyDb`) after integration.

Bundle: no new dependency. The `exec/*` modules sit behind the existing lazy visualizer chunk.

## Open questions

1. Run `ANALYZE` once at worker init so plan estimates are informed? It changes plans the learner sees (C-12).
2. Should a policy-gated visualizer refuse data-changing CTEs outright ("Only read-only queries can be visualized"), or visualize them as "illustrative"? I recommend refusing.
3. Multi-tab PGliteWorker leader sharing (C-14): accept, or switch to a per-tab id (more memory per tab)? This needs a browser check by F.
4. DML questions (Q184 to Q191): stay "not visualizable", or show a RETURNING/preview stage labelled illustrative?
5. Wasm ANALYZE timings: show at all, or show only actual rows and loops (`TIMING OFF`) by default, with timings behind a toggle?
6. The per-outer-row cap for correlated subqueries (proposal: 5 selected rows, learner can pick others).
