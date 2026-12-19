# HX4 re-check (TS4 notes: left-join, right-join, except, self-join)

All four fixes verified: diff vs pre-fix copy shows only the fix lines and the review block; fix text identical to HTS4's requested text.

- left-join (content): walkthrough lines 5-6 now "`LIMIT 5` allows up to 5 rows, and the sample has only 4 customers." NW setup has 4 customers. Passed.
- right-join (content): two outputNotes added, exact HTS4 text. PGlite on whole northwind.sql: only products 9 and 17 sell 0 units. NWE setup: 4 customers, 4 products, 4 order lines. Passed.
- except (content): "7 customers, 7 orders". PGlite on EXS setup: customers=7, orders=7. Passed.
- self-join (visual): 8 edges manager to report, labels dropped, caption as requested. PGlite on whole northwind.sql: 2 -> 1,3,4,5,8 and 5 -> 6,7,9; only employee 2 has NULL reports_to. Passed.

Lead evidence read: sql-note-04-fix-static/-pdf/-visual-desktop/-visual-mobile all clean.
Gate: `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(left-join|right-join|except|self-join)"` 70 passed, 4138 skipped, 0 failed (before and after edits).
Set: pending side "passed", reviewer "HX4", status "published", "HX4 re-check:" note appended on all 4. No screenshots/browser used.
