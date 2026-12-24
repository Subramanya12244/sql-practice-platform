# QA report: daily-analyst-07 (round DL, Daily Lessons)

Reviewer label: HTA07. Date: 2026-12-23. Converter: TA07 (`qa/dl/TA07_CONVERTER.md`).

The review set had 8 analytics Daily notes in `frontend/src/site/content/handwritten/day/`: a144 to a151 (revenue, RFM, retention, funnels, marketing, pricing, inventory, financial variance).

**Result:**
- 6 notes are published: a144, a145, a146, a147, a149, a151.
- 2 notes have changes requested. Each has one [minor] defect only, and its status stays `review`:
  - a148 (visual: one edge label with the wrong sign in the uplift-interval diagram);
  - a150 (content: one glossary line that applies the safety-stock formula to lead-time variation).
- There are 2 [minor] defects and 0 [major] defects.
- All of TA07's source corrections and margin notes are **right**. Each was checked against a real run (see "Converter claims").
- There is one limitation: the lead's DOM scan JSON for this batch did not exist when this review ended (see Limitations).

Verdicts and notes are in each note's `review` field (reviewer `HTA07`). Each note has these lines, in order:
- a "Content" line;
- a "Visual (text evidence only)" line;
- one line per defect;
- the limitation line.

Each defect line has the form "section / block | wrong | right".

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a144 revenue drivers, PVM, YoY, seasonality | passed | passed | published | none |
| a145 RFM, segments, concentration | passed | passed | published | none |
| a146 retention, churn, censoring | passed | passed | published | none |
| a147 funnels and conversion | passed | passed | published | none |
| a148 attribution, ROAS/ROI, uplift | passed | changes-requested | review | 1 [minor] |
| a149 pricing, elasticity, mix | passed | passed | published | none |
| a150 inventory, safety stock, service levels | changes-requested | passed | review | 1 [minor] |
| a151 margin, budget variance, waterfall | passed | passed | published | none |

## Defects (exact replacements for the lead)

1. **a148** [minor] visual. Section `example-3`, diagram "Uplift 0.74 points, 95% interval", edge `lo -> est` (`a148.ts:270`).
   - Wrong: `{ from: "lo", to: "est", label: "−1.96 se" }`
   - Right: `{ from: "lo", to: "est", label: "+1.96 se" }`
   - Why: the arrow runs from the low bound 0.16 to the estimate 0.74, so the step is +1.96 se (0.16 + 0.58 = 0.74). This matches the `est -> hi` edge. With the minus sign, the arrow reads "estimate = low − 1.96 se".
2. **a150** [minor] content. Section `reorder-point`, glossary item "Safety stock" (`a150.ts:88`).
   - Wrong: `md: "extra stock for demand and lead-time variation: `z * sigma_daily * sqrt(L)`"`
   - Right: `md: "extra stock for demand and lead-time variation; for variable daily demand with constant lead time: `z * sigma_daily * sqrt(L)`"`
   - Why: the source calls the formula "a standard approximation for variable daily demand with constant lead time". As written, the glossary line says the formula also covers lead-time variation. The callout under it states the assumption correctly, but the glossary line contradicts that callout.

## Converter claims (each checked against a real run)

| Claim | Check | Verdict |
|---|---|---|
| a144 Example 2: the top quarter does not change "each year" | Re-run output: Q3 led in 1996 (19,336) and 1997 (17,802); Q4 led in 1998 (18,477) | right |
| a144 Example 3: B is not "cheaper than the average 20" | p0 average = 4000 / 200 = 20 = B's price. Mix by product: A +50, B 0, C −100, total −50 (added cpython example, run by the gate) | right |
| a149 Example 1: not "about 21 or 22" units per line | Re-run output: 1000/50 = 20.0 (5%), 1080/50 = 21.6 (10% and 15%), 1920/100 = 19.2 (full price) | right |
| a146: 7.1 vs 7.9 months use different windows | Re-run: months 0 to 10 = 1,629 customer-months (1629/229 = 7.1); exposure through month 11 = 1,800 (7.9) | right; margin note correct |
| a147: "five steps of 70%" = 17% | 0.7^5 = 16.8%; 0.7^4 = 24.0% | right; margin note correct |
| a148: "Margin is again 40 percent" | Example 3 has no margin. The note's caption only says "margin 40%" | right; not carried over |
| a150: 18 to 32 "roughly doubles" | 1.8x; the note says "nearly doubles" | right |

## Checks run (all real)

- `TN_LABEL=daily-analyst-07 TN_IDS=day/a144,...,day/a151 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static JSON: 43 drawn diagrams, every day `broken: []`, `longLines: []`, `crowded: []`.
  - PDF JSON: 11 to 15 pages per day, `missing`, `codeMissing`, `outOfPage`, `overlaps` and `blank` all empty.
- Gate `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a14[4-9]|day:a15[01]"`: 70 passed, before and after the review fields were written. The gate executes every added pglite and cpython example and compares its output.
- My own runner (`scratchpad/HTA07/bin/runsrc.mjs`): all 33 printed `sql run` and `python run` blocks of the 8 sources were re-run and every output matched the printed `output` block. SQL ran on `frontend/public/data/northwind.sql` in PGlite. Python ran with `./.venv-daily/bin/python -I`.
- Script check (`scratchpad/HTA07/bin/verb.py`): all 80 source fences appear verbatim in the notes.
- Manual checks:
  - every annotation and walkthrough line reference was checked by counting code lines; none points at a blank separator line or misses the last statement;
  - every diagram spec was read for edge direction, labels, tones and node count (6 nodes at most);
  - values on `provenance: "real"` figures (a144 bridge, a147 funnel and 1997 funnel, a148 interval, a151 bridge) match the lesson output.
- Not run (per brief): `klib:index`, `dual:status`, builds, Playwright, the full suite, `tsc -b`.

## Systemic notes for converters

- TA07's work is strong. It copies source code verbatim, re-runs everything, and its corrections are accurate and labelled.
- Watch signed edge labels on number-line diagrams: the sign must agree with the arrow's direction.
- Watch glossary one-liners that join a definition to a formula with narrower assumptions.

## Engine defects

None found from text evidence.

## Limitations

- The DOM JSON `docs/dual-format/qa/tn/daily-analyst-07-visual-desktop.json` and `-visual-mobile.json` (and the `qa/dl/` equivalents) did not exist when this review ended (checked at 18:40 and again at about 18:50). Overflow, clipping, contrast, heading order and console errors were therefore not checked from the DOM. This limitation is recorded in every note's review notes.
- No screenshots, images or browser were used (owner rule). Rendering defects that only a screenshot could show are out of scope.
