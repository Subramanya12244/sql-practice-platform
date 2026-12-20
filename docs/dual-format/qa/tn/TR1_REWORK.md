# TR1 rework: note/recursive-cte

File changed: `frontend/src/site/content/handwritten/note/recursive-cte.ts` (backup: `/private/tmp/claude-501/s/368201077008/scratchpad/TR1/recursive-cte.ts.bak`). Author stays TS2. Status `review`, review `content: "pending"`, `visual: "pending"`, reviewer `""`. HTS2's notes kept; a first note "TR1 rework: ..." lists every change.

## Finding
The note said employee 1 (Nancy) has `reports_to` NULL on the site. `frontend/public/data/northwind.sql:169-176` leaves her NULL, but `:719-722` ("Org chart (as in the original Northwind)") sets her to 2. Only Andrew Fuller (2) is NULL. The converter read only the first UPDATE.

## Corrections
1. `EMP_SETUP` row 1 is now `(1, 'Nancy', 'Davolio', 2)`. The comment above it is now true.
2. Intermediate text-block caption: now "The printed note's visual explanation; it matches the site's Northwind, where Nancy (1) reports to Andrew (2)." The code block itself is verbatim.
3. Deleted the callout "On this site's Northwind, Nancy has no manager".
4. Levels diagram (`provenance: "real"`) redrawn from re-run values: node `e1` dropped; `l2` label "1, 3, 4, 8"; desc "Level 1, the anchor row with no manager: Andrew (2). Level 2 ... 1, 3, 4, 5 and 8."; caption "Levels are the real output of the next example."
5. Org example output: first rows `[2 Andrew Fuller NULL 1]`, `[1 Nancy Davolio 2 2]`, then 3, 4, 5, 8 (level 2) and 6, 7, 9 (level 3).
6. Path example output: `["1", "Nancy -> Andrew"]`.
7. CYCLE example output: `["1", "2", "false"]`.
8. Found beyond HTS2: the reports-of-5 walkthrough said "For manager 2 the same query returns 3 to 9". With Nancy under Andrew it returns 1, 3, 4, 5, 6, 7, 8, 9. It now says "1 and 3 to 9: Nancy (1) reports to Andrew too."

## Full re-check (PGlite, whole `northwind.sql` loaded, and the fixed `EMP_SETUP`)
Script: `/private/tmp/claude-501/s/368201077008/scratchpad/TR1/v.mjs`. Both data sets gave identical results.
- org, path, CYCLE outputs match the corrected note. Reports-of-5 gives 6, 7, 9. Nobody reports to 6, 7 or 9. Count-to-5 gives 1..5.
- Site `employees`: ids, names and reports_to match `EMP_SETUP`. Andrew is "Vice President, Sales", so "2 (VP ...)" holds.
- Iteration list: anchor 2; 1, 3, 4, 5, 8; then 6, 7, 9; then none. Correct.
- January 2024 days output matches on the 7 made-up orders. Site orders span 1996-01-01 to 1998-12-28, with 0 rows from 2024, so "every day would show 0" holds.
- Made-up 3-row loop: `[1,2,false] [2,3,false] [3,1,false] [1,2,true]`. Matches.
- Error messages, quoted exactly and reproduced: `recursive query "chain" column 4 has type character varying(50) in non-recursive term but type character varying overall`; `recursive reference to query "r" must not appear more than once`; `aggregate functions are not allowed in a recursive query's recursive term`.
- Walkthrough line numbers re-counted against each printed code block: all correct (nums, org, reports, chain, days, CYCLE, loop). Syntax annotations lines 1, 3, 6: correct.
- Printed code is verbatim.

## Checks run (real results)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:recursive-cte"`: 20 passed, 4188 skipped.
- `TN_LABEL=recursive-cte-rework TN_IDS=note/recursive-cte npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 2 files, 4 tests passed.
- `npx tsc -b`: no output, exit 0.
- Not run, by rule: screenshots, browser, `klib:index`, `dual:status`, full suite.

## Limitation
No screenshots. The redrawn diagram is unchecked in pixels (label fit); static and PDF checks passed.
