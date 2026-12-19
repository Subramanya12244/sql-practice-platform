# HX2 re-check, round TN (8 notes)

Result: all 8 sides passed, status published, reviewer HX2.

| Note | Side | Verdict | Evidence |
|---|---|---|---|
| dbt-incremental-models | content | passed | lines [7,8] text starts "Oldest first, at most 5 rows. In the output, "; code lines 7-8 are ORDER BY / LIMIT 5 |
| dbt-models | visual | passed | titles "Staging view"/"Mart table", paths in captions; de-note-03-fix-visual-mobile/desktop.json bad [], overflow 0; fix-static and fix-pdf clean |
| comparison-operators | content | passed | line 7 annotation reworded, targets `expr IS [NOT] NULL` |
| null-handling | content | passed | line 1 annotation reworded, targets `col IS NULL / col IS NOT NULL` |
| distinct | content | passed | step 2 lines [1,1] = SELECT DISTINCT line |
| order-by | content | passed | PGlite: 18.00 products are 1, 35, 39, 76; six-product order matches |
| inner-join | content | passed | PGlite: JOIN without ON is a syntax error |
| join-cardinality | content | passed | PGlite: 25 orders each with 1-4 lines; top-5 = 10267, 10315, 10343, 10323, 10347 |

Diffs vs lead/bak copies: only fix lines and review line differ (6 SQL notes; no bak for the two dbt notes, checked in place).
Vitest (8 notes filter): 108 passed before and after.
sql-note-03: sql-note-03-fix-static.json and -pdf.json clean for all six; DOM unchanged by text-only edits.
No screenshots taken.
