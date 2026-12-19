# HTD3 review report: de-note-03 (round TN, 2026-12-19)

Reviewer HTD3. Batch de-note-03, author TD3, 14 Data Engineering theory notes. No screenshots, images, browser, Playwright, preview build, `klib:index`, `dual:status` or full suite. No commit, push or deploy.

**Result: 12 published, 2 changes-requested ([minor] only, status stays `review`).**

## Checks run (real output)
- `TN_LABEL=de-note-03 TN_IDS=<14 ids> npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 2 files, **30 passed**. `qa/tn/de-note-03-static.json`: 0 broken, 0 long label lines, 0 crowded. `qa/tn/de-note-03-pdf.json`: 8-11 pages each, 12 sections each, no missing headings, no missing code lines, no out-of-page text, no overlaps, no blank pages.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(dbt|elt|etl-architecture|etl-batch|etl-change)"`: **154 passed** before and after writing the verdicts.
- Verbatim check by script: every fenced block in each `sourcePath` is present character-for-character in the note. The only exceptions are the 14 Mermaid blocks, which are redrawn and listed in `omittedCode`. Each redraw was compared edge by edge with the Mermaid source: all match.
- PGlite on the whole `public/data/northwind.sql`:
  - dbt-models: "FISSA and PARIS appear with 0 orders" is **true**.
  - dbt-tests: "one order with a NULL employee" is **true** (1 failure).
- Sample outputs were re-derived by hand where cheap. Examples: ELT HANAR 2997.40; etl-architecture 10252 3597.90; batch May 1997 5636.96; jinja 1998 shipper_3 49.86; incremental GREATEST count 3.
- DOM JSON from the lead's run: desktop `bad: []`. Mobile has one finding: dbt-models, 2px overflow at 390 px (below).

## Per note
| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| dbt-documentation | passed | passed | published | none |
| dbt-fundamentals | passed | passed | published | none |
| dbt-incremental-models | changes-requested | passed | review | [minor] walkthrough, below |
| dbt-jinja | passed | passed | published | env_var risk correctly annotated |
| dbt-macros | passed | passed | published | `grants` 1.2+ correction is right |
| dbt-models | passed | changes-requested | review | [minor visual] 390 px overflow, below |
| dbt-seeds | passed | passed | published | none |
| dbt-snapshots | passed | passed | published | none |
| dbt-sources | passed | passed | published | none |
| dbt-tests | passed | passed | published | none |
| elt-architecture | passed | passed | published | none |
| etl-architecture | passed | passed | published | none |
| etl-batch-processing | passed | passed | published | none |
| etl-change-data-capture | passed | passed | published | pgoutput annotation is right |

## Defects (exact fixes for the lead)
1. **dbt-incremental-models [minor content]**
   - Location: section `examples`, example "Which rows does the 3-day lookback re-read?", walkthrough entry `lines: [7, 8]` (`dbt-incremental-models.ts:154`).
   - Wrong: the entry describes the output rows, but lines 7-8 are `ORDER BY` and `LIMIT`. Current text: "10603 and 10604 are **re-read** (already loaded); 10605 and 10606 are **new**. The `unique_key` makes the re-read rows replace, not duplicate."
   - Right: "Oldest first, at most 5 rows. In the output, 10603 and 10604 are **re-read** (already loaded); 10605 and 10606 are **new**. The `unique_key` makes the re-read rows replace, not duplicate."
2. **dbt-models [minor visual]**: 2px horizontal page overflow at 390 px, in light and dark.
   - Cause found in the content (most likely; a screenshot would be needed to confirm it): the title of the left side of the `examples` compare, `models/staging/stg_order_details.sql` (`dbt-models.ts:168`).
     - It is a 36-character token with no break point.
     - It renders in `.vn-side-title` (`NoteBlockView.tsx:123`): handwriting font at 1.25rem, after a tone glyph, with no `overflow-wrap`.
     - No other note in the batch has a side title this long. dbt-fundamentals' 29-character `models/staging/stg_orders.sql` fits.
     - Inline code (`.vn-ic`) and code captions wrap anywhere, so they are not the cause.
   - Fix, left side (`dbt-models.ts:168`):
     - Wrong: title "models/staging/stg_order_details.sql".
     - Right: title "Staging view", and add the caption "`models/staging/stg_order_details.sql`" to the code block on that side.
   - Fix, right side (`dbt-models.ts:173`), for consistency:
     - Wrong: title "models/marts/fct_orders.sql".
     - Right: title "Mart table", and add the caption "`models/marts/fct_orders.sql`".
   - Engine suggestion (not a note defect): `.vn-side-title` in `vnotes.css` could get `overflow-wrap: anywhere`, as `.vn-ic` and `.vn-term` have.

## Converter's QA points: checked
- **dbt-macros `grants`:** the config was added in dbt v1.2. The sheet's "dbt 1.2+" is correct; the source's "1.7+" is wrong.
- **dbt-jinja `env_var`:** the code is kept verbatim. The annotation correctly says that a `--` comment is SQL, so the rendered secret would land in `target/compiled`.
- **etl-change-data-capture:** `pg_logical_slot_get_changes` needs a textual plugin such as `test_decoding`. `pgoutput` is binary and is read by a replication client. The annotation is correct.
- **dbt-sources:** the outputNote states that the database part is missing from the printed compiled SQL.
- **TEMP objects:** every TEMP table or function copied from the source has a `DROP ... IF EXISTS pg_temp.*` guard in its setup: etl-architecture, etl-batch-processing, and both CDC examples.
- **Diagrams:**
  - Snapshots run flow: a key gone from the source closes its version and inserts no new row.
  - Seeds flow: `--full-refresh` appears as a user-passed flag.
  - Macros override diagram: `analytics_marts` is conceptual, and the caption says it is derived from the default rule, not executed.
  - dbt-models swap: the two renames sit in one transaction frame.
  - The two `simulated` timelines (snapshots ALFKI, CDC two-pass) carry values from the executed examples.
  - etl-batch-processing's chunk flow is also marked `simulated`; its counts come from the program.
- **Converter report error (report only, no note affected):** `TD3_CONVERTER.md` source-issue 5 says Northwind's max `order_date` is 1999-01-04. PGlite on `northwind.sql` returns **1998-12-28**.

## Limitations
- Visual verdicts use text evidence only: the DOM JSON, the PDF JSON, the static JSON and reading the spec. Glyph rendering, edge routing through nodes, and label overlap inside SVG were not visually confirmed; they would need screenshots, which this round forbids.
- dbt, Jinja, YAML and bash were not run; they cannot run here. They are reviewed against dbt knowledge only. None of them is presented as executed.
