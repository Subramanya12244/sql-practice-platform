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

## Round DL: Daily Lessons (2026-12-23)
Owner: "continue to handwritten conversion" (the 152 pending days). Brief: docs/dual-format/DAILY_ROUND.md. No commit/push/deploy authorized; no screenshots.
- Wave 1 launched 2026-12-23: TC05 a38efb1eda6b64f60 (daily-common-05), TC06 a5b96f868e9a202a0 (daily-common-06), TA04 ab67c77aa8a8d6735 (daily-analyst-04), TA05 ac258314d72c01c3c (daily-analyst-05), TE04 a032ccb56d45a88ee (daily-engineer-04). Resume a stopped agent with SendMessage to its id.
- Wave 2 launched 2026-12-23 (owner: "you can use more agents too"): TC07 a315ed87ea08d41a2, TC08 a37366acbe966611a, TC09 a5b5f02a041573037, TC10 a97029371697bb2ca, TC11 ae101d122a8fb5f44, TA06 a447cae1aaf0f4f3b, TA07 a10423354747d1241, TA08 a6c583612904b6c99, TA09 a0edce930290aaf33, TE05 a25c48c36f76ad6f0, TE06 a06d414fc874e49f6, TE07 ad8d4cdd484ce4349, TE08 adac74791f1bada2b, TE09 a6a4fad71e1b9da33. All 19 converters running; reviewers not started.
- Separate, uncommitted: note scroll-stutter fix (SheetToc.tsx + HandwrittenSheet/ConceptNoteView), not approved for deploy.
- 2026-12-23 ~17:30 IST: all 19 converters stopped at the 5-hour limit (reset 17:50). Files at stop: 96/152 (TA04 6, TA05 6, TA06 4, TA07 5, TA08 5, TA09 4, TC05 6, TC06 5, TC07 4, TC08 3, TC09 5, TC10 6, TC11 7, TE04 6, TE05 4, TE06 4, TE07 5, TE08 6, TE09 4).
- 2026-12-23 18:10 IST: owner: "continue with the only 8 agents" = at most 8 agents running at once. Resumed TC11, TA04, TA05, TC05, TC10, TE04, TE08, TC06. Waiting (resume via SendMessage as slots free): TA07, TA08, TC09, TE07, TA06, TA09, TC07, TE05, TE06, TE09, TC08. Reviewers count toward the 8.
- 2026-12-23: TE08 done (8/8 review, gates green). HTE08 reviewer acfe2a35041cafc65 started; DOM scan for daily-engineer-08 running. tsc errors from other batches in progress: d069/d070 (`highlight` on TableBlock), e123/e124 (`shape: "doc"`); converters must fix before they report.
- 2026-12-23: TC11 done (8/8 review, gates green; 4 source issues in TC11_CONVERTER.md). HTC11 reviewer a423f9c66ca3be419 started. DOM scan daily-common-11 queued after daily-engineer-08 scan. Running (8): TA04 TA05 TC05 TC10 TE04 TC06 HTE08 HTC11.
- 2026-12-23: TC05, TC10, TC06 done (8/8 each, gates green). Reviewers started: HTC05 a0e9e7c7534eb3e0d, HTC10 a2fc1841d7739bf7c. TC09 resumed (told to fix d069/d070 tsc errors). Queue: reviewer HTC06 next; converters TA07, TA08, TE07, TA06, TA09, TC07, TE05, TE06, TE09, TC08. DOM scans queued: daily-common-11, -05, -10, -06 (after daily-engineer-08).
- 2026-12-23: TA05 done (8/8; 2 DAX source issues a130/a131 need owner/QA confirmation, Power BI not runnable). HTC06 ae2a6252ed2409029 started. Queue: reviewer HTA05 next; then converters.
- 2026-12-23: TA04 done (8/8; a122 Example 5 content error flagged + corrected example). HTA05 aa73aa6c3104c19c6 started. Running (8): TE04 TC09 HTE08 HTC11 HTC05 HTC10 HTC06 HTA05. Queue: HTA04, then converters TA07 TA08 TE07 TA06 TA09 TC07 TE05 TE06 TE09 TC08.
- 2026-12-23: TE04 done (8/8, tsc exit 0; fixed e123/e124 shape doc->note). TA07 resumed. Running (8): TC09 TA07 HTE08 HTC11 HTC05 HTC10 HTC06 HTA05. Queue: reviewers HTA04, HTE04; converters TA08 TE07 TA06 TA09 TC07 TE05 TE06 TE09 TC08.
- 2026-12-23: reviews in: HTE08 (5 pub, 3 minor: e154 e155 e156), HTC06 (5 pub, 3 minor: d044 d045 d047), HTC05 (5 pub, 3 minor: d036 d037 d039). Lead fixes applied to all 9 (backups scratchpad/lead/bak). Re-check agent HX* needed for the 9. HTA04 a69f113e84a9f8f98, HTE04 a10d97caf7dba84d7 started; TA08 resumed. Combined DOM scan (7 batches) running.
- New source issues for SOURCE_ISSUES "## Round DL": e154 umask arithmetic, e155 Compose port '80', d036 ROUND(real) message, d037 HAVING alias message, a122 Ex5 revenue/units, a130 ALL(Sales), a131 PREVIOUSMONTH, plus converter lists in qa/dl/*_CONVERTER.md.
- 2026-12-23: HTA05 done (5 pub, 3 minor: a128 a129 a131; both DAX corrections a130/a131 confirmed right vs SQLBI/Microsoft Learn, not run). Lead-fixed a128 a129 a131. TE07 resumed. Lead-fixed awaiting HX re-check (12): e154 e155 e156 d044 d045 d047 d036 d037 d039 a128 a129 a131.
- 2026-12-23: HTC11 done (5 pub; minor d084 overflow [DOM probe: S2 compare side title span right=397 at 390], d090 tone, a170 RANK/min). HTC10 done (7 pub; minor d080 header). Lead-fixed d084 d090 a170 d080 (leadfix4.py for pretty-printed review blocks). TC09 done (tsc 0). TA06 resumed, HTC09 a4d26f378db5bbc1e started. Running: TA08 TE07 TA06 HX1 HTA04 HTE04 HTA07 HTC09. Waiting converters: TA09 TC07 TE05 TE06 TE09 TC08.
- 2026-12-23 ~19:00: DOM scans clean (bad 0, 390+1280, light+dark) for daily-common-05/-06/-10/-11, daily-analyst-04/-05, daily-engineer-08; only d084 overflow (now fixed). The 10 days HTC05/HTC06 and 5 HTA05 published before their scan are confirmed clean. engineer-04 scan finishing. Next: HX2 re-check for d084 d090 a170 d080 + DOM re-scan dl-fix (d084 etc.).
- 2026-12-23: HTA04 done (7 pub; a125 minor lead-fixed). HTA07 done (6 pub; a148 a150 minor lead-fixed). TA08 done. TC07 TA09 resumed; HTA08 a8957fc85476c27a0 started. engineer-04 scan clean. Running: TE07 TA06 TC07 TA09 HX1 HTE04 HTC09 HTA08. Waiting converters: TE05 TE06 TE09 TC08. Fixed awaiting HX2: d084 d090 a170 d080 a125 a148 a150 (scan dl-fix-2 next).
- 2026-12-23: HTE04 done (6 pub; e124 e125 minor lead-fixed, dl-fix-3). TE05 resumed. Waiting converters: TE06 TE09 TC08.
- 2026-12-23: TA06, TE07 done (8/8 each). TE06, TE09 resumed. Running: TC07 TA09 TE05 TE06 TE09 HX1 HTC09 HTA08. Queue: reviewers HTA06 HTE07; converter TC08.
- 2026-12-23: HX1 done: 12 lead-fixed days published (dl-fix-1 visual JSON was missing for it: d044 d047 a129 rest on static/PDF). HTA06 launched (acbcf0756f8a5bf35). Running 8: TC07 TA09 TE05 TE06 TE09 HTC09 HTA08 HTA06. Queue: HTE07, HX2 (after scan b2dal2gvl), TC08.
- 2026-12-23: HTC09 done: 6 pub; d071 (1 minor), d072 (2 minor) lead-fixed (dl-fix-3 now e124 e125 d071 d072). HTE07 launched (a99302392501c9e68). Running 8: TC07 TA09 TE05 TE06 TE09 HTA08 HTA06 HTE07. Queue: HX2 (after scan), TC08.
- 2026-12-23: HTA06 done: 5 pub; a136 (2), a141 (2), a143 (1) minor lead-fixed. dl-fix-3 = e124 e125 d071 d072 a136 a141 a143. TC08 resumed. Running 8: TC07 TA09 TE05 TE06 TE09 TC08 HTA08 HTE07. Queue: HX2 (dl-fix-2 + dl-fix-3, after scan).
- 2026-12-23: HTA08 done: 4 pub; a152 a154 a158 a160 (1 minor each) lead-fixed as dl-fix-4. Scan b2dal2gvl still on dl-fix-1.
- 2026-12-24 08:50: all opus agents hit 5h limit ~22:00 (reset 23:20); resumed 08:45. Scans clean (bad 0): daily-analyst-07/-08, daily-common-09, dl-fix-1, dl-fix-2. HTA08 fixes gated (dl-fix-4: 32+10 passed, tsc 0); HTA06 fixes gated (dl-fix-3: 24+16). HX2 (a41ad48060c8b86b3, sonnet) re-checks 18: dl-fix-2/3/4. Scan buwxrwrtw: daily-analyst-06, daily-engineer-07, dl-fix-3, dl-fix-4. Running 8: TC07 TA09 TE05 TE06 TE09 TC08 HTE07 HX2. Queue after converters: HTC07 HTA09 HTE05 HTE06 HTE09 HTC08.
- 2026-12-24: TC07 done (d050-d057, 8/8). HTC07 launched (a60c009cbde316d40). Running 8: TA09 TE05 TE06 TE09 TC08 HTE07 HX2 HTC07. Next DOM scan must include daily-common-07.
- 2026-12-24: TA09 done (a161-a169, 8/8). HTA09 launching.
- 2026-12-24: HTA09 launched (a73c4707d4329706c). Running 8: TE05 TE06 TE09 TC08 HTE07 HX2 HTC07 HTA09. Next scan: daily-common-07, daily-analyst-09 (+ later batches).
- 2026-12-24: TE06 done (e136-e144, 8/8; e137 80 not 100, e140 git log order, e143 2NF/3NF). HTE06 launched (aa599772af0eb1bdd). Running 8: TE05 TE09 TC08 HTE07 HX2 HTC07 HTA09 HTE06.
- 2026-12-24: TE09 done (e163-e171, 8/8; Spark not run). HTE09 launched (a4b2deac2f1d2b5fd). Running 8: TE05 TC08 HTE07 HX2 HTC07 HTA09 HTE06 HTE09. Queue: HTE05, HTC08.
- 2026-12-24: TE05 done (e127-e135, 8/8). HTE05 launched (aa2e6856e465b6410). Running 8: TC08 HTE07 HX2 HTC07 HTA09 HTE06 HTE09 HTE05. Queue: HTC08. Next scan after buwxrwrtw: daily-common-07, daily-analyst-09, daily-engineer-05/-06/-09.
- 2026-12-24: HX2 done: 18 lead-fixed days published (dl-fix-2 DOM clean incl d084; dl-fix-3/4 DOM pending at HX2 end). Running 7: TC08 HTE07 HTC07 HTA09 HTE06 HTE09 HTE05. Queue: HTC08.
- 2026-12-24: scan buwxrwrtw clean (bad 0): daily-analyst-06, daily-engineer-07, dl-fix-3, dl-fix-4. HTE07 done: 4 pub; e145(2) e146(1) e151(2) e153(2) minor lead-fixed. HTC07 done: 7 pub; d053 (33.2 -> 33.25) lead-fixed. dl-fix-5 = e145 e146 e151 e153 d053. leadfix2.py/leadfix.py(307459877796) gone from tmp; new general scratchpad/lead/leadfix.py (review block to "
  sections:"). Source issue: TE07 e153 bash 127 claim is WRONG (bash 3.2 script prints 1; 127 only under bash -c). Running 5: TC08 HTA09 HTE06 HTE09 HTE05.
- 2026-12-24: dl-fix-5 gated (51+12 passed, tsc 0). HX3 launched (a354ff7620ac7971b, sonnet). Scan b1151jeay running (common-07, analyst-09, engineer-05/-06/-09, dl-fix-5). Running 6: TC08 HTA09 HTE06 HTE09 HTE05 HX3. Queue: HTC08.
- 2026-12-24: TC08 done (d058-d065). ALL 19 converters done. HTC08 launched (a290798fd59de61ad). Running 6: HTA09 HTE06 HTE09 HTE05 HX3 HTC08. daily-common-08 needs a DOM scan.
- 2026-12-24: HTA09 done: 5 pub; a161(1) a163(2) a169(1) minor lead-fixed = dl-fix-6. Running 5: HTE06 HTE09 HTE05 HX3 HTC08.
- 2026-12-24: HTE05 done: 3 pub; e127(2) e128(1) e129(1) e132(2) e133(1) lead-fixed. HTE06 done: 6 pub; e137(2) e140(2) lead-fixed. dl-fix-7 = e127 e128 e129 e132 e133 e137 e140 (gate bfoo0kcf5). Pending HX4: dl-fix-6 + dl-fix-7 (+ HTE09/HTC08 fixes). Running 3: HTE09 HX3 HTC08. Scan b1151jeay still running.
- 2026-12-24: scan b1151jeay: d052 desktop 99px overflow (comparison with long code row labels; HTC07 had published it without DOM) -> lead fix: code block + annotations, visual reset; e165 mobile 5px (HTE09 caught). HTC08 done: 7 pub; d059 (1) fixed. HTE09 done: 5 pub; e165 (4), e167 (1), e170 (1) fixed. dl-fix-8 = d052 d059 e165 e167 e170. ALL first reviews done. Running: HX3. Next: HX4 for dl-fix-6/7/8 after gate+scan (bsf...). Engine note from HTE09: backticks in callout titles render literally (23 notes) - same class as PARKED item 10.
- 2026-12-24: HX3 done: e145 e146 e151 e153 d053 published (DOM dl-fix-5 clean). Gate+scan bg: dl-fix-8 + scan daily-common-08, dl-fix-6/7/8. Then HX4 (dl-fix-6/7/8 = 15 days).
- 2026-12-24: SOURCE_ISSUES.md "## Round DL" added (94 rows: d 24, a 41, e 29; non-errors labelled; DAX/PySpark/browser claims marked documentation-only).
- 2026-12-24: d052 first fix (code block) failed gate rule "code block not from the source must be an example block"; restored from bak, re-fixed by splitting long code labels into short spans (gate 11 passed). d052 needs a re-scan after scan bd42dhoc7 (that build had the code-block version).
- 2026-12-24: HX4 launched (aea5635ee745df1c7): 15 days dl-fix-6/7/8 + d052 (dl-fix-9, needs re-scan after bd42dhoc7).
- 2026-12-24: OWNER: "once done deploy it to production" -> round DL release approved (commit, push, merge, deploy, live check). Scroll fix (SheetToc.tsx, HandwrittenSheet.tsx, ConceptNoteView.tsx) NOT approved: keep out of the release commit.
- 2026-12-24: tsc 0. Scans: daily-common-08 clean, dl-fix-6 clean, dl-fix-7 clean, dl-fix-8 clean except d052 desktop 121px (that build had the superseded code-block version). e165 mobile now clean. Re-scan current d052 as dl-fix-9 (bzmhxuc56).
- 2026-12-24: OWNER new brief "Renderer hardening" (docs/dual-format/RENDERER_BRIEF.md). It forbids commit/push/merge/deploy and treats the handwritten release separately -> round DL deploy ON HOLD until owner re-approves. HX4 continues untouched. 8-agent cap still applies.
- 2026-12-24: HX4 done: 14 published (a161 a163 a169 e127 e128 e129 e132 e133 e137 e140 e165 e167 e170 d059). d052 waits on dl-fix-9 DOM (bzmhxuc56). Renderer phase started: lib/vnotes/inline.ts (shared tokenizer) + Md.tsx refactor.
- 2026-12-24: renderer baseline: 9 renderer test files 102/109 under load (7 timeouts in vnotesPdf/vnotesPages; re-run alone 32/32). Agents launched: R1 a19d74dd7095aa574 (markdown/callout, owns inline.ts), R2 ad1a47484021633ec (SVG/diagrams), R3 ade0efd475ec3a5fd (code fidelity/CSS/clipboard), R4 a1d5aae4db467b981 (PDF fonts), R5 a37d803fe533ce89f (sonnet: correction plan + claim register). Lead: scroll fix inspection, cross-browser, Supabase, RENDERER_HARDENING.md.
- 2026-12-24: Phase F Supabase: dual pages do not sync to Supabase (only localStorage sheet choice). Mocked sync suites: 15 files, 202 passed, 6 skipped (live file skipped: SUPABASE_STAGING_URL/ANON_KEY not set). Real sync UNVERIFIED (no staging env).
- 2026-12-24: agents R1-R5 died on API ENOTFOUND; resumed. d052 dl-fix-9 scan: still 121px desktop; root cause = sheet.css:193 `.kl-cmp tbody th { white-space: nowrap }` + ComparisonGrid (klib/sheet/parts.tsx) renders labels raw (literal backticks in DOM). Sent to R1 (parts.tsx) and R3 (sheet.css). d052 stays review until renderer fix verified by DOM scan.
- 2026-12-24 13:50: R1-R5 hit 5h usage limit (reset 13:40), resumed. Cross-browser baseline xb-base (a095,d084,e151,a103,recursive-cte,anti-join; firefox-desktop/mobile, webkit-desktop/mobile, Playwright engines, NOT real Safari): 4 passed, bad 0 each. New PNGs since brief = dist-site-tn build assets only (og/brand); no screenshots.
- 2026-12-24: R5 done. PRINTED_SOURCE_CORRECTION_PLAN.md (197 rows; P1 14/P2 77/P3 94/P4 12; 18 dup groups, 10 conflicts) + TECHNICAL_CLAIM_VERIFICATION.md (19 claims: 8 need source correction, 6 doc-only, 4 version-dependent, 1 external runtime d063; none executed in DAX/Spark). No content edits.
- 2026-12-24: R3 done (R3_REPORT.md). Ligatures off in code (index.css:91-110 + scoped); sheet.css:199 .kl-cmp th wraps (d052 not yet browser-verified); lang labels user-select none; contrast item 1 fixed (a4593d7) + test; rendererCodeFidelity 26 pass; 150 pass in 8 files; tsc/eslint 0. Open: U+200B in empty code lines (NoteBlockView:173, parts.tsx:20) -> R1; NBSP in SVG mono (core.ts:163) -> R2; both it.fails guards.
- 2026-12-24: R1 done (R1_REPORT.md): parts.tsx comparison title/rowHeader/cols/labels via Md; callout/step/glossary/compare titles, section headings via Md; inline.ts flanking rules (73 diffs of 280,927 strings, all fixes); normalizeComparison for klib sql-logical-order 4 cols/3 cells; rendererInline 40/40. Asks for scroll-fix files (HandwrittenSheet:45,70,114; ConceptNoteView:147,166), VisualNotesPages:513, KnowledgeLibraryPages:459, R4 comparison PDF table. R1 resumed for U+200B item.
- 2026-12-24 14:20: R1 done incl. U+200B removal (86/86 + 34/34). Lead applied R1 title proposals: HandwrittenSheet (heading, example title via Md; TOC inlinePlain), ConceptNoteView (howItWorks heading, example title), VisualNotesPages TOC inlinePlain, KnowledgeLibraryPages heading (InlineMd alias; local Md is block markdown). eslint 0; klibEarlyTyping/klibSheet/vnotesPages 31/31. Separability: qa/renderer/patches/scroll-fix-tracked.patch (scroll-only diff saved before edits) + SheetToc.tsx.scroll-fix; renderer-titles-on-HEAD.patch (renderer-only hunks, applies to HEAD). Open: sql-logical-order content (plan only), PDF comparison table (R4). tsc currently red only in R2 (specLayouts.ts:214) and R4 (rendererPdfFonts.test.ts:362) WIP.
- 2026-12-24: R4 done (R4_REPORT.md). Fixed: a103 ≪ box (per-family tier via lib/notes/fonts/family-ranges.json, Sans fallback per glyph), − √ (a103 p4), � (python-file-handling p5), ⋈ ★ ✓ ✗ in code; blank page python-file-handling (10->9 pages); d021 blank cannot reproduce; printed-link title in app paths; PDF inline marks via inlineTokens (1,614 -> 21 raw strings); normalizeComparison copied at doc.ts:343 (keep in step with parts.tsx:185). Blocked: ⟗ (a162) needs STIX Two Math/Noto Sans Math (OFL), not downloaded. Owner decision: add ≪ ≫ ⋈ Greek to core subsets (changes *.core.ttf + subset script) to avoid 3.67 MB full-font download. Open: dualQaPdf* tests pass handwritten title; registry.ts:130 fallback. New overlap a103 p8 ("ttest_ind" x "An") -> R2. rendererPdfFonts 22 pass; 9 files 111 pass.
- 2026-12-24 ~14:40: OWNER: "dploy once done both the code editor as well as this" = release approval for round DL + renderer hardening (+ scroll fix, read as part of "this"). Editor work (feature/editor-integrate 8bf2da6 WIP, other session) stays with the Code editor session; coordinated: dual-format pushes main first, editor rebases after. No file overlap.
- 2026-12-24 16:10: integrated preview scan int-chrome/int-xb (13 pages x light/dark): 0 problems in chrome/firefox/webkit desktop+mobile; 0 PNG. d052 published (visual passed) -> 505/505. Scroll (4x throttle) live 134-251 ms vs local 29-50 ms. Commit script scratchpad/commit-dl.sh (3 commits: content, renderer, scroll).
