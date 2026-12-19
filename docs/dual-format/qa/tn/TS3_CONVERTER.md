# TS3 converter report: sql-note-03 (round TN, 2026-12-19)

Converter TS3. All 13 notes are written to `frontend/src/site/content/handwritten/note/<ref>.ts` with `author: "TS3"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`. Nothing was committed, pushed or deployed. No screenshots or image files were made.

## Gates (run 2026-12-19)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "handwritten note:(<13 ids>) "`: **164 passed**, 0 failed.
- Static check: `TN_LABEL=sql-note-03 TN_IDS=note/... npx vitest run src/test/dualQaStaticTn.test.ts` passed. Output: `qa/tn/sql-note-03-static.json`. All 13 notes have 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams.
- `npx tsc -b`: clean. The first run flagged an unused const in `inner-join.ts`; that is fixed.

## Per note
Column key:
- **Code kept**: source fences reproduced verbatim, in `code` blocks or as the code of an `example`.
- **Examples**: new `example` blocks, all `run: "pglite"`, with output checked by the gate.
- **NW tables**: printed queries re-run in PGlite on `public/data/northwind.sql` and shown as captioned `table` blocks.

| Note | Sections | Drawn | Visual | Code kept | Examples | NW tables | Omitted |
|---|---|---|---|---|---|---|---|
| comparison-operators | 8 | 2 | 5 | 8/8 | 6 | 0 | Quick revision |
| distinct | 8 | 3 | 4 | 7/8 | 5 | 0 | code 7, Quick revision |
| intro-to-sql | 7 | 3 | 4 | 5/6 | 1 | 1 | code 5, Quick revision |
| limit-offset | 7 | 2 | 5 | 7/8 | 3 | 2 | code 7, Quick revision |
| logical-operators | 7 | 2 | 3 | 7/7 | 4 | 2 | Quick revision |
| null-handling | 8 | 3 | 4 | 8/8 | 4 | 5 | Quick revision |
| order-by | 7 | 2 | 4 | 7/7 | 3 | 1 | Quick revision |
| select | 7 | 2 | 3 | 7/8 | 3 | 4 | code 7, Quick revision |
| where | 8 | 3 | 4 | 9/9 | 3 | 4 | Quick revision |
| cross-join | 7 | 3 | 4 | 6/6 | 2 | 5 | Quick revision |
| full-outer-join | 7 | 3 | 3 | 5/6 | 2 | 4 | code 5, Quick revision |
| inner-join | 8 | 2 | 3 | 7/8 | 3 | 6 | code 7, Quick revision |
| join-cardinality | 8 | 2 | 3 | 6/6 | 4 | 5 | Quick revision |

Every omitted code block is a plain-text ASCII picture. Each one is redrawn natively: as a transform, an ER diagram or a three-region flow. Every "Quick revision" heading becomes the takeaways card.

## Source issues
1. **logical-operators, Intermediate examples** [factual]. The source says: "Without them, this would return every discontinued product regardless of price." This is wrong. Without the parentheses the condition parses as `category_id = 1 OR (discontinued AND unit_price < 20)`. That returns every category-1 product regardless of price, and returns discontinued products only when they cost under 20. Verified in PGlite. The note keeps the printed code, states the verified behaviour, and adds a with/without example.
2. **intro-to-sql, Introduction** [stale]. The source says "This site uses PostgreSQL 16". The in-browser engine is PGlite 0.5.10, and it reports `PostgreSQL 18.6`. The note says "PostgreSQL in the browser (PGlite, which reports PostgreSQL 18.6)".
3. **select, How it works** [imprecise]. The source says aliases are not visible in "GROUP BY expressions". PostgreSQL does accept a **bare** output alias in `GROUP BY`; only an alias inside an expression fails. Verified in PGlite. The note shows this as a PGlite example.
4. **cross-join, PostgreSQL specifics** [minor]. The source says mixing comma joins with `JOIN` causes "missing FROM-clause entry" errors. The real PostgreSQL message is `invalid reference to FROM-clause entry for table "a"`. The note quotes the verified message.
5. **full-outer-join, Simple examples** [minor]. The lead-in says "including customers with no orders". The query's `WHERE` returns **only** the unmatched rows of both sides. The caption in the note says this.

Checked and correct (no issue):
- Northwind data claims: 1 order with a NULL employee; 9 × 3 = 27; `NOT IN` returns 0 and `NOT EXISTS` returns 1; prices 263.50, 123.79 and 97.00; FISSA has no orders.
- Truth tables.
- `'10' < '9'`.
- The `ROUND(float, 2)` error.
- The `FULL JOIN` non-equi error text.

## Points for QA
- **Sample data.** Several printed queries run verbatim as `example`s on small self-contained samples, so the gate can check them. Each one carries an `outputNote` saying that the sample is not the Northwind table. Check that this provenance label reads clearly.
- **NW tables.** These are real outputs of the printed queries on `public/data/northwind.sql`. They are labelled in their captions, and the gate does not re-check them. Some show dataset quirks, and the captions explain them:
  - every `reorder_level` is 0 for the first rows, so `NULLIF` gives NULL ratios and the reorder flags are false;
  - one value carries float noise: `323.9999994635582`.
- **limit-offset WITH TIES example.** The order among the tied B, C and D rows is unspecified. The walkthrough says so, but the expected output fixes one order. PGlite gives that order deterministically today.
- **cross-join NW(3).** Seafood and Beverages tie at 12, so their order in the static table is arbitrary.
- **Annotation line numbers.** Several printed `sql-syntax` blocks contain blank lines. Every annotation was checked against its code line with a script (`anncheck.mjs`), and three off-by-blank-line notes were fixed. Re-check `limit-offset` (lines 5 and 7), `select` (lines 4 and 5) and `inner-join` (line 7).
- **Visual limits.** Visual evidence is text-only: the static JSON and the specs. Wrapping of the long `transform` op labels and of the 8-table ER block at 390 px needs the lead's DOM scan.
- **Generator.** The notes are produced by `/private/tmp/claude-501/s/307459877796/scratchpad/TS3/gen.mjs` from `specs/<ref>.mjs`. The generator copies verbatim code by fence index and fills outputs from PGlite. Edit the spec and re-run the generator, or edit the `.ts` directly.

## Not converted
None.
