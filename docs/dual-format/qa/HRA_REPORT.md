# QA report: HRA, review round R (Daily analyst days a108 to a116)

Reviewer label: HRA. Date: 2026-12-18.

The review set had 8 Daily analyst notes in `frontend/src/site/content/handwritten/day/`: a108, a109, a110, a111, a112, a114, a115 and a116. Day a113 is not in the set. The authors were F9 (a108, a109) and F9r (the other six).

**Result:**
- 4 notes are published: a108, a109, a110, a112.
- 4 notes have changes requested:
  - a111 and a114: one [minor] content defect each. Their visual review passed.
  - a115: content passed. Visual failed because the PDF drops Example 2.
  - a116: one [minor] content defect. Visual failed because the PDF drops Example 2.
- The a115 and a116 PDF defect comes from the engine, not from the notes' content. See "Engine defects".

Verdicts and notes are in each note's `review` field (reviewer "HRA"). Each defect line uses the form "section / block | wrong | right", with a tag.

## Checks run

### Gates
- All 8 `sourceHash` values match `shasum -a 1` of `content/daily/days/<id>.md`.
- After the verdicts were written, `npx vitest run src/test/handwrittenNotes.test.ts -t "day:<id>"` was run once per id. All passed: a108 8, a109 8, a110 12, a111 12, a112 8, a114 6, a115 7 and a116 7 tests.
- `npx tsc -b` exits with 0.
- As REVIEW_ROUND_R says, `klib:index`, `dual:status` and the full suite were not run.

### Content
- Each note was read side by side with its printed source, completely.
- Every printed `python run` and `python local` block (42 blocks) was re-run with `./.venv-daily/bin/python -I`: pandas 2.3.3, numpy 2.5.5, scipy 1.18.1 and matplotlib 3.11.2. All outputs are identical to the printed ones.
- Every note code block is verbatim from the source. Every note output block equals a source output.
- Every added example block (14) was re-run, and its output is identical. This includes the two `run: "none"` matplotlib examples.
- Every annotation line number was checked by hand against its code.
- Extra a110 claims were verified:
  - the 25-week revenue array equals the `weekly_table` output;
  - `scipy.stats.linregress` gives p = 0.023 and slope SE 20.06;
  - the shuffle test gives 0.0241 and the span change is -1172.6.
- The three known source issues are corrected and labelled with "Source correction" callouts and executed examples: day:a110 (trend vs noise), day:a111 (6.7 points per customer) and day:a115 (TypeError vs AttributeError).
- No note contains SQL, so PGlite was not needed.

### Visual
- `e2e/dual-qa-hra.spec.ts` was copied from p2c and points at the shared preview on port 4500. It ran with `--output=test-results-hra` at 390 and 1280 px, light and dark.
- Result: 2 passed. Every note returned 200, with no overflow, no empty or clipped SVG, no overlaps, no low contrast and no console errors. Findings are in `hra-visual-{desktop,mobile}.json`.
- 160 screenshots are in `screens/HRA/`. All of them were reviewed on two contact sheets.
- `src/test/dualQaPdfHRA.test.ts` gave 7 passed and 1 failed: in a115, the heading "Example 2" is missing. Findings are in `hra-pdf.json`.
- An extra probe checked that the first and last line of every code block appears in the `pdftotext` output. It found that a116 Example 2 is also missing. a116 passes the heading test only because the running header carries the section title.

## Per note

| Note | Content | Visual | Issues |
|---|---|---|---|
| a108 | passed | passed | none |
| a109 | passed | passed | none |
| a110 | passed | passed | Known source issue corrected; all correction figures re-run. |
| a111 | changes-requested [minor] | passed | example-5 / dataframe caption: "The large January and February cohorts are steady" is wrong, because February falls from 41.0 to 26.2. Replace with "January and February are the largest cohorts; the small later cohorts move more from month to month (lesson output)." |
| a112 | passed | passed | none |
| a114 | changes-requested [minor] | passed | encoding / bullets item 3 copies a printed error: "three weaker channels". Colour by category plus size by quantity is two channels: hue and area. Replace with "two weaker channels (hue, area) on top of the two strong position channels ... (The lesson says 'three'; colour and size are two.)". New source issue. |
| a115 | passed | changes-requested [major, engine] | The PDF drops the example-2 heading and its 38-line code block. A new source issue was found but not copied into the note: the Example 4 prose says "unit price against quantity", but the code plots revenue. |
| a116 | changes-requested [minor] | changes-requested [major, engine] | axes-shape diagram: the node "2-D array, shape (2, 2)" is reached by the edge "(2, 2) or squeeze=False". Fix: change the node to "2-D array, e.g. shape (2, 2)". The PDF also drops the example-2 code block. |

## Engine defects
1. **New: an over-tall code block is silently dropped from the PDF (content loss).**
   - Location: `lib/vnotes/pdf/doc.ts` `code()`.
   - Cause:
     - The last chunk of a code block is an unbreakable stack.
     - When the block has 6 or fewer annotations, that stack also holds the caption and the annotation notes.
     - `attach()` then adds the section heading to the same stack.
     - For a code block near `CODE_LINES` long (a115 and a116 Example 2: 38 lines, 6 and 5 annotations), the stack is taller than a page, and pdfmake drops it without an error.
   - Fix options:
     - Keep the caption and the notes outside the unbreakable chunk when the chunk would exceed the page height.
     - Or check the height of the whole stack against `BODY_H`.
   - Note-level workaround: show Example 2 as an excerpt starting at `orders = make_orders()`, like Examples 3 and 4, and add it to `omittedCode`.
   - The heading check in the `dualQaPdf*` tests misses this defect when the running header repeats the heading. Probe the code text instead.
2. Known defects, which do not fail notes:
   - Raw markdown backticks in table cells at 390 px (a115 labels table).
   - Mid-token wraps in narrow dataframe columns.
   - Null cells render as "NULL" (a110 m table, a111 cohort table), while the prose says "unobserved".

## Systemic converter patterns
- F9r repeats printed claims without checking them arithmetically. In a114, "three channels" is really two. Check every count and ratio in the prose, not only the code outputs.
- Converters add interpretive adjectives to output captions ("steady") that the numbers do not support. Keep a caption to what the output shows.

## Re-check round (2026-12-18, after the lead's fixes and the doc.ts code() fix)

The lead rebuilt the preview and sent fixes for a111, a114, a115 and a116. Each note's mtime was more than 5 minutes old before its fields were written.

- **a111 content:** passed. The caption fix was verified. The note is published.
- **a114 content:** passed. Bullet 3 is fixed, and the row day:a114 is in SOURCE_ISSUES.md. The note is published.
- **a115 visual:** passed. `dualQaPdfHRA` passes 8/8. The pdftotext probe finds the Example 2 heading and all 33 non-blank code lines. The note is published.
- **a116 content:** passed. The d2 label now reads "2-D array, e.g. shape (2, 2)".
- **a116 visual:** still changes-requested [major, engine]. The note stays in review.
  - The PDF was regenerated at 14:01. Page 8 still starts with the Example 2 output.
  - 11 of the 33 code lines are missing from the pdftotext output: from `fig, axes = plt.subplots(1, 4, ...)` to the last print.
  - The heading test passes only because the running header repeats the section title.
  - Likely cause: at two-col width the long lines wrap. The 38-line chunk plus the heading then exceeds a page on its own, so moving the caption and notes out of the chunk is not enough.
  - Fix: the chunk split (`CODE_LINES`) must count wrapped lines and the heading height.

The gates were run again: handwrittenNotes for each of the 4 ids passed, and `npx tsc -b` exits with 0.

**Final result:** 7 of 8 notes are published. a116 is waiting for the engine fix.

## Re-check 2 (2026-12-18, second doc.ts code() fix)
- **a116 visual:** passed.
  - `dualQaPdfHRA` passes 8/8.
  - The regenerated PDF has the body heading "11 Example 2".
  - pdftotext finds every non-blank line of every code block: 21, 33, 15, 14 and 15 python lines in examples 1 to 5, plus all output blocks.
- **a116 is published. Final result: 8 of 8 notes are published.**
