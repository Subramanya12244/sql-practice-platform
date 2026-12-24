# Printed-source correction plan

Phase D of the renderer-hardening brief (`RENDERER_BRIEF.md`). Plan only: no printed lesson or content file was edited. Author: agent R5, 2026-12-24. Input: every table row of `docs/dual-format/SOURCE_ISSUES.md` (rounds before TN, TN, PR and DL).

Nothing here is marked resolved. A row is a report by a converter or reviewer, not a verified defect, unless the Verify column names a run that was done (see the source row and `qa/dl/*` reports). R5 re-ran two arithmetic checks only (a143, see C1) and one PGlite query (e165 `7 / 2`, in the claim register).

## 1. Counts

Rows parsed: **197** (SOURCE_ISSUES.md lines 7-232). Row ID `S<n>` = line number in SOURCE_ISSUES.md. Two rows cover more than one source (S74 three notes, S221 two days); each is counted once, by its first source. Secondary classes inside a row are named in the correction text; only the primary class is counted.

| Round | Rows |
|---|---|
| Before round TN (initial conversion rounds) | 44 |
| Round TN (theory notes) | 38 |
| Round PR (SQL patterns) | 21 |
| Round DL (Daily Lessons) | 94 |
| **Total** | **197** |

| Class | Code | Rows |
|---|---|---|
| Syntax error | SE | 2 |
| Incorrect output / prose-vs-code mismatch | IO | 53 |
| Incorrect technical explanation | IE | 46 |
| Missing condition (incl. no ORDER BY/tiebreaker, no BEGIN) | MC | 32 |
| Version-dependent behaviour | VD | 12 |
| Misleading example | ME | 17 |
| Terminology | TM | 6 |
| Formatting / wording / typo | FM | 9 |
| Unsupported or imprecise claim | US | 8 |
| Not an error (kept) | NE | 12 |
| **Total** | | **197** |

Priority: P1 = learner is taught something false or the printed code errors or returns the wrong thing; P2 = imprecise, conditional or version-dependent, learner could be misled; P3 = wording, ordering, minor prose-vs-code slip; P4 = not an error, no action.

| Priority | Rows |
|---|---|
| P1 | 14 |
| P2 | 77 |
| P3 | 94 |
| P4 | 12 |

| Track | Rows | SE | IO | IE | MC | VD | ME | TM | FM | US | NE |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Common days (d*) | 31 | 0 | 9 | 7 | 2 | 3 | 1 | 2 | 3 | 3 | 1 |
| Analyst days (a*) | 53 | 0 | 24 | 12 | 3 | 1 | 3 | 2 | 3 | 1 | 4 |
| Engineer days (e*) | 33 | 0 | 15 | 4 | 1 | 0 | 3 | 1 | 3 | 1 | 5 |
| Theory notes | 42 | 1 | 3 | 15 | 12 | 5 | 2 | 1 | 0 | 3 | 0 |
| Guides | 5 | 0 | 0 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 1 |
| Lessons | 6 | 0 | 0 | 2 | 0 | 2 | 1 | 0 | 0 | 0 | 1 |
| Patterns | 21 | 0 | 2 | 4 | 11 | 0 | 4 | 0 | 0 | 0 | 0 |
| Shortcuts | 6 | 1 | 0 | 0 | 1 | 1 | 3 | 0 | 0 | 0 | 0 |
| **Total** | **197** | 2 | 53 | 46 | 32 | 12 | 17 | 6 | 9 | 8 | 12 |

Verification runtime needed (a row can need two; "external runtime" rows also appear under "documentation" because the runtime is not installed and only documentation can be used):

| Runtime | Rows |
|---|---|
| PGlite | 90 |
| Python | 61 |
| external runtime (not installed) | 26 |
| documentation only | 24 |
| documentation (external runtime unavailable) | 24 |
| bash | 3 |

## 2. Conventions and mapping

Paths are relative to `frontend/src/site/content/`. Handwritten counterpart is `handwritten/<type>/<id>.ts`; all 197 rows have an existing handwritten file (checked).

| Source kind | Printed source | Handwritten counterpart |
|---|---|---|
| `day:<ref>` | `daily/days/<ref>.md` (md line numbers in the rows refer to it) | `handwritten/day/<ref>.ts` |
| `guide:<id>` | `concepts/<id>.md` | `handwritten/guide/<id>.ts` |
| `note:<id>` | `notes/<category>/<id>.md` (appendix A) | `handwritten/note/<id>.ts` |
| `lesson:<id>` | `lessons/NN-<id>.md` (appendix A) | `handwritten/lesson/<id>.ts` |
| `pattern:<id>` | `patterns/<id>.md` | `handwritten/pattern/<id>.ts` |
| `shortcut:<id>` | `shortcuts/<id>.json` (also `mindmaps/<id>.json` for maps; not in scope) | `handwritten/shortcut/<id>.ts` |

Verify codes: **PG** = PGlite 0.5.10 (PostgreSQL 18.6) on `frontend/public/data/northwind.sql`; **PY** = `./.venv-daily/bin/python -I` (versions named in the row where the source row gives them); **SH** = bash (and git/zsh/dash where the row names them); **DOC** = documentation only; **EXT** = needs an external runtime that is not installed here (DAX/Power BI, Spark, Airflow, dbt, Docker, Excel, a PostgreSQL server with logical decoding, a browser with Pyodide). Rows tagged `HW?` have a handwritten note that does not carry the correction (observation only, not repeated, or pending).

Tags: D = duplicate group (section 4), C = conflict (section 5).

## 3. Issue rows by track

Where the correction column says "as printed" the printed source is unchanged and the handwritten note labels the difference.

### Common days (d*) (31)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S8 | R0 | d006 | FM | P3 | DOC | Day 7 preview: drop leftover `o["total"] >= 100` or match Example 5 as printed. |  |
| S19 | R0 | d017 | IE | P2 | PY | `lambda x: print(x); x` parses as two statements at module level: NameError, not SyntaxError. |  |
| S20 | R0 | d023 | IE | P2 | DOC | Swap the US and day-first readings of 03/04/2026 back. | D8 |
| S21 | R0 | d024 | FM | P3 | DOC | Prose `is_overdrawn` -> `is_empty` (as the code). |  |
| S22 | R0 | d025 | IO | P2 | PY | Revision-task check gives `a`, not `b` (note flags "to confirm in fix"; handwritten pending). | HW? |
| S23 | R0 | d031 | US | P2 | PG | Limit NULL claim to customers, suppliers, employees; shippers.phone is filled. |  |
| S24 | R0 | d032 | IO | P2 | PG | numeric 1/4 prints 0.25000000000000000000 (20 decimals) on PG 18. | D18 |
| S129 | DL | d036 | TM | P3 | PG | AVG(real) is double precision: `round(double precision, integer) does not exist`. |  |
| S130 | DL | d037 | TM | P3 | PG | Alias `orders` collides with table: `operator does not exist: orders >= integer`. |  |
| S131 | DL | d037 | US | P2 | PG (re-run needed) | Reviewer says extra GROUP BY column does not change row count; no run listed. Run before correcting. | C6 HW? |
| S132 | DL | d039 | NE | P4 | PG | None (exploratory query, claims no order). |  |
| S133 | DL | d042 | IO | P2 | PG | Inner chain returns 99 of 100 orders (order 10347 has NULL employee_id). |  |
| S134 | DL | d043 | VD | P2 | PG | Alias optional from PG 16; required only on PG 15 and older. | D2,D18 |
| S135 | DL | d050 | VD | P2 | PG | Same as d043: alias required only before PG 16. | D2,D18 |
| S136 | DL | d050 | ME | P3 | PG | Every supplier has 2-3 products: top-3 returns all 77; self-check trivially true. |  |
| S137 | DL | d051 | IO | P3 | DOC | Example 5 prints six months, not five. |  |
| S138 | DL | d053 | IO | P2 | PG | 75th percentile is 33.25 (cont and disc), not 33.2. Printed still says 33.2. | C2 |
| S139 | DL | d054 | IO | P3 | PG | Type-mismatch error says `column 4`, not 3. |  |
| S140 | DL | d063 | US | P2 | EXT (Pyodide in browser) | Confirm or qualify "browser Python defaults to int32" (see TECHNICAL_CLAIM_VERIFICATION.md). | C16 |
| S141 | DL | d064 | MC | P3 | PY | "1 after the copy edit" only if `a` is rebuilt first. |  |
| S142 | DL | d065 | VD | P3 | PY (NumPy 2.5.5) | Message is `only 0-dimensional arrays can be converted to Python scalars`. | D20 |
| S143 | DL | d066 | MC | P3 | PY | `np.diff` reverses `cumsum` from the second value on only. |  |
| S144 | DL | d069 | IE | P2 | PY (pandas 2.3.3) | `n/a` is in pandas default NA values: use `-` or `?`. | D20 HW? |
| S145 | DL | d069 | IO | P2 | PY | Plain read_csv round trip prints False; True only with same dtype/parse_dates. |  |
| S146 | DL | d071 | IE | P3 | PY (pandas 2.3.3) | `df.iloc["b"]` raises TypeError. | D20 |
| S147 | DL | d075 | FM | P3 | DOC | Make "drop, convert types" order consistent with convert-first. | C10 |
| S148 | DL | d077 | IO | P3 | PY | February is the empty month; January has rows. |  |
| S149 | DL | d080 | IE | P2 | PY (pandas 2.3.3) | Wrong-length list raises ValueError; shorter Series aligns and fills NaN silently. | D20 |
| S150 | DL | d086 | IE | P3 | PY (pandas 2.3.3) | `mode()[0]` on tie returns smallest mode; empty raises KeyError. | D20 |
| S151 | DL | d088 | IO | P3 | PY | Student A math_z 1.75 exceeds 1.5; only essay column is checked. |  |
| S152 | DL | d090 | IE | P3 | PY | Left merge keeps customer 99 with missing region; dropna removes it. |  |

### Analyst days (a*) (53)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S11 | R0 | a105 | MC | P2 | PY | Qualify "interval excludes 0 exactly when p<0.05": pooled z-test vs unpooled interval can disagree near 0.05. |  |
| S16 | R0 | a110 | IE | P1 | PY (scipy) | Do not compare weekly slope with weekly SD; total fall 1,172.6 is ~1.5 SD; linregress p=0.023, shuffle p=0.024; fix revision-task check too. |  |
| S17 | R0 | a111 | IO | P2 | PY | One customer of 15 = 6.7 points; two = 13.3. |  |
| S18 | R0 | a115 | IE | P2 | PY (matplotlib) | `ax[0]` on a single Axes raises TypeError; AttributeError is `axes.plot` on the array. | D13 |
| S29 | R0 | a092 | IE | P1 | DOC (Excel, EXT) | Column letters (B Region, C Qty) fixed; Excel accepts `100<=B2<=200` and always returns FALSE. |  |
| S30 | R0 | a094 | FM | P3 | DOC | Example 3 header: Name before ID. |  |
| S31 | R0 | a095 | ME | P3 | PY | Replica does not print Product though FILTER range includes it; observation only. | HW? |
| S32 | R0 | a097 | TM | P2 | DOC (Excel, EXT) | A slicer cannot select nothing; say "filter leaves no rows". |  |
| S33 | R0 | a101 | IE | P2 | DOC | "hundreds" -> units of 100 thousand; remove stray comma (secondary FM). |  |
| S34 | R0 | a104 | IO | P3 | PY | Example 6: two expected counts below 5. |  |
| S47 | R0 | a114 | IO | P3 | DOC | Colour + size are two channels, not three. |  |
| S48 | R0 | a115 | IO | P3 | PY | Example 4 prose says unit price vs quantity; code plots revenue. | D13 |
| S158 | DL | a118 | IO | P3 | PY | Table is by quarter, not month. |  |
| S159 | DL | a120 | VD | P3 | PY (plotly 7.2.0) | Empty `go.Figure().layout` holds default `template`. |  |
| S160 | DL | a122 | IO | P1 | PY | Second insight_title call prints "of revenue" for quantity sums: Home 35% of units, 24% of revenue. |  |
| S161 | DL | a122 | TM | P3 | DOC | Okabe-Ito code ranks six colours, not eight. |  |
| S162 | DL | a126 | IO | P3 | DOC | Example 3 changes country, not segment. |  |
| S163 | DL | a128 | NE | P4 | PY | None (127 vs 128: first order 2 Jan; 1 Jan is the 128th empty day). | C5 |
| S164 | DL | a129 | IO | P3 | PY | Models differ between a126-a128 and a129-a133. |  |
| S165 | DL | a129 | IE | P3 | DOC (DAX, EXT) | COUNT counts non-blank values of any column type. | D19 |
| S166 | DL | a130 | IE | P1 | DOC (DAX, EXT) | ALL(Sales) removes filters on the expanded table incl. Products/Customers: denominator becomes grand total. | D19 |
| S167 | DL | a131 | IE | P1 | DOC (DAX, EXT) | PREVIOUSMONTH starts from first visible date (calendar start), returns blank on an unfiltered card; md:50 vs md:72 disagree. | D19,C8 |
| S168 | DL | a131 | IO | P3 | PY | Calendar frame covers 2025 only; md:17 says 2024-2025. |  |
| S169 | DL | a131 | IE | P2 | DOC (DAX, EXT) | TOTALYTD returns a value; DATESYTD returns the dates. | D19,C8 |
| S170 | DL | a131 | IE | P3 | DOC (DAX, EXT) | `/` by zero/blank gives infinity, not an error. | D19 HW? |
| S171 | DL | a133 | IO | P3 | PY | Six questions, not five. |  |
| S172 | DL | a136 | MC | P2 | DOC (DAX, EXT) | "Two forms with the same result" only when nothing else filters Products[category]. | D19 |
| S173 | DL | a139 | IO | P3 | PY | Third print, not second. | HW? |
| S174 | DL | a140 | IO | P3 | PY | Rules differ: cut-off 4.40 vs 4.444; align text and code. | C10 |
| S175 | DL | a141 | US | P3 | PY | 83 is hard-coded in the f-string; summary would not update. |  |
| S176 | DL | a143 | IO | P3 | PY | 99.797% (first split) is below 99.8%; say "about 99.8%". | C1 |
| S177 | DL | a143 | NE | P4 | PY | None required; optionally "to rounding": four-decimal leaves give 67,132.54. | C1 |
| S178 | DL | a144 | IO | P2 | PG | Q3 led 1996 and 1997; only 1998 moved to Q4. |  |
| S179 | DL | a144 | IO | P2 | PY | B's price equals the average (20): mix effect 0. |  |
| S180 | DL | a146 | IO | P3 | PY | Exposure windows differ (7.1 vs 7.9 months); noted not corrected. |  |
| S181 | DL | a147 | IO | P3 | DOC | Five steps = four conversions (0.7^4 = 24%). |  |
| S182 | DL | a148 | FM | P3 | DOC | Example 3 has no margin; wording only. | HW? |
| S183 | DL | a149 | IO | P2 | PY | Tiers sold 20.0, 21.6, 21.6 units/line; full price 19.2. |  |
| S184 | DL | a150 | IO | P3 | DOC | 18 to 32 is 1.8x: "nearly doubles". |  |
| S185 | DL | a152 | IO | P3 | PY | `range(24, 36)` measures only the third training year. |  |
| S186 | DL | a155 | IE | P2 | DOC | ROI rule: "stop if even the optimistic case does not cover"; fix "stop otherwise". | C10 HW? |
| S187 | DL | a158 | FM | P3 | DOC | "Day 158 does not teach" -> "later days". |  |
| S188 | DL | a160 | IO | P2 | DOC | 05/02/2025 readings are 5 February and 2 May. | D8 |
| S189 | DL | a160 | IO | P2 | PY | Header cleaner yields `amount_eur_`; add `.str.strip("_")`. |  |
| S190 | DL | a161 | NE | P4 | PG | None (unquoted names are case-insensitive). |  |
| S191 | DL | a162 | IO | P3 | PG | Block runs only FULL OUTER JOIN; EXCEPT claim unsupported by code. |  |
| S192 | DL | a163 | MC | P3 | PY | Pages of up to 10 items, 25 in all. |  |
| S193 | DL | a164 | NE | P4 | PY | None (generic float-tail example). |  |
| S194 | DL | a165 | IO | P2 | DOC (cron, EXT) + PY | `*/15` matches all four test times. |  |
| S195 | DL | a167 | ME | P2 | PG | Site has 1997 orders only in months 02, 05, 08, 11: LAG is 3 months back. | D4 |
| S196 | DL | a169 | IE | P2 | PY | Any sequential order telescopes to the same total; only the split changes. |  |
| S197 | DL | a170 | ME | P3 | PY | Reconcile dedupe-then-normalise vs normalise-first. | C10 |
| S198 | DL | a170 | IE | P2 | PY + PG | pandas `method="dense"` = DENSE_RANK; `method="min"` = RANK. | D12 |

### Engineer days (e*) (33)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S7 | R0 | e098 | IE | P2 | PY | Say int/str key merge raises ValueError (pandas 2.3.3), not empty matches. | VD:pandas-version |
| S12 | R0 | e106 | IO | P1 | PY | `offset=4` starts at the fifth record: 8, 7, 6, 5 (matches Example 2). |  |
| S49 | R0 | e111 | IO | P2 | PG | Sum stays equal in Example 3; only the per-status check catches the change. |  |
| S50 | R0 | e117 | ME | P2 | PG | Tie-breaker `order_id` cannot break ties when it is the partition key; use version_id DESC. |  |
| S204 | DL | e118 | IO | P3 | PY (matplotlib) | Line is a volume reference at 110 rows, not a rejection limit. | HW? |
| S205 | DL | e121 | NE | P4 | PY | None (order 3 inserted twice via INSERT OR REPLACE). |  |
| S206 | DL | e122 | IO | P3 | PY | Code handles only ETL_BATCH_SIZE. |  |
| S207 | DL | e122 | IO | P3 | PY | No mask function in code; only the Secret wrapper. |  |
| S208 | DL | e123 | IO | P3 | PY | Progress is only the final done counter. |  |
| S209 | DL | e126 | IO | P3 | PY | Three versions of order 5. |  |
| S210 | DL | e128 | MC | P3 | PY | 2 March loaded by 4 March run only when windowed. |  |
| S211 | DL | e128 | IO | P3 | PY | 4 March run rebuilds 1-4 March. | HW? |
| S212 | DL | e132 | IO | P3 | PY | Two invalid statuses: 80% valid. |  |
| S213 | DL | e132 | NE | P4 | PY | None (two uniqueness measures, both named). |  |
| S214 | DL | e133 | NE | P4 | PY | None (status rule not set to pass NaN; no effect here). | HW? |
| S215 | DL | e135 | ME | P2 | PG | Dedupe-then-filter loses valid (15,1,8.00); filter then dedupe. |  |
| S216 | DL | e137 | IO | P2 | PG | Totals differ by 80 (290.00 vs 210.00), not 100. |  |
| S217 | DL | e137 | TM | P3 | PG | Label the sign: diff = source minus target in Example 4. |  |
| S218 | DL | e140 | NE | P4 | SH (git 2.49.0) | None (same-second tie keeps printed order). | C4 |
| S219 | DL | e143 | IO | P3 | DOC | 2NF table must carry customer_city. |  |
| S220 | DL | e143 | IO | P3 | DOC | Example 6 block has one query. | HW? |
| S221 | DL | e145, e146 | IO | P3 | DOC | e145 Portugal vs e146 Germany for C003: align. | C10 |
| S222 | DL | e148 | ME | P2 | PY | Failed lookups should get an inferred member, not key 0. | HW? |
| S223 | DL | e151 | IO | P3 | PG | LIMIT 6 returns 4 rows. |  |
| S224 | DL | e153 | NE | P4 | SH (bash 3.2.57, zsh, dash) | None (script prints 1; 127 only under `bash -c`; dash 2). | C3 |
| S225 | DL | e154 | IE | P2 | SH + PY | umask clears bits (mode & ~umask): 666-077 = 600 as bits, arithmetic gives 567. |  |
| S226 | DL | e155 | IE | P2 | DOC (Docker Compose, EXT) | Short syntax `"80"` is valid (random host port); only the note's model rejects it. |  |
| S227 | DL | e157 | FM | P3 | DOC | Remove repeated phrase. | HW? |
| S228 | DL | e161 | FM | P3 | PY | Duplicate `log.handlers.clear()`. |  |
| S229 | DL | e164 | IE | P3 | DOC (Spark, EXT) | PySpark raises ValueError "Cannot convert column into bool"; "ambiguous truth values" is pandas wording. | D21 |
| S230 | DL | e165 | US | P2 | DOC (Spark, EXT) + PG | `/` always floating-point (DOUBLE for integers), not "decimal". | D21 |
| S231 | DL | e166 | IO | P3 | PG | Four join types counted (inner, left, left_anti, full). |  |
| S232 | DL | e167 | FM | P3 | DOC | "dictionary" -> "list". |  |

### Theory notes (42)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S13 | R0 | airflow-sensors | IE | P1 | DOC (Airflow, EXT) | AirflowSensorTimeout is not retried; retries cover other poke errors and do not reset the timeout. | D16 |
| S14 | R0 | airflow-variables | US | P3 | DOC (Airflow, EXT) | Default min_file_process_interval is 30 s; reword "every few seconds". | D16 |
| S25 | R0 | airflow-backfilling | VD | P2 | DOC (Airflow, EXT) | `--max-active-runs` on `dags backfill` exists only in Airflow 3. | D16 |
| S27 | R0 | airflow-dependencies | MC | P3 | DOC (Airflow, EXT) | Say "nine common" trigger rules; name one_done, all_skipped, all_done_setup_success. | D16 |
| S56 | TN | logical-operators | IE | P1 | PG | Without parentheses: category_id=1 OR (discontinued AND price<20): 13 rows vs 11. |  |
| S57 | TN | intro-to-sql | VD | P2 | PG | Site engine is PGlite reporting PostgreSQL 18.6, not 16. | D18 |
| S58 | TN | select | IE | P2 | PG | Bare output alias is accepted in GROUP BY; alias inside an expression fails. |  |
| S59 | TN | cross-join | TM | P3 | PG | Error text is `invalid reference to FROM-clause entry for table "a"`. |  |
| S60 | TN | full-outer-join | ME | P3 | PG | WHERE returns only unmatched rows of both sides (PARIS, FISSA), not all customers. |  |
| S61 | TN | in-not-in | IO | P1 | PG | Buchanan (5) has no orders: NOT IN / NOT EXISTS counts are 1 on site data. |  |
| S62 | TN | correlated-subqueries | IE | P3 | DOC | Window form repeats the above-average filter, not the max: not "the same idea". |  |
| S63 | TN | count-case-when | IE | P1 | PG | SUM with rows but no match = 0; no input rows = NULL (COUNT 0). |  |
| S64 | TN | case | IE | P2 | PG | `CASE WHEN false THEN 1/0 END` returns NULL; failing form is `WHEN x>5 THEN 1/0` over a table. |  |
| S65 | TN | cte-vs-subquery | MC | P2 | PG | Add exception: WITH inside a correlated subquery can use the outer alias. |  |
| S66 | TN | primary-foreign-keys | IO | P2 | PG | `ORDER BY 1::text, 2::text` sorts by constants; use real column refs. |  |
| S67 | TN | normalization | IE | P1 | PG | Violation search is `HAVING COUNT(DISTINCT ...) > 1`, expected 0 rows. |  |
| S68 | TN | date-time-functions | IE | P2 | PG | DATE_TRUNC returns timestamp only for timestamp input; date -> timestamptz. | D1 |
| S69 | TN | constraints | VD | P2 | PG | PG 18 accepts NOT NULL ... NOT VALID; contype legend adds n; template uses undeclared `cost` (secondary SE). | D3,D18 |
| S70 | TN | temporary-tables | MC | P2 | PG | ON COMMIT DROP staging works only inside one transaction. | D7 |
| S71 | TN | database-design | MC | P3 | PG | Example needs BEGIN/COMMIT; ASCII sketch has shippers/customers FK direction wrong (secondary). | D7 |
| S72 | TN | string-functions | MC | P3 | PG | Add ORDER BY to LIMIT 3 query. | D5 |
| S73 | TN | window-order-by | MC | P3 | PG | Add order_id tiebreaker to rows_frame window ordering. | D5 |
| S74 | TN | running-totals, row-number, ranking-within-groups | US | P2 | DOC | Replace nonexistent "question N" references with real question ids. |  |
| S75 | TN | row-number | MC | P3 | PG | Outer pagination query needs ORDER BY. | D5 |
| S76 | TN | first-value | MC | P2 | PG | Add product_id tiebreak to first-product answer (67 customers affected). | D5 |
| S77 | TN | join-cardinality | MC | P3 | PG | Add tiebreaker after `lines DESC` (25 orders have 4 lines). | D5 |
| S78 | TN | dbt-macros | VD | P2 | DOC (dbt, EXT) | `grants` config exists since dbt 1.2, not 1.7. |  |
| S79 | TN | dbt-jinja | ME | P2 | DOC (dbt, EXT) | `-- password: {{ env_var(...) }}` still renders the secret into compiled SQL. |  |
| S80 | TN | dbt-sources | IO | P3 | DOC (dbt, EXT) | Compiled SQL is `"northwind"."public"."customers"` when database is set. |  |
| S81 | TN | dbt-deployment | IE | P2 | DOC (dbt, EXT) | `nightly` comment excludes nothing; `--target ci` has no profile (dev, prod only). | HW? |
| S82 | TN | cloud-monitoring | IE | P2 | DOC (AWS, EXT) | numFailedTasks counts Spark tasks, not failed Glue jobs; use job-state events. |  |
| S83 | TN | etl-change-data-capture | IE | P2 | EXT (PostgreSQL logical decoding) | `pg_logical_slot_get_changes` text call needs a test_decoding slot; pgoutput is binary. |  |
| S84 | TN | etl-full-load | IE | P2 | PY (sqlite3) | `with conn:` opens no transaction before DDL; drop+rename is not atomic. |  |
| S85 | TN | etl-idempotency | IE | P2 | PY / PG | Decide skip before the claim or from RETURNING row count; EXISTS after claim is always true. |  |
| S86 | TN | spark-architecture | VD | P3 | DOC (Spark, EXT) | Mesos deprecated in 3.2, removed in 4.0. | D10 |
| S87 | TN | spark-sql | IE | P2 | PG + DOC (Spark, EXT) | PostgreSQL also case-sensitive and has no QUALIFY; DataFrame keeps all columns of both inputs. |  |
| S88 | TN | spark-transformations | IE | P2 | DOC (Spark, EXT) | Narrow = each input partition feeds at most one output partition (coalesce is narrow). | D10 |
| S89 | TN | dwh-architecture | MC | P3 | PG | Script has no BEGIN/COMMIT despite "one transaction". | D7 |
| S90 | TN | dwh-historical-data | SE | P2 | PG | Second CREATE TEMP TABLE dim_customer fails; as-of table has one version so filter returns all rows. |  |
| S91 | TN | dwh-star-schema | US | P2 | PG + DOC | Add REFERENCES/PK; PostgreSQL has no star-join operator. |  |
| S92 | TN | dwh-fact-tables | MC | P3 | PG | Add ORDER BY to accumulating-snapshot query. | D5 |
| S93 | TN | dwh-natural-keys | MC | P3 | PG | Add tie-breakers to composite-key query. | D5 |

### Guides (5)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S9 | R0 | exists-vs-in | NE | P4 | PG | None. Printed claim (only Fuller has NULL reports_to) is right; earlier entry self-corrected 2026-12-19. | C7 |
| S10 | R0 | date-functions-postgresql | IE | P2 | PG | DATE_TRUNC on a DATE returns timestamptz; add `::date` advice. | D1 |
| S15 | R0 | pivot-rows-to-columns | MC | P3 | PG | Add tiebreaker (`ORDER BY total DESC, ship_country`) or note USA/France/Germany tie at 13. | D5,D5b |
| S26 | R0 | rank-vs-dense-rank-vs-row-number | IE | P2 | PG | RANK gap = tie size - 1 (1,2,2,4), not tied-row count. | D12 |
| S28 | R0 | sql-for-excel-users | MC | P3 | PG | Add `, ship_country` tiebreaker or note the 13-order tie. | D5,D5b |

### Lessons (6)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S41 | R0 | string-functions | ME | P1 | PG | Example returns NULL for all 9 employees; use concat_ws(' ', ...). | D6 |
| S42 | R0 | joins | IE | P1 | PG | `JOIN b` without ON is a syntax error in PG; Cartesian product comes from comma join / CROSS JOIN (616 = 77 x 8). |  |
| S43 | R0 | indexes-explain | VD | P2 | PG | PG 18 skip scan can use (a,b) for WHERE b=? when a has few distinct values. | D18 |
| S44 | R0 | indexes-explain | NE | P4 | PG | None ("may" keeps it true); plan prints Index Scan on site data. | D9 |
| S45 | R0 | date-time | IE | P2 | PG | DATE_TRUNC on DATE returns timestamptz; annotate `-- (timestamp)` comment. | D1 |
| S46 | R0 | ddl-constraints | VD | P3 | PG | pg_constraint lists NOT NULL (contype n) on PG 18: order_details returns 8 rows. | D3,D18 |

### Patterns (21)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S99 | PR | anti-join | IE | P3 | PG | Plan is Hash Right Anti Join (hashes products, scans order_details); result same. | D9 |
| S100 | PR | consecutive-dates | IE | P2 | PG | Duplicates can also merge non-consecutive dates (false 4-row streak with UNION ALL). |  |
| S101 | PR | gaps-and-islands | IO | P2 | PG | Gaps query finds product_id gaps; order ids 10248-10347 have none. |  |
| S102 | PR | customers-without-orders | IE | P2 | PG | Only NOT EXISTS gives hash anti-join; printed LEFT JOIN form is Hash Right Join + Filter (PG 18). | D9,D18 |
| S103 | PR | unmatched-records | IO | P3 | PG | Right side is orders, not employees. |  |
| S104 | PR | month-over-month-growth | ME | P2 | PG | Orders exist in 12 of 36 months; LAG previous = 3-4 months back; join alt is NULL for all 12. | D4 |
| S105 | PR | month-over-month-growth | ME | P3 | PG | Solution measures revenue, alternatives freight: not comparable. |  |
| S106 | PR | moving-average | ME | P2 | PG | Full 3-row windows span 7-8 calendar months; RANGE '2 months' = own value. | D4 |
| S107 | PR | year-over-year-growth | ME | P2 | PG | Self-join YoY is NULL for all 12 months; yearly LAG is valid. | D4 |
| S108 | PR | conditional-aggregation | MC | P3 | PG | Add `, ship_country` (Mexico, Spain, UK tie at 5). | D5 |
| S109 | PR | earliest-latest-transactions | MC | P3 | PG | Add tiebreaker (BERGS and AROUT 586; 79 customers 0). | D5 |
| S110 | PR | find-duplicates | MC | P3 | PG | Add tiebreaker; email key keeps contact-name space (toy key). | D5 |
| S111 | PR | inactive-customers | MC | P3 | PG | Add tiebreaker (5 tied last-order dates). | D5 |
| S112 | PR | hierarchical-queries | MC | P3 | PG | CYCLE example needs ORDER BY. | D5 |
| S113 | PR | missing-records | MC | P3 | PG | Alternatives 1 and 2 need ORDER BY. | D5 |
| S114 | PR | remove-duplicates | MC | P3 | PG | RETURNING and final SELECT need ORDER BY. | D5 |
| S115 | PR | second-highest | MC | P3 | PG | DENSE_RANK query needs ORDER BY; index-only scan also needs visibility map (secondary US). | D5 |
| S116 | PR | self-referencing | MC | P3 | PG | Add tiebreakers; idx_employees_reports_to already exists in northwind.sql. | D5 |
| S117 | PR | pivot-report | IE | P2 | PG | crosstab needs its output column list declared; quarters query ties at 13 (secondary MC). | D5,D5b |
| S118 | PR | unmatched-records | MC | P3 | PG | Add ORDER BY; FULL JOIN works with several ANDed equality conditions (secondary US). | D5 |
| S119 | PR | top-n-per-group | MC | P3 | PG | Add tie-breaker inside LIMIT 3 (LATERAL) and in DENSE_RANK output. | D5 |

### Shortcuts (6)

| ID | Rnd | Source | Class | Pri | Verify | Expected printed correction | Tags |
|---|---|---|---|---|---|---|---|
| S35 | R0 | set-operators | SE | P1 | PG | Syntax line `WITH all AS` fails (reserved word); use e.g. `WITH combined AS`. | HW? |
| S36 | R0 | optimization | ME | P2 | PG | `order_id > 50` matches all 100 orders (ids start 10248); use a real last-seen id. | HW? |
| S37 | R0 | optimization | MC | P2 | PG | "(rolled back)" examples need BEGIN ... ROLLBACK. | D7 |
| S38 | R0 | window-functions | ME | P2 | PG | Top-10 has no unit_price ties; use data with a tie to show RANK vs DENSE_RANK. |  |
| S39 | R0 | subqueries | VD | P2 | PG | Derived-table alias optional from PG 16; keep alias for portability. | D2,D18 |
| S40 | R0 | strings | ME | P3 | PG | title_of_courtesy is NULL for all 9; `formal` shows leading space only. | D6 HW? |

## 4. Duplicates and related groups

A group is a defect (or defect family) reported more than once, on different sources or by different reports. The correction is made once per source, but the verification is shared.

| Group | Defect | Rows | Note |
|---|---|---|---|
| D1 | DATE_TRUNC on a DATE returns timestamptz, not timestamp | S10 (guide date-functions-postgresql), S45 (lesson date-time), S68 (note date-time-functions) | One PG check (`pg_typeof(date_trunc('month', DATE '1997-01-15'))`), three source edits. |
| D2 | Derived table alias optional from PostgreSQL 16 | S39 (shortcut subqueries), S134 (d043), S135 (d050) | Same claim in three sources. d050 is a duplicate of d043. One PG check. |
| D3 | pg_constraint lists NOT NULL (contype `n`) on PG 18 | S46 (lesson ddl-constraints), S69 (note constraints) | Also under D18. |
| D4 | Northwind has orders in only 12 of 36 months (month/year-over-month claims) | S104, S106, S107 (patterns), S195 (a167) | One data fact, four sources. Pattern sheets already state it; a167 caption states it. |
| D5 | No ORDER BY / tiebreaker so row order not fixed | S15, S28, S72, S73, S75, S76, S77, S92, S93, S108-S119 (shortcut/guide/note/pattern) | Largest family (about 25 rows). Correct by adding the tiebreaker the row names, or label the ordering as arbitrary. Check each with PG. |
| D5b | Shipper/country tie at 13 orders (USA, France, Germany) | S15 (guide pivot-rows-to-columns), S28 (guide sql-for-excel-users), S117 (pattern pivot-report) | Same data tie in three sources. |
| D6 | `title_of_courtesy` is NULL for all 9 employees | S40 (shortcut strings), S41 (lesson string-functions) | S41 is the user-visible failure (whole name NULL); S40 is only a displayed leading space. |
| D7 | Statements said to run in a transaction have no BEGIN/ROLLBACK | S37 (shortcut optimization), S70 (note temporary-tables), S71 (note database-design), S89 (note dwh-architecture) | Same pattern, four sources. |
| D8 | Two readings of a slash date swapped | S20 (d023), S188 (a160) | Same slip class on different days; not the same line. Separate edits. |
| D9 | Plan-shape claims that depend on EXPLAIN in PG 18 | S44, S99, S102 | S44 not an error; S99 and S102 are stated for the site engine. |
| D10 | Spark narrow vs wide definition and Mesos | S86, S88, plus unlisted e163 md:41 (candidate N1, section 7) | S88 is a note; the same definition appears in e163 with no row. |
| D12 | RANK vs DENSE_RANK | S26 (guide gap = tie size - 1), S198 (a170 pandas rank method) | Related, different claims. One PG/PY pair of runs covers both. |
| D13 | a115 reported twice (different claims) | S18 (`ax` plural error type), S48 (prose says unit price, code plots revenue) | Not duplicates of each other; same day file, edit together. |
| D16 | Airflow claims (not runnable here) | S13, S14, S25, S27 | All DOC only; Airflow not installed. |
| D18 | PostgreSQL 16 or 18 drift on a site that runs PG 18 via PGlite | S24, S39, S43, S46, S57, S69, S102, S134, S135 | Printed text was written for older PostgreSQL. Decide one policy: state the version rule, or update to PG 18 output. |
| D19 | DAX claims checked by documentation only | S165, S166, S167, S169, S170, S172 | DAX not installed. See TECHNICAL_CLAIM_VERIFICATION.md for a130, a131, a136. |
| D20 | pandas/NumPy version-specific wording (pandas 2.3.3, NumPy 2.5.5) | S142, S144, S146, S149, S150 | Error text and NA defaults change between versions; correct with `.venv-daily` output and name the version. |
| D21 | Spark claims (PySpark not installed) | S229, S230, plus e163/e166/e167 candidates | See claim register. |

Same source reported more than once: d037 (S130 wording, S131 row count), d069 (S144 n/a, S145 equality), a122 (S160 insight_title output, S161 eight-colour), a131 (S167-S170, four distinct claims, one wrongly copied by the converter), a143 (S176, S177), a170 (S197, S198), e128 (S210, S211), e132 (S212, S213), e137 (S216, S217), e143 (S219, S220), a129 (S164, S165), a144 (S178, S179), a160 (S188, S189), d050 (S135, S136).

## 5. Conflicts between reports

| ID | Rows | Conflict | Resolution state |
|---|---|---|---|
| C1 | S176, S177 | a143: converter TA06 said the source makes no product claim at the tree and that rounded leaves 3.0 and 55.85 give 67,020.0. The printed text (a143.md:198) does say "The four leaves multiply to 67,132.50". Reviewer HTA06 found the four-decimal leaves (3.0050, 55.8507) multiply to 67,132.54, and asked for the example title "four-decimal leaves" (fixed in the handwritten note). R5 re-ran the arithmetic with `.venv-daily` `-I`: `40*10*3.0050*55.8507 = 67132.5414`, `40*10*3.0*55.85 = 67020.0`, `26563.55/26617.50*100 = 99.797...`. | Both numbers are right; they describe different leaves. The printed statement is true for unrounded data values and approximate for the displayed four-decimal leaves. Row S177 stays Not an error; optional printed wording "to rounding". Converter's "no claim" was wrong about the printed line, harmless to the verdict. Same 67,132.50 total appears in a130.md:283 (Hardware share), consistent. |
| C2 | S138 | d053: converter copied "33.2"; reviewer HTC07 and HX3 found 33.25 (percentile_cont and percentile_disc, PGlite). Handwritten note says 33.25; printed still says 33.2. | Open in the printed source. Needs one PG re-run before correction. |
| C3 | S224 | e153: converter TE07 reported 127 as a difference; reviewers HTE07 and HX3 re-ran bash 3.2.57 as script, stdin, `--posix`, zsh: 1; only `bash -c` gives 127; dash 2. | Resolved to Not an error. |
| C4 | S218 | e140: TE06 filed the order as non-deterministic; HTE06 corrected the cause (git 2.49.0, same-second tie keeps printed order, 3 of 3 runs). | Resolved to Not an error. |
| C5 | S163 | a128: TA05 raised 128 vs 127; HTA05 showed both are right (first order 2 January). | Resolved to Not an error. |
| C6 | S130, S131 | d037: S130 was run (PGlite). S131 (row count unchanged by an extra GROUP BY column) is reviewer reasoning only; "no run is listed". | Unverified. Needs a PG run before any printed edit. |
| C7 | S9 | guide exists-vs-in: an earlier SOURCE_ISSUES entry wrongly said the CEO's reports_to is not NULL; corrected 2026-12-19 (later UPDATE sets Nancy to report to 2; only Fuller is NULL). | Resolved; printed guide is right. Row kept so it is not raised again. |
| C8 | S167, S169 | a131 disagrees with itself: md:50 says PREVIOUSMONTH uses the "last visible date", md:72 (syntax table) says first visible date; md:427 says TOTALYTD returns a set of dates, md:72 table says it evaluates an expression over DATESYTD. | Documentation sides with the tables. Printed prose md:50 and md:427 to correct. Handwritten note states the documented behaviour. DAX not run. |
| C10 | S147, S174, S186, S197, S221 | Internal or cross-day contradictions: d075 order of cleaning steps; a140 4.40 vs 4.444 cut-off; a155 "stop if" vs "stop otherwise"; a170 dedupe order (md:16 vs md:283); e145 vs e146 C003 country. | Each needs an owner decision on which statement wins; handwritten notes follow one side. No run needed except a140 (PY). |
| C16 | S140 | d063: converter and reviewer say not confirmed, cannot be re-run without a browser, not a found error. | R5 added the NumPy rule and flagged ambiguity; still unexecuted in Pyodide. See claim register. |

Also checked: no case where two reports give opposing verdicts on the same fact without a recorded resolution, other than C2 (open) and C6 (unverified).

## 6. Prioritised correction backlog

Printed edits need owner approval (not authorized in this phase). Order: P1, then P2 grouped by verification so one run covers a group, then P3 batches. P4 rows need no edit.

### P1 (14)

| ID | Source | Class | Verify | Verification requirement before editing |
|---|---|---|---|---|
| S12 | e106 | IO | PY | PY: print the list slice for offset=4 (8,7,6,5). |
| S13 | airflow-sensors | IE | DOC (Airflow, EXT) | DOC: Airflow sensor timeout vs retries (docs/code); Airflow not installed. Owner to confirm. |
| S16 | a110 | IE | PY (scipy) | PY: `scipy.stats.linregress` and shuffle test on the weekly series (re-run). |
| S29 | a092 | IE | DOC (Excel, EXT) | DOC: Excel not installed; logical-vs-number ordering rule; replicate in pandas where possible. |
| S35 | set-operators | SE | PG | PG: `WITH all AS (SELECT 1) SELECT * FROM all` must fail with `syntax error at or near "all"`. |
| S41 | string-functions | ME | PG | PG: `title_of_courtesy || ' ' || ...` returns NULL for 9 rows; `concat_ws` returns names. |
| S42 | joins | IE | PG | PG: `JOIN b` without ON errors; `FROM products, categories` count 616. |
| S56 | logical-operators | IE | PG | PG: count with and without parentheses (13 vs 11). |
| S61 | in-not-in | IO | PG | PG: NOT IN / NOT EXISTS counts (1 and 1); Buchanan has no orders. |
| S63 | count-case-when | IE | PG | PG: SUM over matched/unmatched/no rows; COUNT. |
| S67 | normalization | IE | PG | PG: `HAVING COUNT(DISTINCT category_id) > 1` returns 0 rows. |
| S160 | a122 | IO | PY | PY: `.venv-daily -I` re-run of Example 5 (units vs revenue shares 35% / 24%). |
| S166 | a130 | IE | DOC (DAX, EXT) | DOC only: Microsoft Learn ALL, SQLBI expanded tables; DAX not installed. See claim register. |
| S167 | a131 | IE | DOC (DAX, EXT) | DOC only: Microsoft Learn PREVIOUSMONTH; DAX not installed. See claim register. |

### P2 grouped by verification

**PG only (re-run on northwind.sql in PGlite, record version and output) (38):** S10, S23, S24, S26, S36, S37, S38, S39, S43, S45, S49, S50, S57, S58, S64, S65, S66, S68, S69, S70, S76, S90, S100, S101, S102, S104, S106, S107, S117, S131, S133, S134, S135, S138, S178, S195, S215, S216

**PY only (`./.venv-daily/bin/python -I`, name the pandas/NumPy/matplotlib version in the correction) (15):** S7, S11, S17, S18, S19, S22, S84, S144, S145, S149, S179, S183, S189, S196, S222

**DOC only or external runtime not installed (cite documentation; do not label as executed) (21):** S20, S25, S32, S33, S74, S78, S79, S81, S82, S83, S87, S88, S91, S140, S169, S172, S186, S188, S194, S226, S230

**Mixed runtimes (3):** S85, S198, S225

### P3 (94) batches

1. Ordering family D5: add the named tiebreaker or label as arbitrary; one PG re-run per query.
2. Prose-vs-code count and wording slips (IO/FM/TM, mostly PY or DOC): edit text to match the printed code; no run if the printed output already shows it.
3. Minor version wording (VD): name the version.
4. Cosmetic: S8, S21, S30, S182, S187, S227, S228, S232.

### P4 (12): no printed edit

S9, S44, S132, S163, S177, S190, S193, S205, S213, S214, S218, S224. Kept so the point is not raised again.

### Verification summary per backlog item

- PGlite: `frontend/public/data/northwind.sql`, PGlite 0.5.10 reports PostgreSQL 18.6. Record the query, version and rows.
- Python: `./.venv-daily/bin/python -I`. Record the library versions.
- bash: `/bin/bash` 3.2.57 (script file, not `bash -c`); name git/dash/zsh versions if cited.
- DOC only rows must stay labelled documentation-only in the correction message; none may be recorded as executed.
- A correction in a printed source requires its handwritten counterpart to be re-checked (sourceHash gate in the handwritten review flow); both live in different trees.

## 7. Candidates found outside SOURCE_ISSUES (not counted above)

| ID | Source | Observation | Needed |
|---|---|---|---|
| N1 | day:e163 md:41 | "Narrow when each output partition depends on one input partition" uses the same imprecise definition as S88 (`coalesce`, `union` merge or pass through partitions). "Number of stages is one more than the number of shuffles in a job" holds for the usual case; reused or skipped stages, broadcast exchanges and adaptive query execution change what the Spark UI shows. | Spark docs; see claim register. Class IE/US, P3. |
| N2 | day:a130 md:29 | "`ALL(Sales)` clears the fact table" is loose next to the correction made for md:426: it also clears filters on related dimension tables. | DAX docs; with S166. |
| N3 | day:d084 md:18 | "Pandas chooses int64 and float64 by default"; related to d063 (S140) but a different claim (pandas inference, not NumPy default). Not assessed. | Reference to confirm. |
## Appendix A. Printed and handwritten paths for non-day sources

Relative to `frontend/src/site/content/`.

| Source | Printed file | Handwritten file |
|---|---|---|
| guide:exists-vs-in | concepts/exists-vs-in.md | handwritten/guide/exists-vs-in.ts |
| guide:date-functions-postgresql | concepts/date-functions-postgresql.md | handwritten/guide/date-functions-postgresql.ts |
| note:airflow-sensors | notes/airflow/airflow-sensors.md | handwritten/note/airflow-sensors.ts |
| note:airflow-variables | notes/airflow/airflow-variables.md | handwritten/note/airflow-variables.ts |
| guide:pivot-rows-to-columns | concepts/pivot-rows-to-columns.md | handwritten/guide/pivot-rows-to-columns.ts |
| note:airflow-backfilling | notes/airflow/airflow-backfilling.md | handwritten/note/airflow-backfilling.ts |
| guide:rank-vs-dense-rank-vs-row-number | concepts/rank-vs-dense-rank-vs-row-number.md | handwritten/guide/rank-vs-dense-rank-vs-row-number.ts |
| note:airflow-dependencies | notes/airflow/airflow-dependencies.md | handwritten/note/airflow-dependencies.ts |
| guide:sql-for-excel-users | concepts/sql-for-excel-users.md | handwritten/guide/sql-for-excel-users.ts |
| shortcut:set-operators | shortcuts/set-operators.json | handwritten/shortcut/set-operators.ts |
| shortcut:optimization | shortcuts/optimization.json | handwritten/shortcut/optimization.ts |
| shortcut:window-functions | shortcuts/window-functions.json | handwritten/shortcut/window-functions.ts |
| shortcut:subqueries | shortcuts/subqueries.json | handwritten/shortcut/subqueries.ts |
| shortcut:strings | shortcuts/strings.json | handwritten/shortcut/strings.ts |
| lesson:string-functions | lessons/12-string-functions.md | handwritten/lesson/string-functions.ts |
| lesson:joins | lessons/07-joins.md | handwritten/lesson/joins.ts |
| lesson:indexes-explain | lessons/17-indexes-explain.md | handwritten/lesson/indexes-explain.ts |
| lesson:date-time | lessons/13-date-time.md | handwritten/lesson/date-time.ts |
| lesson:ddl-constraints | lessons/16-ddl-constraints.md | handwritten/lesson/ddl-constraints.ts |
| note:logical-operators | notes/fundamentals/logical-operators.md | handwritten/note/logical-operators.ts |
| note:intro-to-sql | notes/fundamentals/intro-to-sql.md | handwritten/note/intro-to-sql.ts |
| note:select | notes/fundamentals/select.md | handwritten/note/select.ts |
| note:cross-join | notes/joins/cross-join.md | handwritten/note/cross-join.ts |
| note:full-outer-join | notes/joins/full-outer-join.md | handwritten/note/full-outer-join.ts |
| note:in-not-in | notes/subqueries/in-not-in.md | handwritten/note/in-not-in.ts |
| note:correlated-subqueries | notes/subqueries/correlated-subqueries.md | handwritten/note/correlated-subqueries.ts |
| note:count-case-when | notes/aggregations/count-case-when.md | handwritten/note/count-case-when.ts |
| note:case | notes/fundamentals/case.md | handwritten/note/case.ts |
| note:cte-vs-subquery | notes/ctes/cte-vs-subquery.md | handwritten/note/cte-vs-subquery.ts |
| note:primary-foreign-keys | notes/advanced-sql/primary-foreign-keys.md | handwritten/note/primary-foreign-keys.ts |
| note:normalization | notes/advanced-sql/normalization.md | handwritten/note/normalization.ts |
| note:date-time-functions | notes/advanced-sql/date-time-functions.md | handwritten/note/date-time-functions.ts |
| note:constraints | notes/advanced-sql/constraints.md | handwritten/note/constraints.ts |
| note:temporary-tables | notes/advanced-sql/temporary-tables.md | handwritten/note/temporary-tables.ts |
| note:database-design | notes/advanced-sql/database-design.md | handwritten/note/database-design.ts |
| note:string-functions | notes/advanced-sql/string-functions.md | handwritten/note/string-functions.ts |
| note:window-order-by | notes/window-functions/window-order-by.md | handwritten/note/window-order-by.ts |
| note:running-totals | notes/window-functions/running-totals.md | handwritten/note/running-totals.ts |
| note:row-number | notes/window-functions/row-number.md | handwritten/note/row-number.ts |
| note:ranking-within-groups | notes/window-functions/ranking-within-groups.md | handwritten/note/ranking-within-groups.ts |
| note:first-value | notes/window-functions/first-value.md | handwritten/note/first-value.ts |
| note:join-cardinality | notes/joins/join-cardinality.md | handwritten/note/join-cardinality.ts |
| note:dbt-macros | notes/dbt/dbt-macros.md | handwritten/note/dbt-macros.ts |
| note:dbt-jinja | notes/dbt/dbt-jinja.md | handwritten/note/dbt-jinja.ts |
| note:dbt-sources | notes/dbt/dbt-sources.md | handwritten/note/dbt-sources.ts |
| note:dbt-deployment | notes/dbt/dbt-deployment.md | handwritten/note/dbt-deployment.ts |
| note:cloud-monitoring | notes/cloud/cloud-monitoring.md | handwritten/note/cloud-monitoring.ts |
| note:etl-change-data-capture | notes/etl/etl-change-data-capture.md | handwritten/note/etl-change-data-capture.ts |
| note:etl-full-load | notes/etl/etl-full-load.md | handwritten/note/etl-full-load.ts |
| note:etl-idempotency | notes/etl/etl-idempotency.md | handwritten/note/etl-idempotency.ts |
| note:spark-architecture | notes/spark/spark-architecture.md | handwritten/note/spark-architecture.ts |
| note:spark-sql | notes/spark/spark-sql.md | handwritten/note/spark-sql.ts |
| note:spark-transformations | notes/spark/spark-transformations.md | handwritten/note/spark-transformations.ts |
| note:dwh-architecture | notes/warehousing/dwh-architecture.md | handwritten/note/dwh-architecture.ts |
| note:dwh-historical-data | notes/warehousing/dwh-historical-data.md | handwritten/note/dwh-historical-data.ts |
| note:dwh-star-schema | notes/warehousing/dwh-star-schema.md | handwritten/note/dwh-star-schema.ts |
| note:dwh-fact-tables | notes/warehousing/dwh-fact-tables.md | handwritten/note/dwh-fact-tables.ts |
| note:dwh-natural-keys | notes/warehousing/dwh-natural-keys.md | handwritten/note/dwh-natural-keys.ts |
| pattern:anti-join | patterns/anti-join.md | handwritten/pattern/anti-join.ts |
| pattern:consecutive-dates | patterns/consecutive-dates.md | handwritten/pattern/consecutive-dates.ts |
| pattern:gaps-and-islands | patterns/gaps-and-islands.md | handwritten/pattern/gaps-and-islands.ts |
| pattern:customers-without-orders | patterns/customers-without-orders.md | handwritten/pattern/customers-without-orders.ts |
| pattern:unmatched-records | patterns/unmatched-records.md | handwritten/pattern/unmatched-records.ts |
| pattern:month-over-month-growth | patterns/month-over-month-growth.md | handwritten/pattern/month-over-month-growth.ts |
| pattern:moving-average | patterns/moving-average.md | handwritten/pattern/moving-average.ts |
| pattern:year-over-year-growth | patterns/year-over-year-growth.md | handwritten/pattern/year-over-year-growth.ts |
| pattern:conditional-aggregation | patterns/conditional-aggregation.md | handwritten/pattern/conditional-aggregation.ts |
| pattern:earliest-latest-transactions | patterns/earliest-latest-transactions.md | handwritten/pattern/earliest-latest-transactions.ts |
| pattern:find-duplicates | patterns/find-duplicates.md | handwritten/pattern/find-duplicates.ts |
| pattern:inactive-customers | patterns/inactive-customers.md | handwritten/pattern/inactive-customers.ts |
| pattern:hierarchical-queries | patterns/hierarchical-queries.md | handwritten/pattern/hierarchical-queries.ts |
| pattern:missing-records | patterns/missing-records.md | handwritten/pattern/missing-records.ts |
| pattern:remove-duplicates | patterns/remove-duplicates.md | handwritten/pattern/remove-duplicates.ts |
| pattern:second-highest | patterns/second-highest.md | handwritten/pattern/second-highest.ts |
| pattern:self-referencing | patterns/self-referencing.md | handwritten/pattern/self-referencing.ts |
| pattern:pivot-report | patterns/pivot-report.md | handwritten/pattern/pivot-report.ts |
| pattern:top-n-per-group | patterns/top-n-per-group.md | handwritten/pattern/top-n-per-group.ts |
