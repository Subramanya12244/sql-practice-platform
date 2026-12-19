# QA report: HTD5, batch de-note-05 (round TN)

Reviewer label: HTD5. Date: 2026-12-19. Converter: TD5.

The review set had 14 theory notes in `frontend/src/site/content/handwritten/note/`: spark-caching, spark-dataframes, spark-distributed-computing, spark-driver-executors, spark-joins, spark-lazy-evaluation, spark-partitioning, spark-performance, spark-rdd, spark-shuffling, spark-sql, spark-transformations, dwh-architecture and dwh-data-marts.

**Result:**
- 11 notes are published: spark-dataframes, spark-distributed-computing, spark-joins, spark-lazy-evaluation, spark-partitioning, spark-rdd, spark-shuffling, spark-sql, spark-transformations, dwh-architecture, dwh-data-marts.
- 3 notes have changes requested and stay in `review`: spark-caching, spark-driver-executors, spark-performance. Each has one [minor] content defect. There are no [major] defects and no visual defects.

Verdicts are in each note's `review` field. Each defect line has the form "section / block (file:line) | wrong | right".

TD5's report says the first 10 notes were not re-read in its resumed session and have no recorded source issues. HTD5 read all 14 notes in full, side by side with their printed sources. None of the 10 earlier notes copies a printed error. The 3 defects found are the converter's own wording or diagram choices.

## Verdicts

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| spark-caching | changes-requested | passed | review | [minor] `spark-caching.ts:56`: in the "Storage levels" table, the OFF_HEAP row puts "Needs `spark.memory.offHeap.enabled`" under the "Partitions that do not fit" column. OFF_HEAP is StorageLevel(useDisk=true, useMemory=true, useOffHeap=true), so it spills to disk. Fix: cells ["Off-heap memory (needs `spark.memory.offHeap.enabled`)", "Spilled to disk"]. |
| spark-dataframes | passed | passed | published | none |
| spark-distributed-computing | passed | passed | published | none |
| spark-driver-executors | changes-requested | passed | review | [minor] `spark-driver-executors.ts:73`: in the memory diagram, the group "unified: 9.42 GB" is drawn as a separate box from "JVM heap: 16 GB", which then holds only reserved and user memory. Unified memory therefore reads as outside the heap. Fix: change the group label to "unified (heap): 9.42 GB". |
| spark-joins | passed | passed | published | none |
| spark-lazy-evaluation | passed | passed | published | none |
| spark-partitioning | passed | passed | published | none |
| spark-performance | changes-requested | passed | review | [minor] `spark-performance.ts:128`: the annotation says "Same rule as AQE: more than **5 x the median**." AQE's skew test is on bytes and also needs the partition to exceed `skewedPartitionThresholdInBytes` (256 MB), as spark-joins states. Fix: "Same **5 x median** factor as AQE's skew test (AQE also needs the partition to exceed 256 MB)." |
| spark-rdd | passed | passed | published | none |
| spark-shuffling | passed | passed | published | none |
| spark-sql | passed | passed | published | none. Source issues 1-3 are correctly labelled. TD5's points for QA were checked and are correct: RANK() OVER with no PARTITION BY moves all rows to one partition and logs a warning; ascending sorts put NULLs first in Spark and last in PostgreSQL; Spark 4.0 turned ANSI mode on by default; the view-scope diagram correctly has no edge from session B to A's temp view. |
| spark-transformations | passed | passed | published | none. Source issue 4 (coalesce and the definition of narrow) is labelled, and the coalesce diagram is correct. The `withColumns` (Spark 3.3+) margin is correct. |
| dwh-architecture | passed | passed | published | none. Source issue 5 (no BEGIN/COMMIT in the "one transaction" script) is labelled. |
| dwh-data-marts | passed | passed | published | none. The margin on `CONCURRENTLY` is correct. Order 7 (not shipped, NULL ship date) is correctly not counted as late. Fact-to-dimension edges follow the foreign-key direction. |

## Checks run

**Content:**
- All 14 notes were read in full against their `sourcePath`. Checks covered coverage of every `covers` heading, verbatim code, annotation and walkthrough line numbers, and diagram edges.
- Spark claims were checked against Spark 3.5/4.x behaviour:
  - cache and persist defaults and laziness; storage levels;
  - narrow and wide dependencies; Exchange and stage boundaries; the sort-based shuffle;
  - join strategies, with `autoBroadcastJoinThreshold` at 10 MB;
  - AQE: on by default since 3.2, `skewedPartitionFactor` 5 and a 256 MB threshold, advisory partition size 64 MB;
  - partitions: `shuffle.partitions` 200, `maxPartitionBytes` 128 MB, `openCostInBytes` 4 MB;
  - unified memory: fraction 0.6 and 0.5; overhead max(384 MB, 10%);
  - RDD vs DataFrame; Spark Connect's deferred analysis (the spark-lazy-evaluation margin).
- Every Spark block is a `code` block captioned "not run". None is presented as executed. Plans in code comments are labelled as the note's own.

**Python:** 14 Python blocks were re-run with `.venv-daily/bin/python -I`:
- 12 pandas or plain-Python code blocks whose captions state output;
- 2 cpython examples.

All outputs match the captions, transform blocks and `provenance: "real"` diagrams.

**PGlite:** all 7 pglite examples were re-run independently with `vite-node` on a fresh PGlite per example:
- spark-sql: 2;
- dwh-architecture: 2;
- dwh-data-marts: 3.

All rows and columns match exactly. Running setup and code a second time on the same database succeeds, so the setups are repeatable.

**Static and PDF:** `TN_LABEL=de-note-05 TN_IDS=<14 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts` gave 30 passed.
- `qa/tn/de-note-05-static.json`: 0 broken, 0 long label lines, 0 crowded diagrams.
- `qa/tn/de-note-05-pdf.json`: 6 to 12 pages per note. For all 14 notes: 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank pages.

**Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(…14 refs…)"` gave 102 passed before the review fields were written and 102 passed after.

**DOM scan:** read from the lead's `qa/tn/de-note-05-visual-desktop.json` and `-visual-mobile.json`. Both files have 28 entries (14 notes, light and dark) and bad: 0. Every entry has overflow 0, no empty, clipped or overlapping SVGs, no heading skips, no contrast failures and no console errors.

## Limitations

Visual verdicts rest on text evidence only (DOM JSON, PDF JSON, static JSON and diagram specs), as the protocol requires. The rendered look of the diagrams was not inspected:
- the group nesting in the spark-driver-executors memory diagram;
- the lanes layouts in dwh-architecture and dwh-data-marts.

No screenshots, browser, Playwright, preview build, `klib:index` or `dual:status` were used.

## Patterns for converters

- Keep a table cell under the meaning of its column header. The OFF_HEAP requirement was placed in the "do not fit" column.
- When a diagram groups parts of one whole (for example heap → unified), say so in the labels if groups cannot nest.
- Keep cross-note claims consistent. spark-performance's "same rule as AQE" dropped the 256 MB condition that spark-joins states.
