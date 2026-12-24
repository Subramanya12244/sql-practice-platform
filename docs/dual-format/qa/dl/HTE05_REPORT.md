# QA report: HTE05, batch daily-engineer-05 (round DL)

Reviewer label: HTE05. Converter: TE05. Date: 2026-12-24.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e127, e128, e129, e130, e132, e133, e134, e135. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 3 days are published: e130, e134, e135.
- 5 days have changes requested: e127 (2 defects), e128 (1), e129 (1), e132 (2), e133 (1). All 7 defects are content defects and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE05`). Each day has a "Content:" line, a line on the converter's points, one line per defect and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e127 | change data capture | changes-requested | passed | review | 2 [minor] |
| e128 | late data and backfills | changes-requested | passed | review | 1 [minor] |
| e129 | error handling, retries and logging | changes-requested | passed | review | 1 [minor] |
| e130 | pipeline monitoring | passed | passed | published | none |
| e132 | data quality dimensions | changes-requested | passed | review | 2 [minor] |
| e133 | validation rules in pandas | changes-requested | passed | review | 1 [minor] |
| e134 | schema checks and data contracts | passed | passed | published | none |
| e135 | SQL quality checks and constraints | passed | passed | published | none |

## Defects (for the lead to fix)

1. **e127** example-4 / code annotations on `SRC[8]` (`e127.ts:317`) | `{ line: 24, note: "Same events again." }` | `{ line: 24, note: "All 5 events: 1 to 3 are skipped (checkpoint 3), 4 and 5 applied." }` [minor]. Line 24 passes all five events after `events[:3]`. Line 25 is the repeat call (applied 0). The note's own table says "all 5 events" and then "all 5 again".
2. **e127** `takeaways[1]` (`e127.ts:426`) | "Query-based CDC needs only SELECT but misses deletes or intermediate changes and loads the source." | "Query-based CDC needs only SELECT but misses deletes (timestamps) or intermediate changes, and loads the source." [minor]. The source takeaway says "misses deletes (timestamps)". Snapshot comparison catches deletes, as section 3 of the note itself says.
3. **e128** example-1 / transform `inputs[0].columns` and `output.columns` (`e128.ts:309` and `:312`) | `["day", "COUNT(*)", "SUM(cents)"]` | `["day", "COUNT(*)", "SUM(amount_cents)"]` [minor]. `per_day()` selects `SUM(amount_cents)`. This example has no `cents` column.
4. **e129** quarantine / compare `verdict` (`e129.ts:257`) | "Quarantine: the transient glitch heals, the permanent problem is noticed and explained, bad data is neither lost nor allowed to stop everything." | "Quarantine the bad rows. With retries and searchable logs too, a transient glitch heals, a permanent problem is noticed and explained, and bad data is neither lost nor allowed to stop everything." [minor]. The source ("Why it matters") credits retries, logs and quarantine together. A quarantine does not heal a transient glitch.
5. **e132** why-words / dataframe "orders (running example)" `caption` (`e132.ts:84`) | "The ten rows every example builds (dates shortened, year 2025). Highlighted: the planted defects; `A3` twice and `A2`'s wrong amount are found by uniqueness and accuracy." | "The ten rows every example builds (dates shortened, year 2025). Highlighted: the completeness, validity and consistency defects; `A3` twice, `A2`'s wrong amount and the rows older than 48 h (`A5`, `A7`, `A10`) are found by uniqueness, accuracy and timeliness." [minor]. Example 4's timeliness defects are not highlighted and not named, but the caption calls the highlights "the planted defects".
6. **e132** thresholds / comparison "Threshold from the cost of being wrong", row "50%" (`e132.ts:186`) | `cells: ["never fires", "protects nothing"]` | `cells: ["passes with half the rows bad", "protects nothing"]` [minor]. A 50% threshold does fire when fewer than half the rows are good. The source says only that it "protects nothing".
7. **e133** example-3 / comparison "Measured values, as printed" `note` (`e133.ts:281`) | "Every row looks valid on its own; the duplicate `A3` and the short total only show at table level." | "No single row shows these: the duplicate `A3` and the short total only show at table level." [minor]. In this data, five rows fail row rules (Example 1). The source says dataset rules catch problems "that no single row shows".

## Converter points and source issues (checked by re-running, not taken on trust)
- **e132 status validity (1 vs 2 invalid statuses):** the source prose says "90 percent valid". The note uses 2 statuses and 80%, which matches Example 2's printed `80% valid`. Correct.
- **e135 Example 3:** the source says the cleanup "quarantines nothing". PGlite confirms that lines 8 to 10 delete 5 order rows (12, 13, 14 and both 15s). Only orders 10 and 11 remain. The valid `15: 8.00` is lost because the dedupe runs before the filter. The note's warning callout and the added dedupe-vs-filter example say this; that example re-runs and matches. The source claim is not repeated.
- **e128 Example 3:** the note says that with no window, 2 March is never loaded. Correct (the printed `no window` line).
- **e132/e133 uniqueness 0.9 vs 0.80, and NaN handling:** the scorecard note on the two measures is correct. The e133 takeaway "let missing values pass range and set rules" is the source's own advice. The status rule does not apply it, which changes nothing on this data. Not a defect.
- **Primary-key rerun wording:** e128 says "with a primary key, the rerun fails instead" and e129 says "duplicates (or a key error)". Both are correct, because every example table has a primary key.
- **e129 long JSON line:** it is a standalone code block, not inside a compare, so it is safe at 390 px.
- **e134 Example 6** (`python local`, pydantic): re-run with the pydantic installed in `.venv-daily`. It matches, and the caption says so.
- **e127 dashed `del → p2` edge** ("invisible") and **e135 "CHECK accepts NULL" tones** (accepted = warning, rejected = result): consistent with the content.
- **e135 Example 6:** the comparison column titles are code tokens, but comparisons stack as cards on narrow sheets (`sheet.css:202`, `td::before attr(data-col)`), and the DOM scan shows overflow 0 at 390 px.
- **For SOURCE_ISSUES "## Round DL":** TE05's 5 source issues are confirmed as stated. One more, minor: in e128 Example 3, the source says the windowed run "rebuilds 2 March to 5 March each time", but the 4 March run rebuilds 1 to 4 March. The note does not repeat this claim.

## Checks run
- **Verbatim:** a script compared the `SRC` arrays with the md fences. All 98 fences are identical, and every one is used.
- **Re-runs:** all 35 source python blocks (pydantic `python local` included) were re-run with `./.venv-daily/bin/python -I`, and all 8 source SQL blocks on PGlite. All match the printed output. All 9 added examples (5 cpython, 4 pglite) were re-run, and their outputs match the note.
- **Walkthroughs and annotations:** a script checked the walkthrough ranges: no overlap, no range that starts or ends on a blank line, and the last statement is covered in every example. Every annotation was read against the line it names.
- **Static and PDF:** `TN_LABEL=daily-engineer-05 TN_IDS=day/e127,…,day/e135 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - `qa/tn/daily-engineer-05-static.json`: 0 broken, 0 long lines and 0 crowded diagrams on all 8 days (54 drawn).
  - `qa/tn/daily-engineer-05-pdf.json`: 15 to 18 pages per day. No missing heading, no missing code line, nothing out of page, no overlaps and no blank page.
- **DOM:** `qa/tn/daily-engineer-05-visual-{desktop,mobile}.json` (the lead's scan) covers 16 pages per width (8 days, light and dark) at 1280 and 390 px.
  - Every page returned 200, with overflow 0, switcher 1 and one h1.
  - None of the 124 SVGs per width is empty, clipped or overlapping.
  - No heading skips, no contrast flags and 0 console errors.
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e12[7-9]|day:e13[02-5]"`: 66 passed, both before and after the review fields were written.
- **Not run (per brief):** klib:index, dual:status, builds, Playwright and the full suite. No screenshots and no image files.

## Systemic converter patterns
- Summary lines (takeaways, captions, verdicts, notes) that go beyond what the source or the example's data supports (defects 2, 4, 6 and 7).
- A table header written as an SQL expression that the code does not contain (defect 3).
- An annotation on the line before the one it describes (defect 1).

## Engine defects and limitations
- No new engine defect.
- The visual review used text evidence only. A rendering defect that only a screenshot could show (for example, hand-drawn label spacing inside an SVG) is not covered.
