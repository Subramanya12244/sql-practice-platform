# Parked dual-format workstreams

Parked on 2026-12-16 at 21:00 IST, at the owner's request in the "Selective Agent Execution" brief. Until the owner un-parks it, only the following work runs:
- Cheat sheet (agent A).
- Shortcuts (agent B).
- SQL lessons (agent C).
- UI status integration and QA (agent D).

Everything below is preserved exactly as it was: files, review fields, review notes and drafts. Nothing was deleted, reset or published as part of parking.

## How to resume a parked item

The filesystem is the source of truth, not conversation memory. To resume:
1. Read `docs/dual-format/CONVERTER_BRIEF.md` or `QA_BRIEF.md`.
2. Run `npm run dual:status` in `frontend/` to regenerate `docs/dual-format/inventory.json`.
3. Read the item's files and its `review.notes`.
4. Continue from that state.

Every agent below had stopped (usage limit or session change) before parking; none was mid-write at 20:57. At parking, five orphaned preview servers left by these agents (`serve-dist.mjs` for `dist-site-{r1,r2,h6s,h7s,h4r}`) were stopped.

## Parked categories at parking time

| Category | Sources | Published | Review | Draft | Not started |
|---|---:|---:|---:|---:|---:|
| Daily lessons (`day`) | 232 | 16 | 64 | 0 | 152 |
| Theory notes (`note`) | 167 | 22 | 18 | 0 | 127 |
| SQL concept guides (`guide`) | 33 | 19 | 13 | 1 | 0 |
| SQL patterns (`pattern`) | 22 | 0 | 0 | 0 | 22 |
| Mind maps (`map`) | 17 | 4 | 13 | 0 | 0 |

## Parked tasks

| Task | Last agent | State at parking | Resume step |
|---|---|---|---|
| Re-check H2r's fixes | R1 | **Maps:** aggregation, cloud-track, dbt-track, etl-track, indexing-optimization, joins, postgresql-fundamentals, python-track, spark-track, sql-roadmap, subqueries-ctes, warehousing-track, window-functions. **Guide:** exists-vs-in. All have "fixed by H2r" in `review.notes`, status review, reviews pending. R1 stopped before writing any verdicts. | Independent re-check (reviewer must not be H2r). See `qa/H2_REPORT.md`. |
| Re-check X2 and X3 fixes | R2 | **Days (X2):** d010, d014, d017, d018, d019, d022, d024, d025. **Notes (X3):** python-loops, python-modules-packages, python-oop, python-regex, python-virtual-environments. All status review, reviews pending. (shortcut/interview-revision moved to active agent B.) | Re-check against `qa/H5_REPORT.md` and `qa/H3_REPORT.md`. |
| Re-check X4 fixes | R3 | **Notes:** airflow-backfilling, airflow-connections, airflow-dependencies, airflow-failure-handling, airflow-scheduling, airflow-sensors, airflow-variables, airflow-xcom. **Guides:** rank-vs-dense-rank-vs-row-number, right-join. All status review, reviews pending. R3 had started its spec and PDF test files only. | Re-check against `qa/H4_REPORT.md`. |
| QA Daily a091–a107 | H6s | 16 days, reviews pending. No verdicts written. | Full review; template `qa/H5_REPORT.md`. |
| QA Daily e091–e108 | H7s | 16 days, reviews pending. No verdicts written. | Full review. |
| QA SQL guides batch 3 and guide:cte | H8 | second-highest-value, self-join, sql-for-excel-users, sql-interview-questions-for-data-analysts, sql-order-of-execution, sql-vs-pandas, top-n-per-group, union-vs-union-all, window-functions, year-over-year-growth, plus cte (draft). No verdicts written. | Full review. |
| QA Daily d026–d033, e109–e117 | H9 | 16 days, reviews pending. No verdicts written. e116 and e117 have only 2 diagrams each; check them. | Full review. |
| QA Daily a108–a116 | (not assigned) | 8 days, reviews pending. Gates green (G1). | Full review. |
| Convert de-note-02 | D4 | Partial: 5 of the 14 cloud notes exist, in status review. D4 was working on cloud-data-warehouses next. | Gate the existing files, then convert the remaining notes in the batch. |
| Renderer defects | B2 / B2r / B2s | Partly fixed (`lib/vnotes/diagrams/*`, `src/test/dualRenderFixes.test.ts`, `docs/dual-format/B_ENGINE_NOTES.md`). Open list: see the B2s brief items 1–9 below. | Read `B_ENGINE_NOTES.md` and the tests to see what is done. |
| Convert all other batches | — | Not started: de-note-03..06, sql-note-01..05, daily-common-05..11, daily-analyst-04..10, daily-engineer-04..09. sql-lesson-pattern-02/03 hold the remaining lessons plus all 22 patterns; their patterns are parked. | Launch per `batches.json`. |

### Open renderer defects (B2s list)

1. **Contrast below 4.5:1.** The `.vn-ic` icon glyph is #b4500e on #f0eee7 (4.41:1). The output-note icon and `.hw-gutter` are also affected.
2. **SVG edge labels.** Labels hidden under nodes, stacked, or sitting on edge lines. Some edges are routed through nodes. Label overlaps on python-api-integration, python-functions (PDF p5) and d002. A clipped array label.
3. **Blank PDF pages.** The last page of note:python-file-handling and page 3 of day:d021.
4. **Conceptmap groups.** The conceptmap ignores groups.
5. **Comparison grid.** No header for the label column, and no check that cells match columns.
6. **Transform ops.** They are flattened to one line, so Python indentation is lost (d011).
7. **Phone widths.** Sequence lanes and tables split words mid-token.
8. **python-modules-packages, mobile architecture diagram.** Two arrowheads meet, and an edge crosses a group label.
9. **PDF "Printed version" link.** It shows the handwritten title.

## Not parked (moved to the active agents)

- shortcut/interview-revision (X3-fixed, awaiting re-check): agent B.
- lesson/select-basics, where-operators, order-limit-distinct, nulls, aggregates (C4, in review): agent C.

## Policy update (2026-12-16, 21:20 IST): finish near-complete work

At the owner's instruction, parked categories do not start new conversions. Items that are already converted and only need review, or a minor correction, are brought to a final decision:

- **Re-checks of fixed notes.** Agent P1 re-checks the 37 fixed notes listed for R1, R2 and R3 above.
- **First reviews of completed conversions.** Agent P2 runs these in chunks, one fresh agent per chunk:
  1. The 10 sql-guide-03 guides, guide:cte, and the 5 existing de-note-02 cloud notes.
  2. a091–a107.
  3. e091–e108.
  4. d026–d033 and e109–e117.
  5. a108–a116.
- **Outcome of each review:**
  - **Pass:** the note is published.
  - **Minor defects:** a local wording, label, line reference or edge fix inside one block, with no new content needed. These go to one fixer, then to an independent re-check.
  - **Major defects:** missing coverage, a diagram concept that must be redrawn, or new examples needed. The note stays in `review` with changes-requested and is parked.
- **Still parked:** all not-started conversions, the 9 unconverted de-note-02 notes, the other batches, and the renderer defects.

## Paused by owner at 21:27 IST, 2026-12-16 ("stop the agents, keep the context")

All agents are stopped, and no processes from them are left running. The agent transcripts are kept. They can be resumed with SendMessage under the same sign-in (subramanya.acharya), and the session is 00221c5d. If a resume fails with "no transcript", start a fresh agent from the file state below.

| Agent | id | Where it stopped |
|---|---|---|
| A, cheat sheet (opus) | a479ed08a8b54da4f | Phase 1 done. cheatsheet/main.ts is in review with reviews pending (author A). Its gate gave 38 passed. Idle, waiting for its phase-2 task: review C's lessons. |
| B, shortcuts (sonnet) | ae6c532e52d687449 | The 8 new shortcut files exist with author B and status review: joins, nulls, optimization, postgresql, set-operators, strings, subqueries, window-functions. B was creating its PDF QA test (dualQaPdfB). interview-revision: B passed the content but requested visual changes (reviewer HB). Final gates and the report are not done. |
| C, SQL lessons (opus) | a8de0f66ab186f1bd | Step 1 done: the 5 old lessons were published by HC. Step 2 wrote group-by-having, joins, subqueries, ctes, set-operations, case and string-functions, all in review. It was on date-time when stopped. Not written yet: date-time, window-functions, modifying-data, ddl-constraints, indexes-explain, transactions. |
| D, UI status and QA (opus) | adf8060b1014fa87b | Step 0 baseline: it was applying minimal test-fixture fixes (guide:cte draft as an explicit fixture; unpublished ids picked from dual.json). Steps 1–4 (status UI, progress block, validation) are not confirmed. Check its files before resuming. |
| P1, re-check of the 37 fixed parked notes | ae294e9c4fe8e554b | It was starting its preview build. No verdicts written. |
| P2, parked chunk 1 | afab60527a63ee94d | Chunk 1 is done: 13 published. The lead applied 3 minor fixes (sql-vs-pandas, year-over-year-growth, cloud-compute; content reset to pending). P2 was re-checking them and is mid-way through the visual re-check. |
| P2b, parked chunk 2 (a091–a107) | ae5761b286af13227 | It was reviewing; the last item reached was the a097 source. Check the files for verdicts already written. |

Note-file status at 21:27:
| Type | Published | Review | Draft |
|---|---:|---:|---:|
| cheatsheet | 0 | 1 | 0 |
| day | 16 | 64 | 0 |
| guide | 28 | 5 | 0 |
| lesson | 5 | 7 | 0 |
| map | 4 | 13 | 0 |
| note | 26 | 14 | 0 |
| shortcut | 6 | 9 | 0 |

## D baseline fix (2026-12-16/17, agent D)

B2s did not leave tsc red: `npx tsc -b` was clean at the D baseline. The only baseline test failure was the expected `dual.json` drift (`dualEngine` "dual.json matches the note files"), fixed by running `npm run klib:index`. Later, QA (reviewer HP2) published `guide:cte` at 21:17, which broke tests that pinned it as the unpublished exemplar. D changed the tests only, not the content:
- `src/test/dualEngine.test.ts`: a `DRAFT_CTE` fixture (a draft copy of the cte file) for the hwToVisualNote and 404 checks; the preview and `formatsOf` checks use the first unpublished id in `dual.json`; the "sourceId does not match its path" check now serves the mismatched file at the cte path. Before, `withModule` replaced the window-functions module, so the check only passed while cte was a draft.
- `src/test/dualSwitcher.test.tsx`: uses an unpublished guide from `dual.json` instead of `guide:cte`, and expects "Coming soon" (D's status UI).

### Engine defects added by P2b (2026-12-17)
10. SVG tables and diagram node sub-labels show raw markdown: literal backticks and `**`.
11. The monospace SVG font draws `>=` and `<>` as the ligatures ≥ and ◇, so a learner copying the operator gets the wrong text (a095 Excel criteria table). Turn ligatures off with `font-variant-ligatures: none`.
12. The PDF font has no "≪" glyph: a103 page 12 prints a box.

## Paused again by owner, 2026-12-17 ~09:00 IST ("stop all the agents")

All agents are stopped and none of their processes is still running. Transcripts are kept in session 00221c5d (sign-in subramanya.acharya). To resume an agent, send it a message with SendMessage.

| Agent | id | Where it stopped |
|---|---|---|
| A, cheat sheet | a479ed08a8b54da4f | Idle. Its next task (phase 2) is reviewing C's 13 new lessons. |
| B, shortcuts | ae6c532e52d687449 | Step 3 had just started: it was starting the dist-site-b rebuild. Its queue: (a) re-check the visual of shortcut/interview-revision after the lead's fixes (visual set back to pending); (b) a full review of cheatsheet/main.ts. |
| C, SQL lessons | a8de0f66ab186f1bd | All 18 lesson files exist; 13 are in review. Its preview build was done, and it was about to serve and scan the 13 new notes. It had not yet sent its step-2 report. Step 3 is queued: review B's 8 new shortcuts. |
| D, UI status + QA | adf8060b1014fa87b | All 10 of its e2e tests pass. It was running its final steps: `klib:index`, `dual:status`, tsc and unit tests. Its report has not been sent. Its edits include the "Coming soon" line in components/dual/switcher/FormatSwitcher.tsx and lib/dual/status. |
| P1, re-checker | ae294e9c4fe8e554b | Waiting on its rebuild for the final visual re-check of note/airflow-connections. The lead moved the variable name to the caption; visual is pending. |
| P2b, chunk 2 | ae5761b286af13227 | It had started re-checking X5's fixes to a091, a092, a095, a097, a101, a102 and a105 (content pending, visual passed). |
| P2c, chunk 3 (e091–e108) | a394e5fe881e5f095 | Its build was done and it was about to serve and run the visual scan. Some content verdicts may already be written; check the files. |
| X5, fixer | a1e7f1da24d1b46ec | Done. All 7 analyst fixes are applied and gated (50 tests). |

Note-file status at 09:00 on 2026-12-17:

| Type | Published | Review | Draft |
|---|---:|---:|---:|
| cheatsheet | 0 | 1 | 0 |
| day | 33 | 47 | 0 |
| guide | 33 | 0 | 0 |
| lesson | 5 | 13 | 0 |
| map | 17 | 0 | 0 |
| note | 39 | 1 | 0 |
| shortcut | 6 | 9 | 0 |
| **Total** | **133** | **71** | **0** |

The two reports (token efficiency and selective execution) have not been written yet.

## Resumed by owner, 2026-12-17 ("continue")

Seven agents were resumed with SendMessage from where they stopped: A, B, C, D, P1, P2b and P2c. X5 is not resumed because its work is done.

### Engine defects added by P2c (no note failed for these)
13. Edges are routed through other nodes. In the e103 conceptmap at 1280 px, the Timeout → RequestException edge crosses ConnectionError, so it reads as if Timeout were a ConnectionError. The e108 architecture has a similar crossing. The spec edges are correct.
14. The PDF overlap check reports a false positive on e094 p1 ("COPY" × "."). The rendered page is clean.
15. All agents share `frontend/test-results/`, so one agent's Playwright run deletes another's trace files (ENOENT). Every scan still writes its JSON.

P2c chunk 3 result: 11 published. 5 have [minor] content fixes, sent to X5: e093, e096, e097, e102, e107.

## Paused by owner again, 2026-12-17 (afternoon, "stop all the agents")

All agents are stopped, and so are their processes. I also stopped an orphan preview server (dist-site-h2r, port 4391) left over from 2026-12-16. Servers belonging to other worktrees (f304, ed-integrate) were left running. To resume an agent, use SendMessage to its id from the table in the "Paused again" section above.

Where each agent stopped:

| Agent | Where it stopped |
|---|---|
| A, HA review of C's 13 lessons | It was waiting on its own preview build and had not reported. Check the lesson files for any verdicts it wrote. lesson/transactions shows up in the preview only after `klib:index`. |
| B, step 3 | It had started its dist-site-b rebuild and had not reported. Its queue: the interview-revision visual re-check, then the HB review of the cheatsheet. |
| C, step 3 (HC review of B's 8 shortcuts) | Content review of all 8 was done. Its visual scan was still running. The shortcut count is now 13 published and 2 in review, so C may have written verdicts already: check the files. |
| D, final steps | Its unit tests passed (91/91). It was collecting per-category counts for its report. Its last `klib:index` and `dual:status` run is unconfirmed, so run both again. |
| P1 | It was rebuilding for the airflow-connections visual re-check. |
| P2b | Its a092 re-check was in progress: the lead applied the AND-row fix and set content and visual to pending. |
| P2c | Done. Chunk 3: 11 published, 5 sent to X5. |
| X5 | Fixes to e093, e096, e097, e102 and e107 had started, possibly applied in part. Check each file's review notes for "X5: fixed". |

Note files at this pause: 157 published, 47 in review, 0 draft. By type: cheatsheet 0/1, day 50/30, guide 33/0, lesson 5/13, map 17/0, note 39/1, shortcut 13/2.

## Review round R started, 2026-12-18 (owner: "take up only in review and complete and deploy the published one")
Brief: `docs/dual-format/REVIEW_ROUND_R.md`. There is one shared preview, `dist-site-rv`, served on port 4500. New agents:

| Label | id | Set |
|---|---|---|
| HL1 | a929ebaecce7a5f73 | 7 lessons |
| HL2 | acaeb273e5c0b562c | 6 lessons and the cheatsheet |
| HRA | a18f763585af6b32f | a108–a116 |
| HRD | affbddd918db818cd | d026–d033 |
| HRE | af549dec56b486761 | e109–e117 |
| HRX | ac650304becd14121 | 9 fix re-checks |

The lead fixed shortcut:postgresql (3 HC [minor] items), and its gate passed. The older agents A, B, C, D, P1, P2b and X5 are retired; their remaining work is covered by round R.
16. (HL2, 2026-12-18) PDF comparison tables print literal backticks in row labels and column titles: 32 in the cheatsheet, 7 in ddl-constraints, 8 in indexes-explain, 3 in modifying-data and 3 in transactions. Item 10 covers the same problem in SVG.
17. (HL2) Optional: the date-time.ts:96 caption uses the classic Northwind dates (10248 = 1996-07-04), but the site's data has 1996-01-01.
18. **Fixed by the lead (2026-12-18):** the PDF silently dropped content. In `lib/vnotes/pdf/doc.ts` `code()`, the last chunk's caption and its up-to-6 annotation notes sat inside an unbreakable stack, and `attach()` also added the section heading to that stack. When the whole stack was taller than a page, pdfmake dropped it without any error (a115 and a116 lost Example 2). The fix: when the estimated tail is too tall, the caption and notes now go below the block. The HRA PDF test now passes 8/8, a115 included.

## Released, 2026-12-18 (owner: "deploy once done", then "approve")
- Live on `main` at `35c4724` (deploy run 50284673003, succeeded). The library ships with 204 published notes and 0 in review; the other 301 sources stay parked and show "Coming soon".
- The first deploy, run 50274847661 for `a4593d7`, failed: the note examples had been checked on Python 3.14, but CI ran 3.13. `deploy.yml` now uses 3.14. Keep `.venv-daily` and CI on the same Python version.
- The python-virtual-environments example now leaves out `lib64`, which only Linux venvs list. HP1 re-reviewed it.
- The tracked `docs/dual-format/qa/*-pdf.json` files have local QA reruns that are not committed. They are evidence files and were left as they were.
- To resume conversion of the parked sources, see section 14 of `docs/DUAL_FORMAT_SELECTIVE_EXECUTION_REPORT.md`; it needs the owner's go-ahead.

## Theory-notes round TN started, 2026-12-19 (owner: "Resume Theory Notes Conversion (127 Sources)")
- Brief: `docs/dual-format/THEORY_NOTES_ROUND.md`. The scope is the 127 pending theory notes: 65 SQL and 62 DE, in 10 batches. Daily lessons and SQL patterns stay parked.
- No screenshots. Visual QA is text-only, using `dualQaStaticTn.test.ts`, `dualQaPdfTn.test.ts` and the DOM-only `e2e/dual-qa-tn.spec.ts`; outputs go to `qa/tn/`.
- The first wave is TS1, TS2, TS3, TD2 and TD3. The other converters start as slots free up.

| Label | id | Batch | Started |
|---|---|---|---|
| TS1 | acf43627ba74ff998 | sql-note-01 | 2026-12-19 |
| TS2 | ab5e6cc9b3b132cb7 | sql-note-02 | 2026-12-19 |
| TS3 | a514ee872b7d4b497 | sql-note-03 | 2026-12-19 |
| TD2 | a511e143b94749954 | de-note-02 | 2026-12-19 |
| TD3 | abf65ac28f769f068 | de-note-03 | 2026-12-19 |
| TS4 | a9fa2d296715c5f03 | sql-note-04 | 2026-12-19 |
| HTD2 | aebcf23b9fc0a1754 | review de-note-02 | 2026-12-19 |
- 2026-12-19 ~14:00 IST: all 6 running agents (TS1–TS4, TD3, HTD2) stopped on the 5-hour usage limit. Their work was saved. All 6 were resumed at 14:53 after the reset.
| TS5 | a48ae3d366a0e1a65 | sql-note-05 | 2026-12-19 |
| TD4 | af3e53b49fce8c765 | de-note-04 | 2026-12-19 |
| TD5 | a94cf74402a002b4f | de-note-05 | 2026-12-19 |
| HX1 | afe1432b74476a3c3 | re-check of 4 de-note-02 fixes | 2026-12-19 |
| HTS2 | a16146b023afd841a | review sql-note-02 | 2026-12-19 |
| TD6 | a54c2ae795e0aec53 | de-note-06 | 2026-12-19 |
- de-note-02 is done: 9/9 published (5 by HTD2, 4 after the lead fixes and the HX1 re-check).
| HTS3 | a94031bd6bcbbe4b2 | review sql-note-03 | 2026-12-19 |
- Open item (from TS1 and TD3), lead decision: the pglite example runner (`src/test/exampleRunners.ts` `runSql`) shares one database across all notes. Temp tables and functions leak into later examples. Converters guard their own setups (`DROP … IF EXISTS`, `DISCARD TEMP`). The runner itself is unchanged: adding `DISCARD TEMP` there could change the outputs of the 204 published notes, so it needs a separate full-suite check before anyone changes it.
- HTS2 (sql-note-02): 12 published. recursive-cte has [major] changes requested, so it stays in review and is not published, per the owner's rule. The converter claimed Nancy (1) has reports_to NULL, but `public/data/northwind.sql:720` sets it to 2.
- Out-of-scope follow-up for the owner: `SOURCE_ISSUES.md:9` (guide:exists-vs-in) records the same wrong "Nancy NULL" claim. Published notes that may repeat it are guide/exists-vs-in and guide/self-join (both are guides, which round TN must not edit). They need a separate check.
- 2026-12-19 ~15:20 IST: the usage limit hit again, then the Claude session restarted. Old agent transcripts are gone, so the agents were restarted fresh under the same labels; they resume from the files on disk:

| Label | id | Work |
|---|---|---|
| TS4 | a6af5a4a1a9a51d94 | sql-note-04: all 13 files exist; end steps plus the Nancy fix |
| TS5 | a2a640dcac6b72552 | sql-note-05: 7 done, 6 left |
| TD4 | a863070df1aac9553 | de-note-04: 9 done, 5 left |
| TD5 | a57c0ad5d4b6820ab | de-note-05: 10 done, 4 left |
| TD6 | aef4cd364f5956367 | de-note-06: 1 done, 10 left |
| HTS3 | a57756b06ee95d032 | review sql-note-03 (fresh start) |
| HTD3 | a5a646c258deb0b4f | review de-note-03 (dbt-models has 2 px mobile overflow) |
| HTS1 | ae3109c4262c33e27 | review sql-note-01 | 2026-12-19 |
| HX2 | af364b412b42be0c1 | re-check of 8 fixed notes (2 de-note-03, 6 sql-note-03) | 2026-12-19 |
- HTD3 (de-note-03): 12 published, 2 minor, lead-fixed. The dbt-models 2 px overflow came from a long compare side title; it was moved to the code caption, and the mobile re-scan is clean.
- HTS3 (sql-note-03): 7 published, 6 minor, lead-fixed. TS4 (sql-note-04): done; Nancy facts corrected in self-join, right-join and in-not-in.
- TD5 (de-note-05): done, all 14 notes in review. The 10 notes resumed from the earlier session were kept unchanged and not re-read, so the reviewer must read them fully.
- HX2: all 8 fixes passed and are published. TD4 (de-note-04): done, 14 notes in review. Its gate with `-t "note:(etl|dbt)"` passed 274, so there is no clash in the shared database.
| HTS4 | ad55b44868a05de99 | review sql-note-04 | 2026-12-19 |
- 2026-12-19: the owner said "once done deploy these". This authorises the release once round TN finishes: commit the published theory notes, push main (deploy.yml runs), verify live. Unpublished notes stay "Coming soon".
- TS5 (sql-note-05) and TD6 (de-note-06): done. All 10 converters are finished.
| HX3 | af947561f6acb60af | re-check of 4 sql-note-01 fixes | 2026-12-19 |
- HTS1 (sql-note-01): 9 published, 4 minor, lead-fixed (gate 100, static/PDF 10, tsc ok).
- 2026-12-19 evening (after limit reset): HX3 passed the 4 sql-note-01 fixes (13/13). HTS4 (sql-note-04): 9 published, 4 minor lead-fixed (left-join, right-join, except, self-join diagram), HX4 passed them (13/13). Fix re-scan sql-note-04-fix clean, 0 PNG.
| HTS5 | a0d1fd972f7258ecc | review sql-note-05 | 2026-12-19 |
| HTD4 | a8817eb32db3ae27d | review de-note-04 | 2026-12-19 |
| HTD5 | ac2bd4e5f71f3bb55 | review de-note-05 | 2026-12-19 |
| HTD6 | a7430b9eaaab371c6 | review de-note-06 | 2026-12-19 |
| HX4 | a945ecbb3e40ab486 | re-check of 4 sql-note-04 fixes | 2026-12-19 |
- HTD5 (de-note-05): 11 published, 3 minor lead-fixed (spark-caching, spark-driver-executors, spark-performance); fix scan clean; HX5 re-checking.
- HTD6 (de-note-06): 7 published, 4 minor lead-fixed (dimension-tables, slowly-changing-dimensions, star-schema, snowflake-schema walkthrough lines); fix scan queued.
- HTD4 (de-note-04): 11 published, 3 minor lead-fixed with leadfix3.py (quoted keys): etl-full-load, etl-idempotency, spark-architecture; fix scan queued. Source issues to add to SOURCE_ISSUES.md: etl-full-load.md:92, etl-idempotency.md:84, spark-architecture.md:25.
| HX5 | a62d52ccad6c10199 | re-check of 3 de-note-05 fixes | 2026-12-19 |
- 2026-12-19 end of round TN: 126/127 published (SQL 64/65, DE 62/62); recursive-cte stays review [major]. 33 minor fixes re-checked by HX1-HX8. Full gate run; TN QA tests now skip without TN_IDS. Committing and deploying per owner "once done deploy these".
- 2026-12-19 release: 9dc1a63 pushed to main, deploy run 50513622818 succeeded, live check passed (126 notes live; recursive-cte Coming soon).

## Round PR: SQL Patterns (22) + recursive-cte rework (2026-12-19)
Owner brief "Priority Execution: SQL Patterns + Outstanding Note Rework". Brief: docs/dual-format/PATTERNS_ROUND.md. No commit/push/deploy authorized. Daily Lessons stay parked.
| Agent | Id | Scope | Started |
|---|---|---|---|
| TP2 | aa9e7bcdfef871419 | convert sql-lesson-pattern-02 (10) | 2026-12-19 |
| TP3 | aba4609ff5b712188 | convert sql-lesson-pattern-03 (12) | 2026-12-19 |
| TR1 | a0bc2dc9ca001dbd0 | rework note:recursive-cte | 2026-12-19 |
Resume: if an agent is lost, spawn a fresh one with the same label; files on disk are the state (handwritten/pattern/*.ts, recursive-cte.ts review notes).
- TR1 done: recursive-cte reworked (HTS2 items 1-7 + extra walkthrough fix "1 and 3 to 9"); gate 20, static/PDF 4, tsc ok; DOM scan recursive-cte-rework clean, 0 PNG.
| HRC | a9ba07d901927fd4f | full review of reworked recursive-cte | 2026-12-19 |
- 2026-12-20 09:45: 5-hour limit (reset 2am) had stopped TP2 (anti-join done), TP3 (missing-records done) and HRC (checks verified, no verdict yet). All three resumed via SendMessage.
- HRC passed recursive-cte (content + visual), status published. Rework workstream done.
- TP2 done: 10 patterns in review (gate 156, static 11, tsc ok). DOM scan sql-lesson-pattern-02 clean, 0 PNG.
| HTP2 | a0643a91e93859265 | review sql-lesson-pattern-02 | 2026-12-20 |
- TP3 done: 12 patterns in review (gate 160, static 13, tsc ok). DOM scan sql-lesson-pattern-03 clean, 0 PNG.
| HTP3 | a3406b43d3efe337b | review sql-lesson-pattern-03 | 2026-12-20 |
- HTP2 (pattern-02): 6 published, 4 minor (6 defects) lead-fixed: anti-join, customers-without-orders, hierarchical-queries, latest-record-per-group; fix scan clean. New source issue: customers-without-orders Performance claim (add to SOURCE_ISSUES at end).
| HX9 | a65465887aa3f82a0 | re-check of 4 pattern-02 fixes | 2026-12-20 |
- HX9 passed the 4 pattern-02 fixes: pattern-02 10/10 published. Nit kept (customers-without-orders perf item opens with the printed claim, then corrects it).
- HTP3 (pattern-03): 10 published, 2 minor lead-fixed (self-referencing caption, year-over-year-growth table rows+caption); fix scan clean. New source issue: unmatched-records right side.
| HX10 | ad7341e6a935ba12b | re-check of 2 pattern-03 fixes | 2026-12-20 |
- 2026-12-20 round PR done: 22/22 patterns + recursive-cte published locally (353/505 library). Full gate run; dualSwitcher fixture fallback fixed (day:d034). Reports updated. Not committed (owner approval needed).
- 2026-12-20: owner said "deploy it once done" for round PR: commit, push main, deploy, verify live.
- 2026-12-20 release: 2e18c19 pushed to main, deploy run 50585614349 succeeded, live check passed (22 patterns + recursive-cte live; /daily/day/34 Coming soon).
