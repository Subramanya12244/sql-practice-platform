# QA report: P2, chunk 1 (first reviews of parked conversions)

Reviewer label: HP2. Date: 2026-12-16.

The review set had 16 notes: the 10 sql-guide-03 guides, guide:cte (the lead's draft exemplar), and the 5 de-note-02 cloud notes that exist.

**Result:**
- 13 notes are published.
- 3 notes have changes requested. All 3 have content defects, all of them [minor]. Their visual review passed.
- No note was left parked. Every note passed its gate before review, and none was visibly unfinished.

Verdicts and notes are in each note's `review` field. Every defect note uses the form "section / block | wrong | right".

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "<16 ids>"` ran before review and again after the verdicts were written: 192/192 passed both times.
- guide:cte was gated first, on its own: 6/6 passed.
- Each cloud note was gated on its own: 6, 6, 10, 8 and 8 tests, all passed.
- All 16 `sourceHash` values match `shasum -a 1` of the printed source.

### Content
- I read each printed source and its note side by side, in full.
- **Northwind data.** Every printed or added value was re-run in one PGlite process against the whole of `public/data/northwind.sql`. The scripts are in the session scratchpad. This includes:
  - the reporting tree, checked against the org-chart fix at line 720 (H2 pattern 1);
  - every "illustrative" table;
  - every row count in a caption (H2 pattern 6);
  - the ER column types;
  - the per-year date ranges.
- **Error messages.** Every error message the notes quote was reproduced in PGlite.
- **pandas.** I confirmed pandas 2.3.3 in `.venv-daily`.
- **Line references.** Code line numbers in the off-by-one cases were checked by splitting the code strings.
- **Cloud facts.** I checked these against my own knowledge and found no error. Current prices cannot be verified here, but no note states any.
- **Other H2 systemic patterns:**
  - Re-parented conceptmap edges: none. The mindmaps keep their source parents.
  - PGlite JS serialisation: no jsonb in this set.
  - Dropped qualifiers: none found. "Lambda caps a single invocation", "Ingress is usually free" and "Spectrum queries S3" all kept their qualifiers.
  - Paraphrased commands shown as code: none. All CLI, SDK and DDL blocks are verbatim.

### Visual
- **Preview build:** `DF_DIST=dist-site-p2 VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs` built 1987 pages. It was served by `serve-dist.mjs` on port 4482, and that server was stopped at the end.
- **Playwright scan:** `e2e/dual-qa-p2.spec.ts` ran at 390 and 1280 px, light and dark, with reduced motion.
  - Both projects finished with `bad` = [].
  - There were no SVG text overlaps and no axe contrast hits.
  - Desktop failed once and passed on retry. The retry did not keep the first attempt's artefacts, so I could not see why it failed.
  - Output: `qa/p2-visual-desktop.json` and `qa/p2-visual-mobile.json`. Screenshots (206) are in `qa/screens/P2/`.
- **PDF check:** `src/test/dualQaPdfP2.test.ts` passed 16/16. Every heading is present, and there is no out-of-page text, overlap or blank page. Output: `qa/p2-pdf.json`.
- **Screenshots:** I looked at samples myself, including:
  - the cte top-product flow;
  - the self-join reporting tree at 390 px;
  - the interview skill-group flow;
  - the order-of-execution result;
  - the compute control/ops flow;
  - the Azure DefaultAzureCredential chain;
  - the AWS lakehouse architecture;
  - the data-lakes commit sequence.

## Verdicts

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| guide:cte | passed | passed | published (was draft) | none. The source's "illustrative" row (Michael Suyama 32276.55) is the real result. |
| guide:second-highest-value | passed | passed | published | none |
| guide:self-join | passed | passed | published | none. The tree, 8 vs 9 rows and the 67/134/2926 pair counts are verified. |
| guide:sql-for-excel-users | passed | passed | published | none |
| guide:sql-interview-questions-for-data-analysts | passed | passed | published | none |
| guide:sql-order-of-execution | passed | passed | published | none |
| guide:sql-vs-pandas | **changes-requested** | passed | review | 2 [minor]. In the example "The pandas chain, run on a small extract", two walkthrough references are off by one: [15,15] should be [14,14] (the mask), and [18,18] should be [17,17] (the `.query`). |
| guide:top-n-per-group | passed | passed | published | none |
| guide:union-vs-union-all | passed | passed | published | none |
| guide:window-functions | passed | passed | published | none |
| guide:year-over-year-growth | **changes-requested** | passed | review | 2 [minor]. In the example "Integer division and a zero base year", two walkthrough references are off by one: [4,4] should be [3,3], and [5,6] should be [4,5]. |
| note:cloud-aws-overview | passed | passed | published | none |
| note:cloud-azure-overview | passed | passed | published | none |
| note:cloud-compute | **changes-requested** | passed | review | 1 [minor]. In the big-idea flow, the edge labels "less control", "less ops" and "less of both" imply that only the last step reduces both. In fact every step gives up both control and ops (source: "less control, less ops"). |
| note:cloud-cost-management | passed | passed | published | none |
| note:cloud-data-lakes | passed | passed | published | none |

All 5 defects are minor under the PARKED.md policy: each is a local line-reference or label fix inside one block, and none needs new content. They go to one fixer, then to an independent re-check.

## Left parked
None from this chunk. The 9 unconverted de-note-02 notes remain parked, starting with cloud-data-warehouses. They were out of scope for this chunk.

## Printed-source errors
None found. One observation: the pivot query in `concepts/sql-for-excel-users.md` has no tiebreaker. Its three tied rows (13 orders each) are printed in the order USA, France, Germany, but a re-run returns Germany, France, USA. The note's caption already says this. A tiebreaker (`ORDER BY total DESC, ship_country`) in the source would make the printed order reproducible.

## Systemic converter patterns
- **Off-by-one walkthrough line references in `example` blocks** (C3r: sql-vs-pandas, year-over-year-growth). Both are in multi-line Python or SQL where a blank line or a wrapped expression shifted the count. Converter rule 9 already asks for this check. A mechanical check, run when the walkthrough's quoted token is known, would catch it.
- **Per-edge labels that split a single combined property across a chain** (D4: cloud-compute). If the source states one property for the whole progression, label the progression once rather than each edge differently.

## Engine defects (do not fail notes)
- **B2s item 7, phone widths.** Mid-token word splits at 390 px:
  - table headers such as "employee_i / d" and "total_revenu / e";
  - sequence-lane and node labels in the data-lakes commit sequence: "transact / ion log", "added/remove / d".
- No new engine defects were found.

## Files written
- `frontend/src/site/content/handwritten/guide/{cte,second-highest-value,self-join,sql-for-excel-users,sql-interview-questions-for-data-analysts,sql-order-of-execution,sql-vs-pandas,top-n-per-group,union-vs-union-all,window-functions,year-over-year-growth}.ts`: `review` and `status` fields only.
- `frontend/src/site/content/handwritten/note/{cloud-aws-overview,cloud-azure-overview,cloud-compute,cloud-cost-management,cloud-data-lakes}.ts`: `review` and `status` fields only.
- `frontend/e2e/dual-qa-p2.spec.ts`
- `frontend/src/test/dualQaPdfP2.test.ts`
- `docs/dual-format/qa/p2-visual-desktop.json`, `docs/dual-format/qa/p2-visual-mobile.json` and `docs/dual-format/qa/p2-pdf.json`
- `docs/dual-format/qa/screens/P2/` (206 PNGs)
- `frontend/dist-site-p2/` (preview build)
- this report

I did not run `klib:index`, `dual:status` or the full suite; agent D owns those. Nothing was committed, pushed or deployed.

## Re-check of the lead's fixes (2026-12-17)
The lead fixed the 5 [minor] defects. I re-checked only the changed blocks and published all three notes, so chunk 1 is now 16 of 16 published. The checks:
- **sql-vs-pandas:** the walkthrough references [14,14] and [17,17] point at the right code lines.
- **year-over-year-growth:** the walkthrough references [3,3] and [4,5] point at the right code lines.
- **cloud-compute:** the per-edge labels are removed from the big-idea flow. I checked it at 390 px, light and dark. The title is visible only through the aria-label: diagram titles do not render on the page, on any note, and the takeaways card states "less control, less ops".
- **Visual:** I rebuilt `dist-site-p2` once and re-ran `e2e/dual-qa-p2.spec.ts --project=mobile`. It came back with `bad` = []. It was flaky once and passed on retry.
- **Fixer and reviewer:** the lead fixed; HP2 re-checked.
