# QA report: HTE08, batch daily-engineer-08 (round DL)

Reviewer label: HTE08. Converter: TE08. Date: 2026-12-23.

The review set was 8 Daily engineer days in `frontend/src/site/content/handwritten/day/`: e154 to e161. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 5 days are published: e157, e158, e159, e160, e161.
- 3 days have changes requested: e154 (2 defects), e155 (2 defects), e156 (1 defect). All 5 defects are content defects and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTE08`). Each day has a "Content:" line, one line per defect, and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]".

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| e154 | processes, signals, permissions, disk | changes-requested | passed | review | 2 [minor] |
| e155 | Docker basics with PostgreSQL | changes-requested | passed | review | 2 [minor] |
| e156 | packaging and configuring pipelines | changes-requested | passed | review | 1 [minor] |
| e157 | Airflow DAGs and tasks | passed | passed | published | none |
| e158 | operators and schedules | passed | passed | published | none |
| e159 | dependencies, XComs, groups, branching | passed | passed | published | none |
| e160 | retries, backfills, idempotence, SLAs | passed | passed | published | none |
| e161 | sensors, callbacks, logs, alerting | passed | passed | published | none |

## Defects (for the lead to fix)

1. **e154** example-2 / margin | "Read \"minus\" as **removing bits**: as arithmetic, octal 666 − 077 is 567 (see the run in section 5)." | "Read \"minus\" as **removing bits**: as arithmetic, octal 666 − 077 is 567, not 600 (the run in section 5 shows the same gap for umask 027: 637, not 640)." [minor]. The run in section 5 prints 637 for umask 027. It never prints 567, so the cross-reference points at a number the reader cannot find.
2. **e154** example-6 / code annotations on `SRC[11]` | `{ line: 37, note: "`+` ORs bits in, `-` clears them, `=` replaces." }` | the same note on `line: 39` [minor]. Line 37 is `for w in who:`. Line 39 is `if sign == "+":`.
3. **e155** example-2 / comparison "The five problems of `bad`, and what Compose would do", row "`bad port mapping '80'`" | cells `["no host side", "mapping rejected"]`, verdict `bad` | cells `["no host side", "Compose accepts it (container port 80 on a random host port); only this model's stricter rule rejects it"]`, verdict `neutral` [minor]. The note copies a source error without a label (REVIEW_ROUND_R point 7). The lesson says each problem "corresponds to a real failure when you run the file with Compose". The Compose short syntax accepts a container port alone, for example `"80"`.
4. **e155** compose / comparison "docker run option → compose key", row "readiness" | cells `["(none)", "`healthcheck:`"]` | cells `["`--health-cmd` (not used in the lesson's command)", "`healthcheck:`"]` [minor]. `docker run` has `--health-cmd`, `--health-interval` and `--health-retries`. "(none)" tells the reader that no equivalent exists.
5. **e156** environments / diagram "Three configuration layers", edge `d → e` | label `"merged over"` | label `"overridden by"` [minor]. The edge runs from `[default]` to `[prod]`, so the label reads as "defaults merged over prod". The diagram's desc and Example 2 line 14 (`{**data["default"], **data.get(env, {})}`) merge the `[prod]` table over the defaults.

## Source issues for SOURCE_ISSUES.md (Round DL)
- **New, e155 Example 2 explanation:** "Each one corresponds to a real failure when you run the file with Compose" is wrong for `"80"`. Compose accepts a container port alone and publishes it on a random host port. Only the model rejects it. Defect 3 above asks the note to label this.
- **Converter items, checked:**
  - e154 "666 minus 077 is 600": the note labels it in a margin (defect 1 is only the cross-reference).
  - e157 "again and again, again and again": not copied.
  - e161 duplicate `log.handlers.clear()`: kept verbatim and annotated.
- **e155 YAML quoting (converter left it unverified):** the converter's reasoning is correct. YAML 1.1 base-60 integers need each part after a colon to be 0 to 59, so `5432:5432` stays a string anyway. The note's neutral wording, "quoted so YAML keeps it a string", is accurate. Nothing to file.

## Converter "points for QA", checked
- e159 Example 4, "if `full_load` had failed": I re-ran Example 4 with `full_load` raising. `report_default` and `report_join` both came out `upstream_failed`, so the note is correct.
- e157 `scheduled → upstream_failed` edge: the diagram desc says it follows the lesson's model. Accepted.
- e154 Example 3 sequence diagram: the self-signal is shown in a node sub-label, with no self-edge. Accepted.
- Captions saying "Output shown in the lesson (it matched one … run)": I re-ran every source block and all of them match.
  - 33 `python run` blocks, with `.venv-daily/bin/python -I`.
  - 7 `bash run` blocks (e154 ×5, e156 ×2), with macOS bash.
- e156 "Both forms, run for real": re-ran. The file form exits 1 with `ModuleNotFoundError`, and the `-m` form exits 0. Matches.
- e160 transform (Example 5): rows added are 2, 1, 2. Append ends 5/600 and replace ends 3/400. Checked against the code.

## Checks run
- **Gate:** `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e15[4-9]|day:e16[01]"`. It passed with 68 tests both before review and after the review fields were written.
- **Static and PDF checks:** `TN_LABEL=daily-engineer-08 TN_IDS=day/e154,…,day/e161 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. 18 passed.
  - Static JSON: 0 broken references, 0 label lines over 24 characters, 0 crowded diagrams. Drawn diagrams per day: 9, 4, 4, 8, 6, 4, 6, 5.
  - PDF JSON: no missing heading, no missing code line, nothing out of page, no overlaps and no blank page. Pages per day: 19, 16, 14, 20, 16, 22, 18, 16.
- **DOM JSON:** `qa/tn/daily-engineer-08-visual-desktop.json` and `-visual-mobile.json`, at 1280 and 390 px, light and dark. That is 32 page views, and `bad` is empty in both files. Every view has:
  - HTTP 200, overflow 0 and switcher 1;
  - no SVG that is empty, clipped or overlapping;
  - one h1 and no heading skips;
  - no contrast flags and 0 console errors.
- **Content:**
  - I read every source and its note side by side, in full.
  - A script confirmed that all source fences appear verbatim in the notes (13, 11, 12, 9, 9, 10, 14 and 15 fences). No `omittedCode`.
  - A script dumped every annotation and walkthrough line next to the code line it points at. This found defect 2.
- **Added examples:**
  - The 8 cpython examples, re-run with `.venv-daily -I`: all match.
  - e160 PGlite upsert, re-run with `@electric-sql/pglite`: 2 rows, total 200. Matches.
  - The two `run: "none"` bash revision solutions, re-run locally: e154 prints `a job failed` and shows `-rwxr-x---`; e156 prints `dev`/`exit=0`/`prod`/`exit=0`. Both match their `outputNote`.
- **Line-range captions:** the claims about repeated code were checked.
  - e157: "Lines 1 to 34" and "Lines 1 to 55".
  - e158: "Lines 1 to 30".
  - e159: "lines 1 to 84" (an 84-line common prefix).
- **Highlight indices:** they are 0-based (`lib/vnotes/diagrams/grid.ts:154`). The highlights in e156, e158, e160 and e161 point at the intended rows and cells.

## Limitations
- No screenshots, as the round requires. Pixel-level rendering is not checked: label placement inside SVGs, and edges routed through nodes. The DOM and PDF JSON show no defect.
- The Airflow, Docker, YAML and TOML-file blocks are shown, not run. They were checked against the source text and Airflow 2.x/3 facts only.

## Systemic notes for converters
- Comparison tables that say what the real tool does ("Real failure", "(none)") need the same care as prose. Both e155 defects come from such cells.
- An edge label on a merge or override should read correctly in the direction of the arrow.
