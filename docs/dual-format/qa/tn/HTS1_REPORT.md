# QA report: sql-note-01 (theory-notes round TN)

Reviewer label: HTS1. Date: 2026-12-19. Converter: TS1.

The review set had 13 theory notes in `frontend/src/site/content/handwritten/note/`: constraints, database-design, date-time-functions, indexes, jsonb, normalization, primary-foreign-keys, query-optimization, string-functions, temporary-tables, transactions, views and avg.

**Result:**
- 9 notes are published: constraints, database-design, date-time-functions, jsonb, normalization, query-optimization, transactions, views, avg.
- 4 notes have changes requested: indexes (2 defects), primary-foreign-keys (1), string-functions (1), temporary-tables (1). Every defect is [minor] and every visual review passed. These notes stay `status: "review"` until the lead applies the fixes and an HX re-check passes.

Verdicts and notes are in each note's `review` field. A changes-requested note has a "Content:" line, one numbered line per defect in the form "section / block | wrong | right", and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<13 refs>) "` before the review: 332 passed, 0 failed. It ran again after the verdicts were written: 332 passed, 0 failed. `npx tsc -b` after the edits: exit 0. The gate re-runs every `run: "pglite"` example, including the pinned EXPLAIN outputs, and compares the output.
- `TN_LABEL=sql-note-01 TN_IDS=<13 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 28 passed. The run regenerated `qa/tn/sql-note-01-static.json` and `qa/tn/sql-note-01-pdf.json`.
  - Static: 0 broken references, 0 label lines over 24 characters, 0 crowded diagrams.
  - PDF: 13 to 26 pages per note. No missing headings, no missing code lines, no out-of-page text, no overlaps, no blank pages.
- I read the DOM JSON from the lead's run (`qa/tn/sql-note-01-visual-{desktop,mobile}.json`, 390 and 1280 px, light and dark): `bad: []` in both files. I did not regenerate it.

### Content
- I read each printed source (`frontend/src/site/content/notes/<category>/<ref>.md`) and its note side by side, in full.
- A script checked that every printed fenced block appears verbatim in the note. Result: 104 of 105 blocks are present. The missing one is the database-design ASCII ER sketch, which `omittedCode` declares; it is redrawn as an `er` block from the real DDL.
- A second script bundled each note and checked that every walkthrough and annotation line range falls inside its code. Every range does. I also checked by hand what each range points at.
- I re-ran the converter's source corrections and other prose claims in PGlite 0.5.10 (PostgreSQL 18.6). The harness is `scratchpad/HTS1/pg.mjs`; `--nw` loads the whole `frontend/public/data/northwind.sql`. All of the following match the notes:
  - `ADD CONSTRAINT ... NOT NULL a NOT VALID` succeeds on a table that holds a NULL. It stores contype `n` with `convalidated = false`. A later `VALIDATE` fails with `column "a" ... contains null values`.
  - `date_trunc('month', date)` returns `timestamp with time zone`.
  - `ORDER BY 1::text` returns its rows unsorted.
  - A `HAVING ... <= 1` check on the primary key proves nothing; the `> 1` check returns zero rows.
  - An `ON COMMIT DROP` table created alone in autocommit is gone before the next statement: `relation "tmp_shippers_in" does not exist`.
  - `SAVEPOINT can only be used in transaction blocks`.
  - After the whole northwind.sql loads, `n_live_tup` reads 0 for every table.
  - The keyset-pagination plan is `Index Scan using orders_pkey`.
  - jsonb `19.80` keeps its scale, and jsonb orders keys shorter first.
  - The Northwind DDL links shippers through `orders.ship_via`.
- Converter points for QA:
  - `DISCARD TEMP` setups are the known runner workaround (a lead item), not a defect.
  - The jsonb compact display is explained in every affected walkthrough.
  - Every EXPLAIN output carries the renderer tag "Verified output · PGlite (PostgreSQL 18)". The notes tie plans to the sample data: query-optimization says "yours will differ", and indexes says "in this run".
  - Unordered outputs are labelled in three places: pk "parents with no children", views "revenue = 0" and string-functions "split". Two are not labelled: string-functions `LIMIT 3` and the temporary-tables `RETURNING` example. Both are defects below.

### Visual (text evidence only)
- I read every diagram spec. Edge directions follow the real data or control flow. Node values match the run outputs, and tones are consistent.
- The static, PDF and DOM JSON evidence is clean for all 13 notes.

## Per note

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| constraints | passed | passed | published | none; PG18 NOT NULL NOT VALID / contype `n` verified |
| database-design | passed | passed | published | none; ship_via correction and n_live_tup caption verified |
| date-time-functions | passed | passed | published | none; DATE_TRUNC(date) -> timestamptz verified |
| indexes | changes-requested | passed | review | 2 [minor] |
| jsonb | passed | passed | published | none |
| normalization | passed | passed | published | none; `<= 1` correction verified |
| primary-foreign-keys | changes-requested | passed | review | 1 [minor] |
| query-optimization | passed | passed | published | none; Nested Loop Anti Join labelled, plans labelled |
| string-functions | changes-requested | passed | review | 1 [minor] |
| temporary-tables | changes-requested | passed | review | 1 [minor] |
| transactions | passed | passed | published | none; savepoint/BEGIN verified |
| views | passed | passed | published | none |
| avg | passed | passed | published | none |

## Defects (all [minor]; exact text is in each note's review.notes)
1. **indexes.ts:494, 506.** The "Wrong order, PostgreSQL 18 skip scan" walkthrough says PostgreSQL 18 skips through the leading `order_date` values, and that this was "not an option" on 16.
   - In PGlite, `EXPLAIN ANALYZE` of the same setup shows `Index Searches: 1`. That is a full-index scan, not a skip scan.
   - A B-tree condition on a non-leading column is usable in every version, by scanning the whole index.
   - Fix: new title and walkthrough, worded in the note.
2. **indexes.ts:30.** The setup comment says "2,155 order lines, the size of Northwind's order_details". The site's northwind.sql has 250. Fix: name the classic Northwind and give the site's count.
3. **primary-foreign-keys.ts:193, 409.** The `ORDER BY 1::text` walkthroughs present catalog order as the result order. A constant sort key leaves rows in no guaranteed order. Fix: reword both walkthroughs.
4. **string-functions.ts:316.** The printed `LIMIT 3` query has no `ORDER BY`, and the walkthrough does not say which rows return is arbitrary. Fix: add that sentence.
5. **temporary-tables.ts:341.** In `SELECT DISTINCT ... RETURNING`, which name gets id 4 or 5, and the row order, is not guaranteed. The converter report says this walkthrough labels it, but it does not. Fix: add the label.

## Systemic converter patterns
- Labelling unordered output was applied unevenly (2 of 5 cases missed). Converters should grep their own examples for `LIMIT` or `RETURNING` without `ORDER BY`.
- Version-specific planner claims (for example "PG18 skip scan") must be checked against the plan itself: use `EXPLAIN ANALYZE` and look at `Index Searches`.

## Engine defects
- None new. Runner temp-table leakage (`DISCARD TEMP` workaround) is already a lead item.

## Limitations
- Screenshots are forbidden in this round, so pixel-level rendering is unverified for every note. These items in particular:
  - the grouped `architecture` diagram in temporary-tables;
  - the 8-table ER in database-design at 390 px;
  - long plan and JSON lines in output tables at 390 px.
- The DOM JSON (overflow, clipping, contrast, console errors) is clean for these.
