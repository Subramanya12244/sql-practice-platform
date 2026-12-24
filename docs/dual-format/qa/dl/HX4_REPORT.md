# HX4 re-check report, round DL (lead fixes dl-fix-6 to dl-fix-9)

Reviewer HX4, 2026-12-24. Worktree `sql-practice-platform-dualformat`. Only the `review` and `status` fields of the 15 day files were edited.

## Verdicts

| day | fix | verdict | status |
|---|---|---|---|
| a161 | dl-fix-6 | passed | published |
| a163 | dl-fix-6 | passed | published |
| a169 | dl-fix-6 | passed | published |
| e127 | dl-fix-7 | passed | published |
| e128 | dl-fix-7 | passed | published |
| e129 | dl-fix-7 | passed | published |
| e132 | dl-fix-7 | passed | published |
| e133 | dl-fix-7 | passed | published |
| e137 | dl-fix-7 | passed | published |
| e140 | dl-fix-7 | passed | published |
| e165 | dl-fix-8 | passed (content and visual) | published |
| e167 | dl-fix-8 | passed | published |
| e170 | dl-fix-8 | passed | published |
| d059 | dl-fix-8 | passed | published |
| d052 | dl-fix-9 | NOT published: visual stays `pending`, status `review` | review |

## d052: why it waits

- The split itself is right. A script joined the code spans of each of the 5 `OVER` row labels with single spaces and compared with the pre-fix label: 5 of 5 identical (the first label was short and is unchanged). The labels equal the printed table in `d052.md:65-69`.
- Static and PDF for dl-fix-9 are clean (drawn 4, 0 broken/long/crowded; 14 pages, 0 missing/out-of-page/overlap/blank).
- DOM evidence for the fix is missing: `docs/dual-format/qa/tn/dl-fix-9-visual-desktop.json` and `-mobile.json` did not exist when I finished (polled until 10:27 local).
- Warning: `dl-fix-8-visual-desktop.json` (checked 2026-12-24T04:41Z, 10:11 local, after the d052 edit at 09:35) also scanned d052 and reports `horizontal overflow 121px` in light and dark at 1280 px (mobile 390: 0). That is after the label split, and larger than the original 99 px. Either the scan ran against a stale bundle, or the split did not remove the overflow (or another element now overflows). The dl-fix-9 scan must show overflow 0 at 1280 px, light and dark, before d052 is published. I did not publish it, and did not touch its review fields.

## Checks per day

All 15: diff against `lead/bak/<ref>.ts` shows only the fix lines, the status line and the review block. File mtimes were over 5 minutes old before each write.

Gate `handwrittenNotes.test.ts -t "day:(...)"` on all 15 days in one run: 128 passed, 0 failed. dl-fix-6/7/8/9 static and PDF were re-run by me (label and id list per table; the two files separately): all clean, 0 entries in any `broken/longLines/crowded/missing/codeMissing/outOfPage/overlaps/blank` list. DOM (lead's scans): dl-fix-6 and dl-fix-7 desktop and mobile `bad: []`; dl-fix-8 mobile `bad: []`, desktop `bad` only d052 (see above).

- a161: annotation line 6. Counted the psycopg code string from 1: line 6 is `"VALUES (%s, ...) "`; lines 11, 13, 17, 19 still right.
- a163: callout now says section 16 (kicker 16 is "Added check: Retry-After as seconds or a date", 17 is Real-world applications). `ok7` now "200: page 5" / sub "20 rows; 120 in all": FakeAPI 120 orders, page_size 25, so page 5 has 20 rows. Equivalent to the reviewer's right text.
- a169: header "value", rows "revenue last week" / "revenue this week". 93000 - 1860 - 12152 + 1274 = 80262.
- e127: line 24 of SRC[8] is the `apply(conn, events)` call after `events[:3]`; text equals the reviewer's. Takeaway equals the source line 212.
- e128: `SUM(amount_cents)` is what `per_day()` selects.
- e129: verdict text equals the reviewer's; it agrees with the source ("Why it matters").
- e132: A5, A7, A10 are the rows older than 48 h (source prints 51, 120, 100 h). Text equals the reviewer's. "passes with half the rows bad" is correct for a 50% threshold.
- e133: text equals the reviewer's.
- e137: `diff` = source - target = -30, 50, 60. All three rows highlighted, caption equals the reviewer's.
- e140: re-ran Example 1 with git 2.49.0 in `HX4/g1..g4` (scratch): all commit dates fixed to one second, 3 of 3 runs print `Merge...`, `Add clean_amount`, `Strip dollar sign in clean_amount`; with the branch commit 1 s later `Strip...` prints first. The margin is right. Callout matches the source (Examples 4 and 5 simulate; Example 3 is a merge-rules function).
- e165: counts checked in the source: Example 1 all 12 with `order_date`, Examples 2 and 5 the first 9, Example 4 the first 5, Example 3 all 12 without dates. PDF p4 `outOfPage` now empty. 390 px overflow now 0, light and dark. Spark claims (window diagram, temp view) cannot run here: checked against Spark documentation semantics only (hash partitioning by the PARTITION BY keys, one partition may hold several keys; no PARTITION BY moves all rows to one partition with a warning; temp view names a lazy plan; `spark.sql` returns a DataFrame).
- e167: line 17 of SRC[0] is `orders.repartition("order_date")`; the new annotation matches Spark semantics (documentation only, not run).
- e170: order 1 is on line 2 and order 4 on line 5 (header line 1, `enumerate(start=2)`).
- d059: re-ran `EXPLAIN` on `public/data/northwind.sql` in PGlite 0.5.10 (PostgreSQL 18.6): `Seq Scan on customers c`, `Filter: (NOT (ANY ... (hashed SubPlan 1).col1 ...))`. New cell equals the reviewer's right text and the source ("usually planned as a hashed subplan").

## Not wrong, noted

- Reviewer's original notes stay in each block, so old wrong text is quoted there on purpose.
- I started `tsc --noEmit` once by mistake and stopped it; it created no files.
