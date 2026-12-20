# HRC report: note/recursive-cte after TR1 rework (round PR, 2026-12-20)

Reviewer HRC. Author TS2, rework TR1. Whole note reviewed, not only the changes. No screenshots, browser, Playwright, preview build, `klib:index`, `dual:status` or full suite.

| Note | Verdict | Issues |
|---|---|---|
| recursive-cte | published (content passed, visual passed) | none |

## Rework diff
Diffed against `/private/tmp/claude-501/s/368201077008/scratchpad/TR1/recursive-cte.ts.bak`. All 7 HTS2 replacements applied as written. TR1's extra fix (reports-of-5 walkthrough: "For manager 2 the same query returns 1 and 3 to 9") is correct. Nothing else changed.

## Content checks (PGlite 18.6, whole `frontend/public/data/northwind.sql` loaded)
Script: `/private/tmp/claude-501/s/368201077008/scratchpad/HRC/check.ts` (run with `npx vite-node`); output `.../HRC/check.out`.
- Site `employees` match `EMP_SETUP` row for row: Nancy (1) reports to 2; only Andrew (2) is NULL; Andrew is "Vice President, Sales". `first_name` is `varchar(50)`.
- The note has 7 `pglite` examples. Each output equals a fresh run on its own setup. The 4 `EMP_SETUP` examples (org, reports of 5, path, CYCLE) also equal a run on the site data.
- The levels diagram (`provenance: "real"`) equals a real run per iteration: 0 gives 2; 1 gives 1, 3, 4, 5, 8; 2 gives 6, 7, 9; iteration 3 finds nothing. Edges point from manager to reports. The printed iteration text block matches this run.
- Reports of manager 2 = 1, 3 to 9. The three quoted error messages reproduce exactly: the varchar(50) column 4 error, "must not appear more than once" and "aggregate functions are not allowed". Site orders span 1996-01-01 to 1998-12-28, with 0 rows in 2024.
- All 8 printed code blocks are verbatim (checked by program). All 15 printed headings are taught; Quick revision is carried verbatim as the takeaways. All walkthrough and annotation line numbers were re-counted.
- Recursion semantics:
  - count-to-5 and the calendar stop through their WHERE clause.
  - `CYCLE` marks the repeated row (`1,2,true`) and does not follow it.
  - On the 3-row loop, `UNION` alone stops after 3 rows. With a level column, `UNION` does not dedupe, so only a depth limit stops it. The note's "prevents some cycles" is therefore accurate.
  - `SEARCH BREADTH FIRST` runs. `RECURSIVE` is required. The PostgreSQL 14+ claims hold.

## Visual checks (text only)
- Static check (`TN_LABEL=recursive-cte-hrc`): 2 diagrams; 0 broken, 0 long lines, 0 crowded. `qa/tn/recursive-cte-hrc-static.json`.
- PDF check: 12 pages and 12 sections. No missing headings or code lines, no out-of-page text, no overlaps, no blank pages. `qa/tn/recursive-cte-hrc-pdf.json`.
- The lead's DOM scan, `recursive-cte-rework-visual-{desktop,mobile}.json`, ran in light and dark. It found:
  - `bad: []` and overflow 0;
  - 2 SVGs, none empty, with 0 clipped and 0 overlaps;
  - no heading skips;
  - 0 contrast failures and 0 console errors.

## Gate
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:recursive-cte"`: 20 passed before writing the verdict, and again after.
- `dualQaStaticTn` + `dualQaPdfTn`: 2 files, 4 tests passed.

## Limitations
- No screenshots, by rule. The pixel-level label fit of the redrawn levels diagram is unverified. The DOM and PDF text checks found no problem.
- Not run, by rule: `klib:index`, `dual:status`, `tsc -b`, full suite. The lead runs these at the end.
