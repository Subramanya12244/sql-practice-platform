# QA report: P2c, chunk 3 (first reviews of parked conversions)

Reviewer label: HP2c. Date: 2026-12-17.

The review set had 16 Daily engineer notes in `frontend/src/site/content/handwritten/day/`: e091 to e094, e096 to e099 and e101 to e108. There is no e095 or e100 in the set.

**Result:**
- 11 notes are published: e091, e092, e094, e098, e099, e101, e103, e104, e105, e106, e108.
- 5 notes have changes requested: e093, e096, e097, e102, e107. All their defects are content defects, and all are [minor]. Their visual review passed.
- No note was left parked. Every note passed its gate before review, and none was visibly unfinished.

Verdicts and notes are in each note's `review` field. Each note has a "Content:" summary line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e(09[1-9]|10[1-8])"` ran before review and again after all verdicts were written. Both runs: 134 passed, 0 failed.
- All 16 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source (`content/daily/days/<id>.md`) and its note side by side, in full.
- I dumped every annotation and walkthrough line reference next to the code line it points at, for all 16 notes (scratch helper `lineref.ts`). This found the off-by-one reference in e102.
- I re-ran all runnable code:
  - Note `example` blocks on CPython (e091 ×2, e092 ×2, e093, e096, e097 ×2, e098, e101 ×2, e104, e106) and on PGlite (e092 ×2, e094, e099 ×2, e108). All outputs match.
  - Source `python run` blocks and `python local` blocks (e091, e096 ×2, e097, e098, e101, e102, e103 ×2, e105, e106, e107, e108), using `.venv-daily/bin/python -I` with requests 2.34.2, openpyxl 3.1.5, SQLAlchemy 2.1.10 and pandas 2.3.3. All outputs match, so the "re-run locally with `requests` 2.34.2: matches" captions are accurate.
  - Source `sql run` blocks on PGlite (e091, e092 ×5, e094 ×2, e099). All match.
- Converter flags I verified:
  - **e098.** The walkthrough (line 245) says this pandas raises `ValueError` on an int64 vs object merge, where the lesson says the merge gives empty matches. Confirmed with pandas 2.3.3: `ValueError: You are trying to merge on int64 and object columns`.
  - **e106.** The "Source correction" callout is right. `offset=4` skips four records and starts at the fifth (8, 7, 6, 5), which is what Example 2 prints and why exactly 8 and 7 repeat.
  - **e103.** I checked the exception-hierarchy conceptmap and the added facts with `__mro__` on requests 2.34.2. ConnectTimeout is both a ConnectionError and a Timeout. ReadTimeout is a Timeout. The JSON decode error derives from RequestException and is a ValueError. All edges are correct. The e108 `except`-order margin restates the same fact correctly.
  - **Provenance "real".** On e102 and e103, the Example 4 sequences follow the printed runs. On e107, the 429 sequence follows Example 1's code and output: requests 1 and 2 are OK, request 3 gets 429 with `Retry-After: 2`, and request 4 repeats page 3, giving 120 orders in 4 requests. All are correct.
- Other values I checked: `read_csv` on a chunk holding `n/a` gives `float64` `[nan, 2.0]` (e093). The e107 `retry` makes 4 waits for 5 attempts, with ceilings 1, 2, 4 and 8.

### Visual
- I built one preview for the whole chunk (`dist-site-p2c`, `VITE_DF_DUAL_PREVIEW=1`, built 08:55). No note changed after the build. I served it on port 4493.
- I ran `e2e/dual-qa-p2c.spec.ts` (Playwright) on the desktop project (1280 px) and the mobile project (390 px), in light and dark.
  - Playwright reported both projects as failed. The cause was the harness, not the pages. Each attempt finished its scan and wrote its JSON with `bad: []`. Then trace writing failed with `ENOENT` under `test-results/.playwright-artifacts-*`, which is the `test-results` folder other agents' Playwright runs share and clean. The desktop retry also reached the 10 min limit.
  - The complete scans that count are desktop attempt 1 (09:45Z) and mobile retry 1 (09:54Z).
  - Across the 64 page loads (16 notes × 2 widths × 2 themes): HTTP 200, 0 console errors, 0 horizontal overflow, the format switcher mounted once, every figure drawn, 0 clipped SVG text, 0 SVG overlaps flagged, 0 contrast failures, one h1 and no heading skips.
- 310 screenshots are in `qa/screens/P2c/`. I read a sample of the denser figures: e103 conceptmap (1280 light, 390 dark), e106 offset transform (390 dark), e107 429 sequence (390 dark), e105 refresh flow (390 dark) and e108 layers architecture (1280 light). See "Engine defects" below.
- I ran `src/test/dualQaPdfP2c.test.ts`: 16 of 16 passed. Every section heading is present, with no text outside the page and no blank pages.
  - The one overlap flagged (e094, page 1, "COPY" × ".") is a false positive. I rendered the page: "all-or-nothing COPY." in the summary prints cleanly.

## Verdicts

| Note | Content | Visual | Status | PDF pages | Defects |
|---|---|---|---|---:|---|
| e091 | passed | passed | published | 21 | none |
| e092 | passed | passed | published | 23 | none |
| e093 | changes-requested | passed | review | 17 | 1 minor |
| e094 | passed | passed | published | 18 | none |
| e096 | changes-requested | passed | review | 17 | 1 minor |
| e097 | changes-requested | passed | review | 16 | 1 minor |
| e098 | passed | passed | published | 16 | none |
| e099 | passed | passed | published | 17 | none |
| e101 | passed | passed | published | 21 | none |
| e102 | changes-requested | passed | review | 20 | 1 minor |
| e103 | passed | passed | published | 19 | none |
| e104 | passed | passed | published | 17 | none |
| e105 | passed | passed | published | 19 | none |
| e106 | passed | passed | published | 18 | none |
| e107 | changes-requested | passed | review | 20 | 2 minor |
| e108 | passed | passed | published | 19 | none |

### Defects, with the exact fix

All defects are [minor]: each is a local wording or reference fix and needs no new content.

- **e093, read-raw, comparison "What type guessing destroys", row "Mostly numbers, one `n/a`" (e093.ts line 98).**
  - Wrong: the cell says "text in that chunk, numeric in the next".
  - Why: `n/a` is one of pandas' default NA markers, so that chunk is read as `float64` with `NaN`. Only a non-NA word such as `oops` (the note's own example) makes a chunk `object`.
  - Replacement: "`float64` with `NaN` in that chunk (`n/a` is read as missing), `int64` in the next: types change chunk to chunk".
- **e096, openpyxl, diagram "A formula cell: which of its two values do you get?" (e096.ts lines 122, 126 and 127).**
  - Wrong: the node "formula cell C2" holds the formula `"=B2*C2"`, which refers to its own cell (a circular reference).
  - Fix: use `"=A2*B2"`, as C2 has in Example 2. Change it in both the node and the `desc`.
- **e097, landmarks, dataframe "raw (Example 3)" caption (e097.ts line 161).**
  - Wrong: "data ends at a first cell starting `Total`, `Subtotal` or `Source`, or a fully empty row".
  - Why: Example 3 does not stop at the first subtotal. It marks every row whose first cell starts with those words (`is_note = first.str.startswith(...)`) and drops them (`body[~is_note]`). The Book rows after "Subtotal Pen" stay as detail, as the table's own role column shows.
  - Replacement: "below the header, every row whose first cell starts with `Subtotal`, `Total` or `Source` is classed as derived, evidence or note and dropped; Example 3 filters these rows and keeps the detail rows after them".
- **e102, example-1, code annotation (e102.ts line 286).**
  - Wrong: `{ line: 3, note: "Same 120 generated orders as Day 101." }` points at `STATUSES = [...]`.
  - Fix: change it to `line: 4`, where the ORDERS generator starts.
- **e107, backoff-jitter, array caption (e107.ts line 127), and example-2, annotation `line: 16` (e107.ts line 310).**
  - Wrong: "Worst case for five attempts: 0.5 + 1 + 2 + 4 + 8 = 15.5 s" and "Worst-case total for five attempts."
  - Why: `retry` waits between attempts, not after the last one, so five attempts make four waits. Example 3 records 4 waits for 5 × 503, and the note's own Example 3 row says "4 waits". Those waits use attempts 1 to 4, so the worst case is 1 + 2 + 4 + 8 = 15 s.
  - New caption: "Sum of the first five ceilings: 0.5 + 1 + 2 + 4 + 8 = 15.5 s. Example 3's `retry` waits only between attempts: five attempts make four waits, at most 1 + 2 + 4 + 8 = 15 s."
  - New annotation: "Sum of the first five ceilings (five waits)."
- **e107, real-world, comparison row "Provider outages" (e107.ts line 383).**
  - Wrong: "absorbed by five growing waits".
  - Replacement: "absorbed by five attempts with growing waits", the lesson's wording.

## Printed-source errors

The notes either fix these or copy them (marked).
- **e093.md line 19.** Says one `n/a` "becomes text for that chunk". pandas reads `n/a` as missing, so the chunk becomes `float64`. Copied by the note.
- **e097.md line 27.** The general rule ("data ends before the first row whose first cell starts with Total, Subtotal or Source") contradicts its own Example 3 (line 166), which filters such rows and keeps the detail rows after them. Copied by the note's caption.
- **e098.md line 269.** "`merge` gives empty matches". pandas 2.3.3 raises `ValueError` (int64 vs object). Fixed by the note's walkthrough.
- **e106.md line 25.** "`offset=4` begins at the fourth record: 9, 8, 7, 6". It begins at the fifth: 8, 7, 6, 5. Fixed by the note's "Source correction" callout.
- **e107.md line 177.** "worst case total wait for five attempts (0.5 + 1 + 2 + 4 + 8 = 15.5 seconds)". With the lesson's `retry`, five attempts make four waits, at most 15 s. Line 23 has the same model: "0.5 … 8 for attempts 1 to 5". Copied by the note.

## Systemic converter patterns

- **Off-by-one line references.** Only one, in a plain code annotation (e102). Every walkthrough in the chunk was correct.
- **Copying a printed claim that the lesson's own code contradicts** (e093, e097, e107). The converter caught two such cases (e098, e106) and missed three. Check prose claims against the example output, not only the code.
- **Self-referencing example values in diagrams** (e096). Check made-up cell formulas against the cell they sit in.

## Engine defects (do not fail notes)

- **New: conceptmap and flow edges are drawn through other nodes.** In the e103 exception-hierarchy conceptmap at 1280 px, the Timeout → RequestException edge runs straight through ConnectionError, and the arrowhead lands on ConnectionError. It reads as "Timeout is a ConnectionError", which is false. The JSONDecodeError → RequestException edge passes behind HTTPError the same way. The spec's edges are correct, and at 390 px the same map draws them as separate arcs. The e108 layers architecture at 1280 px shows the same kind of crossing: the HTTP → failed page edge passes over the "record" node. Edge labels ("retries exhausted") sit away from their edges, the known B2s 2 issue.
- **PDF overlap false positive.** The overlap check flags touching word boxes such as "COPY" and "." (e094 page 1) when the page prints cleanly.
- **Harness: shared `test-results`.** Concurrent Playwright runs from several agents remove each other's trace files under `frontend/test-results/.playwright-artifacts-*`, which fails scans that are otherwise clean (ENOENT). Give each QA spec its own `outputDir` or turn traces off for these scans.

## Files written

- `review` and `status` lines of the 16 notes: `frontend/src/site/content/handwritten/day/e091.ts` … `e094.ts`, `e096.ts` … `e099.ts`, `e101.ts` … `e108.ts`. No other line was changed.
- `frontend/e2e/dual-qa-p2c.spec.ts`: the Playwright visual scan for this chunk, on port 4493 with `dist-site-p2c`.
- `frontend/src/test/dualQaPdfP2c.test.ts`: the handwritten-PDF check for this chunk.
- `docs/dual-format/qa/p2c-visual-desktop.json`, `docs/dual-format/qa/p2c-visual-mobile.json` and `docs/dual-format/qa/p2c-pdf.json`.
- `docs/dual-format/qa/screens/P2c/`: the screenshots.
- `docs/dual-format/qa/P2_CHUNK3_REPORT.md`: this report.
- `frontend/dist-site-p2c/`: the preview build. It is a build output; delete it when no longer needed.

Publishing 11 notes changes the published set. Agent D should expect `dual.json` drift until `npm run klib:index` is run. I did not run the full suite, `klib:index` or `dual:status`.
