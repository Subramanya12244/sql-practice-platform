# QA report: daily-analyst-06 (round DL, Daily Lessons)

Reviewer label: HTA06. Date: 2026-12-23. Converter: TA06 (`qa/dl/TA06_CONVERTER.md`).

The review set had 8 analytics Daily notes in `frontend/src/site/content/handwritten/day/`: a134, a135, a136, a138, a139, a140, a141 and a143. Topics are Power BI layout, publishing and performance, plus storytelling, dashboard design, KPIs and metric trees.

**Result:**
- 5 notes are published: a134, a135, a138, a139, a140.
- 3 notes have changes requested. Each has [minor] defects only, and their status stays `review`:
  - a136 (content: 2 lines repeat the printed claim that the `FILTER` and column-condition forms always give the same result);
  - a141 (content: 1 line copies the printed "every number comes from the data" claim, and 1 excerpt caption is imprecise);
  - a143 (content: 1 example title says "unrounded" for four-decimal leaves).
- There are 5 [minor] defects and 0 [major] defects.
- There is one limitation: the lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Verdicts and notes are in each note's `review` field (reviewer `HTA06`). Each note has these lines, in order:
- a "Content:" line;
- a "Visual (text evidence only):" line;
- one line per defect;
- the limitation line.

Each defect line has the form "section / block | wrong | right".

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a134 dashboard layout and design | passed | passed | published | none |
| a135 publishing, refresh, security | passed | passed | published | none |
| a136 performance and best practices | changes-requested | passed | review | 2 [minor] |
| a138 story structure for data | passed | passed | published | none |
| a139 dashboard design principles | passed | passed | published | none |
| a140 KPI design and scorecards | passed | passed | published | none |
| a141 presenting insights | changes-requested | passed | review | 2 [minor] |
| a143 KPIs and metric trees | changes-requested | passed | review | 1 [minor] |

## Defects (exact replacements for the lead)

1. **a136** [minor] content, `dax-performance` / compare `verdict` (a136.ts:83).
   - Wrong: `Same result; the column condition is cheaper (Day 130).`
   - Right: `Same result when nothing else filters Products[category] (a card or a total); the column condition is cheaper. In a matrix row for Software they differ: the column condition replaces the Software filter and shows Hardware revenue, while FILTER(Products, ...) sees only Software rows and returns blank (Day 130).`
   - Why: the printed comment `-- two forms with the same result` (a136.md:47) leaves out the condition. Day 130 teaches that a column condition replaces the filter on that column (a130.md:25), and that `FILTER(Sales, ...)` iterates only the visible rows (a130.md:45). The two forms therefore differ whenever `Products[category]` is already filtered. The DAX was not executed: this was checked against documented `CALCULATE` semantics.
2. **a136** [minor] content, `syntax` / DAX code block `caption` (a136.ts:188).
   - Wrong: `Two forms with the same result (source DAX).`
   - Right: `Two forms with the same result when no other filter is on Products[category] (source DAX; in a Software row they differ, see DAX performance).`
   - The code comment itself stays verbatim.
3. **a141** [minor] content, `example-5` / margin (a141.ts:307).
   - Wrong: `Every number comes from the data, so the summary updates when the data does.`
   - Right: `Every number except the caveat's 83 comes from the data and updates with it; 83 is typed into the f-string (Example 3 computes it), so a refresh would not update it.`
   - Why: the note copies the printed error at a141.md:352 (REVIEW_ROUND_R point 7). Excerpt line 8 (a141.md:341) has the literal `Caveat: the UK has 83 orders`.
4. **a141** [minor] content, `example-5` / code `caption`.
   - Wrong: ``After the same generator and 2024 lines (`s24`, `c24`, `c25`) as Example 2.``
   - Right: ``After the same generator and the 2024 and per-country lines (`s24`, `both`, `monthly`, `t24`, `c24`, `c25`) as Example 2.``
   - Why: `c25` is the 2025 total. The 44 hidden lines also hold `both`, `monthly` and `t24`.
5. **a143** [minor] content, `syntax` / cpython example `title` (a143.ts:201).
   - Wrong: `Check the tree with unrounded leaves`
   - Right: `Check the tree with four-decimal leaves`
   - Why: 3.0050 and 55.8507 are the four-decimal values that Example 2 prints. Their product is 67,132.54, not 67,132.50. The walkthrough on lines 2-3 says so ("to rounding").

## Converter points checked

- **a140 amber boundary (4.40 against 4.444): right.** The text (`amber up to 10% above`) and the `rag_low` code (`target / actual >= 0.9`) differ only between 4.40 and 4.444 days. The note states both rules. It adds a cpython example, which the gate re-runs: 4.42 days is amber in the code and red under the written rule. It also adds a warning callout. No 2025 month falls in the gap.
- **a143 Example 3 ("more than 99.8%"): right.** The two shares are 99.797% and 99.878%. The note says "about 99.8% (99.80% and 99.88%)".
- **a139 Example 1 ("second print"): right.** The note's annotations on lines 13-14 point at the third print, and the note does not repeat the printed wording.
- **a143 rounded tree leaves: right.** The syntax caption says "values rounded for display". The added example shows 67,020.0 against 67,132.54. The only remaining issue is defect 5, the example's title.
- **a139 walkthrough:** the new example's walkthrough covers lines 5-9, including the setup line `before = ...`.
- **a135 "Static role" tone:** the panel uses `definition`, which is right because the static role is correct and only scales badly.
- **Excerpt captions and omittedCode reasons:** checked by script for all 17 omitted blocks. In every case the excerpt is an exact line-suffix of its source block, and the hidden prefix equals the first 35 to 44 lines of the referenced example. All captions are right except a141 Example 5 (defect 4).
- **DAX and theme JSON:** both are shown as `text` and are never presented as executed. The a135 RLS claims were checked against documented Power BI behaviour and against the note's own outputs: roles add up as a union, workspace editors are not restricted, and a user missing from `UserSecurity` sees no rows.

## Checks run

- `TN_LABEL=daily-analyst-06 TN_IDS=day/a134,...,day/a143 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static: drawn diagrams 5, 7, 6, 6, 7, 5, 4, 6; `broken`, `longLines` and `crowded` are all empty.
  - PDF: 13 to 16 pages per note. No missing heading, no missing code line, no out-of-page text, no overlaps, no blank pages.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a13[4-689]|day:a14[013]"`: 66 passed before the review fields were written, and 66 passed again after.
- All 38 printed `python run` blocks were re-run with `./.venv-daily/bin/python -I`, and every output matches the printed `output` block. The a139 `python local` block (matplotlib, Agg backend, no `savefig`) was also re-run headless: its output is identical and no file was written.
- Script checks on the notes, dumped to JSON with esbuild (scratch `HTA06/mech.py` and `excerpt.py`):
  - every non-omitted source code block appears verbatim;
  - every excerpt is an exact suffix with an exact hidden prefix;
  - every annotation and walkthrough line lands on a non-blank code line;
  - walkthrough ranges are ordered, do not overlap, and cover the last statement.
- Every note was read side by side with its printed source in full. Every diagram spec was read for edge direction, edge labels, values against the code output, tones and node count.
- Label scan: no compare side title is a code token. The longest unbreakable label token is `x.corr(y.shift(-1))`, at 19 characters (a143 lag-test edge).

## Systemic patterns for converters

- **Printed generalisations copied as fact.** The a136 "same result" and a141 "every number comes from the data" lines are both true only under a condition that the source leaves unstated. Check every claim of the form "always", "same" or "every" against the code and against earlier days.
- **Excerpt captions should list every hidden line group, or none.** A partial list invites a wrong reading.

## Engine defects

None found from text evidence.

## Limitations

- The DOM JSON (`qa/tn/daily-analyst-06-visual-desktop.json` and `-visual-mobile.json`) did not exist at the start, middle or end of this review. Overflow, clipping, contrast, heading order and console errors were therefore not checked from the DOM. The static and PDF checks found nothing. No screenshots were taken and no browser was used.
- DAX cannot be run here. The DAX claims (a135 RLS, a136 `FILTER` against a column condition) were checked against documented semantics and against the course's own Day 130 text.
