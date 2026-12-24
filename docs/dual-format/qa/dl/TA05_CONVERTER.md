# TA05 converter report: daily-analyst-05 (round DL)

Converter: TA05. Batch: daily-analyst-05, 8 analytics days (Power BI modelling and DAX). Every file is `frontend/src/site/content/handwritten/day/<ref>.ts`, with `status: "review"` and `review: { content: "pending", visual: "pending" }`. No screenshots were taken and no browser was opened.

## Method
- Every printed `python run` block in the 8 sources was re-run with `./.venv-daily/bin/python -I` (pandas 2.3.3, numpy 2.5.5). All 40 outputs match the printed `output` blocks exactly, so each copied output is captioned "Output shown in the lesson (re-run here: identical)".
- Verbatim code was filled into the files from the source by a script (`/private/tmp/claude-501/s/368201077008/scratchpad/TA05/build.py`), so whitespace is exact. Every annotation and walkthrough line number was checked against a numbered dump of the code it points at.
- The repeated generator blocks (Examples 2 to 5 of each day) are shown as verbatim excerpts from the first line after the generator, and each one is listed in `omittedCode`. This is the a108 reference pattern.
- DAX, Power Query M and Desktop steps are `code` blocks with lang `text`. They are never presented as executed.

## Per day
| Day | Topic | Sections | Drawn diagrams (static) | Visual blocks | Code kept / total | New examples | Omitted |
|---|---|---|---|---|---|---|---|
| a126 | Facts, dimensions, star schema | 16 | 6 | 13 | 8/12 (+4 excerpts) | pglite: duplicate key inflates a join; cpython: simple vs weighted average | omittedCode 4, 6, 8, 10 (repeated generator) |
| a127 | Relationships, cardinality, filter direction | 16 | 6 | 12 | 8/12 (+4 excerpts) | pglite: orphan key lands in (Blank) | omittedCode 4, 6, 8, 10 |
| a128 | Date tables, marking, hierarchies, fiscal | 16 | 6 | 13 | 9/12 (+3 excerpts) | cpython: pandas calendar; cpython: fiscal formulas on 5 months | omittedCode 6, 8, 10 |
| a129 | DAX 1: measures vs calculated columns | 18 | 5 | 13 | 15/19 (+4 excerpts) | cpython: formatted text sorts as text | omittedCode 8, 11, 14, 17 |
| a130 | DAX 2: CALCULATE and filter context | 16 | 6 | 9 | 15/19 (+4 excerpts) | cpython: replace vs combine on 4 rows | omittedCode 8, 11, 14, 17 |
| a131 | DAX 3: time intelligence | 17 | 3 | 7 | 14/18 (+4 excerpts) | cpython: shift(12) with a missing month, then reindex | omittedCode 7, 10, 13, 16 |
| a132 | DAX 4: VAR, SUMX, RANKX, TOPN | 16 | 4 | 9 | 16/20 (+4 excerpts) | cpython: per-row cap and product-of-totals trap; none: nested YoY rewritten with VAR | omittedCode 9, 12, 15, 18 |
| a133 | Visuals and interactivity | 16 | 6 | 10 | 8/11 (+3 excerpts) | cpython: choose_visual at its thresholds | omittedCode 5, 7, 9 |

Every `##`/`###` heading is covered by a section. Key takeaways, Common mistakes and Revision notes are covered in the "Daily review" section, and Key takeaways is also the takeaways card, as in a108 and a110. Gates: `handwrittenNotes.test.ts -t "day:a1(2[6-9]|3[0-3])"` gave 69 passed, 0 failed. The static check (`TN_LABEL=daily-analyst-05`) gave 9 passed, with no `broken`, `longLines` or `crowded` entries for any day. `npx tsc -b`: no errors in a126 to a133. It reports 5 errors in other batches' files that are still in progress: d069.ts and d070.ts (`highlight` on a TableBlock) and e123.ts and e124.ts (`shape: "doc"` in a flow node). I did not touch those files.

## Source issues (for SOURCE_ISSUES.md "## Round DL")
1. **a130, Common mistakes 2** [factual]: the lesson says `ALL(Sales)` leaves the denominator filtered when the filters sit on `Products`. In DAX, `ALL(Sales)` removes filters from the expanded `Sales` table, which includes the `Products` and `Customers` columns. Those filters are therefore removed too, and the share becomes a share of the grand total. The note states that behaviour instead: removing more filters than intended. The "ALL" table in the note says the same. This comes from DAX semantics and was not executed, because Power BI is not available here. Owner or QA should confirm it.
2. **a131, "Reading the results carefully"** [factual]: the lesson says that on a card with no date filter, `PREVIOUSMONTH` compares the final month with the month before it. By its own definition, `PREVIOUSMONTH` starts from the **first** visible date. With no date filter that is the start of the calendar, so it returns blank, while YTD runs to the last date. The note states that behaviour and keeps the advice (add a date slicer or state the period). Not executed. Needs the same confirmation.
3. **a131, date table** [minor inconsistency]: the text says the calendar runs from 1 January 2024 to 31 December 2025. The code's `calendar` DataFrame covers 2025 only, and the monthly series is built directly from the combined sales. The outputs are unaffected. The note describes both.
4. **a129, Aggregations** [dated wording]: "COUNT (numeric values)". Current DAX `COUNT` counts the non-blank values of a column of numbers, dates or strings. The note says "non-blank values of a column". Low confidence that this matters.
5. **a126, Real-world applications** [minor]: "A correction to a customer's segment (Example 3)". Example 3 changes the country, not the segment. The note says "a customer attribute".
6. **Days 126 to 128 vs 129 to 133** [minor]: a129 says every Power BI day uses "the same small model". The two generators differ: a126 to a128 use Furniture, Technology and Office Supplies with random countries; a129 to a133 use Hardware, Software and Services with countries assigned in rotation. Each note uses its own day's numbers.
7. **a128** [not an error, clarified]: the Understand text says 128 days are missing, and Example 1 prints 127. Re-running shows the first order is on 2 January, so the span has 364 days and 1 January is the 128th empty day of the year. A margin note explains this.

## Points for QA
- The new `pglite` examples (a126, a127) are tiny synthetic tables, not the lesson dataset. Check that their captions read as illustrations of the lesson's point.
- a130 and a131: wording of the two corrected DAX statements (source issues 1 and 2).
- a132: the `run: "none"` DAX rewrite of the nested YoY measure is new code, not from the source. It is labelled as not executed.
- a128 and a131 use `timeline` DiagramSpecs, and a127 uses `lanes`. Rendering can only be confirmed by the lead's DOM run.
- Diagrams with `provenance: "real"` carry values from the lesson outputs, which were re-run and are identical: a127 slicer flow (5, 57, 20141.37), a128 hierarchy totals, a130 FILTER (56 rows, 22155), a131 rolling window, a133 bookmarks.
- Not converted: none.
