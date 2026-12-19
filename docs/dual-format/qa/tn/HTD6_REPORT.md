# QA report: HTD6, batch de-note-06 (round TN)

Reviewer label: HTD6. Date: 2026-12-19. Converter: TD6. No commit, push or deploy. No screenshots, browser, Playwright, preview build, `klib:index`, `dual:status` or full suite.

The review set had 11 theory notes in `frontend/src/site/content/handwritten/note/`: dwh-data-modelling, dwh-dimension-tables, dwh-fact-tables, dwh-historical-data, dwh-natural-keys, dwh-oltp-vs-olap, dwh-partitioning, dwh-slowly-changing-dimensions, dwh-snowflake-schema, dwh-star-schema, dwh-surrogate-keys.

**Result:**
- 7 notes are published: dwh-data-modelling, dwh-fact-tables, dwh-historical-data, dwh-natural-keys, dwh-oltp-vs-olap, dwh-partitioning, dwh-surrogate-keys.
- 4 notes have changes requested, each with one [minor] defect. They stay `review`:
  - dwh-dimension-tables, dwh-slowly-changing-dimensions and dwh-star-schema: content defects; their visual review passed.
  - dwh-snowflake-schema: a walkthrough line reference defect (visual); its content review passed.
- No [major] defects.

Verdicts and notes are in each note's `review` field. Each changes-requested note starts with its defect line in the form "[minor] section / block (file:line) | wrong | right". Each note then has a content line, a visual line and a limitation line.

## Checks run

### Gates
- `TN_LABEL=de-note-06 TN_IDS=<11 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 2 files, 24 tests passed.
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(…11 refs…)"`: run before review and again after the verdicts were written. Both runs: 148 passed, 0 failed.

### Content
- I read each printed source (`content/notes/warehousing/<ref>.md`) and its note side by side, in full.
- Every `pglite` example (41 in total: 2, 5, 4, 4, 4, 3, 4, 4, 3, 4, 4) was re-run in its own **fresh** PGlite instance (scratch `fresh.mjs`). All 41 match, and none uses `TEMP`. No example's output depends on state left by another note.
  - Setups in dwh-data-modelling do not start with `DROP … IF EXISTS`, unlike the rest of the batch. This is harmless: the examples run in a fresh database.
- Every Northwind caption was re-run on `public/data/northwind.sql` in PGlite (scratch `nw.mjs`), and all match:
  - customers: 91 rows, 91 distinct;
  - SCD keys 92 and 93; Type 3 `ALFKI, Munich, Berlin`;
  - md5 hash_diff values;
  - freight 9851.61 against 23554.40;
  - minimum order 10248;
  - partition routing 85/82/83; detach result `1997-02-02, 66`;
  - Seafood 854 units;
  - star: first row 1996 Beverages 11705.40; validation 138319.80 / 138319.70 / 0;
  - surrogate lookup -1:1, 1:11, 2:11, 3:11.
- I dumped every walkthrough and annotation line reference next to the code line it points at (scratch `lines.mjs`; 200 references). This found one off-by-one pair in dwh-snowflake-schema.
- Walkthrough arithmetic was re-checked by hand, for example:
  - revenue 3856.00;
  - double count 317.85;
  - allocation sum 32.37;
  - rounding drift 13.99 against 14.00;
  - drill-across 360 and 45.
- Topic checks:
  - **SCD 1/2/3:** close-then-insert works. `IS DISTINCT FROM` and `<>` behave as stated on NULLs. The single-snapshot rule for data-modifying CTEs is right for PostgreSQL. The MERGE claim is correct for PostgreSQL 15 and later.
  - **Surrogate and natural keys:** a manual `-1` does not advance the identity sequence. NULL does not match the `-1` row. The partial unique index with `ON CONFLICT … WHERE is_current` works. `row_number()` keys drift on rebuild. The quoted error texts are real.
  - **Fact grain and additivity:** the grain and additivity rules are correct and stated generally.
  - **Partitioning:** `FROM` is inclusive and `TO` is exclusive. The DEFAULT partition works as stated. The real plans show pruning on the raw key (1 partition) and none with `EXTRACT` (3 partitions). DETACH keeps the table. A primary key must include the partition column.
- The converter's points for QA were checked: freight cent, bi-temporal table labelled illustrative, both EXPLAIN plans, row/column-store diagram, star-join margins, illustrative keys 1/4/7/8. The source issues are labelled in captions (historical-data TEMP re-create, star schema without foreign keys).

### Visual (text evidence only)
- Static JSON: 0 broken references, 0 long label lines and 0 crowded diagrams across all 11 notes.
- PDF JSON: 9 to 12 pages per note. No missing headings or code lines, no out-of-page text, no overlaps and no blank pages.
- The lead's DOM scan (390 and 1280 px, light and dark; 22 entries each) found nothing bad: HTTP 200, 0 overflow, 12 sections each, no empty or clipped SVG and no overlaps, one h1 with no skips, no contrast failures, no console errors. Both JSON files are newer than every note's last edit.
- I read the diagram specs against the printed Mermaid and the SQL. Edge directions and labels are right, and tones fit.

## Per note

| Note | Content | Visual | Status | Defect |
|---|---|---|---|---|
| dwh-data-modelling | passed | passed | published | – |
| dwh-dimension-tables | changes-requested | passed | review | [minor] big-idea / anatomy table (:28) \| Unknown row `[-1, null, …]`; the section 4 DDL has `product_id int NOT NULL` \| `[-1, -1, "Unknown", "Unknown", "Unknown"]` |
| dwh-fact-tables | passed | passed | published | – |
| dwh-historical-data | passed | passed | published | – |
| dwh-natural-keys | passed | passed | published | – |
| dwh-oltp-vs-olap | passed | passed | published | – |
| dwh-partitioning | passed | passed | published | – |
| dwh-slowly-changing-dimensions | changes-requested | passed | review | [minor] big-idea / comparison "The common SCD types" (:29-30) \| row 1 `verdict: "bad"` and row 2 `verdict: "good"` rank the types; the print does not, and its exercise 1 picks Type 1 for corrections \| delete both verdicts |
| dwh-snowflake-schema | passed | changes-requested | review | [minor] practical / example "Flatten four sample products" walkthrough (:335-336) \| `[10, 10]` points at `FROM dim_product p`; `[13, 13]` points at a blank line \| `[11, 11]` and `[14, 14]` |
| dwh-star-schema | changes-requested | passed | review | [minor] why / bullet 3 and margin (:35, :38) \| presents a "star join" optimisation as a PostgreSQL feature; PostgreSQL has no dedicated star-join operator \| exact replacement text is in the note's review notes |
| dwh-surrogate-keys | passed | passed | published | – |

## Systemic patterns for converters
- Walkthrough line references in long examples can drift by one line. A line-ref dump catches this.
- Avoid adding good/bad verdicts to a comparison when the print only lists options.
- When carrying a printed claim about an engine feature, say whether it is engine-specific. The star schema note is the example.

## Engine defects
None found from the text evidence.

## Limitations
- Layout at 390 px, ER rendering and `transform` rendering (SCD note) were judged only from the specs, the static JSON and the DOM JSON. No screenshots were taken, per round TN.
