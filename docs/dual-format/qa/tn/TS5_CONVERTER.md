# TS5 converter report: sql-note-05 (round TN, 2026-12-19)

Converter TS5 (two sessions). All 13 notes are in `frontend/src/site/content/handwritten/note/<ref>.ts` with `author: "TS5"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`. Nothing was committed, pushed or deployed. No screenshots or image files were made.

- **Session 1** wrote dense-rank, first-value, lag, last-value, lead, moving-averages and over.
- **Session 2 (resumed)** gated those 7. All were green, so they are unchanged. It then converted partition-by, rank, ranking-within-groups, row-number, running-totals and window-order-by.

## Gates (run 2026-12-19, session 2)
- **Handwritten notes:** `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<13 ids>)\b"` gave **168 passed**, 0 failed. Every note was matched.
- **Static check:** `TN_LABEL=sql-note-05 TN_IDS=note/... npx vitest run src/test/dualQaStaticTn.test.ts` passed. Output: `qa/tn/sql-note-05-static.json`. All 13 notes have 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams.
- **Types:** `npx tsc -b` is clean.

## Per note
Column key:
- **Code kept**: source fences reproduced verbatim.
- **Examples**: `example` blocks, all `run: "pglite"` with self-contained setups that start with `DROP ... IF EXISTS`. The gate checks their output.
- **NW tables**: printed queries re-run in PGlite on the whole `public/data/northwind.sql`, shown as captioned `table` blocks.

| Note | Sections | Drawn | Visual | Code kept | Examples | NW tables | Omitted |
|---|---|---|---|---|---|---|---|
| dense-rank | 8 | 3 | 4 | 5/5 | 3 | 2 | Quick revision |
| first-value | 8 | 2 | 3 | 6/6 | 2 | 4 | Quick revision |
| lag | 8 | 2 | 3 | 6/6 | 4 | 4 | Quick revision |
| last-value | 8 | 2 | 3 | 7/7 | 1 | 3 | Quick revision |
| lead | 8 | 3 | 4 | 6/6 | 1 | 4 | Quick revision |
| moving-averages | 8 | 2 | 4 | 6/6 | 2 | 3 | Quick revision |
| over | 8 | 4 | 6 | 7/7 | 3 | 2 | Quick revision |
| partition-by | 8 | 4 | 6 | 7/7 | 5 | 5 | Quick revision |
| rank | 8 | 2 | 3 | 5/5 | 6 | 4 | Quick revision |
| ranking-within-groups | 8 | 3 | 7 | 8/8 | 5 | 6 | Quick revision |
| row-number | 8 | 3 | 5 | 6/6 | 3 | 5 | Quick revision |
| running-totals | 8 | 2 | 3 | 7/7 | 6 | 5 | Quick revision |
| window-order-by | 8 | 3 | 7 | 6/6 | 4 | 4 | Quick revision |

Every "Quick revision" heading becomes the takeaways card. No code is omitted. In rank and row-number, the printed visual is a Markdown table (not a code fence), so it is redrawn as a `transform`.

## Source issues
1. **window-order-by, Simple examples** [minor, non-determinism]. The printed `rows_frame` window uses `ORDER BY order_date` only, and same-day orders tie. PGlite summed 10332 before 10248, so in the displayed order `rows_frame` goes 212.57 and then 82.88. The note shows this real output, explains it, and adds a labelled `order_id` tie-break re-run (section 4 and a compare in Common mistakes).
2. **Stale question numbers in the prose** [minor]. No site question has any of these numbers:
   - running-totals: "question 101" and "question 119";
   - row-number: "question 98 pattern";
   - ranking-within-groups: "question 99 style" and "questions 106, 108".

   The notes link the frontmatter questions instead: q150, q168, q147, q149, q155, q157, q23 and q14.
3. **row-number, pagination** [minor]. The outer query has no `ORDER BY`, so the page's row order is not guaranteed. The note annotates this.
4. **Ties left open by the printed `ORDER BY`** [display only]. The NW tables add a sort key and label it in the caption, in:
   - partition-by simple (`product_name`);
   - rank, "window over aggregate" (`employee_id`);
   - window-order-by intermediate and `EXCLUDE` examples (`product_name`).

   ranking-within-groups "all three functions" is shown exactly as run, with a note that `rn` among the four 18.00 products is arbitrary.
5. **ranking-within-groups** says "No `QUALIFY` clause in PostgreSQL 16". This is kept. The note adds that PGlite (PostgreSQL 18.6) also rejects it.

## Points for QA
- **NW tables are not gate-checked.** Their values come from the scratch runner (`nw.mjs`, whole `northwind.sql`).
- **row-number DELETE example.** It was re-run inside `BEGIN` … `ROLLBACK`: 25 of 250 rows were deleted, and the count was back to 250 afterwards.
- **partition-by first diagram.** It uses `kind: "architecture"` with 3 group frames (`direction: "down"`). Check that it renders in the DOM run.
- **window-order-by transform.** It has 6 columns with strings like `10 20 20 20`. Check width at 390 px.
- **row-number and ranking-within-groups mistake compares.** Each holds a one-line query that is not printed in the source. These are short code blocks, and the PGlite error text was verified.
- **Diagram self-check done.**
  - Edge direction follows evaluation order.
  - Decision diamonds (ties?, frame end?, exactly N rows?) have labelled yes/no or mode edges.
  - Walkthrough line numbers were counted from line 1 of each `code` string.
