# E audit: explanation engine (stage 1, read-only)

Agent E. Worktree `sql-practice-platform-sqlnext`, base `262eab0`.

**Status (resume notes):** the audit is complete. I read every explanation source and ran the six case queries through today's pipeline in PGlite (Node). I also ran EXPLAIN on three of them. `docs/sqlviz-audit/B_INTERFACES.md` did not exist when I wrote this (checked 2026-12-07; only `D_AUDIT.md` was present). Section 6 therefore states the inputs E needs as a requirement list. Reconcile it with B's interfaces when they land.

**How the evidence was produced.** I wrote a scratch vitest file outside the repo:

- `/private/tmp/claude-501/s/043377805808/scratchpad/e/dump.test.ts`, with its own `vitest.config.mjs`.
- It loads `public/data/northwind.sql` into PGlite.
- For each reference query, it calls `visualize()`, `traceRows()`, `teachSteps()`, `explainLevel("concept")`, `sqlSteps()`, `commonMistake()` and `reviewSql()`.

Command (run from `frontend/`):

`TZ=UTC npx vitest run --config /private/tmp/claude-501/s/043377805808/scratchpad/e/vitest.config.mjs`

Results: `✓ dump.test.ts (1 test) 17329ms` and `✓ plan.test.ts (1 test) 1373ms`. The quoted outputs below come from those runs. No repo file was changed.

---

## 1. Findings

Severity levels:

- **H**: wrong or contract-violating text shown to learners.
- **M**: a missing capability the brief requires.
- **L**: polish.

| ID | Area | Severity | Finding | Evidence | Reuse / change |
|---|---|---|---|---|---|
| E-01 | teach.ts correlated note | H | The note claims a physical strategy: "PostgreSQL evaluates it again for each outer row". For q207 (NOT EXISTS) this is false. The real plan is a `Hash Right Anti Join` with no per-row subquery. This breaks contract rule 4. The q207 question's own `why` field says it plans as an anti-join, so the site contradicts itself. | `lib/visual/classic/teach.ts:88-89`. Dump q207 WHERE note. `EXPLAIN` q207: `->  Hash Right Anti Join (cost=37.19..71.97 rows=1 …)` | Change the copy to "logically, it is evaluated for each outer row". Add the plan fact only when EXPLAIN shows `SubPlan`, `Anti Join` or `Semi Join` (rule X-05 below). |
| E-02 | teach.ts scalar subquery | M | "It is computed once and used as a constant here" is a physical claim made without plan evidence. It happens to match the plan for q16 (`InitPlan 1`), but it is asserted for every uncorrelated scalar subquery. | `teach.ts:97`. `EXPLAIN` q16: `InitPlan 1 … Filter: (sum(…) > (InitPlan 1).col1)` | Change it to "it does not depend on the outer row, so it has one value: X". Mention "evaluated once (InitPlan)" only when the plan says so. |
| E-03 | stepCopy fallback | H | `subquery` WHY says "It runs first so its answer can be used by the outer query." The contract forbids saying a subquery runs first. `DISTINCT` WHY says it "keeps the first row" of each duplicate set, but no order is defined. | `components/visual/classic/stepCopy.ts:21`, `:16` | Rewrite both lines. Add a banned-phrase test (T-04). |
| E-04 | explain.ts sqlSteps | H | `sqlSteps` says "WITH builds named intermediate results first." That claims CTE execution order and materialisation. It also lists JOIN lines before the FROM line. The q16 dump shows `"JOIN orders o …: keeps only matching pairs."` before `"FROM customers cu …: reads the source rows."` | `lib/visual/explain.ts:64-66`. Dump q16 `steps` | This is superseded by section C of the generator. For stage 2, fix the order and the wording. |
| E-05 | ExplainPanel on QuestionPage | H | The panel gets only `{lang, code, topic, prompt: q.title}`, with no `run`, `hints` or `solution`. As a result:<br>• "Why did this output happen?" always returns "Run your code first; the explanation uses what it actually produced."<br>• "First hint" falls back to `commonMistake`.<br>• "Full solution explanation" says "No model solution is attached to this exercise." even though every question has one. | `pages/QuestionPage.tsx:333`. `explain.ts:88-90`, `:140`, `:143` | Replace the SQL use with the new generator. Keep the panel for Python and lessons (`LessonVisual.tsx:29`). |
| E-06 | explain.ts conceptFor | H | Concepts are keyword copy where the first regex wins. Five of the six cases get the JOIN paragraph, including q207 (a NOT EXISTS anti-join) and q198 (gaps and islands with LAG and a running SUM). | `explain.ts:31-51`. Dump: q198, q16, q18, q207 and q183 `concept` are all "A JOIN pairs rows…" | Retire it for SQL. Drive section B from the block model. |
| E-07 | explain.ts commonMistake | H | A regex picks one canned mistake, and the picks are misleading:<br>• q18 gets "filtering an aggregate in WHERE instead of HAVING", because `where[\s\S]*avg\(` matches the AVG inside the correlated subquery.<br>• q198 gets "Forgetting PARTITION BY". Its windows correctly span all dates.<br>• q183 gets the same PARTITION BY advice for `OVER ()`, which is intended. | `explain.ts:128-130`. Dump `mistake` lines | Replace with the rule table in section 5 (G). |
| E-08 | compareSolutions.lint / sqlReview | M | Heuristics run on the whole text and ignore block scope, which causes false positives:<br>• q183: "COUNT(*) after a LEFT JOIN counts the NULL-padded row…". The COUNT(*) is in the outer query over `seg`; the LEFT JOIN is inside CTE `cust_rev`.<br>• q198 and q200: "SELECT * returns every column…" for `SELECT *, expr` inside a CTE over a CTE.<br>• q183: "nests 4 levels deep with 0 subqueries". `complexity()` counts the depth of any parentheses. | `lib/compareSolutions.ts:43-44`, `:55-56`. `lib/sqlClauses.ts:228-244`. `lib/sqlReview.ts:93`. Dump `review` lines | Re-implement the shared checks as block-scoped rules G-05, G-20 and G-24. Keep `lint()` as a fallback for unparsable SQL. Keep the verified and heuristic labels in `sqlReview`. |
| E-09 | teach.ts scope | M | Cards explain only the outer SELECT. CTE bodies appear as "CTE days is read here: its own result has 84 rows". For q198, the LAG gap flag and the running-SUM period id (the whole idea of the question) are never explained. q200 is the same: PARTITION BY customer, LAG and a running SUM inside CTEs, with no window card. | `teach.ts:73-83` (`relationParts`). Dump q198 has 4 stages: from, group by, select, order by. q200 has from, group by, having, select, order by | Needs block-level stages from B and C. The generator walks every block (section C). |
| E-10 | window detection | H | `SUM(SUM(revenue)) OVER ()` in q183 is not seen as a window, so no WINDOW stage or card is produced. The cause: the regex `\b(\w+)\s*\([^()]*\)\s+over` rejects nested parentheses. `revenue_share_pct` is therefore never explained. | `lib/sqlClauses.ts:175`. `lib/visualize.ts:139`, `:237`. Dump q183 stages: from, group by, select, order by | Parser-based window list (B). The generator consumes `WindowCall`. |
| E-11 | NULL root cause | M | q18 reports "1 give NULL (unknown)" with the generic advice "test with IS NULL". The real cause is structural. The outer row `(employee_id NULL, BONAP, 3506.25)` makes the correlation `ecr2.employee_id = NULL` match nothing. AVG over zero rows is NULL, so the comparison is NULL and the row is dropped. The "1 give" grammar is also wrong. | `teach.ts:251`, `:277-280`. Query: `[{"employee_id":null,"customer_id":"BONAP","revenue":3506.248994858414}]` | Rule G-15 (correlated key is NULL). Fix the pluralisation in `outcomeText`. |
| E-12 | LEFT JOIN story | M | q183 depends on the LEFT JOIN keeping 2 customers with no orders. COALESCE turns their NULL sum into 0, and CASE puts them in "Inactive" (a group of 2 rows). Nothing connects these facts, because the LEFT JOIN is inside a CTE. | Query: `SELECT COUNT(*) FROM customers c WHERE NOT EXISTS (…orders…)` → `2`. Dump q183 GROUP BY: "Smallest: Inactive with 2 rows." | Rules J-02 and N-03, plus a row-lineage sentence in section F. |
| E-13 | HAVING per-group values | M | For q16, HAVING with a scalar subquery reports "The aggregate values per group could not be fetched". The kept and removed groups are shown, but not the per-group SUM compared with 1554.155…. | `teach.ts:325-329`. Dump q16 HAVING note | C to capture. The F and C templates need `filter.perRow` values. |
| E-14 | correlation detection | M | "Correlated" is inferred from an execution error ("missing FROM-clause entry") when the subquery is run alone. `detectApproaches` uses a regex alias heuristic. Neither gives the outer column reference or its location, which section D needs. | `lib/visual/classic/rowTrace.ts:414`. `lib/sqlClauses.ts:209-225` | B: `SubqueryBlock.outerRefs[]` taken from the AST. |
| E-15 | teach.ts text predicates | L | NULL-comparison detection and similar checks are regexes on clause text: `/=\s*null\b/` and the `matchKeys` regex. They can fire inside string literals or subqueries. | `teach.ts:287`, `:114-118` | AST predicates (B). |
| E-16 | question JSON | M (opportunity) | All 150 questions have `problem`, `objective`, `approach`, `why`, `pitfalls`, `watchOutFor`, `takeaway` and `concepts`. All 150 have an expected-output column table (`Column` \| `Description`), and its column names equal the sample header in 0/150 mismatches. 90 have `orderBy`. This is authored, structure-aware copy, but it describes the reference solution, not the learner's query. | Script over `public/data/q/*.json`: `150 {'problem':150,…,'coldesc':150,'orderBy':90,'sortRequired':92}`, `desc/sample header mismatches 0` | Section A and the column meanings in F quote it verbatim, labelled "authored". Reuse the `expectedColumns` parser at `lib/vnotes/problems/sqlNote.ts:148`. |
| E-17 | question JSON accuracy | L | Titles can contradict the structure. Q16's title says "Correlated Subquery", but its `why` says "Not correlated, despite the title". Generated text must follow the AST, not the title or `concepts`. | `q16-….json` `why` | The generator never derives structure claims from authored fields (rule A-04). |
| E-18 | errorHelp | L | Good structure-aware regex rules over PostgreSQL error messages (12 rules). They ignore the error `position`, so the help is not linked to the query location. | `lib/errorHelp.ts:8-94` | Reuse as is. Section D maps the error position to a block and line when C passes `position`. |
| E-19 | resultCompare.diagnose | L | Real, number-based mismatch diagnosis: duplicates and fan-out, missing or extra rows, rounding, NULL versus 0, renamed columns. It does not use query structure. | `lib/resultCompare.ts:195-247`. Called at `lib/sqlRunner.ts:233` | Reuse. G-30 joins its counts to structural facts (for example, missing rows = unmatched rows of an INNER JOIN). |
| E-20 | planExplain | L | A whitelist of node-type meanings. Unknown nodes get no text. This is honest and reusable. | `lib/visual/planExplain.ts:5-36` | Reuse for the "physical plan" sentences in section C. Add InitPlan, SubPlan, Anti Join and Semi Join help. |
| E-21 | Hint ladder / coach | L | Hints are authored content staged by `hintStages.ts` (five levels mapped to four stages). `solutionSkeleton` blanks literals with regex. The Coach (`PracticePanel.tsx:461-552`) shows `explainError`, grader reasons and row diffs. None of it is generated from structure, and none of it should change. | `lib/learning/hintStages.ts:1-40`. `workspace/sources/hintMap.ts:1-40`. `components/PracticePanel.tsx:461` | Keep. The generator must never reveal the reference solution: G rules run on the learner's query only. |
| E-22 | Visual Notes | L | `buildSqlNote` builds Problem, Objective, Execution and Expected output sections from the question JSON and the reference query. `annotateSql` is a regex over line starts. It has the right section skeleton but covers only the reference query. | `lib/vnotes/problems/sqlNote.ts:82-110`, `:166-271` | Reuse `expectedColumns` and the authored-field rendering. Do not reuse `annotateSql` (regex, not structure). |

---

## 2. Inventory of explanation sources

| Source | What it produces | Generic or structure-aware | Numbers |
|---|---|---|---|
| `lib/visual/classic/teach.ts` (760 lines) `buildTeach`/`teachSteps` | One `TeachCard` per outer-query stage: operation, what, changed, why, remember, inputs, outputs, notes, provenance | **Partly structure-aware.** `what`, `changed` and `notes` are templates filled with real stage counts, join stats, filter verdict counts, group sizes, aggregate worked examples, window ties and ORDER BY ties. `why` and `remember` are fixed text per clause. Clause text comes from the regex clause splitter (`sqlClauses.parseSelect`), outer query only. CTEs and subqueries appear only as "inputs". | Real (`viz.stages`, `trace.teach`). Every card says "Logical step n of m". |
| `lib/visual/classic/teachData.ts` | Types for the row-level data (`JoinData`, `FilterData`, `CteData`, `SubqueryData`, …) | Data contract only | n/a |
| `components/visual/classic/stepCopy.ts` | WHY and REMEMBER fallbacks per `TeachKind` | **Generic keyword copy.** Contains the E-03 defects. | None, by design |
| `components/visual/classic/ClassicExplain.tsx` | Renders the four answers and the notes | Presentation | n/a |
| `components/visual/ExplainPanel.tsx` + `lib/visual/explain.ts` | Five levels (concept, hint, visual, detailed, solution), "Show the common mistake", "Why did this output happen?" | **Generic keyword copy** (`CONCEPTS` regex list, `MISTAKES_SQL`). `sqlSteps` lists outer clauses only. On QuestionPage it is fed no run data (E-05). | Only `whyOutput` (row count, NULL count), and that never runs on QuestionPage |
| `lib/visual/planExplain.ts` | Meaning of plan node types | Generic per node type. Honest: unknown types are skipped. | None (the plan comes from EXPLAIN) |
| `lib/sqlReview.ts` | Post-submit findings labelled verified, heuristic or info | Mixed: timings and plan cost are verified; structure notes come from `lint` regexes and the paren-depth `complexity`. `tradeoff()` is generic copy keyed on `detectApproaches`. | Verified timings and costs |
| `lib/compareSolutions.ts` `lint` | 10 regex notes (NOT IN NULL, LEFT JOIN with COUNT(*), = NULL, LIMIT without ORDER BY, …) | **Keyword regex over the whole text**, not block-scoped (E-08) | None |
| `lib/errorHelp.ts` | Title, fix and guide for 12 PostgreSQL error patterns | Structure-aware about the error, keyed on the message text | None |
| `lib/resultCompare.ts` `compareResults`/`diagnose` | Grader feedback and mismatch diagnosis | Result-aware, not query-aware | Real counts |
| Coach (`components/PracticePanel.tsx:461`) | Error help, grader reasons, row-diff samples | Uses the two sources above | Real |
| Hint ladder (`components/HintLadder.tsx`, `lib/learning/hintStages.ts`, `hintQuality.ts`, `workspace/sources/hintMap.ts`, `workspace/panels/ExplanationPanel.tsx`) | Authored hints staged into four stages; solution on request | **Authored per question**; `solutionSkeleton` is a regex | None |
| `lib/visualize.ts` `Stage.explanation` | One fixed sentence per stage (for example the window stage at `:247`) | Generic with clause text interpolated | Some |
| Question JSON (`public/data/q/*.json`, read-only) | `problem`, `objective`, `expectedOutput` (column \| description table plus sample), `approach`, `why`, `pitfalls`, `watchOutFor`, `takeaway`, `concepts`, `orderBy`, `sortRequired` | **Authored and specific, but about the reference query.** May differ from the learner's query. One title is misleading (E-17). | Sample rows are real (reference run on the practice DB) |
| Visual Notes (`lib/vnotes/problems/sqlNote.ts`) | Sketchnote sections built from the question JSON, the reference query graph and the precomputed reference result | Authored plus regex line annotations | Real reference result |

**Summary.** The only explanation built from real numbers is `teach.ts`. It is limited to the outer SELECT of a regex parse, and its WHY and REMEMBER text is generic. Everything else is either keyword copy or authored text about the reference solution.

---

## 3. Six real questions: what the site explains today versus what the brief asks for

The "today" column is today's output, quoted from the dump runs. In the brief column, numbers are real (from the dump or from queries in this audit). Text in angle brackets marks a value the generator would fill from C's capture; I did not run it here.

Practice data sizes, from `rowsOut` in the dump: customers 91, orders 100, suppliers 29.

### 3.1 q198 Selling periods (gaps and islands): 3 chained CTEs, LAG, a running SUM window, then GROUP BY

| Section | Today | Brief asks for (generator output) |
|---|---|---|
| A | Only the question page Description tab (authored). Nothing in the visualizer. | Quote the `objective` verbatim. Quote the five expected columns with their authored descriptions (`period_no` "Selling period number", …). Order is checked: `period_no` ascending (from `orderBy`). |
| B | "WITH builds named intermediate results first." "FROM numbered: reads the source rows." (`sqlSteps`). Concept: the JOIN paragraph (E-06). | "4 blocks: CTE `days` (JOIN, GROUP BY order_date), CTE `flagged` (reads days; window LAG over all rows ordered by order_date; CASE flag), CTE `numbered` (reads flagged; running SUM window), main query (reads numbered; GROUP BY period_no). Dependency: days, then flagged, then numbered, then main. This is dependency order, not execution order." |
| C | 4 logical steps of the main query only: FROM 84, GROUP BY 12, aggregates, ORDER BY. | One logical pipeline per block:<br>• days: join, then group (84 rows).<br>• flagged: window LAG; no row is added or removed (84 rows in, 84 out).<br>• numbered: window running SUM (84 in, 84 out).<br>• main: 84 rows become 12 groups.<br>Plan sentence only when EXPLAIN shows one, for example "CTE Scan" (estimated). |
| D | None. ClassicSql highlights outer clause ranges only (`sqlClauses.ts:13-14`, `:140`). | Per line, linked to block, clause and logical step. For example, line 11 `CASE WHEN order_date - LAG(order_date) OVER (ORDER BY order_date) <= 7 …` is "CTE flagged · SELECT list · window step 2 of 3 in flagged; written after FROM (line 13), evaluated after it". |
| E | The FROM card shows the CTE outputs `CTE days · 84 rows`, `flagged · 84`, `numbered · 84` as inputs, with no explanation of the columns they add. | Each CTE output with its provenance badge. Show the new column (`new_period`, `period_no`) highlighted. Counts: `<k>` rows where `new_period = 1`, which must equal the 12 periods. The first row's LAG is NULL, so its flag is 1 (rule N-05). |
| F | ORDER BY card: "first row is now period_no = 1 …". | Per column: `period_no` is "Selling period number" (authored) and is computed as the running SUM of `new_period` (CTE numbered). `orders` is SUM of `orders` per period; `orders` is itself COUNT(DISTINCT order_id) per date in days. Each row appears because it is one group of `period_no`: 12 groups, all kept (there is no HAVING). |
| G | "Forgetting PARTITION BY…" (wrong for this query). | Fired rules:<br>• G-10 does not fire (the block has no entity column).<br>• N-05 explains the LAG NULL on the first row, and that the CASE ELSE turns it into 1.<br>• G-07 notes positively that COUNT(DISTINCT order_id) prevents counting order lines after the join fan-out (`<matchedPairs>` pairs from `<leftRows>` orders).<br>Authored pitfalls are listed separately as "from the question author". |

### 3.2 q200 Buying episodes (sessionization): CTEs with PARTITION BY windows, then GROUP BY and HAVING

| Section | Today | Brief asks for |
|---|---|---|
| B/C | Main query only: FROM 100, GROUP BY 89, HAVING 89→10, aggregates, ORDER BY. The two partitioned windows are invisible. | CTE `gaps`: WHERE `customer_id IS NOT NULL` (`<in>` to `<out>`), then window LAG PARTITION BY customer_id ORDER BY order_date, order_id (`<partitionCount>` partitions, sizes `<min>`–`<max>`). CTE `flagged`: running SUM per customer. Main query: 100 rows, 89 groups, HAVING COUNT(*) >= 2 keeps 10 (79 removed). |
| G | "Selecting a column that is neither grouped nor aggregated, or filtering an aggregate in WHERE…" (generic). | W-02 is a positive fact: PARTITION BY restarts LAG for each customer, so `<n>` rows (one per customer) have gap NULL and start episode 1. H-01: HAVING is needed because COUNT(*) only exists after grouping. 79 of 89 groups fail it. |

### 3.3 q16 Above-average revenue: HAVING with a nested scalar subquery over a derived table (uncorrelated)

| Section | Today | Brief asks for |
|---|---|---|
| B | `sqlSteps` lists JOIN lines before FROM (E-04). | "Main query (3-table join, GROUP BY customer, HAVING). HAVING compares with a scalar subquery that references no outer column (not correlated, whatever the title says). That subquery reads derived table `sub` (GROUP BY o2.customer_id)." |
| C | HAVING card: "returned one value: 1554.1550253724988. It is computed once and used as a constant here." (E-02). Per-group values "could not be fetched" (E-13). | "Logically: join (91 customers meet 100 orders; 2 customers have no order and are dropped by INNER JOIN; 250 rows), group (89 groups), HAVING tests each group's SUM against 1554.155… (30 kept, 59 removed)." Plan, estimated: `InitPlan 1`, so PostgreSQL evaluates the subquery once in this plan. |
| F | ORDER BY card only. | `total_revenue` is "Sum of discounted revenue…" (authored). Each of the 30 rows is a customer whose SUM is greater than 1554.16. Clicking FOLKO shows: its `<n>` order lines → SUM 12905.32 > 1554.16, so HAVING is true. |
| G | "Using INNER JOIN where unmatched rows matter…" (generic). | G-25: the same revenue expression appears in both HAVING and the inner derived table (AST-equal), so keep the two in sync. J-01 with real numbers: the INNER JOIN drops 2 customers with no orders. That does not change this result, because they could not be above average. The generator states only the count, not the "does not change" claim, unless C proves it. |

### 3.4 q18 Revenue above the employee's own average: a correlated scalar subquery on a CTE

| Section | Today | Brief asks for |
|---|---|---|
| B | `detectApproaches`: "CTE", "Correlated subquery" (regex). | "WHERE compares `ecr.revenue` with a scalar subquery over the same CTE that references the outer column `ecr.employee_id` (line 18): a correlated subquery." |
| C | WHERE: 99 tested, 36 true, 62 false, "1 give NULL". The note claims per-row evaluation as fact (E-01). | "Logically, the subquery gives one value per outer row: the average for that row's employee." The plan here does show `SubPlan 2` with `Filter: (employee_id = ecr.employee_id)`, so the per-row sentence is allowed and is labelled "plan (estimated)". |
| E | Kept and removed tables with verdicts. | Per-outer-row derived samples: `<employee_id → AVG>` for the first k distinct employees, labelled derived. |
| G | "filtering an aggregate in WHERE instead of HAVING" (wrong, E-07). | G-15 fires: the outer row `(employee_id NULL, BONAP, 3506.25)` makes the correlation `ecr2.employee_id = NULL` match no rows. AVG over zero rows is NULL, so the comparison is NULL and the row is removed. This is the real cause of "1 NULL" (E-11). G-29 does not fire, because a correlation exists. |

### 3.5 q207 Suppliers with no recent orders: NOT EXISTS with a correlated, multi-table subquery

| Section | Today | Brief asks for |
|---|---|---|
| C | WHERE: 29 → 7 (22 false). The note says "PostgreSQL evaluates it again for each outer row" (false; E-01). | "Logically, for each supplier, NOT EXISTS asks whether any order line of that supplier's products is dated on or after 1998-06-01. 7 suppliers have none." Plan, estimated: `Hash Right Anti Join`. PostgreSQL turns NOT EXISTS into an anti-join here and does not run the subquery per supplier. |
| G | "Using INNER JOIN where unmatched rows matter…" | G-01 does not fire (no NOT IN). It is offered as a contrast only when the learner wrote NOT IN: then it reports the real NULL count of the list. G-28 does not fire (there is an outer reference, `p.supplier_id = s.supplier_id`). Lint "one-letter aliases" stays a heuristic note. |

### 3.6 q183 Customer value segments: LEFT JOIN chain in a CTE, COALESCE, CASE, GROUP BY, a window over an aggregate, ORDER BY CASE

| Section | Today | Brief asks for |
|---|---|---|
| B/C | Main query only: FROM seg 91, GROUP BY 4, aggregates, ORDER BY. **No window stage** (E-10). The LEFT JOINs are never mentioned. | `cust_rev`: LEFT JOIN orders (customers 91; 2 customers without orders are kept with NULLs), LEFT JOIN order_details, then GROUP BY customer, then COALESCE(SUM, 0). `seg`: CASE bucket. Main: GROUP BY segment (4 groups), then window `SUM(SUM(revenue)) OVER ()`: one partition over the 4 grouped rows, evaluated after GROUP BY. |
| F | ORDER BY card. | `revenue_share_pct` is "Share of all revenue, %" (authored), computed as 100 × the segment SUM ÷ the window total over all 4 groups. Row "Inactive" appears because 2 customers kept by LEFT JOIN have SUM NULL, COALESCE gives 0, and CASE sends them to ELSE. |
| G | Review: "COUNT(*) after a LEFT JOIN counts the NULL-padded row…" (false positive, E-08). "Forgetting PARTITION BY" (wrong). | G-05 does not fire (COUNT(*) is in a different block from the LEFT JOIN). N-03 positive: COALESCE turns 2 NULL sums into 0. G-17 does not fire (COALESCE guarantees non-NULL, so the CASE gets no NULL). W-03 fact: `OVER ()` means one window over all 4 grouped rows. |

---

## 4. Generator design (deterministic, no AI)

### 4.1 Shape

```ts
// lib/visual/classic/explain/types.ts  (proposed, E owns)
export type Basis =
  | "executed"        // a stage or query the engine ran, as written or as a sub-block of it
  | "derived"         // executed rewrite with an equivalence proof id from C
  | "plan-estimated"  // EXPLAIN without ANALYZE
  | "plan-actual"     // EXPLAIN ANALYZE, only for verified read-only statements
  | "parsed"          // from the AST only, nothing run
  | "authored"        // quoted verbatim from the question JSON
  | "illustrative";   // teaching device: a sample choice, an analogy, a default-frame explanation not executed

export interface Ref { blockId?: string; stageId?: string; range?: [number, number] }
export interface Item {
  ruleId: string;              // e.g. "J-02", "G-15"; every rule has a unit test
  text: string;                // plain text, built only from a template plus slot values
  basis: Basis;
  refs: Ref[];                 // link to blocks, stages and source ranges (drives highlight)
  nums?: Record<string, number>; // every number printed in `text` must come from here (T-03)
  quote?: string;              // authored text, shown verbatim
}
export type SectionId = "problem" | "breakdown" | "logical" | "lines" | "intermediate" | "result" | "mistakes";
export interface Section { id: SectionId; items: Item[]; status: "complete" | "partial" | "unavailable"; reason?: string }
export interface ExplainDoc { sections: Section[]; unsupported: { construct: string; range?: [number, number]; reason: string }[] }

export interface ExplainInput {
  sql: string;
  blocks: BlockModel;             // from B
  exec?: ExecMeta;                // from C; absent means parse-only (every item basis "parsed")
  plan?: PlanFacts;               // from C (EXPLAIN JSON, flattened)
  question?: QuestionFacts;       // from the question JSON, read-only (section A, F column meanings)
  grade?: { diagnose: string[]; missingCount?: number; extraCount?: number }; // from resultCompare
}
export function explainQuery(input: ExplainInput): ExplainDoc;   // pure, sync, deterministic
```

**Determinism.** The generator is a pure function, with no clock, no randomness and no locale-dependent formatting (`en-US` fixed, as `teach.ts:33` already does). Items are sorted by block dependency order, then by source offset. Templates live in one file (`copy.ts`) so wording can be reviewed in one place. The output for the same input is byte-identical (test T-05).

### 4.2 Pipeline

1. **facts.ts** turns `BlockModel`, `ExecMeta` and `PlanFacts` into a flat list of typed `Fact`s, for example `JoinFact{blockId, type, left, right, equiKeys, stats?}`. This is the only place that reads B's and C's types, so interface drift touches one file.
2. **rules/** holds one module per construct. Each rule is `(fact, ctx) => Item[] | null`, with an explicit firing condition.
3. **sections/** holds one composer per section (A–G). Each picks rules and orders the items.
4. **guard.ts** makes the checks below. They run in tests always, and in dev builds at runtime:
   - every item has a `basis`;
   - every digit run in `text` is in `nums` or `quote`;
   - banned phrases appear only when allowed (section 4.6).

### 4.3 Construct template rules (B, C, D, F)

`{x}` is a slot. Numbers come from `exec` only, and the item basis follows the source of the numbers. A slot whose number is unknown is never printed. The sentence variant without it is used, and the item becomes `partial`.

| ID | Construct | Fires when | Template (abridged) | Numbers |
|---|---|---|---|---|
| J-01 | INNER JOIN | `join.type = inner` | "{left} ({leftRows}) meets {right} ({rightRows}) on {keys}. {matched} pairs match. {unL} left rows and {unR} right rows have no partner and are dropped." | join stats |
| J-02 | LEFT / RIGHT JOIN | `type ∈ {left, right}` | "Keeps all {preserved} rows. {unmatched} have no partner and get NULL in every {nullable} column. That NULL means 'no match', not a stored NULL." | unmatched count |
| J-03 | FULL JOIN | `type = full` | Both sides as in J-02. | both counts |
| J-04 | CROSS / comma join | no condition | "Every row pairs with every row: {l} × {r} = {out}." | counts |
| J-05 | Fan-out | `matchedPairs > preservedRows` or `maxMatches > 1` | "{dupKeys} {left} rows match more than once (up to {maxMatches}), so the result repeats them: {in} → {out} rows." | exact `maxMatches` from C |
| J-06 | Non-equi or residual ON | the ON has non-equality conjuncts | "Rows pair when the whole ON condition is true, not just the key equality." | n/a |
| F-01 | WHERE | a WHERE exists | "WHERE is tested on each of the {in} rows: {t} true, {f} false, {n} NULL. Only true rows stay ({out})." | filter counts |
| H-01 | HAVING versus WHERE | a HAVING exists | "HAVING runs after GROUP BY, on {groups} groups: {t} kept. It can use {aggs} because they exist only after grouping." Also "this condition uses only group keys and could be a WHERE" (info) when the HAVING has no aggregate. | group counts |
| G-BY | GROUP BY | group keys exist | "{in} rows → {groups} groups by {keys}; sizes {min}–{max}." Plus "NULL keys form one group of {nullGroup}". | group stats |
| A-GG | Aggregate | an aggregate call | "{FN}({arg}) over each group; it ignores {nulls} NULL values (COUNT(*) counts every row)." DISTINCT variant. | from C |
| W-01 | Window: partition | `partitionBy` is not empty | "Rows are split into {parts} partitions by {keys} (sizes {min}–{max}). The function restarts in each partition. Rows are not collapsed: {in} in, {in} out." | window stats |
| W-02 | Window: offset functions | LAG / LEAD | "LAG looks at the previous row inside the partition, in the window's ORDER BY. The first row of each partition has no previous row, so LAG is NULL ({firsts} rows)." | partition count |
| W-03 | Window: no partition | `partitionBy` is empty | "One window over all {in} rows of this block." Over a grouped block: "evaluated after GROUP BY, over the {groups} grouped rows." | counts |
| W-04 | Window: frame | ORDER BY with a default frame | "With ORDER BY and no frame, the frame runs from the partition start to the current row and its peers (RANGE), so a running SUM includes tied rows." `illustrative` unless C captured the ties. | ties |
| W-05 | Ranking ties | RANK, DENSE_RANK, ROW_NUMBER | Tie sentence per function, with the real tie count. | ties from C |
| S-01 | Scalar subquery, uncorrelated | `outerRefs = []` | "Does not reference the outer query, so it has one value: {v}." | value |
| S-02 | Correlated reference | `outerRefs ≠ []` | "References {outerCol} from the outer query (line {line}). Logically, it is evaluated for each outer row." | sample per outer row (derived) |
| S-03 | IN / NOT IN | an IN-list subquery | "Returned {k} values ({nulls} NULL)." | counts |
| S-04 | EXISTS / NOT EXISTS | an EXISTS subquery | "Asks only whether a row exists. {passed} of {in} outer rows pass." | counts |
| C-01 | CTE | each CTE block | "CTE {name} ({rows} rows, columns …) is read by {users}." Recursive: "anchor {a} rows, then {iters} iterations" (when C captures it). Unused: "never read". | counts |
| X-05 | Physical-plan fact | `plan` has a matching node | InitPlan: "evaluated once in this plan". SubPlan: "re-evaluated per outer row in this plan". Anti or Semi Join: "planned as an anti-join (or semi-join); not run per row". CTE Scan versus inlined. Basis `plan-estimated` or `plan-actual`. | plan rows and cost only as labelled estimates |
| N-01 | NULL in a comparison | AST `BinaryExpr` with a NULL literal | "Comparison with NULL is never true; use IS NULL." | n/a |
| N-02 | NULL from an outer join | J-02 fired and a later block uses a nullable column | "These NULLs come from {join} (no partner)." | unmatched count |
| N-03 | COALESCE / NULLIF | the function is present | "COALESCE turned {k} NULL values into {default}." | from C: NULL count of the argument |
| N-04 | Aggregate over an empty set | a scalar aggregate subquery or outer-join group has 0 input rows | "Over zero rows, {FN} gives NULL (COUNT gives 0)." | count |
| N-05 | CASE and NULL | a CASE over a nullable expression | "{k} rows have NULL in {expr}. No WHEN is true for NULL, so they take the ELSE branch ({else})." | NULL count |
| O-01 | ORDER BY ties | final ORDER BY | "Sorted by {keys}. {ties} rows tie, so their relative order is not defined." | ties |
| L-01 | LIMIT / OFFSET | a LIMIT exists | As in `teach.ts:limitCard`, plus "{cutTies} rows tie with the last kept row and were cut". | from C |
| D-01 | DISTINCT | present | "{in} → {out}: {dup} duplicate rows merged." | counts |
| U-01 | Set operations | present | Reuse the `teach.ts:setOpCard` sentences. | counts |

### 4.4 Sections A–G: what each draws on

- **A, problem understanding.** Shown only when a question is attached (QuestionPage, workspace SQL question). Otherwise the status is `unavailable`, with the reason "no question attached".
  - **A-01:** quote `objective` verbatim (basis `authored`).
  - **A-02:** expected columns and descriptions, verbatim, from the first `Column | Description` table. The parser is reused from `sqlNote.ts:148` and moved to a shared `lib/questionFacts.ts`.
  - **A-03:** order, from `sortRequired` and `orderBy` ("checked: by period_no ascending", or "not checked").
  - **A-04:** never derive structure from `title` or `concepts` (E-17). They may be shown only as quoted tags.
  - **A-05:** compare the learner's output columns (`exec.final.columns`) with the expected names: missing, extra, renamed, order. Reuse `diagnose` (`resultCompare.ts:199-214`).
  - **A-06 (optional, off by default):** reading cues. Quote an exact phrase from `objective` that matches a fixed list ("including all ties", "for each", "at least", "none of", "every", "top N", "average"). Then name the construct it usually signals, labelled `illustrative`. Never paraphrase the prompt.
  - Nothing else in A is generated. No grain is invented. A grain sentence appears only in B and F, from the learner's GROUP BY.
- **B, query breakdown.** The block tree in dependency order: CTE, then sub-blocks, then main. One line per block, composed from its clause facts. Correlation, recursion and unused CTEs are flagged. Each item has a `range`.
- **C, logical execution.** For each block in dependency order, the logical clause order (FROM/JOIN, WHERE, GROUP BY, HAVING, WINDOW, SELECT, DISTINCT, ORDER BY, LIMIT), using the 4.3 templates with `exec` numbers. A header item states "logical order: not textual order, not the physical plan". X-05 plan facts are appended in a separate, labelled sub-list. A CTE is never said to be materialised, and a subquery is never said to run first, without a plan node proving it.
- **D, line by line.** For each source line, or each clause range that spans lines, give the block, the clause, the logical step number within its block and the written position. The badge reads "written #w · evaluated at logical step #e". When w ≠ e, add "this line is written before {clause at line} but evaluated after it". Text reuses the C item for that clause; lines are only an index into it. Lines with only punctuation or a comment are skipped. An error position from C maps to a line and shows `errorHelp`.
- **E, intermediate results.** One entry per captured stage: block, clause, rows and columns, sample (capped), basis and proof id. Illustrative entries (for example "per-outer-row sample for 3 of 99 outer rows") say what was sampled and how.
- **F, final result.**
  - **Per column:** name; meaning (the authored description when the name matches A-02, case-insensitive, else the template "{expr} per {grain}"); source expression and line; type (from C); NULL count in the result.
  - **Row existence:** the grain ("one row per group of {keys} that passed HAVING") plus the chain of row-shaping counts.
  - **Per selected row (on click):** C runs a derived lineage query for that key, and the generator states which joins matched and which filters were true. Without lineage data, only the grain sentence is shown.
  - **Order:** O-01.
- **G, common mistakes.** The rule table in section 5. Detected mistakes come first (basis `executed` when numbers prove them). Then static risks (`parsed`). Then the question author's `pitfalls` and `watchOutFor`, quoted under their own heading "From the question (about the reference solution)", never mixed in.

### 4.5 Illustrative labelling (UI contract)

Every item carries its `basis`. The renderer (D) shows a badge for anything other than `executed`. The badge words are "derived", "plan (estimated)", "plan (actual)", "from the query text", "from the question", "illustrative". Tests fail if an item has no basis.

### 4.6 Banned-phrase guard (T-04)

These patterns are rejected in generated text unless the item has `basis` `plan-*` and the plan node exists:

- `/\bruns? first\b/`
- `/\bmateriali[sz]/`
- `/evaluat\w* (again )?(for|once per) each outer row/` (allowed when prefixed "Logically,")
- `/computed once/`
- `/executes? before/`

The same guard runs over `stepCopy.ts` and over `teachSteps` output in the existing teach tests.

---

## 5. Common-mistake rules (G) with detection conditions

Each rule is defined by its block-model condition (B) plus an optional execution condition (C). "Fires" means it is shown under "Detected in your query". "Risk" means it is shown under "To watch". Every rule needs a pass and a fail fixture.

| ID | Mistake | Static condition (AST/blocks) | Execution evidence (C) | Output level |
|---|---|---|---|---|
| G-01 | NOT IN with NULL | `SubqueryBlock.form = "not in"` | `subquery.nullCount > 0` gives "returns 0 rows because the list has {n} NULLs". With 0 NULLs but a nullable column (schema `nullable`), it is a risk. | fires / risk |
| G-02 | `= NULL` / `<> NULL` | `BinaryExpr` with a NULL literal operand | rows removed: `{t}` | fires |
| G-03 | Outer join undone by WHERE | LEFT/RIGHT/FULL join, and the same block's WHERE has a predicate on a nullable-side column that is not NULL-tolerant (not `IS NULL`, `IS NOT DISTINCT FROM` or `COALESCE`) | unmatched rows removed by that WHERE: `{k}` | fires |
| G-04 | Anti-join filter in WHERE | `LEFT JOIN … WHERE right.key IS NULL AND right.other <op> …` | as G-03 | fires |
| G-05 | COUNT(*) over an outer join | `COUNT(*)` in the **same block** as a LEFT/RIGHT/FULL join, grouped by preserved-side keys | groups made only of an unmatched row: `{k}` (they report 1, not 0) | fires / risk |
| G-06 | Double counting after fan-out | SUM/AVG/COUNT over a column of the side that fanned out, in a block where J-05 fired | `maxMatches > 1` | fires |
| G-07 | COUNT where COUNT(DISTINCT) was needed (or used correctly) | COUNT(x) after a fan-out where x is the key of the one side | `count(x) ≠ count(distinct x)` per group | fires; the positive note when DISTINCT is already used |
| G-08 | Aggregate in WHERE | aggregate call in WHERE | the PostgreSQL error (errorHelp) | fires |
| G-09 | Window in WHERE / HAVING | window call in WHERE or HAVING | error | fires |
| G-10 | Missing PARTITION BY (heuristic) | LAG, LEAD, ROW_NUMBER, RANK or a running aggregate with no PARTITION BY, while the block's select list has a column `c` that is not in the window ORDER BY | rows whose previous row (window order) has a different `c`: `{k} > 0` | risk only, labelled heuristic |
| G-11 | ROW_NUMBER picks an arbitrary tied row | ROW_NUMBER filtered to `= 1` (or `<= N`) in a later block | ties on the window ORDER BY at the boundary: `{k}` | fires |
| G-12 | Undefined final order | final ORDER BY keys | ties: `{k}` (with `sortRequired`, the grader tolerates ties, `resultCompare.ts:43-53`) | risk |
| G-13 | LIMIT without ORDER BY | in the same block | n/a | fires |
| G-14 | Scalar subquery returns many rows | scalar form | `rowsMax > 1` gives an error | fires |
| G-15 | Correlation on a NULL outer key | S-02 with an equality on an outer column | outer rows with a NULL key: `{k}`. The inner result is empty, the aggregate is NULL or EXISTS is false, so the row is dropped. | fires (q18: 1 row) |
| G-16 | NULL from an aggregate over an empty set | aggregate over a nullable path (outer join, or a correlated empty set) with no COALESCE | groups or rows with a NULL aggregate: `{k}` | fires |
| G-17 | CASE falls through on NULL | CASE WHEN on a column, and the column is NULL in some rows | NULL count `{k}` > 0 | fires / risk |
| G-18 | Integer division | `/` with both operand types integer (C column types or schema) | n/a | risk |
| G-19 | ROUND on double | `ROUND(x, n)` with x double | error (errorHelp) | fires |
| G-20 | DISTINCT hiding fan-out | SELECT DISTINCT in a block where J-05 fired | `in − out` | risk |
| G-21 | UNION removing duplicates | UNION without ALL | duplicates removed `{k}` (from setOp stats) | info; fires when `k > 0` |
| G-22 | Non-grouped column | — | error (errorHelp) | fires |
| G-23 | Function on a filtered column | function wrapping a column in WHERE/ON | the plan shows a Seq Scan with that filter (estimated) | info (performance) |
| G-24 | `SELECT *` in the final output | `*` in the **main** block's select list only | n/a | info |
| G-25 | Duplicated expression across blocks | AST-equal non-trivial expressions in two blocks (for example, a HAVING aggregate and an inner subquery) | n/a | info (maintainability) |
| G-26 | Comma join without a link | implicit cross join with no WHERE predicate linking both relations | `out = l × r` | fires |
| G-27 | Unused CTE | `usedBy = []` | n/a | info |
| G-28 | EXISTS with no correlation | EXISTS or NOT EXISTS with `outerRefs = []` | inner count is constant: every outer row gets the same verdict | fires |
| G-29 | Missing correlation against the same relation | a scalar subquery over the same table or CTE as the outer FROM, with no outer reference | the single value `{v}` | risk (q18 pitfall) |
| G-30 | Result mismatch tied to structure | grader mismatch | `diagnose` counts equal a structural count: missing = unmatched of an INNER JOIN, extra = fan-out duplicates, or NULL versus 0 = an outer join without COALESCE | fires; quote both numbers |

Rules G-08, G-09, G-14, G-19 and G-22 only re-route `errorHelp` output to a query location. `errorHelp.ts` itself stays.

---

## 6. Inputs E needs from B (block model) and C (execution metadata)

`B_INTERFACES.md` was not present at the time of writing. These are E's minimum needs. I will adopt B's names in stage 2.

**From B (parse only):**

1. Blocks:
   - `id`;
   - `kind` (main, cte, subquery, derived, lateral, setop-branch);
   - `name` / `alias`;
   - `parentId`;
   - source `range` [start, end) plus line and column;
   - `recursive`;
   - `dependsOn`;
   - `usedBy` (block id plus clause);
   - support-registry verdict per construct, with the reason.
2. Clauses per block: kind, range, and the conjunct list for WHERE, HAVING and ON (each conjunct with a range and a predicate kind: comparison, IS NULL, IN-list, EXISTS, …).
3. Joins:
   - type (inner, left, right, full, cross, natural, lateral);
   - left and right relation;
   - condition kind (on, using, natural, none);
   - equi-key pairs as resolved column refs;
   - a residual non-equi flag.
4. Column refs: qualifier, column, resolved relation and block (or unresolved), and range. This is needed for nullable-side detection (G-03, G-05, N-02) and for outer refs.
5. Subqueries:
   - form (scalar, in, not in, exists, not exists, any/all, derived, lateral);
   - host clause;
   - `outerRefs[]` (column ref plus the outer block it resolves to). This must come from the AST, not from an execution error.
6. Calls:
   - aggregates (fn, distinct, star, filter, arg range);
   - windows (fn, partitionBy[], orderBy[] with direction and nulls, frame or default, named window, arg contains an aggregate);
   - functions on columns (for G-23).
7. Select items: expression range, alias, output name, kind (column, aggregate, window, expression, star, literal, case).
8. ORDER BY keys, LIMIT and OFFSET (literal or not), DISTINCT and DISTINCT ON, set-operation tree.
9. A structural equality helper for expressions (for G-25), or normalised expression text.

**From C (execution):**

1. Per stage:
   - `id`, `blockId`, clause;
   - basis (executed, derived, illustrative) plus `proofId`;
   - exact `rowsIn` and `rowsOut`;
   - capped sample with total and a truncated flag;
   - error with `position`.
2. Joins: leftRows, rightRows, matchedPairs, unmatchedLeft, unmatchedRight, resultRows, and exact `maxMatches` plus `dupKeys` (computed as MAX and COUNT over a per-key count query, not from the drawn rows; today `teachData.ts:37-38` takes it from the drawn rows).
3. Filters: true, false and NULL counts per WHERE and HAVING (ideally per conjunct), plus per-row or per-group values of both sides of a comparison when cheap (E-13).
4. Groups: count, min/max size, NULL-key group size.
5. Windows: partition count, min/max size, tie count on the window ORDER BY within partitions, NULL-result count, first-row count.
6. Subqueries:
   - uncorrelated: value or list, `nullCount`, `rowsMax`;
   - correlated: k sampled outer rows (outer key, then inner result count and value), plus the count of outer rows with a NULL correlation key and with an empty inner result.
7. CTEs: rows, columns, sample, recursive iterations if captured.
8. Final result: columns, PostgreSQL type names, rowCount, sample, NULL count per column, ORDER BY tie count, rows cut by LIMIT that tie with the last kept row.
9. Plan facts: flattened EXPLAIN nodes (`InitPlan`, `SubPlan`, `Anti Join` / `Semi Join`, `CTE Scan`, join type, estimated rows), with an `analyze: boolean` flag.
10. Per-row lineage (for F, optional): for a selected output key, the join matches and filter verdicts.

**From the question page (read-only):** `objective`, `expectedOutput`, `orderBy`, `sortRequired`, `pitfalls`, `watchOutFor`, `tables`. Overrides from `lib/contentOverrides.ts:69` produce the same `Question` shape.

---

## Reusable as-is

- `lib/errorHelp.ts` (error rules; add location mapping only).
- `lib/resultCompare.ts` `diagnose` and `rowDiff` (mismatch numbers for A-05 and G-30).
- `lib/visual/planExplain.ts` (node meanings; add entries for InitPlan, SubPlan and anti/semi joins).
- `teach.ts` helpers and sentence patterns: `num`, `rows`, `describe`, `outcomeText` (after the plural fix), `joinLine` counts, `limitCard` arithmetic, `setOpCard` cues, aggregate worked examples (`aggregate.ts`), window ties (`windows.ts`), ORDER BY ties and NULL placement (`order.ts`).
- The `lib/sqlReview.ts` verified, heuristic and info labelling model, and the measured-timing findings.
- The hint ladder, `hintStages.ts`, `hintQuality.ts` and the Coach (unchanged).
- The `expectedColumns` parser at `lib/vnotes/problems/sqlNote.ts:148` (move it to a shared module).
- The question JSON fields, as authored quotes.

## Needs architectural change

- **Scope.** Explanations must walk every block (CTEs, subqueries, derived tables), not only the outer SELECT of the regex parse (E-09, E-10). This depends on B's block model and on C's per-block stages.
- **Correlation and outer refs.** These must come from the AST (E-14), not from an execution error string.
- **Physical claims.** Gate them on plan facts (E-01, E-02, E-04). Today the copy asserts them.
- **ExplainPanel (SQL).** Replace it with the A–G document. Keep the panel for Python and lessons (E-05, E-06, E-07).
- **Shared lint.** Re-implement as block-scoped rules. `lint()` stays only as a fallback for unparsable SQL (E-08).
- **Provenance per sentence.** Today it is per card (`provenance: executed | parsed`). The new model needs `basis` per item, plus a numbers guard.

## Stage 2 proposal

**Files E owns (new):**

```
frontend/src/site/lib/visual/classic/explain/types.ts        ExplainDoc, Item, Basis, ExplainInput
frontend/src/site/lib/visual/classic/explain/facts.ts        the only adapter from B and C types to Facts
frontend/src/site/lib/visual/classic/explain/copy.ts         every template string (reviewable in one place)
frontend/src/site/lib/visual/classic/explain/phrase.ts       number, plural and list formatting (moved from teach.ts helpers, re-exported)
frontend/src/site/lib/visual/classic/explain/rules/join.ts   J-*
frontend/src/site/lib/visual/classic/explain/rules/filter.ts F-01, H-01
frontend/src/site/lib/visual/classic/explain/rules/group.ts  G-BY, A-GG
frontend/src/site/lib/visual/classic/explain/rules/window.ts W-*
frontend/src/site/lib/visual/classic/explain/rules/subquery.ts S-*, C-01
frontend/src/site/lib/visual/classic/explain/rules/nulls.ts  N-*
frontend/src/site/lib/visual/classic/explain/rules/output.ts O-01, L-01, D-01, U-01
frontend/src/site/lib/visual/classic/explain/rules/plan.ts   X-05
frontend/src/site/lib/visual/classic/explain/mistakes.ts     G-01 … G-30 (table of {id, when, evidence, text})
frontend/src/site/lib/visual/classic/explain/sections.ts     A–G composers
frontend/src/site/lib/visual/classic/explain/guard.ts        basis, number-provenance and banned-phrase checks
frontend/src/site/lib/visual/classic/explain/index.ts        explainQuery()
frontend/src/site/lib/questionFacts.ts                       objective, expected columns, order (moved parser from sqlNote.ts; sqlNote re-imports)
```

**Existing files E edits (text and copy only, behaviour unchanged):**

- `components/visual/classic/stepCopy.ts` (E-03).
- `lib/visual/classic/teach.ts`: copy at `:88-89`, `:97`, `:251` (E-01, E-02, E-11). Logic stays with C if C owns `teach.ts`; to be agreed.
- `lib/visual/explain.ts`: `sqlSteps` order and wording (E-04). Python paths untouched.
- `lib/visual/planExplain.ts`: new node entries.

**Tests E owns (all targeted, `TZ=UTC npx vitest run <file>`):**

- `src/test/siteSqlvizExplainRules.test.ts` (T-01): pass and fail fixtures for every J, F, H, G-BY, A-GG, W, S, C, N, O, L, D, U and X rule, and every G-01…G-30 rule. Pure, no DB.
- `src/test/siteSqlvizExplainCases.test.ts` (T-02): node plus PGlite on the six questions above and F's 20 cases (`F_CASES.md`). Every number in the document must equal an independent query, following the `siteClassicTeach.test.ts` pattern. Fixed expectations:
  - q207 has no G-01, and its X-05 sentence reads anti-join;
  - q18 fires G-15 with 1 row;
  - q183 has a W-03 item for `SUM(SUM(revenue)) OVER ()` and no G-05;
  - q198 has no G-10.
- `src/test/siteSqlvizExplainGuard.test.ts` (T-03/T-04): every item has a basis; number provenance; the banned-phrase lint over generator output, `stepCopy` and `teachSteps` output.
- `src/test/siteSqlvizExplainDeterminism.test.ts` (T-05): the same input gives byte-identical JSON, under 2 locales and 2 TZ values.
- Keep passing: `siteClassicTeach.test.ts` (it asserts `/correlated subquery/` at `:498`; the new wording keeps that phrase), `siteSqlReview*.test.*`, `siteWorkspaceSqlVisualize.test.ts`.

**Interfaces E needs:**

- From B: `BlockModel` with the fields in section 6.
- From C: `ExecMeta`, `PlanFacts` and the optional lineage call `lineage(blockModel, outputRowKey) => Promise<LineageFacts>`.
- From D: a renderer for `ExplainDoc`: section tabs or accordions, basis badges, `refs` driving editor and diagram highlight, line index for D. If D prefers, E can supply a minimal `ClassicExplainDoc.tsx` that D styles.
- From F: the 20 cases plus their ground truth.

**Bundle.** The generator lives in the lazily loaded visualizer chunk and is not imported by the entry. Estimated size is about 20–30 KB minified before gzip; I have not measured it, and F should measure it in stage 2. No new dependency.

**Performance.** `explainQuery` is sync and pure. It runs once per completed analysis (memoised on the stage and exec identity), never per keystroke. Section D is built lazily when opened.

## Open questions

1. **Ownership of `teach.ts`.** It was "Agent 2" in the old contract. Who owns it now: C (data) or E (copy)? I propose E edits copy lines only, and C owns trace and data changes.
2. **Should the per-stage `TeachCard` (step player) be generated from the new rules**, so that the stage view and section C use one source of text? That is my recommendation, done after the A–G document lands, so that `ClassicExplain` keeps its four answers.
3. **Section A reading cues (A-06).** Enable them (labelled illustrative), or leave them off? Default: off.
4. **Plan facts.** Is C running `EXPLAIN (FORMAT JSON)` for every visualised query, or only on request? X-05 sentences appear only when the plan is available.
5. **Per-row lineage (F, "why does this row appear").** Is it in scope for stage 2 (C cost: one derived query per click), or deferred?
6. **Authored pitfalls describe the reference solution.** Show them only after the learner submits, or opens the Solution tab, to avoid hinting? I recommend showing them in G only when the solution has been revealed or the question is solved, consistent with the `hintStages` reveal rules.
