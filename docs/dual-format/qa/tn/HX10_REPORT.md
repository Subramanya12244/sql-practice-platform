# HX10 re-check (round PR): pattern/self-referencing, pattern/year-over-year-growth

Verdict: both passed, status published.

- self-referencing: diff vs pre-fix = pairs caption + review block only. Caption matches HTP3 text. PGlite on whole northwind.sql: 13 pairs; tied groups (manager, employee_a): Janet 3, Margaret 2, Nancy 4, Michael 2; Steven 1, Robert 1 single. Shown rows (first 4 + Robert-Anne 5) match.
- year-over-year-growth: diff = table rows, caption, review block only. Query re-run: 12 rows; 1996-01-01 1283.18, 1996-04-01 844.94, 1996-07-01 817.71, last 1998-12-01 838.07; all 12 freight_last_year NULL.
- Lead JSON (static, pdf, visual desktop/mobile) clean.
- Gate: handwrittenNotes -t pattern:(self-referencing|year-over-year-growth): 26 passed, 4498 skipped (after edits).
