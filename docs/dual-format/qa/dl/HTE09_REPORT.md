# QA report: HTE09, batch daily-engineer-09 (round DL)

Reviewer label: HTE09. Converter: TE09. Date: 2026-12-24.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e163, e164, e165, e166, e167, e169, e170 and e171. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 5 days are published: e163, e164, e166, e169, e171.
- 3 days have changes requested and stay `review`:
  - e165: 4 defects. Two are content defects and two are visual (a PDF out-of-page line and a 5 px overflow at 390 px).
  - e167: 1 content defect. Its visual review passed.
  - e170: 1 content defect. Its visual review passed.
- All 6 defects are [minor]. No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE09`). Each day has a "Content:" line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e163 | Spark fundamentals | passed | passed | published | none |
| e164 | DataFrame transformations | passed | passed | published | none |
| e165 | Spark SQL | changes-requested | changes-requested | review | 2 content + 2 visual, all [minor] |
| e166 | joins, partitions, shuffles | passed | passed | published | none |
| e167 | reading and writing with PySpark | changes-requested | passed | review | 1 [minor] |
| e169 | SQL interview practice | passed | passed | published | none |
| e170 | Python interview practice | changes-requested | passed | review | 1 [minor] |
| e171 | pipeline design and modelling interviews | passed | passed | published | none |

## Defects (for the lead to fix)

1. **e165** windows / diagram "A window is a wide operation" (`e165.ts:197-219`):
   - node `many` | label `"one partition per key"` | label `"each key on 1 partition"` [minor];
   - same diagram, `desc` | "so the work is spread over as many partitions as there are keys." | "so all rows of a key meet on one partition and the partitions run in parallel." [minor].

   Spark hash-partitions the rows into `spark.sql.shuffle.partitions` partitions (200 by default), so one partition can hold several keys. The lesson says "Spark shuffles by the `PARTITION BY` columns" and, in Example 3, "so that each category sits on one partition". It never says one partition per key. This is one defect with two strings.
2. **e165** example-1 / prose (`e165.ts:279`) | "Today's SQL examples use the 12 orders of Day 163 with an `order_date`." | "Today's SQL examples reuse Day 163's orders: all 12 with an `order_date` here, the first 9 in Examples 2 and 5, the first 5 in Example 4, and all 12 without dates in Example 3." [minor]. The sentence is broader than the data: Examples 2 and 5 use 9 orders, Example 4 uses 5, and Example 3 has no `order_date`.
3. **e165, visual.** two-languages / compare, right side "DataFrame API" (`e165.ts:148`) | one code span `` `orders.filter(F.col("amount") >= 30).groupBy("category").agg(F.sum("amount").alias("total"))` `` | three code spans `` `orders.filter(F.col("amount") >= 30)` `.groupBy("category")` `.agg(F.sum("amount").alias("total"))` `` [minor].
   - The PDF JSON records `outOfPage` on p4: `30).groupBy("category").agg(F.sum("amoun`.
   - After `>= ` the token runs for 58 characters with no break.
   - HX1 fixed the same pattern in `note:cloud-object-storage` by splitting the span.
4. **e165, visual.** temp-views / callout (definition) (`e165.ts:103`) | title `` "`df.createOrReplaceTempView(\"orders\")`" ``, md "Registers a **name in the current session** …" | title `"Temporary view"`, md "`` `df.createOrReplaceTempView(\"orders\")` `` registers a **name in the current session** that refers to the DataFrame's **plan**. Nothing is copied or computed; it stays lazy. `` `spark.sql(...)` `` returns a **DataFrame**, which still runs only when an action asks." [minor].
   - The mobile DOM JSON flags a 5 px horizontal overflow on e165 at 390 px, in light and dark. The other 7 days are clean.
   - Callout titles render as plain text in `.vn-callout-title` (`components/vnotes/blocks/NoteBlockView.tsx:71`). The style is handwriting at 1.2rem, with no `overflow-wrap`. This 38-character title, literal backticks included, therefore cannot wrap.
   - On this page it is the only unbreakable run inside an element that does not wrap. Inline code (`.vn-ic`) and glossary terms use `overflow-wrap: anywhere`, the diagram labels pass the static check, and the compare side titles are short.
   - The pattern and the fix are the same as d084's side title (HTC11).
   - The scan does not name the element, so this cause is likely but not proven. Lead: confirm with the DOM scan after the fix.
5. **e167** syntax / code annotation on `SRC[0]` line 17 (`e167.ts:213`) | "One partition per date: one file per directory." | "All rows of a date in one partition: one file per directory." [minor]. `repartition("order_date")` hash-partitions into `spark.sql.shuffle.partitions` partitions, so one partition can hold several dates. The lesson says it "groups all rows of a date into one partition", and the note's own small-files table (`e167.ts:183`) already uses that wording.
6. **e170** example-3 / diagram "5 rows: 2 good, 3 quarantined", `desc` (`e170.ts:303`) | "Rows 1 (ana, 19.99) and 4 (cy, 30.00) are good and are totalled per customer." | "Orders 1 (ana, 19.99) and 4 (cy, 30.00), on lines 2 and 5, are good and are totalled per customer." [minor]. The same desc then says "line 4 has no customer", so "4" names both a good row (order 4, on line 5) and a quarantined row (line 4, order 3). The desc is the diagram's screen-reader text.

## Source issues for SOURCE_ISSUES.md (Round DL)
TE09's four source issues were checked. None was copied wrong into a note.
- **e164 Common mistakes, "ambiguous truth values":** that is pandas' wording. The note says only "an error", which is correct. In PySpark the unparenthesised `F.col("a") > 1 & F.col("b") == 2` is a chained comparison. It calls `bool()` on a Column, which raises a ValueError: "Cannot convert column into bool: please use '&' for 'and', '|' for 'or', '~' for 'not' …". This is documented PySpark 3.5/4.0 behaviour; it was not run.
- **e165 Built-in functions, "`/` returns a decimal in Spark":** Spark's documented `/` always does floating-point division, so integer operands give a DOUBLE (7 / 2 = 3.5). The note says "a fractional result", which is correct.
- **e166 Example 1 intro omits `full`:** the query and the prose count `full` (6 rows). The note does not repeat the intro's list, and its diagram caption gives all four counts.
- **e169 reduced Northwind:** the site data has 100 orders, not the classic 830. The note labels it "the site's Northwind database". Every printed number matches the site data (re-run).
- **New, minor, not copied:** e167 Example 5 says the save modes are "simulated on a dictionary", but the code uses a list. The note correctly says "a list".

## Converter "points for QA", checked
- **PySpark shown only as text:** confirmed in all 8 days. Every PySpark block is a plain `code` block captioned "shown as text" or "not run". No PySpark output is presented as executed. The outputs are captioned "Output shown in the lesson", and they come from the pandas, SQL or pure-Python equivalents, which I re-ran.
- **Derived dataframes on input rows:**
  - e164 Example 2 (kept 1, 2, 7, 8, 12; rejected 5, 6, 10) and Example 4 (nulls on orders 1 and 4);
  - e167 Example 1 (nulls on 1002 amount, 1004 customer and 1005 date);
  - e170 Example 4 (kept column).

  Each is derived correctly from the code's input, the highlight indices (0-based) point at the intended cells, and each caption ties it to the printed counts.
- **`provenance: "real"` diagrams:** every value was checked against the printed or re-run output.
  - e163 shuffle placement: 4/2/2/3/1, after p0 empty.
  - e164 partials: 55/75, 40/70, 150/12/18, 7 moved.
  - e166 joins, broadcast (50 rows per partition), coalesce.
  - e167 layout.
  - e170 CSV and retry.
  - e171 checkpoint lanes and reconciliation.
- **e171 syntax section taught as the architecture sketch:** accepted. It keeps the printed sketch verbatim, redraws it as an `architecture` diagram, and adds the fact-table SQL and the glossary.
- **e171 claim that a plain `INSERT` rerun fails on the primary key:** re-run in PGlite. It fails with `duplicate key value violates unique constraint "fact_payment_pkey"`, so the claim is correct and it accounts for the key.
- **e165 ANSI compare titles:** short ("ANSI mode on" / "ANSI mode off"). Tones: on = result, off = warning. The content is consistent with the tones.
- **e167 comparison rows (CSV/JSON vs Parquet):** correct additions. Row formats read every column and every row. Parquet prunes columns and skips blocks by min/max.
- **e166 comparison column title `` `repartition(n)` / `repartition(n, "col")` ``:** the DOM JSON shows overflow 0 for e166 at 390 px, in light and dark. It passes.
- **Walkthrough ranges:** the new examples have no overlap, no range that starts or ends on a blank line, and the last statement is always covered (script).
  - e163: gap at line 11 (`after = ...`), not an error.
  - e164: gap at line 7 (`partials = []`), not an error.
- **e169 low drawn count (3):** accepted. It has 9 visual blocks, including comparison grids and three run examples.

## Checks run
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e16[3-79]|day:e17[01]"`. It passed with 64 tests before review, and again after the review fields were written.
- **Static and PDF checks:** `TN_LABEL=daily-engineer-09 TN_IDS=day/e163,…,day/e171 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. 18 passed.
  - Static JSON: 0 broken references, 0 label lines over 24 characters, 0 crowded diagrams. Drawn diagrams per day: 8, 9, 7, 6, 6, 3, 6, 6.
  - PDF JSON: no missing heading, no missing code line, no overlaps and no blank page. One `outOfPage`, on e165 p4 (defect 3). Pages per day: 22, 20, 18, 18, 16, 13, 16, 15.
- **DOM JSON:** `qa/tn/daily-engineer-09-visual-desktop.json` and `-visual-mobile.json`, at 1280 and 390 px, light and dark. That is 32 page views.
  - Desktop: `bad` is empty.
  - Mobile: `bad` holds only `e165: horizontal overflow 5px`, in light and dark (defect 4).
  - Every view has HTTP 200 and switcher 1.
  - No SVG is empty, clipped or overlapping.
  - Every view has one h1 and no heading skips.
  - No contrast flags and 0 console errors.
- **Content:**
  - I read every source and its note side by side, in full.
  - The gate confirmed that all source fences appear verbatim: 14, 21, 19, 12, 13, 11, 11 and 12. There is no `omittedCode`.
  - A script printed every annotation and walkthrough range next to the code lines it points at (bundled notes via esbuild). This found no line slips.
- **Re-runs:**
  - All 30 source `python run` blocks, with `./.venv-daily/bin/python -I`: 30/30 match the printed output.
  - All 20 source `sql run` blocks, in PGlite (`frontend/node_modules/@electric-sql/pglite`), with `public/data/northwind.sql` loaded for e167 Example 6 and the e169 blocks: 20/20 match.
  - The 3 added cpython examples (e163, e164, e170): match.
  - The 5 added PGlite examples (e165 ×1, e169 ×3, e171 ×1): verified by the gate.
  - Northwind facts for e169:
    - 12 quarters, 1996-01 to 1998-12, with no gap;
    - customers with no order: FISSA and PARIS;
    - 100 orders in the site data.
- **Spark claims:** Spark cannot run here. The claims were checked against documented semantics, assuming Spark 3.5/4.0:
  - `local[*]`;
  - `Exchange` and the stage count;
  - Murmur3 hashing;
  - the 10 MB broadcast threshold, 200 shuffle partitions and AQE on by default since 3.2;
  - ANSI mode on by default from 4.0, and `/` as floating-point division;
  - the warning for a window without a partition;
  - temp and `global_temp` view scope;
  - the default read and save modes, `multiLine`, `partitionOverwriteMode=dynamic`, and Java 17+ for Spark 4.

## Engine observation (not a note defect)
Callout titles render as plain text (`NoteBlockView.tsx:71`), so backticks in a callout title show literally. 23 handwritten notes use backticks in callout titles; in this batch: e163 "`show()` defaults", e164 "`if df["a"] == 1:` is an error", e165 (defect 4). This is the same class as PARKED item 10 (raw markdown in SVG labels). It is reported for the lead and does not fail a note. Defect 4 fails e165 only for the overflow.

## Limitations
- No screenshots, as the round requires. Pixel-level rendering is not checked: label placement inside SVGs, and edges routed through nodes.
- The cause of e165's 5 px overflow is inferred from the CSS and the content. The DOM JSON does not name the element.
- PySpark is never executed. All Spark behaviour was checked against documentation (Spark 3.5/4.0), not run.
