# TA06 converter report: daily-analyst-06 (round DL)

Converter: TA06. Batch: daily-analyst-06. Reviewer label: HTA06. Date: 2026-12-23.
Files: `frontend/src/site/content/handwritten/day/{a134,a135,a136,a138,a139,a140,a141,a143}.ts`. No file existed before this run, so no resume gating was needed. Every day ends with `status: "review"` and `review: { content: "pending", visual: "pending" }`, author `TA06`.

## Gates (final run)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a1(34|35|36|38|39|40|41|43) "`: 66 passed, 0 failed.
- `TN_LABEL=daily-analyst-06 TN_IDS=day/a134,...,day/a143 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed. `qa/tn/daily-analyst-06-static.json`: `broken` [], `longLines` [], `crowded` [] for all 8 days. Three long labels were shortened during the run (a136 mindmap branch, a138 and a139 node subtitles).
- `npx tsc -b`: exit 0, no output.
- Source check: every runnable source block (`python run`, plus the one `python local` block in a139) was re-run with `./.venv-daily/bin/python -I`. All 39 match their printed `output` exactly. Code is inlined from the source by `/private/tmp/claude-501/s/368201077008/scratchpad/TA06/render.py`. That script reads the `.ts.tpl` templates, so code is verbatim and annotation line numbers are computed, not hand-counted. New examples are inlined from `TA06/*_ex*.py`, and their output comes from a real run.

## Per day
"Code kept" counts output blocks as code, because the parser counts them. Each omitted block repeats the shared data generator: its own lines are shown verbatim as an excerpt in a `code` block, and `omittedCode` gives the reason.

| Day | Title | Sections | Drawn (static) | Visual blocks (approx.) | Code kept / total | New examples | omittedCode |
|---|---|---|---|---|---|---|---|
| a134 | Dashboard layout and design | 14 | 5 | 11 | 9 / 10 | 2 (cpython) | 4 |
| a135 | Publishing, refresh and security | 15 | 7 | 14 | 11 / 13 | 1 (cpython) | 5, 7 |
| a136 | Performance and best practices | 15 | 6 | 13 | 10 / 11 | 1 (cpython) | 3 |
| a138 | Story structure for data | 16 | 6 | 12 | 10 / 11 | 1 (cpython) | 3 |
| a139 | Dashboard design principles | 15 | 7 | 16 | 9 / 11 | 1 (cpython) | 7, 9 |
| a140 | KPI design and scorecards | 15 | 5 | 10 | 8 / 11 | 1 (cpython) | 5, 7, 9 |
| a141 | Presenting insights to stakeholders | 16 | 4 | 11 | 7 / 10 | 0 | 4, 6, 8 |
| a143 | KPIs and metric trees | 16 | 6 | 13 | 7 / 11 | 2 (cpython) | 3, 5, 7, 9 |

Coverage: every `##`/`###` heading is in a section's `covers`. "Quick revision" appears as Key takeaways, Common mistakes and Revision notes under Daily review: these go to the review section, and the takeaways card restates Key takeaways. Nothing is listed in `omitted`. No SQL appears in this batch, so PGlite was not used. DAX and theme JSON are shown as `text` code blocks, are not executed, and are not presented as output.

## Source issues (for SOURCE_ISSUES.md, round DL)
1. **a140, lower-is-better RAG [minor].** The Understand text ("amber up to 10% above") and the Syntax table ("amber up to 1.10") describe a cut-off of 4.40 days for a 4.0 target. Example 5's `rag_low` (`target / actual >= 0.9`) gives 4.444, and the text after Example 5 says "up to 4.44". The two rules differ between 4.40 and 4.444. The `attainment` helper in the syntax block uses the same flipped ratio. No 2025 month falls in the gap (checked: no status differs between the two rules), so the printed outputs are unaffected. The sheet states both rules, adds a verified boundary example (4.42 days: amber in code, red under the written rule) and a warning callout.
2. **a143, Example 3 prose [minor].** "units per order explains more than 99.8% of the change either way". The first split gives 26,563.55 / 26,617.50 = 99.797%, which is below 99.8%; the second gives 99.878%. The sheet says "about 99.8% (99.80% and 99.88%)".
3. **a139, Example 1 prose [minor].** "The second print shows that every question has at least one visual". It is the **third** print (`sorted(set(questions) - covered)`); the second print lists the orphans. The sheet's annotations point at the correct lines and do not repeat the wording.
4. **a143, syntax block [note].** The tree uses rounded leaves (3.0, 55.85). Their product is 67,020.0, not 67,132.50. This is not an error in the source, which does not claim a product there. The sheet labels the values "rounded for display" and adds a verified example showing the difference.

Claims checked by running code and found correct: a138/a139 Germany 29.0% revenue share; a141 largest customer Customer 13 = 3,195.00 and UK 83 orders; a134 `#777777` = 4.48 (one step darker, `#767676`, = 4.54); a135 Example 4 `freshness` raises `ValueError` on a history with no success (shown as a new edge-case example, not as a source error).

## Choices QA should check
- **Excerpts.** Examples that rebuild the 40-customer, 400-sale sample model show only their own lines, verbatim, with a caption naming what precedes them ("After the same imports and generator as Example N"). For a140 Ex 3/4, a141 Ex 5 and a138 Ex 2, the caption also names the extra shared lines (`monthly`, `s24`/`c24`/`c25`). I checked each caption against the code that precedes the excerpt in the source.
- **Added (non-source) teaching.** a136 dictionary-encoding transform plus a `pd.factorize` example illustrates "repeated values compress": a clarifying analogy for the column store, not a claim about VertiPaq internals. a143 two-driver attribution example shows how the joint effect moves with substitution order.
- **Provenance.** Diagrams with lesson numbers (a134 phone stack, a135 union and refresh timeline, a136 timestamp split, a138 slide split, a139 visual-to-question map and score steps, a140 December contexts, a141 scenario, a143 2025 tree) are `provenance: "real"`; the rest are `"conceptual"`. a136 Example 4 durations are flagged in a callout as invented in the lesson.
- **Tones.** Compare panels: Misconception = warning, Reality = result. a135 "Static role" uses `definition`: it is not wrong, it only scales badly. The a140 RAG flow uses a `highlight` node tone for amber.
- **Walkthroughs.** Every walkthrough range starts and ends on a code line and covers the last statement, checked by hand against the `.py` files in the scratch folder.
- **Visual limits (text evidence only, no screenshots).** The a143 tree diagrams have 7 nodes each. The a139 visual-to-question map has 8 nodes with 5 edges and is the densest diagram. The static check records no crowding; mobile legibility needs the lead's DOM run.

## Not converted
None. All 8 days are converted and green.
