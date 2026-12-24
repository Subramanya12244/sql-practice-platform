# QA report: HTC11, daily-common-11 + daily-analyst-10 (round DL)

Reviewer label: HTC11. Date: 2026-12-23. Converter: TC11 (`qa/dl/TC11_CONVERTER.md`).
Set: `day:d083 d084 d086 d087 d088 d089 d090 a170` in `frontend/src/site/content/handwritten/day/`.

**Result:**
- 5 days are published: d083, d086, d087, d088, d089.
- 3 days have changes requested, all [minor]; none [major]:
  - d084: visual, a 7 px overflow at 390 px.
  - d090: visual, one tone.
  - a170: content, one inherited source error.
- I wrote only the `review` and `status` fields. A dump of every note before and after the edit shows each body unchanged.

| Day | Content | Visual | Status | Issues |
|---|---|---|---|---|
| d083 rolling, expanding, shift | passed | passed | published | none. One engine limitation, below. |
| d084 memory, categoricals, chunks | passed | changes-requested | review | [minor visual] 7 px horizontal overflow at 390 px. The element is not located. |
| d086 mean, median, mode, percentiles | passed | passed | published | none. The source issue on `mode()[0]` is corrected and shown by a run. |
| d087 spread, IQR, skew, histograms | passed | passed | published | none |
| d088 probability, normal, z | passed | passed | published | none. The Example 5 prose issue is reconciled. |
| d089 sampling, SE, CLT, CIs | passed | passed | published | none |
| d090 hypothesis tests, paths | passed | changes-requested | review | [minor visual] tone of the "You can now" panel |
| a170 Python/pandas interview | changes-requested | passed | review | [minor content] the lesson pairs SQL `RANK` with `rank(method="dense")` |

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d08[346789]|day:d090|day:a170"`: 68 passed, before and after the verdicts were written.
- All 8 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source and its note side by side, in full. A scratch dumper (`scratchpad/HTC11/dump.mjs`) printed every note compactly, with numbered code lines next to the annotations.
- Every annotation and walkthrough line reference points at the right code line.
- I re-ran all 41 printed `python run` blocks with `./.venv-daily/bin/python -I`. All 41 outputs are identical to the print, so the "identical" captions are accurate.
- Every printed `output` block appears verbatim in its note.
- I re-ran the 10 new `example` blocks (d084 ×3, d086, d087, d088, d089 ×2, d090, a170). All match their recorded output.
- PGlite and pandas runs for the a170 defect: `rank()` gives 1, 2, 2, 4 and `dense_rank()` gives 1, 2, 2, 3 on 300, 120, 120, 90. pandas `method="min"` and `method="dense"` give the same two results.

#### Converter flags checked

| Flag | Check | Result |
|---|---|---|
| d086 `mode()[0]` | A tie returns `[1, 2] 1`. On an empty series, `[0]` raises KeyError and `.iloc[0]` raises IndexError. | The note is correct. |
| d088 Example 5 | A's `math_z` is 1.75, and the code checks only `essay_z`. | The annotation and the caption say so. |
| d090 Example 6 | The left merge keeps order 99, then `dropna` removes it. | The flow caption says so. |
| a170 duplicates order | The S2 callout and the S14 fix reconcile the two printed statements. | Correct. |
| d084 codes 2, 0, 1, 2 | Re-run. | Correct. |
| d087 IQR values | Checked against Example 3. | Correct. |
| d089 sampling margin | `rng.integers` samples with replacement; `df.sample` by default does not. | Correct. |
| d090 interval | 0.083 to 0.194 for b − a. | Re-run, correct. |
| a170 `first_unique` trace | Traced by hand. | Correct. |

### Visual (text evidence only: no screenshots, no browser)
- **Static check** (`TN_LABEL=daily-common-11`): every day has 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams.
- **PDF check:** 11 to 18 pages per day. No missing headings or code lines, no out-of-page text, no overlaps and no blank pages.
- **DOM JSON from the lead** (`qa/tn/daily-common-11-visual-{desktop,mobile}.json`, 16 entries each):
  - Desktop: `bad: []`.
  - Mobile: one finding, d084 overflow, in light and dark. Every other check is clean on both widths: status, switcher, empty, clipped or overlapping SVGs, h1 and heading skips, contrast, console errors.
- **Diagram specs:** I read every spec against the code and outputs: edge directions, values in nodes and tables, number-line order in the timelines, and tones. The only tone defect is in d090.

## Defects, with exact replacements

1. **a170 [minor content].** Section S3 `groupby-ranks`, block B1 (comparison "SQL to pandas"), row 4.
   - Wrong: label "`RANK` (dense)", cell "`groupby(...)["col"].rank(method="dense", ascending=False)`".
   - Right: label "`RANK` / `DENSE_RANK`", cell "`rank(method="min", ascending=False)` matches `RANK` (1, 2, 2, 4); `method="dense"` matches `DENSE_RANK` (1, 2, 2, 3). The lesson pairs `RANK` with `dense`."
   - The printed text says the counterpart of `RANK` is `rank(method="dense")`, and the converter copied it without a flag. This is a new source issue: add it to `SOURCE_ISSUES.md` under "## Round DL".
2. **d090 [minor visual].** Section S7 `common-core`, block B1 (compare), left side "You can now".
   - Wrong: tone "warning". Right: tone "result".
   - The panel lists what the learner can now do, with check bullets, but it has the same warning tone as the "Not yet" panel.
3. **d084 [minor visual]. 7 px horizontal page overflow at 390 px, in light and dark.**
   - The scan measures only `scrollWidth - clientWidth`, so it does not name the element. Text evidence cannot locate it.
   - Ruled out by comparison with the seven clean days:
     - inline code (`.vn-ic`) and glossary terms, which wrap anywhere;
     - code blocks, which scroll;
     - the transform `op`: d086 has a longer mono `op` and is clean.
   - Leading candidate: the S2 compare right-side title `df.memory_usage(deep=True).sum()`.
     - It is a 32-character token with no break point. It renders in `.vn-side-title` (`NoteBlockView.tsx:123`; `vnotes.css:291`), handwriting font at 1.25rem, with no `overflow-wrap`.
     - Engine font metrics put it at 346.7 px. That is wider than the 341.7 px title that overflowed by 2 px in HTD3's dbt-models.
     - It is **not proven**: d083's side title `groupby("customer")["amount"].diff()` measures 372 px, also sits in a `wide` section, and scans clean.
   - Lead:
     1. Find the element with the DOM scan: log the elements whose right edge is beyond `clientWidth`.
     2. If it is that title, apply this fix:
        - S2 `dtypes-and-cost` / B3 compare `right.title`: change "df.memory_usage(deep=True).sum()" to "With deep=True".
        - `right.blocks[0].md`: change "Follows the pointers and counts the text. …" to "`df.memory_usage(deep=True).sum()` follows the pointers and counts the text. Compare two tables or a ratio, never a memorised byte figure."
     3. If the cause is in the engine, pass the visual side.

## Limitations and engine notes
- **No screenshots, by rule.** The d084 overflow element is inferred, not observed. The lead's re-scan after the fix is the confirmation.
- **d083, `groups` on a `flow` diagram (engine).** The S6 diagram declares a dashed "window of 3" group on a `flow`. `specToFlow` (`lib/vnotes/diagrams/spec.ts:129-135`) drops `groups`, so the frame is not drawn. This does not fail the note:
  - the title and the dashed "not in window" edge still teach the point;
  - published days (a094, a108, d009, d016, …) use the same pattern;
  - it belongs with `PARKED.md` B2s item 4 (groups ignored).
- **Engine suggestion.** `.vn-side-title` could get `overflow-wrap: anywhere`, as HTD3 also proposed. That would remove this class of phone overflow.
- **d084 observation, no defect.** In the S2 integer table, the int64 "Range" cell says "pandas default from Python lists" rather than a range.

## Converter patterns to avoid
- Copying a source claim that maps SQL to pandas without verifying it (a170 `RANK` to `dense`). Run both sides when a note pairs functions across languages.
- Long code tokens as compare side titles. Put the code in the panel body and keep the title short.
