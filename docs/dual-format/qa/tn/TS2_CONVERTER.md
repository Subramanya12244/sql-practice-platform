# TS2 converter report: sql-note-02 (round TN, 2026-12-19)

All 13 notes written to `frontend/src/site/content/handwritten/note/<ref>.ts`. Each has `author: "TS2"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`, with sourceHash taken from the current printed source.

Final checks:
- `handwrittenNotes.test.ts`, filtered to these 13 ids: 224 passed, 0 failed.
- `dualQaStaticTn.test.ts` (TN_LABEL=sql-note-02): 14 passed. No `broken` entries, no `longLines`, no `crowded` diagrams (`qa/tn/sql-note-02-static.json`).
- `npx tsc -b`: exit 0.

## Per note

"Code kept" is the number of printed fenced blocks reproduced verbatim (as `code` blocks or as executed `example` code). New examples are all `run: "pglite"` with self-contained sample data, so the output shown is real. Each example has an `outputNote` saying it ran on a sample, not on Northwind.

| Note | Sections | Drawn diagrams | Visual blocks | Code kept/total | Examples (pglite) | Omitted |
|---|---|---|---|---|---|---|
| conditional-aggregation | 9 | 3 | 5 | 8/8 | 6 | Quick revision (takeaways) |
| count-case-when | 9 | 2 | 3 | 8/8 | 7 | Quick revision |
| count | 9 | 2 | 3 | 7/7 | 5 | Quick revision |
| filter-clause | 8 | 1 | 3 | 8/8 | 6 | Quick revision |
| group-by | 9 | 2 | 4 | 9/9 | 5 | Quick revision |
| having | 8 | 3 | 4 | 9/9 | 5 | Quick revision |
| min-max | 9 | 1 | 3 | 9/9 | 6 | Quick revision |
| sum | 8 | 2 | 3 | 8/8 | 6 | Quick revision |
| cte-vs-subquery | 10 | 1 | 5 | 8/8 | 4 | Quick revision |
| cte | 10 | 2 | 3 | 7/7 | 5 | Quick revision |
| multiple-ctes | 9 | 1 | 3 | 6/6 | 4 | Quick revision |
| recursive-cte | 10 | 2 | 4 | 8/8 | 7 | Quick revision |
| case | 10 | 2 | 4 | 8/8 | 7 | Quick revision |

There is no `omittedCode`: every printed block is reproduced. Many printed queries were run verbatim on the sample data. Every error message quoted in a sheet was produced in PGlite.

## Source issues (verified in PGlite)

1. **count-case-when, "How it works".** The sentence "SUM(CASE ... ELSE 0 END) ... returns NULL (not 0) on zero rows only if every value is NULL" is garbled. Verified behaviour: with input rows and no match, SUM returns 0. With no input rows at all, SUM returns NULL while COUNT returns 0. The sheet states the verified behaviour in a labelled callout and shows an executed example.
2. **case, "PostgreSQL specifics".** The printed example `CASE WHEN false THEN 1/0 END` returns NULL in PostgreSQL (PGlite); it does not error. The principle is right: `SELECT CASE WHEN x > 5 THEN 1/0 END FROM t` fails with `division by zero` even when no row matches. The sheet uses that verified example.
3. **recursive-cte, "Visual explanation".** The printed iteration list follows classic Northwind, where Nancy (1) reports to 2. In the site's `public/data/northwind.sql`, employee 1 has `reports_to` NULL, so the anchor returns 1 and 2, and iteration 1 returns 3, 4, 5 and 8. The printed block is kept verbatim with a callout, and the examples use the site's real employee rows.
4. **cte-vs-subquery, "How it works" (minor wording).** "A CTE cannot be correlated with the outer query" is true only for a top-level `WITH`. A `WITH` inside a correlated subquery can use the outer alias. Both behaviours were checked in PGlite. The sheet adds a margin note.

## Points for QA

- Two examples add `ORDER BY` to a printed query that has none, so tied rows come back in a stable order: min-max (tie-safe top customer) and multiple-ctes (tie-safe top employee). Each is labelled "Added line (not in the printed query)". The printed query is also kept verbatim as a `code` block.
- having: a margin explains that on a table named `orders`, `HAVING orders > 3` gives `operator does not exist: orders > integer` (whole-row reference). The alias case uses `n` (`column "n" does not exist`).
- recursive-cte: the January 2024 calendar example runs on made-up 2024 orders. The outputNote says the site's Northwind (1996-1998) would show 0 every day.
- recursive-cte: there is an extra cyclic 3-row example, so the `CYCLE` guard actually fires (labelled as not in the printed note).
- Diagrams with `provenance: "real"` show executed values: min-max ties, sum freight inflation, and recursive-cte levels. All others are `conceptual`.
- Visual rendering was not inspected (no screenshots, by rule). The DOM and PDF JSON from the lead's runs are still needed.
