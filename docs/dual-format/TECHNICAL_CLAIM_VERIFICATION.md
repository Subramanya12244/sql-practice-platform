# Technical claim verification register

Phase G of the renderer-hardening brief (`RENDERER_BRIEF.md`). Author: agent R5, 2026-12-24. Scope: DAX a130, a131, a136; Spark e163, e164, e165, e166, e167; browser integer width d063. Printed lessons and notes were not edited. e165 and e167 are in HX4's active review set: they were read only, and no change to them is proposed beyond the records below.

Rules used: a status is "Executed and verified" or "Executed and contradicted" only when R5 ran something that tests the claim. A native run that does not test the claim is recorded as "actual (not a test of the claim)". Documentation was not browsed; references are URLs R5 knows. Where R5 is not sure of an exact page or anchor, the entry says "reference to confirm". No DAX engine, no Spark, no JVM and no Pyodide was installed or downloaded.

## 1. Environment (all that was available)

| Item | Value |
|---|---|
| Host | macOS, Darwin arm64 (`uname -sm`: Darwin arm64) |
| Native Python | `./.venv-daily/bin/python -I`, Python 3.14.6, NumPy 2.5.5, 64-bit |
| PGlite | 0.5.10; `version()` reports `PostgreSQL 18.6 (PGlite 0.5.10) on wasm32-unknown-emscripten ... 32-bit` (run with node v26.12.0 from `frontend/node_modules/@electric-sql/pglite`) |
| Pyodide | Not available locally. The site loads Pyodide `v0.29.5` from `cdn.jsdelivr.net/pyodide/v0.29.5/full/` (found in `frontend/src`). No `pyodide` package in `frontend/node_modules`, no `pyodide.asm.wasm`, `pyodide-lock.json` or `python_stdlib.zip` found under the project (search depth 6). The `dist-site-*/assets/pyodide.worker-*.js` files are only the site's worker wrapper. |
| DAX / Power BI / Analysis Services | Not installed |
| Spark / PySpark / JVM | Not installed |
| Network | Not used |

## 2. Summary

| ID | Day | Claim (short) | Status |
|---|---|---|---|
| G1 | a130 | `ALL(Sales)` leaves the denominator filtered when filters sit on `Products` | Requires source correction (documentation verified only; not executed) |
| G2 | a130 | A column filter in `CALCULATE` replaces the filter on that column | Documentation verified only |
| G3 | a130 | `FILTER(Sales, ...)` iterates the rows visible in the current context | Documentation verified only |
| G4 | a131 | On a card with no date filter `PREVIOUSMONTH` uses the last visible date | Requires source correction (documentation verified only) |
| G5 | a131 | `TOTALYTD` returns a set of dates | Requires source correction (documentation verified only) |
| G6 | a131 | `/` by a blank previous value gives an error | Requires source correction (minor; documentation to confirm) |
| G7 | a136 | Column condition and `FILTER(Products, ...)` give "the same result" | Requires source correction (documentation verified only) |
| G8 | e163 | Number of stages = number of shuffles + 1 | Version-dependent (documentation) |
| G9 | e163 | Spark hashes with Murmur3 (model uses CRC32) | Documentation verified only |
| G10 | e163 (note only) | `local[*]` = one worker thread per logical core | Documentation verified only |
| G11 | e164 | Unparenthesised `&` gives "an error about ambiguous truth values" | Requires source correction (Python parse step Executed and verified with a stub; Spark behaviour documentation only) |
| G12 | e164 | `col == None` gives null; `between` inclusive; `count("*")` vs `count(col)` | Documentation verified only |
| G13 | e165 | `/` "returns a decimal in Spark" | Requires source correction (Spark half documentation only; PostgreSQL half Executed and verified) |
| G14 | e165 | ANSI mode on by default from Spark 4.0 | Version-dependent (documentation) |
| G15 | e165 | A window without `PARTITION BY` moves rows to one partition and Spark warns | Documentation verified only |
| G16 | e166 | Broadcast threshold 10 MB, `shuffle.partitions` 200, AQE on by default | Version-dependent (documentation) |
| G17 | e167 | `PERMISSIVE` default, `errorifexists` default, `partitionOverwriteMode`, Java 17+ | Version-dependent (documentation) |
| G18 | e167 | Save modes "simulated on a dictionary" | Requires source correction (printed code uses a list; reviewer reading, not run by R5) |
| G19 | d063 | Browser Python's default integer is `int32` | Requires external runtime (Pyodide in a browser); documentation consistent for wasm32 only |

Counts by status (primary status per claim; 19 claims):

| Status | Claims | IDs |
|---|---|---|
| Executed and verified | 0 | (G11 and G13 each contain a small executed part, stated in the entry; their primary status is Requires source correction) |
| Executed and contradicted | 0 | |
| Documentation verified only | 6 | G2, G3, G9, G10, G12, G15 |
| Version-dependent | 4 | G8, G14, G16, G17 |
| Requires external runtime | 1 | G19 |
| Blocked | 0 | |
| Requires source correction | 8 | G1, G4, G5, G6, G7, G11, G13, G18 |

DAX and Spark engines were never run, so no claim about DAX or Spark behaviour is executed.

Do not confuse "Requires source correction" with "executed contradiction". For G1, G4, G5, G6, G7, G11, G13, G18 the printed statement disagrees with documentation or with the lesson's own text; the disagreement was not demonstrated by running DAX or Spark.

---

## 3. DAX (a130, a131, a136)

Common data for all DAX claims: resource ids `day:a130`, `day:a131`, `day:a136`; printed `frontend/src/site/content/daily/days/<ref>.md`; handwritten `frontend/src/site/content/handwritten/day/<ref>.ts`. Runtime: Power BI Desktop / Analysis Services Tabular, DAX; no version recorded in the lessons; the semantics below are stable across current versions to R5's knowledge. Environment: DAX not installed, nothing executed.

Documentation references (Microsoft Learn): `https://learn.microsoft.com/en-us/dax/all-function-dax`, `.../calculate-function-dax`, `.../filter-function-dax`, `.../previousmonth-function-dax`, `.../totalytd-function-dax`, `.../datesytd-function-dax`, `.../divide-function-dax`, `.../count-function-dax`. SQLBI article on expanded tables: `https://www.sqlbi.com/articles/expanded-tables-in-dax/` (reference to confirm; R5 is confident of the topic but not of the exact slug). Reports HTA05 states the corrections were judged against Microsoft Learn and SQLBI text fetched as text on 2026-12-23; R5 did not re-fetch.

### G1. a130: `ALL(Sales)` and the denominator

- Printed (a130.md:426): "Using `ALL(Sales)` when the filters sit on `Products`, so the denominator is still filtered. Name the table or column that holds the filter."
- Related printed text (a130.md:29): "`ALL(Sales)` clears the fact table."
- Handwritten (a130.ts:338): "Removing more filters than intended: `ALL(Sales)` also clears filters on `Products` and `Customers` (the expanded fact table), so a share ignores a country slicer too. Name the table or column that holds the filter." Table row (a130.ts:116): "`ALL(Sales)`" - "filters on the fact table and, through its expanded table, on the dimensions it relates to".
- Documentation: `ALL(table)` used as a `CALCULATE` filter modifier removes filters from all columns of the table's expanded table; for a fact table on the many side that includes the related dimension columns. The mistake the printed line describes is the opposite way round.
- Reproduction (DAX, model of a130: `Sales`, `Products`, `Customers`, relationships dimension to fact):
  ```
  Share (ALL Products) = DIVIDE([Total Revenue], CALCULATE([Total Revenue], ALL(Products)))
  Share (ALL Sales)    = DIVIDE([Total Revenue], CALCULATE([Total Revenue], ALL(Sales)))
  ```
  Put both in a matrix by `Products[category]` with a `Customers[country]` slicer set to UK.
- Expected (documentation, not executed): `Share (ALL Products)` denominator keeps the UK filter (share of UK revenue); `Share (ALL Sales)` denominator ignores the UK filter and the category filter (share of the grand total). So the printed claim ("denominator is still filtered") is wrong for filters on `Products`.
- Actual: not executed.
- Qualifications: relies on active relationships and the usual filter direction (dimension filters fact); inactive or many-to-many relationships change the expanded table. `ALL(Sales)` as a stand-alone table function returns only `Sales` columns; the removal of related filters is a `CALCULATE` effect.
- Status: Requires source correction (documentation verified only).
- Correction: a130.md:426 should say `ALL(Sales)` also clears filters on `Products` and `Customers` through the expanded table; a130.md:29 should say the same (candidate N2 in the correction plan). Owner should confirm with a DAX engine if available.

### G2. a130: replace-on-same-column

- Printed (a130.md:25): "A filter argument that names a column and a value replaces any existing filter on that same column. In a matrix row for Software, `Hardware Revenue` still shows the revenue of Hardware, because the Software filter on `category` was replaced, not combined with the new one."
- Handwritten: states the same, with a new replace-vs-combine example run in Python (a130.ts review note: "new cpython example (replace vs combine on 4 rows) re-run: identical"; that run models the rule in Python, it does not execute DAX).
- Documentation: a Boolean filter argument in `CALCULATE` is equivalent to `FILTER(ALL(column), condition)`; it overrides any existing filter on that column. Reference: `.../calculate-function-dax`.
- Reproduction: `Hardware Revenue = CALCULATE([Total Revenue], Products[category] = "Hardware")` in a matrix by `Products[category]`.
- Expected (not executed): every row shows the Hardware total (for the cell Software by UK, Hardware revenue from UK customers).
- Actual: not executed. Status: Documentation verified only. Correction: none.

### G3. a130: `FILTER(Sales, ...)` iterates visible rows

- Printed (a130.md:45): "Note that `FILTER(Sales, ...)` iterates the rows that are visible in the current context; to ignore the current filters, wrap the table in `ALL`, as in `FILTER(ALL(Sales[Revenue]), Sales[Revenue] > 300)`, which is what a one-column boolean condition does for you."
- Documentation: `FILTER(table, expression)` is an iterator evaluated in the current filter context; `ALL`-wrapping the table makes it ignore outer filters. Reference: `.../filter-function-dax`.
- Expected (not executed): in a Software row `FILTER(Products, Products[category] = "Hardware")` returns no rows and the measure is blank. Actual: not executed. Status: Documentation verified only. Correction: none.

### G4. a131: `PREVIOUSMONTH` on a card

- Printed (a131.md:50): "`PREVIOUSMONTH` is meaningful in a month matrix, but on a card with no date filter the 'last visible date' is the end of the whole calendar, so the card compares the final month of the data with the month before it".
- Printed table (a131.md:72): "`PREVIOUSMONTH(dates)` | The dates of the month before the first visible date." (the lesson contradicts itself: conflict C8 in the correction plan).
- Handwritten (a131.ts:153): "`PREVIOUSMONTH` is meaningful in a month matrix. On a card with **no date filter** every date of the calendar is visible: `PREVIOUSMONTH` starts from the first date (blank if nothing comes before) and YTD runs to the last." Table rows a131.ts:104 and :183: "the month before the **first** visible date".
- Documentation: Microsoft Learn describes `PREVIOUSMONTH` as returning the dates of the previous month based on the first date in the dates column in the current context (reference: `.../previousmonth-function-dax`; R5 recalls the wording, exact quote to confirm).
- Reproduction: card `Previous Month Revenue = CALCULATE([Total Revenue], PREVIOUSMONTH('Calendar'[Date]))` with no date filter, calendar starting 1 January 2025.
- Expected (not executed): the previous month of the calendar's first date is December 2024, which has no sales, so the card is blank, while a `TOTALYTD` card runs to the last date. This matches the correction in the plan (S167).
- Actual: not executed. Status: Requires source correction (documentation verified only).
- Qualification: the result depends on the calendar's first date; a calendar that starts earlier would return the month before that first date.
- Correction: a131.md:50 should say first visible date and that the card is blank (or shows the month before the calendar start).

### G5. a131: `TOTALYTD` returns a set of dates

- Printed (a131.md:427): "`TOTALYTD`, `PREVIOUSMONTH`, `SAMEPERIODLASTYEAR` and `DATESINPERIOD` each return a set of dates."
- Handwritten (a131.ts:9 summary): "... DATESYTD, PREVIOUSMONTH, SAMEPERIODLASTYEAR and DATESINPERIOD each return a set of dates (TOTALYTD wraps DATESYTD) ..." and a131.ts:181: "`TOTALYTD(expr, dates)`: The expression evaluated from 1 January to the last visible date."
- Documentation: `TOTALYTD` evaluates an expression and returns a scalar; `DATESYTD` returns the table of dates. References: `.../totalytd-function-dax`, `.../datesytd-function-dax`.
- Reproduction: `EVALUATE ROW("x", TOTALYTD([Total Revenue], 'Calendar'[Date]))` returns one value; `EVALUATE DATESYTD('Calendar'[Date])` returns a date table.
- Expected (not executed): as stated. Actual: not executed. Status: Requires source correction (documentation verified only). Correction: replace `TOTALYTD` by `DATESYTD` in the takeaway.

### G6. a131: `/` at the first period

- Printed (a131.md:436): "Dividing by the previous value with `/` and getting an error at the first period; use `DIVIDE`."
- Handwritten: not changed (HTA05: "Low impact; documentation only, not failed"). Printed a129:419 says "an infinity or error card".
- Documentation: in DAX, dividing by zero or by a blank value gives infinity (or NaN for 0/0), not an error; `DIVIDE` returns blank or an alternate result. Reference: `.../divide-function-dax` and the DAX operator reference (page to confirm).
- Reproduction: `EVALUATE ROW("x", 1 / BLANK())`. Expected (not executed): Infinity.
- Actual: not executed. Status: Requires source correction (minor). Qualification: the card shows "Infinity" or a visual error depending on the visual. Correction: "an infinity (or empty-looking) value instead of a number".

### G7. a136: two forms with the same result

- Printed (a136.md:47): `-- two forms with the same result` above `Hardware Revenue = CALCULATE([Total Revenue], Products[category] = "Hardware")` and `Hardware Revenue Slow = CALCULATE([Total Revenue], FILTER(Products, Products[category] = "Hardware"))`.
- Handwritten (a136.ts:83): "Same result when nothing else filters Products[category] (a card or a total); the column condition is cheaper. In a matrix row for Software they differ: the column condition replaces the Software filter and shows Hardware revenue, while FILTER(Products, ...) sees only Software rows and returns blank (Day 130)." Code caption: "Two forms with the same result when no other filter is on Products[category] (source DAX; in a Software row they differ, see DAX performance)."
- Documentation: G2 and G3 (replace semantics of a Boolean filter; `FILTER` iterates the visible rows). References as above.
- Reproduction: both measures in a matrix by `Products[category]`, plus a card.
- Expected (not executed): equal on the card; in the Software row the first shows Hardware revenue and the second is blank.
- Actual: not executed. Status: Requires source correction (documentation verified only). Qualification: HX2 re-checked the note against a130 and documented semantics by reasoning. Correction: add the condition to the printed comment.

---

## 4. Spark (e163 to e167)

Common data: resource ids `day:e163` ... `day:e167`; runtime Apache Spark / PySpark, versions assumed in the notes as "documented Spark 3.5/4.0 semantics" (the lessons do not name a Spark version except where quoted); environment: no Spark, no PySpark, no JVM; nothing executed. Reports HTE09 and TE09 state the same ("PySpark is never executed"). The lessons show PySpark as text and reproduce printed results in pandas or SQL.

References (Apache Spark documentation, `latest`; exact anchors to confirm): `https://spark.apache.org/docs/latest/rdd-programming-guide.html` (shuffle operations), `https://spark.apache.org/docs/latest/submitting-applications.html` (master URLs), `https://spark.apache.org/docs/latest/sql-performance-tuning.html` (broadcast threshold, adaptive execution, shuffle partitions), `https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html`, `https://spark.apache.org/docs/latest/sql-migration-guide.html`, `https://spark.apache.org/docs/latest/sql-data-sources-load-save-functions.html` (save modes), `https://spark.apache.org/docs/latest/sql-data-sources-json.html`, `https://spark.apache.org/docs/latest/api/sql/index.html` (built-in functions and operators), `https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.Column.html`.

### G8. e163: stages = shuffles + 1

- Printed (e163.md:41): "Spark places a **stage** boundary at each shuffle: a stage is a run of narrow steps executed as tasks, one per partition, and the number of stages is one more than the number of shuffles in a job." Also md:368 and md:383: "wide ones shuffle data and start a new stage". Handwritten (e163.ts:196): "Stages = shuffles + 1."
- Documentation: a shuffle dependency splits the job into stages (rdd-programming-guide, shuffle operations; DAG scheduler description).
- Reproduction (PySpark, not run): `df.groupBy("category").sum("amount").explain()` then run the action and read the Spark UI stage count; expected 2 stages for one `Exchange`.
- Expected: 2 for the lesson's one-shuffle example (printed output "stages: 2" comes from the lesson's own Python model, not Spark).
- Actual: not executed. Status: Version-dependent (documentation).
- Qualifications: holds for the usual single-job case; reused exchanges and skipped stages appear differently in the UI; a broadcast exchange is not a shuffle; with adaptive query execution (on by default since 3.2) the plan is cut into query stages and one action can run several jobs; the count can differ from "shuffles + 1" in the UI.
- Correction: add "for a plan without reused exchanges; adaptive execution can change what the UI shows". Related: the same md:41 definition "narrow when each output partition depends on one input partition" is imprecise (see plan S88, candidate N1).

### G9. e163: Murmur3 versus the model's CRC32

- Printed (e163.md:284): "(the model uses a CRC32 hash; Spark uses its own Murmur3 hash, so real assignments differ)". Handwritten review note: "CRC32 vs Murmur3 labelled."
- Documentation: Spark SQL's `hash()` function and DataFrame hash partitioning use Murmur3 (`api/sql` function `hash`); an RDD `HashPartitioner` uses the key's `hashCode`. Reference: `api/sql/index.html` (anchor to confirm).
- Reproduction: `spark.range(5).select(F.hash("id"))` versus the lesson's `zlib.crc32(...) % n`. Expected (not executed): the Spark values differ from CRC32; the lesson's own claim ("real assignments differ") is safe either way.
- Actual: not executed. Status: Documentation verified only. Qualification: "Spark uses Murmur3" is true for DataFrame hash partitioning, not for RDD `HashPartitioner`. Correction: optional qualifier.

### G10. e163: `local[*]` threads (handwritten note only)

- Printed (e163.md:22, 50): `SparkSession.builder.master("local[*]")`; no thread-count claim found in the printed source. Handwritten (e163.ts:105): "`local[*]`: local mode, one thread per core." Review note (e163.ts:34): "local[*] = one worker thread per logical core".
- Documentation: master URLs: `local[*]` runs Spark locally with as many worker threads as logical cores. Reference: `submitting-applications.html`.
- Reproduction: `spark.sparkContext.defaultParallelism` equals the logical core count in a `local[*]` session. Expected (not executed). Actual: not executed.
- Status: Documentation verified only. Correction: none.

### G11. e164: unparenthesised `&`

- Printed (e164.md:421): "Writing `F.col("a") > 1 & F.col("b") == 2` without parentheses and getting an error about ambiguous truth values."
- Handwritten (e164.ts:41 review note): "Source issue (TE09 #1) not copied: the note says 'an error', not 'ambiguous truth values'; PySpark raises its own ValueError ('Cannot convert column into bool...') from the chained comparison (documented Spark 3.5/4.0 behaviour, not run)."
- Documentation: `Column.__bool__` raises `ValueError: Cannot convert column into bool: please use '&' for 'and', '|' for 'or', '~' for 'not' when building DataFrame boolean expressions.` (PySpark source and API docs for `Column`; exact text and exception class vary by version, for example error-class wrappers in 3.5 and 4.0: to confirm). "Ambiguous truth value" is pandas' wording.
- Reproduction (PySpark, not run):
  ```python
  from pyspark.sql import SparkSession, functions as F
  spark = SparkSession.builder.master("local[1]").getOrCreate()
  df = spark.createDataFrame([(1, 2), (2, 2), (3, 5)], ["a", "b"])
  try:
      df.filter(F.col("a") > 1 & F.col("b") == 2)
  except Exception as e:
      print(type(e).__name__, e)
  ```
- Executed by R5 (not PySpark): a Python stub class with `__gt__`, `__eq__`, `__and__`, `__rand__` returning objects and `__bool__` raising `ValueError`, run with `./.venv-daily/bin/python -I` (Python 3.14.6). `F("a") > 1 & F("b") == 2` raised `ValueError` from `bool()`; `(F("a")>1) & (F("b")==2)` returned an object without error. `ast.dump` shows the expression parses as `Compare(left=a, ops=[Gt, Eq], comparators=[BinOp(1 & b), 2])`, a chained comparison. This verifies only the Python parse and the origin of the error, not Spark's message.
- Expected (documentation): `ValueError` with the "Cannot convert column into bool" text. Actual in Spark: not executed.
- Status: Requires source correction. The printed wording is pandas'; the handwritten note says "an error". Qualification: exact message is Version-dependent.
- Correction: replace "an error about ambiguous truth values" by "a ValueError saying a Column cannot be converted to bool".

### G12. e164: nulls, `between`, `count`

- Printed (e164.md:31): "A comparison with a null is neither true nor false but null ... So `F.col("discount") == None` and `F.col("discount") != 5` both drop the null rows"; md:142: "`.between(15, 40)` keeps ... an amount from 15 to 40 inclusive"; md:416: "`count("*")` counts rows and `count(col)` counts non-nulls."
- Documentation: Spark SQL null semantics (three-valued logic), `Column.between` inclusive, `count(*)` versus `count(col)`; references: `sql-ref-null-semantics.html` (reference to confirm), `pyspark.sql.Column` API.
- Reproduction: `df.filter(F.col("d") == None).count()` should be 0; `df.filter(F.col("d").isNull()).count()` the null rows; `between(15,40)` includes 15 and 40.
- Actual: not executed. Status: Documentation verified only. The lesson's printed outputs for these come from pandas or SQL, not Spark. Correction: none.

### G13. e165: `/` "returns a decimal"

- Printed (e165.md:38): "Integer division with `/` returns a decimal in Spark, so there is no surprise of truncated results, whereas in PostgreSQL `7 / 2` is 3: the examples cast explicitly."
- Handwritten (e165.ts:37 review note): "the note says '/ gives a fractional result', not 'decimal'; Spark's documented `/` always does floating-point division (DOUBLE for integer operands, 7 / 2 = 3.5)."
- Documentation: Spark SQL built-in operator `/`: `expr1 / expr2` "always performs floating point division" (API docs, `api/sql/index.html`; anchor to confirm). For integer operands the result type is DOUBLE; `DECIMAL` arises only with decimal operands. `div` is the integer-division operator.
- Reproduction: `spark.sql("SELECT 7 / 2 AS q, typeof(7 / 2) AS t").show()`. Expected (not executed): `3.5`, `double`.
- Executed by R5 (PostgreSQL half): PGlite 0.5.10, PostgreSQL 18.6: `select 7/2 as a, 7/2.0 as b` returned `a = 3`, `b = '3.5000000000000000'`. This verifies the PostgreSQL side of the sentence.
- Status: Requires source correction (imprecise, not wrong in spirit). Spark half: documentation only. Correction: "returns a fractional (DOUBLE) result".

### G14. e165: ANSI mode default

- Printed (e165.md:46): "The default has changed between versions (it is on by default from Spark 4.0), so a query that quietly returned nulls on one version may fail on another." Also md:326: "ANSI mode changes error behaviour by version; check your Spark version."
- Documentation: `spark.sql.ansi.enabled` default true from Spark 4.0 (ANSI compliance page and migration guide). Reference to confirm exact page and version of the change.
- Reproduction: `spark.conf.get("spark.sql.ansi.enabled")` and `SELECT CAST('x' AS INT)` (null when off, error when on). Not executed.
- Status: Version-dependent (documentation). The printed sentence already names the version dependency. Correction: none.

### G15. e165: window without `PARTITION BY`

- Printed (e165.md:42): "A window with no `PARTITION BY` moves every row to a single partition, which does not scale and Spark warns about it."
- Documentation/behaviour: Spark logs a warning "No Partition Defined for Window operation! Moving all data to a single partition" (log message wording to confirm). Not executed. Status: Documentation verified only. Correction: none.

### G16. e166: tuning defaults

- Printed (e166.md:17): "smaller than `spark.sql.autoBroadcastJoinThreshold` (10 MB by default)"; md:31: "`spark.sql.shuffle.partitions`, which is 200 by default"; md:19: "With **adaptive query execution (AQE)**, switched on by default in recent S[park] ...".
- Documentation: `sql-performance-tuning.html`: broadcast threshold 10 MB, shuffle partitions 200, adaptive execution default true since 3.2.0 (R5 recalls 3.2.0; to confirm).
- Reproduction: `spark.conf.get("spark.sql.autoBroadcastJoinThreshold")` etc. Not executed.
- Status: Version-dependent (documentation); platform deployments (for example managed services) may override defaults. Correction: none; consider naming "since Spark 3.2".
- Separate non-Spark issue recorded in the plan as S231 (join-type list), not part of this claim.

### G17. e167: reader and writer defaults

- Printed (e167.md:13): "Apache Spark needs a Java runtime (Java 17 or later for current versions)"; md:22: "`PERMISSIVE` (the default) keeps the row and sets the unparseable fields to null"; md:4 and the save-mode text: `overwrite`, `append`, `ignore`, `errorifexists`; md:35: "Spark's default replaces the whole path unless you set `spark.sql.sources.partitionOverwriteMode` to `dynamic`".
- Handwritten (e167.ts:31 review note): "Java 17+ for Spark 4, PERMISSIVE default, JSON Lines default and multiLine, errorifexists default, partitionOverwriteMode dynamic."
- Documentation: save modes and defaults (`sql-data-sources-load-save-functions.html`), JSON reader options (`sql-data-sources-json.html`), `partitionOverwriteMode` default `static`, Spark 4 requires Java 17+ (Spark 3.5 supports Java 8/11/17: so "current versions" is time-sensitive).
- Reproduction: write the lesson's date-partitioned Parquet twice with `mode="overwrite"` and `partitionOverwriteMode` static versus dynamic; read malformed JSON with each `mode`. Not executed.
- Status: Version-dependent (documentation). HX4 recorded the e167 annotation on `orders.repartition("order_date")` as "documentation only, not run" (HX4_REPORT.md:49). Correction: none beyond naming versions.

### G18. e167: "simulated on a dictionary"

- Printed (e167.md:203): "The behaviour of the four modes is easy to confuse, so it is simulated on a dictionary standing for the output directory." The code uses a list (SOURCE_ISSUES S232).
- Handwritten says "a list". This is not a Spark behaviour claim; it needs no Spark. R5 did not run it; HTE09 read the code. Status: Requires source correction (minor wording).

---

## 5. Browser integer width (d063)

### G19. d063: default integer is `int32` in the lessons' browser Python

- Resource: `day:d063`. Printed (d063.md:43): "When NumPy picks an integer dtype for you, the width of that integer depends on the computer. On most desktop and laptop computers the default is `int64` (8 bytes per value). In the browser Python that these lessons run in, which is a 32-bit environment, the default is `int32` (4 bytes per value). The values you see in lists are the same, but `a.dtype`, `a.itemsize` and `a.nbytes` of an array whose dtype you did not set can differ between machines. For that reason this lesson sets `dtype=np.int64` or `np.int32` explicitly wherever it shows a width."
- Handwritten (d063.ts:178, comparison row): label "the lessons' browser Python (32-bit)", cells "`int32`" and "4"; note: "The browser figure is the lesson's statement; it was not re-run here."
- Reports: TC08 and HTC08: "cannot be re-run without a browser. The note labels it as the lesson's statement." Not a found error.
- What the claim concerns. Not the JavaScript `Number` (a double, 64-bit float), not JS typed arrays (`Int32Array` is explicit), not WebGL, not bitwise operators (JS `|` and `&` work on 32-bit integers, unrelated), not database defaults. The claim is about NumPy's default integer dtype (`np.int_`, the dtype of `np.array([1, 2, 3])` or `np.arange(3)` built from Python ints) when NumPy runs in the browser through Pyodide (the site loads Pyodide v0.29.5 from the jsDelivr CDN), which is built for WebAssembly `wasm32` (Emscripten, 32-bit pointers).
- Documentation: NumPy chooses the default integer as the C `long` before NumPy 2.0 and as `intp` (pointer-sized) from NumPy 2.0 (2.0 release notes, `https://numpy.org/doc/stable/release/2.0.0-notes.html`; dtype basics `https://numpy.org/doc/stable/user/basics.types.html`). On `wasm32` both `long` and `intp` are 32 bits, so either rule gives `int32`. Pyodide's platform constraints: `https://pyodide.org/en/stable/usage/wasm-constraints.html` (reference to confirm). The NumPy version bundled in Pyodide 0.29.5 was not checked (reference to confirm).
- Reproduction (to run in Pyodide 0.29.5 in a browser):
  ```python
  import numpy as np, sys
  print(np.__version__, np.array([1, 2, 3]).dtype, np.array([1, 2, 3]).itemsize,
        np.dtype(int), np.dtype("intp"), np.arange(3).dtype, sys.maxsize,
        np.array([2**40]).dtype)
  ```
- Expected (documented rule; not executed): `int32 4 int32 int32 int32 2147483647 int64` (the last value is `int64` because 2**40 does not fit in 32 bits, so the dtype is chosen by value).
- Actual: not executed in Pyodide. Local check, not a test of the claim: `./.venv-daily/bin/python -I -c ...` on native macOS arm64, Python 3.14.6, NumPy 2.5.5 printed `2.5.5 int64 8 int64 int64 int64 9223372036854775807 int64`. This is the 64-bit native default and says nothing about wasm32. PGlite's `version()` string (`... wasm32-unknown-emscripten ... 32-bit`) shows that this site's PostgreSQL engine is a wasm32 build; this is circumstantial and concerns PGlite, not NumPy in Pyodide.
- Environment: no Pyodide, no browser, no wasm32 NumPy available; none installed or downloaded.
- Status: Requires external runtime (a Pyodide run in a browser). Documentation is consistent with the claim for a wasm32 build.
- Qualifications and ambiguity:
  1. "32-bit environment" is ambiguous. It is only true for Pyodide's wasm32 build; a future wasm64 (memory64) build, or another browser Python (for example a different runtime), would differ. Do not generalise to "all browsers" or "all browser Python".
  2. It applies to "an array whose dtype you did not set" built from Python ints. Values too large for 32 bits (for example `2**40`) give `int64`.
  3. Float arrays are `float64` everywhere (printed text is correct on that).
  4. Functions that return a platform-dependent integer (`np.arange`, `np.argmax`, `np.nonzero`, `np.searchsorted`, `len`-based shapes) follow `intp`; `np.sum` over int32 accumulates in the default integer, so results can overflow earlier than on 64-bit. Not claimed by the lesson.
  5. pandas integer inference is a separate question (d084.md:18 says "Pandas chooses `int64` and `float64` by default"; candidate N3 in the correction plan). Not assessed.
- Correction needed: none proven. Recommended qualification (owner decision): "In the browser Python used here (Pyodide, a 32-bit WebAssembly build), NumPy's default integer is `int32` for values that fit in 32 bits", and keep the "statement, not re-run" label until a Pyodide run records the output above.

---

## 6. Appendix: other documentation-only claims in the round DL reports

Source: `docs/dual-format/qa/dl/*_REPORT.md` and `*_CONVERTER.md` (grep for "documentation", "not run", "could not run", "cannot be re-run", "not executed", "not installed"). Procedural "not run" lines (klib:index, dual:status, builds, Playwright, tsc, full suite, PDF or DOM steps, screenshots) are omitted; they are gate steps, not technical claims.

| Report | Claim area | What was not run | Basis recorded |
|---|---|---|---|
| HTA05_REPORT.md:14, 61, 117; TA05_CONVERTER.md:26-27 | a130, a131 DAX corrections | Power BI not available | Microsoft Learn and SQLBI text (G1, G4) |
| HTA05_REPORT.md:74; TA05_CONVERTER.md:37 | a132 new nested year-over-year measure rewritten with variables (`run: "none"`) | DAX not executed | Equivalent by DAX semantics (`CALCULATE([m])` with no row context is `[m]`) |
| HX1_REPORT.md:27, 31 | a128 and a131 DAX claims, a131 summary and takeaway 3 | DAX not executed | Documented DAX behaviour and the notes' own tables |
| HTA06_REPORT.md:42; HX2_REPORT.md:50, 56, 88 | a136 "two forms" verdict | DAX not run | Reasoning against a130 and documented `CALCULATE` semantics (G7) |
| HTA09_REPORT.md:62; TA09_CONVERTER.md:28, 37 | a161, a162 psycopg; a163 `requests`; a165 cron; a168 Excel formulas and DAX | Needs servers, keys or applications | Labelled "not run" in the notes; printed as text |
| HTE09_REPORT.md:109-125; TE09_CONVERTER.md:31-32, 47 | e163 to e170 Spark: `local[*]`, `Exchange` and stage count, Murmur3, 10 MB broadcast, 200 shuffle partitions, AQE since 3.2, ANSI default in 4.0, `/` as floating point, window without partition warning, view scope, read and save modes, `multiLine`, `partitionOverwriteMode`, Java 17+; e171 upsert "plain INSERT rerun would fail" | Spark not installed | Documented Spark 3.5/4.0 semantics (G8 to G18); e171 statement is stated, not executed |
| HX4_REPORT.md:49 | e167 annotation on `orders.repartition("order_date")` | Spark not run | Documentation only |
| HTE08_REPORT.md:79; TE08_CONVERTER.md:33 | e154 to e161: Airflow, Docker Compose, YAML, TOML blocks; e155 claim that quoting `5432:5432` is needed so YAML does not read it as a number (under YAML 1.1 that value stays a string; the real risk is values like `22:22`) | Not run; PyYAML not installed | Source text and Airflow 2.x/3 facts only; e155 unverified, sheet worded neutrally (also plan S226 for the `"80"` Compose claim) |
| TE04_CONVERTER.md:31 | e118, e121 to e126 syntax templates; e122 `psycopg` block | Cannot run alone, no server | Captioned as templates, text only |
| HTE06_REPORT.md:32 | e140 workflow | Cannot run here | Examples 1 and 2 are bash, Examples 3 to 5 simulate its rules in Python |
| HTC08_REPORT.md:39; TC08_CONVERTER.md:34 | d063 browser `int32` default | Needs a browser (G19) | Labelled as the lesson's statement |
| TC05_CONVERTER.md:25 | Common-day-05 revision-task solutions (`run: "none"` with outputNote "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run ...") | Not re-run by the sheet's own test | Earlier PGlite run summarised |
| TC11_CONVERTER.md:34, 39, 43 | a170 syntax fragment and teaching trace; d086 Example 2 "not run" cell (trimmed mean without the 5000 order) | Fragments do not run; value deliberately not invented | Printed as text or labelled |
| SOURCE_ISSUES.md S13, S14, S25, S27, S78 to S86 (plan IDs) | Airflow, dbt, AWS Glue, PostgreSQL logical decoding, Spark architecture notes | Product not installed | "Checked against ... docs/code knowledge, not by running" (S13); "confirmed by HTD3" (S78); others in the plan marked DOC (EXT) |
| SOURCE_ISSUES.md S29, S32 | Excel claims (a092, a097) | Excel not installed | Reviewer reasoning and documentation |
| SOURCE_ISSUES.md S131 | d037 extra GROUP BY column does not change the row count | Reviewer reasoning only, no run listed | Needs a PGlite run (conflict C6 in the plan) |

Items that could not be checked at all in this phase: G19 (needs Pyodide in a browser). Everything else in this register was either documentation-only or partly executed as stated; nothing was blocked.
