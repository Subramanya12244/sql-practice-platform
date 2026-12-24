# Daily Lessons round DL (2026-12-23)

**Owner instruction (2026-12-23):** "continue to handwritten conversion". The only sources left are the 152 pending Daily Lessons, parked until now. This authorises converting, reviewing and fixing those 152 days, plus local tests. It does not authorise:
- touching any published note (353 sources, including the 80 published days);
- other note types;
- renderer or engine changes;
- commit, push, merge or deploy (the lead asks the owner when the round is done);
- **any screenshot or image capture** (owner rule from rounds TN and PR, still in force).

The rules of `THEORY_NOTES_ROUND.md` apply unless this file overrides them: file ownership, no screenshots, the four text evidence sources, verdicts and the fix loop. Read it. Where it says `note/<ref>`, read `day/<ref>`. Agent reports go to `qa/dl/`. The static and PDF checks still write their JSON to `qa/tn/<batch>-static.json` and `qa/tn/<batch>-pdf.json` (the test code fixes that path; use the batch name as `TN_LABEL`).

## Scope: exactly these 152 sources (status `pending` in `inventory.json`)
Each batch is an existing `batches.json` batch. Converter labels start with `T`, reviewer labels with `H` (the gate needs `/^H/`). Printed sources are the `file` field of each record in `docs/dual-format/inventory.json` (`frontend/src/site/content/daily/days/<ref>.md`).

| Batch | Converter | Reviewer | n | refs (`day:<ref>`) | Subjects |
|---|---|---|---|---|---|
| daily-common-05 | TC05 | HTC05 | 8 | d034 d035 d036 d037 d038 d039 d040 d041 | SQL |
| daily-common-06 | TC06 | HTC06 | 8 | d042 d043 d044 d045 d046 d047 d048 d049 | SQL |
| daily-common-07 | TC07 | HTC07 | 8 | d050 d051 d052 d053 d054 d055 d056 d057 | SQL |
| daily-common-08 | TC08 | HTC08 | 8 | d058 d059 d060 d061 d062 d063 d064 d065 | SQL, Python, pandas |
| daily-common-09 | TC09 | HTC09 | 8 | d066 d068 d069 d070 d071 d072 d073 d074 | pandas |
| daily-common-10 | TC10 | HTC10 | 8 | d075 d076 d077 d078 d079 d080 d081 d082 | pandas |
| daily-common-11 + daily-analyst-10 | TC11 | HTC11 | 8 | d083 d084 d086 d087 d088 d089 d090 a170 | pandas, analytics, Python |
| daily-analyst-04 | TA04 | HTA04 | 8 | a117 a118 a119 a120 a121 a122 a124 a125 | analytics |
| daily-analyst-05 | TA05 | HTA05 | 8 | a126 a127 a128 a129 a130 a131 a132 a133 | analytics |
| daily-analyst-06 | TA06 | HTA06 | 8 | a134 a135 a136 a138 a139 a140 a141 a143 | analytics |
| daily-analyst-07 | TA07 | HTA07 | 8 | a144 a145 a146 a147 a148 a149 a150 a151 | analytics |
| daily-analyst-08 | TA08 | HTA08 | 8 | a152 a153 a154 a155 a157 a158 a159 a160 | analytics, DE |
| daily-analyst-09 | TA09 | HTA09 | 8 | a161 a162 a163 a164 a165 a167 a168 a169 | DE, APIs, SQL, analytics |
| daily-engineer-04 | TE04 | HTE04 | 8 | e118 e120 e121 e122 e123 e124 e125 e126 | DE |
| daily-engineer-05 | TE05 | HTE05 | 8 | e127 e128 e129 e130 e132 e133 e134 e135 | DE |
| daily-engineer-06 | TE06 | HTE06 | 8 | e136 e137 e138 e139 e140 e142 e143 e144 | DE |
| daily-engineer-07 | TE07 | HTE07 | 8 | e145 e146 e147 e148 e149 e150 e151 e153 | DE, devtools |
| daily-engineer-08 | TE08 | HTE08 | 8 | e154 e155 e156 e157 e158 e159 e160 e161 | devtools, DE |
| daily-engineer-09 | TE09 | HTE09 | 8 | e163 e164 e165 e166 e167 e169 e170 e171 | DE, SQL, Python |

**Totals:** 152 days, 405,125 source words. daily-analyst-10 (one day, a170) is folded into TC11 so every agent has 8.

## Waves
The lead launches about five converters at a time and starts a batch's reviewer once its converter reports. A batch is published only after its own review (and re-check, if fixes were needed).

## Converters (TC*, TA*, TE*)
Follow `docs/dual-format/CONVERTER_BRIEF.md` and the converter section of `THEORY_NOTES_ROUND.md`, with these overrides:
- **Files:** only `frontend/src/site/content/handwritten/day/<ref>.ts` for the refs of your batch, plus your scratch folder `/private/tmp/claude-501/s/368201077008/scratchpad/<label>/`.
- **Identity:** `sourceId: "day:<ref>"`, the printed route `/daily/day/<n>`. Never a second id.
- **Reference files** (match depth and conventions, never copy content). Read two:
  - SQL days: `handwritten/day/d031.ts` and `d033.ts` (PGlite examples on the day's dataset). Topic SQL diagrams: `handwritten/lesson/joins.ts`, `lesson/window-functions.ts`, `lesson/group-by-having.ts`.
  - Python and pandas days: `handwritten/day/d024.ts` and `a094.ts`.
  - Analytics days: `handwritten/day/a108.ts` and `a110.ts`.
  - DE, APIs and devtools days: `handwritten/day/e098.ts` and `e114.ts`; devtools also `d029.ts`.
- **Day structure:** keep every part of the printed day that the reference days keep (goals, lesson sections, examples, practice / revision task, common mistakes, quick revision as the takeaways card, preview of the next day). Every `##`/`###` heading is taught or listed in `omitted` with a precise reason.
- **Running examples:** SQL with `run: "pglite"` (self-contained setup); Python and pandas with `run: "cpython"` and `./.venv-daily/bin/python -I`, real pasted output. PySpark, Airflow, dbt, Kafka, cloud CLIs, shell, Docker, YAML: `run: "none"` with an `outputNote`, never presented as executed.
- **Status:** each day ends `status: "review"`, `review: { content: "pending", visual: "pending" }`.
- **Gates per day:** `cd frontend && npx vitest run src/test/handwrittenNotes.test.ts -t "day:<ref>"`, then the static check: `TN_LABEL=<batch> TN_IDS=day/<a>,day/<b> npx vitest run src/test/dualQaStaticTn.test.ts`. Fix every `broken` entry; shorten label lines over 24 characters unless the line is an unsplittable code token.
- **Do not run:** `klib:index`, `dual:status`, preview builds, Playwright, the full suite.
- **At the end:** `handwrittenNotes.test.ts` filtered to your ids, the static check and `npx tsc -b`; write `docs/dual-format/qa/dl/<label>_CONVERTER.md` (one row per day, source issues, points for QA); reply in 15 lines or fewer.
- **Context:** days are long (1,700 to 4,900 words). If context runs low, finish the current file cleanly and list the refs that remain. The lead starts a `<label>b` agent for them.

## Reviewers (HTC*, HTA*, HTE*)
As in `THEORY_NOTES_ROUND.md` (QA_BRIEF content review, REVIEW_ROUND_R points 4 to 8, visual review from text evidence only). Run the two vitest checks with `TN_LABEL=<batch> TN_IDS=day/...`; read the DOM JSON paths the lead gives you. Write `docs/dual-format/qa/dl/<label>_REPORT.md`. Verdicts, [minor]/[major] tags and the fix loop are unchanged.

## Lead
- Minor fixes, `klib:index`, `dual:status`, preview builds, the DOM visual run per batch (`qa/dl/<batch>-visual-{desktop,mobile}.json`), `SOURCE_ISSUES.md` ("## Round DL"), `PARKED.md`, the reports and the token table.
- When every day is published, `dualSwitcher.test.tsx` loses its pending fallback (`day:d034`). The lead updates that fixture.
