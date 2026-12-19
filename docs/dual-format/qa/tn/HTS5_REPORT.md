# QA report: sql-note-05 (theory-notes round TN)

Reviewer label: HTS5. Date: 2026-12-19. Converter: TS5.

The review set had 13 theory notes in `frontend/src/site/content/handwritten/note/`: dense-rank, first-value, lag, last-value, lead, moving-averages, over, partition-by, rank, ranking-within-groups, row-number, running-totals and window-order-by. Printed sources: `frontend/src/site/content/notes/window-functions/<ref>.md`.

**Result:**
- 10 notes are published: lag, last-value, lead, moving-averages, over, partition-by, rank, ranking-within-groups, running-totals, window-order-by.
- 3 notes have changes requested, all [minor]. They stay `status: "review"`:
  - dense-rank: content passed; visual [minor] (desktop overflow).
  - first-value: content [minor] (2 tie wordings); visual passed.
  - row-number: content [minor] (2 row-order captions); visual passed.
- No [major] defect was found.

Verdicts and notes are in each note's `review` field (reviewer `HTS5`). Each note has a "Content:" line and a "Visual:" line. Every defect uses the form "section / block | wrong | right".

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<13 refs>)\b"`: 168 passed, 0 failed. It ran before the review and again after the verdicts were written. `npx tsc -b` is clean after the edits.
- `TN_LABEL=sql-note-05 TN_IDS=<13 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 28 passed.
  - `qa/tn/sql-note-05-static.json`: 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams.
  - `qa/tn/sql-note-05-pdf.json`: 0 missing headings, 0 missing code lines, 0 out-of-page text and 0 blank pages. There is one overlap entry, on partition-by p1: `"BY" × "."`.

### Content
- Each printed source was read side by side with its note. All `covers` headings are taught, and Quick revision became the takeaways card in every note. Every printed fence was checked verbatim.
- A scratch harness bundled each note with esbuild and ran its SQL in PGlite 0.5.10 (PostgreSQL 18.6):
  - every SQL `code` block ran on the WHOLE `public/data/northwind.sql`, inside `BEGIN` … `ROLLBACK`, and was diffed against the `table` block that follows it;
  - every `example` ran on its own setup in a fresh database.
- The only harness mismatches were labelled excerpts or added sort keys, and each one was confirmed by hand: partition-by simple, rank employee table, ranking-within-groups rows 3–8, running-totals rows 4–8, and window-order-by rows 4–10 / 3–6.
- Every numeric claim in prose and captions was re-run separately. Examples: 43.90 as the first tie at rank 11; DENSE_RANK(30) WITHIN GROUP = 23; RANK(50) WITHIN GROUP = 8; 12 order months; 28.87 average and 25 products above it; FILTER count 73; 10347 as the only order with a NULL employee; NTILE buckets 23/22/22/22; no category ties at 2nd place; 89 customers; 455.75 / 41.02; and every PGlite error text quoted in the notes.
- Ties were checked one by one: all four 18.00 products (1, 35, 39, 76) and the other 9 shared prices, same-day orders (1996-01-01, 1996-01-13, 1996-04-04), and the LIMIT cut-offs.

### Converter report (`TS5_CONVERTER.md`) items
- **Source issue 1 (window-order-by rows_frame):** confirmed. PGlite sums 10332 before 10248. The caption labels this as the engine's tie order, and the order_id re-run gives 129.69 / 212.57.
- **Source issue 2 (stale question numbers):** confirmed. The notes link real questions instead.
- **Source issue 3 (row-number pagination):** the annotation is correct.
- **Source issue 4 (added sort keys):** they are labelled in every listed table.
- **Source issue 5 (QUALIFY):** the syntax error is verified.
- **Points for QA:**
  - The Northwind tables were all re-run (see above).
  - DELETE: 25 of 250 rows, orders 10251..10347, and every order has 1–4 lines (25 orders each).
  - The partition-by architecture diagram is non-empty, with no clipping or overlaps, in the DOM JSON.
  - The 6-column transform has 0 overflow at 390 px.
  - The compare one-liners give the quoted errors.

## Defects

| Note | Side | Tag | Defect (section / block, file:line) |
|---|---|---|---|
| dense-rank | visual | [minor] | `qa/tn/sql-note-05-visual-desktop.json` "bad" lists "horizontal overflow 10px" (light and dark, 1280 px; the mobile scan is clean). The lead's summary said "bad: 0" on both scans, but the desktop file has 2 entries. Likely cause: dense-rank is the only note with long inline-code labels in a comparison. Fix postgres / comparison row 3 label (dense-rank.ts:251): `SELECT DISTINCT unit_price ... ORDER BY unit_price DESC OFFSET n-1 LIMIT 1` becomes `DISTINCT` + `OFFSET n-1 LIMIT 1`, and the full form moves into the cell. Re-scan the desktop page; if the overflow remains, also shorten row 2 (dense-rank.ts:250). |
| first-value | content | [minor] | (1) examples / simple table caption (first-value.ts:167). It says "may list in either order", but four products tie at 18.00 and only three fit under LIMIT 8, so which three appear is not guaranteed either. (2) interview / first product (first-value.ts:341). It copies the printed `ORDER BY order_date, order_id`, which has no product tie-break; on Northwind, 67 customers' first orders have 2+ lines. Add `product_id`. The exact replacement text is in the note's review. |
| row-number | content | [minor] | (1) examples / dedup table caption (row-number.ts:229): rows of the same city are shown in an order that `ORDER BY country, city` does not guarantee. (2) examples / DELETE … RETURNING caption (row-number.ts:254): RETURNING order is not guaranteed. The exact replacement text is in the note's review. |

## Systemic patterns
- These are the converter's strengths: tie-breaks are labelled throughout, excerpts are honest, and the RANGE peer effects are explained.
- The remaining misses are the same kind of problem in each case. A displayed order or set that the query does not guarantee is shown without saying so: LIMIT cutting into a tie group, the rows inside one sort group, and DML RETURNING. A printed tie-break gap (the first-value interview answer) was also copied uncorrected.

## Engine defects and limitations
- No screenshots were taken and no images were read. Visual verdicts rest on the static JSON, the PDF JSON, the lead's DOM JSON and reading the specs.
- The dense-rank overflow element is inferred, not observed. The lead's desktop re-scan after the fix confirms it.
- partition-by PDF overlap `"BY" × "."` on p1: probably glyph spacing in the title or callout text "PARTITION BY …". This needs a screenshot to confirm. It is not attributed to the note's content, and the note's visual verdict is passed.
- The scratch harness is in `/private/tmp/claude-501/s/368201077008/scratchpad/HTS5/` (`chk.mjs`, `nwq.mjs`, `set.mjs`).
