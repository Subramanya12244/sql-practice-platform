# Phase 6 stage 2: validator agent notes

Owner: validator agent (stage 2). Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`. Nothing committed (the coordinator commits).

## Done

- `frontend/src/site/lib/lab/checks/sql.ts`: `SqlResult`, `sqlResultCheck` (the one comparer `compareResults` wrapped as a `Validator`), `runSqlDebugCheck` (primary + regression run), `SqlExec` runner abstraction, `sqlExecFor(db)` adapter over the existing `sqlRunner.runRaw`, fixtures `exampleSqlCheck` / `exampleSqlFixtures`.
- 15 SQL debugging challenges, `frontend/src/site/content/debug/sql-*.json` (`DebugChallengeDoc`, `lang: "sql"`), over all seven lab datasets (Northwind not used: it added nothing the lab datasets lack).
- `frontend/src/test/siteLabChecks.test.ts` (24 tests) and `frontend/src/test/siteLabDebugSql.test.ts` (122 tests).

## Files

| File | Status |
| --- | --- |
| `frontend/src/site/lib/lab/checks/sql.ts` | new |
| `frontend/src/site/content/debug/sql-*.json` (15) | new |
| `frontend/src/test/siteLabChecks.test.ts` | new |
| `frontend/src/test/siteLabDebugSql.test.ts` | new |
| `docs/roadmap/PHASE6_VALIDATORS_NOTES.md` | new (this file) |

No file outside this list was edited.

## API (`lib/lab/checks/sql.ts`)

```ts
export interface SqlResult { columns: string[]; rows: unknown[][] }
export function sqlResultCheck(id: string, spec: ResultCompareSpec, expected: SqlResult): Validator<SqlResult>;

/** Runs `sql` after the optional trusted `setup` in ONE transaction that is always rolled back; returns the last result with columns. Throws on SQL error. */
export type SqlExec = (sql: string, setup?: string) => Promise<SqlResult>;
export const sqlExecFor: (db: SqlDb) => SqlExec;           // wraps sqlRunner.runRaw (BEGIN..ROLLBACK, sequences restored)
export async function runSqlDebugCheck(doc: DebugChallengeDoc, learnerSql: string, exec: SqlExec): Promise<SqlDebugReport>;
export interface SqlDebugReport extends ValidationReport {
  details: Record<"primary" | "regression", ValidationReport | null>; // full sqlResultCheck report per phase (null on SQL error)
  errors: Partial<Record<"primary" | "regression", string>>;           // learner SQL error message per phase
}
export function toCell(v: unknown): Cell; export const rowText: (r: unknown[]) => string;
export const exampleSqlCheck: Validator<SqlResult>; export const exampleSqlFixtures: ValidatorFixtures<SqlResult>;
```

`sqlResultCheck` named checks (all values in `expected` / `actual` / `samples` are real cells):

| id | When it fails | expected / actual / samples |
| --- | --- | --- |
| `columns` | names or order differ (case-insensitive, via `compareResults` with no rows) | both column lists |
| `row-count` | different number of rows | both counts |
| `rows` | not the same multiset (via `compareResults(..., false)`; NUMERIC text = number, NULL = NULL only); also fails when the column count differs (not compared) | missing reference rows (up to 3 shown) / unexpected rows; samples = up to 5 unexpected (else missing) rows, from `rowDiff` |
| `order` | only when `spec.ordered`: `compareResults(..., true, orderBy)` fails; tied rows under `orderBy` may swap; without `orderBy` strict order. Reported as failed ("not compared") while columns or rows fail | first differing position, reference row vs learner row; samples = learner rows from there |

`runSqlDebugCheck`: runs `doc.fixed` and the learner SQL on the primary data, then both again with `check.regressionSql` as setup. Each `exec` call is its own rolled-back transaction, so data never changes (tested, including learner DML). Report checks are exactly `primary` and `regression`; each carries the first failing inner check (label, expected, actual, samples) or `SQL error: <message>`. Both phases always run so the learner sees both outcomes. A failing reference throws (content bug); a Python doc throws.

UI use (stage 3): `const { db } = await getDb(pgDatasetId(slug))` after `registerWithPglite(doc)`, then `runSqlDebugCheck(challenge, learnerSql, sqlExecFor(db))`. `browserDb`'s timeout wrapper is private, so the UI agent should add its own timeout around the call.

## Fixtures

`exampleSqlFixtures` (expected: region, orders, revenue; ordered by revenue DESC with a tie):
- pass: the reference; the tied rows swapped, NUMERIC as numbers, column names in other case.
- fail: renamed column (`columns`), a missing row (`row-count`), NULL replaced by `0.00` (`rows`), two non-tied rows swapped (`order`).
`assertFixtures(exampleSqlCheck, exampleSqlFixtures)` returns `[]` (tested), and a mislabelled fixture is reported (tested).

## Challenges

All 15 are `ordered: true` with the reference's top-level ORDER BY keys as `orderBy`. Partial = a plausible wrong fix authored in the test; "regression" means it passes the primary data and is caught only by `regressionSql`.

| id | dataset | failure mode | category | topic | difficulty | partial fix fails |
| --- | --- | --- | --- | --- | --- | --- |
| sql-region-order-count | sales | COUNT after a fan-out join (counts order lines) | aggregation | sql:aggregations | Medium | primary (dedupe on customer+date) |
| sql-net-revenue-discount | sales | integer division `discount_pct / 100` = 0 | types | sql:aggregations | Medium | regression (hard-coded discount tiers) |
| sql-individual-contributors | hr | `NOT IN` subquery containing a NULL returns no rows | subquery | sql:correlated-subqueries | Medium | regression (`job_level < 5`) |
| sql-current-salary | hr | ROW_NUMBER without PARTITION BY | window | sql:window-functions | Medium | regression (MAX salary as latest) |
| sql-referral-leaders | customer | self-join on the wrong column (row joined to itself) | join | sql:self-join | Medium | primary (join reversed) |
| sql-running-mrr | customer | default RANGE frame includes tied peers | window | sql:window-functions | Hard | regression (tie-breaker not unique, default frame) |
| sql-mobile-reach | ecommerce | WHERE on the optional table turns LEFT JOIN into INNER | join | sql:left-join | Medium | primary (`OR s.device IS NULL`) |
| sql-coupon-exclusion | ecommerce | `<>` drops NULL coupon rows | null | sql:case-conditional | Easy | regression (list of other coupons) |
| sql-paid-revenue | ecommerce | join to split payments double counts totals | aggregation | sql:aggregations | Hard | regression (`SUM(DISTINCT total)`) |
| sql-february-shipments | inventory | BETWEEN month end includes 1 March | wrong-result | sql:date-time | Easy | regression (`EXTRACT(MONTH) = 2`) |
| sql-supplier-late-rate | inventory | WHERE filter removes the population before a rate (WHERE vs conditional aggregate) | group-by | sql:group-by-having | Easy | primary (status instead of received date) |
| sql-carrier-delay | logistics | CASE without ELSE: AVG ignores NULL where 0 is meant | null | sql:aggregations | Medium | primary (signed average) |
| sql-latest-tracking-event | logistics | join back on MAX(date) keeps tied rows (duplicates) | window | sql:window-functions | Hard | regression (MAX(event_id) as latest) |
| sql-unmatched-bank | finance | `= NULL` | null | sql:validation | Easy | primary (`NOT IN` over a nullable column) |
| sql-budget-vs-actual | finance | fan trap: two one-to-many children joined at once | aggregation | sql:aggregations | Hard | regression (inner join of the totals) |

Spread: 4 Easy, 7 Medium, 4 Hard; categories aggregation 3, window 3, null 3, join 2, types 1, subquery 1, group-by 1, wrong-result 1. Every broken query runs without error and fails on the primary data.

## Decisions

- Runner abstraction is `SqlExec = (sql, setup?)`, not `(sql)`: the existing runner (`runRaw`) refuses transaction control in learner SQL and already runs a trusted `setup` and the query in one rolled-back transaction (the same path `submit` uses for hidden rows). Reusing it means no second runner and the "never changes data" guarantee comes from existing code.
- `rows` is positional when the column count matches, even if a name differs, so a renamed column shows `columns` failing but `rows` passing (the learner sees only the name is wrong). Swapped columns fail both.
- `order` fails as "not compared" while columns or rows fail, so an ordered spec never reports a passing order check for a wrong result.
- Category: for 11 challenges it equals `classifySqlMistake("Wrong result", topicSlug)` (how the Mistake Notebook files a wrong result). Four name the failure itself instead (`types` for integer division, `null` for the three NULL bugs); both are values `classifySqlMistake` returns (the test derives the full value set from the function and asserts membership, and asserts the topic-derived value for the other 11).
- Topics: existing SQL TopicIds, plus `sql:validation` (a `LAB_TOPIC_PROPOSALS` id) for the bank reconciliation challenge. Stage 5 adds that topic to `topics.ts` only if it decides to.
- Symptoms are checked by computing "facts" from the real broken output (and a few direct counts, e.g. 744 completed orders, 520 users) and asserting each fact string appears verbatim in the symptom.
- Leak check: no hint and no brief contains any line of `fixed` that is not in `broken`, nor any per-challenge fix fragment (e.g. `DISTINCT`, `PARTITION`, `IS NULL`, `ELSE`, `ROWS BETWEEN`).

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/checks/sql.ts src/test/siteLabChecks.test.ts src/test/siteLabDebugSql.test.ts
TZ=UTC npx vitest run src/test/siteLabChecks.test.ts src/test/siteLabDebugSql.test.ts --poolOptions.threads.maxThreads=2
```

## Evidence (run 2026-12-05)

- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output (whole project, including other agents' files at that moment).
- `npx eslint` on the three owned TS files: exit 0, no output.
- vitest: `siteLabChecks.test.ts (24 tests)` passed, `siteLabDebugSql.test.ts (122 tests)` passed; `Tests 146 passed (146)`.
- Mutation check (temporary, then restored byte-identical with `cmp`): changing `East 431` to `East 432` in a symptom and putting `DISTINCT` in a hint made exactly the symptom test and the leak test fail.

## Open issues

1. `content/debug/scenarios.json` (the older pipeline-debugging lab, not a `DebugChallengeDoc`) matches the `lib/lab/content.ts` glob, so `debugIds()` returns `"scenarios"` and `loadDebug("scenarios")` returns an array. My test filters to `sql-*`. The content loader owner or coordinator should exclude it (or move it) before the `/lab/debug` index lists ids.
2. `checks/sql.ts` imports `runRaw` from `lib/sqlRunner.ts` (which imports `resultCompare` and `diagnostics`). Fine for a lazy route; the UI agent should check chunk size there.
3. Hint stage 4 (reference plus explanation) is built by the UI from `fixed` and `rootCause`; not authored here.
4. Six partial fixes fail on the primary data, not only on regression (table above): for those bugs, the natural half fixes already break on today's data. The regression data still changes the reference result for 14 of 15 challenges. For `sql-latest-tracking-event` it does not (it adds a backfilled event), and it still catches the `MAX(event_id)` partial.

## Not verified

- Browser execution through `pglite.worker` / `getDb` (only node PGlite with `sqlExecFor`); number and date parsing in the worker is assumed to match node PGlite (NUMERIC as text, DATE as `Date`).
- UI rendering of `SqlDebugReport`, recording through `lib/lab/record.ts`, Mistake Notebook wiring and `dueItems` revision (stage 3 and 5 owners).
- Full test suite and build (not run, per instructions).

## Review fixes (2026-12-06)

Source: `PHASE6_REVIEW.md` I4 (SQL parts) and I5 (debugging briefs), plus a sweep of every data statement in the 15 SQL challenges. `checks/sql.ts` is unchanged. No git write commands were run.

### Content (`content/debug/sql-*.json`)

| Challenge | Change | Proof |
| --- | --- | --- |
| sql-current-salary | `regressionSql` adds a backfilled row `(90002, employee 2, 2019-10-01, 150000.00)`: higher id, older date. The brief now defines "most recent" as the latest effective_date. | "Join on `MAX(salary_id)` per employee" passed both phases; it now fails regression. The `MAX(annual_salary)` partial still fails regression. Joining on `MAX(effective_date)` passes (ALT_FIXES). |
| sql-budget-vs-actual | The brief now states: "A cost centre that has a budget but no expense yet must show an actual of 0." | A fix without `COALESCE` fails regression (WRONG_FIXES); a CLAIMS check reads the 0 from the reference on the regression data. Scalar subqueries pass (ALT_FIXES). |
| sql-referral-leaders | "several customers have brought in many" was false: the maximum is 2. It now reads "eight customers who each brought in two". | CLAIMS: 8 referrers with 2, none with more. |
| sql-running-mrr | The root cause said a ROWS frame is required. The unique ordering is what fixes it; a ROWS frame alone, with ties left, is arbitrary. | Unique ordering with the default frame passes (ALT_FIXES). A ROWS frame without a tie-breaker fails (WRONG_FIXES and CLAIMS). |
| sql-latest-tracking-event | "(for example a failed delivery and a redelivery)" was false: no shipment's last day holds a `delivery_failed` event. It now says "most often the arrival at the delivery depot and the delivery itself". | CLAIMS: that pair is the most common, more than half of the tied shipments. Tied last days are over 20% of shipments (409 of 1200). |
| sql-coupon-exclusion | "only a few orders" now reads "only 26 orders". | CLAIMS. |

### Tests (`src/test/siteLabDebugSql.test.ts`)

- `WRONG_FIXES` (3): each one fails the named phase, and the reference passes, in the same test.
- `ALT_FIXES` (3): each one passes both phases.
- `CLAIMS` (19): each claim text must appear verbatim in the brief, root cause or hints. Each is verified by queries on the dataset.
  - The I5 items are covered.
  - Every other data statement found in the sweep is covered too:
    - "2025" and "many times larger" (budget);
    - 744 completed orders in 2025;
    - almost everyone is an individual contributor, and one employee has no manager;
    - carriers several times higher;
    - every warehouse has 1 March shipments;
    - several unmatched bank lines;
    - orders with two captured payments, and some months over-reported;
    - discount values 10 and 20;
    - users whose sessions are all on other devices;
    - partly received purchase orders.
- No other statement was found false. Symptom numbers stay covered by `facts`.
- Count: 122 tests before, 147 now.

### Not verified

- Browser PGlite: node PGlite only.
- `sql-running-mrr`'s ROWS-without-tie-breaker failure depends on how PGlite orders tied rows. It is deterministic for this data and plan, but the order is not guaranteed by SQL. If it ever matches by chance, the WRONG_FIXES and CLAIMS entries fail loudly; the content itself does not.
