# DataForge Phase 5 (Learning Intelligence): implementation report

Branch `phase5/learning-intelligence`, worktree `sql-practice-platform-phase5`, base `main` at `7985e75` (live). Date 2026-12-05. Written for the owner's deploy decision. Paths in `frontend/src/site/` unless stated; notes files are in `docs/roadmap/`.

## 1. Summary

- Phase 5 adds deterministic learning intelligence. It has no paid AI and no new dependencies. It adds a topic taxonomy (27 topics), evidence-based mastery with six states, explainable recommendations with rule ids, a four-stage hint ladder, revision sessions on `/review`, a reworked mistake notebook, an adaptive assessment at `/assessment/practice`, a dashboard built around three questions, and a synced per-learner event log (`Progress.events`).
- Size: 2 commits (`d9a9444` pre-QA snapshot, `3742854` QA), `295 files changed, 18000 insertions(+), 1380 deletions(-)` against `7985e75`.
- Verification (`PHASE5_QA_NOTES.md`, authoritative): `tsc` exit 0; `eslint src` exit 0; Vitest 272 files, 10,150 passed, 10 skipped, 0 failed; build and prerender exit 0, 1,162 pages (baseline 1,161; the extra page is `/assessment/practice`).
- E2E, Chromium desktop 1440 and mobile 390: 770 tests, 707 passed, 23 failed, 5 flaky, 35 skipped. Every failure is classified in section 5. None is an unexplained Phase 5 regression.
- Entry chunk (gzip -6, `site-*.js` + `site-*.css`): **+11,619 B** (JS +11,392, CSS +227). The budget is 15 KB.
- An independent review (`PHASE5_H_REVIEW.md`) found 0 blockers, 10 important and 16 minor findings. Nine important findings are fixed. H-09 (hint leaks) is accepted debt. H-07 is fixed in the DOM, but the solution is still in the page's hydration JSON. Section 4 shows how each minor finding was handled.
- **Not deployed.** The branch has two local commits and is not pushed (`git status`: ahead of `origin/main` by 2).

## 2. What learners get

| Surface | What changes | Rules documented in |
| --- | --- | --- |
| Dashboard `/dashboard` | Three ruled sheets: "What you have learned" (mastery by domain for SQL, Python, Pandas and NumPy, plus improvement, projects and assessments), "What you are struggling with" (weak topics, revision due, repeated mistakes) and "What to do next" (recommendations with their reasons). New learners see honest empty states and no zero charts. The sheets render after mount, behind a fixed-height placeholder. | `PHASE5_E_NOTES.md`; `lib/learnerView.ts`; constants in `lib/dashboardModel.ts` |
| Mastery states | Six states: Not started, Learning, Practising, Improving, Proficient and Mastered. There are 20 criterion ids (`m.<state>.<rule>`) and no 0 to 100 score. Viewing a lesson never counts. A solve with a stage 2+ hint or a revealed solution counts as assisted. Thin evidence shows as "Not enough evidence". Proficient and Mastered step down after 60 days without activity. | `docs/DATAFORGE_MASTERY_MODEL.md`; `lib/learning/masteryModel.ts` (`MASTERY_RULES`) |
| One "weak" definition | The old Strong/Developing/Needs practice scorer is removed. The planner, `/analytics` insights, `/progress` and `/review` "Practice next", the weakest-topic line and the dashboard's struggling list all use `isWeak`: at least 5 graded attempts, recent success 40% or lower, and a trend that is not 20 points better. | `lib/learning/weak.ts`; `PHASE5_FA_NOTES.md` (H-03) |
| Recommendations | There are 12 rule ids, for example `weak.recent-failure`, `revise.due`, `foundation.prerequisite-weak`, `retry.unresolved`, `advance.harder` and `assess.enough-evidence`. Each has its priority, minimum evidence and a generated "why" sentence that uses real numbers. With no or thin evidence the list is empty, and no recommendation is guessed. `/analytics` lost the old project and mock-interview suggestions. | `PHASE5_A_NOTES.md` (rule table); `lib/learning/recommend.ts` (`RULES`, `REC`) |
| Hint ladder | Levels 1 to 5 map to stages 1, 2, 3, 3 and 4. Stage 4 is the reference solution plus "Why it works". Stages open one at a time and only on request. The solution asks for confirmation while the item is unsolved. Help opened after a clean solve changes nothing the learner earned. Screen readers get a live region. Content: 107 SQL questions now have authored level 1 and level 3 hints, and 17 level 4 hints that copied the solution were rewritten. 124 Python exercises gained a stage 3 hint, and 23 hints that quoted the solution were rewritten. | `PHASE5_B_NOTES.md`, `PHASE5_FB_NOTES.md`, `PHASE5_G1_NOTES.md`, `PHASE5_G2_NOTES.md`; `lib/learning/hintStages.ts` (`HINT_RULES`) |
| Revision sessions `/review` | Sessions start from the due queue, one topic or one item (`?item=<ref>`), 10 items each. SQL and Python items are re-solved inline. Daily items are self-reported, and those reports do not count as mastery evidence. The page offers retry in the session, "mark understood", a summary, a revision streak and an 8-week improvement trend. The schedule uses rules R1 to R12 on a 1/3/7/14/30-day ladder. `dueItems` is the one due selector. | `PHASE5_C_NOTES.md` (rule table); `lib/revision.ts` (`SCHEDULE_RULES`, `RULES`) |
| Mistake notebook `/mistakes` | "Retry" opens a revision session. The notebook names repeated mistakes and shows the next review. "I understand this now" (R11) lengthens the next gap but never past 14 days from today, and un-marking restores the exact previous schedule. | `PHASE5_C_NOTES.md`, `PHASE5_FC_NOTES.md` (H-05) |
| Assessment `/assessment/practice` | New route; `/mock-interview`, `/practice/python/assessment` and `/assessments` are unchanged. Setup: SQL, Python, Pandas and NumPy, 5/8/10/15 items, an optional 15/30/45/60-minute timer, and adaptive or fixed (40/40/20) progression. Grading uses the real runners (PGlite and Pyodide). There are no hints. "Correct" means a first-try pass, and a later pass is shown as "passed eventually". Items not reached are excluded from the score. For incorrect items the explanation is the item's own text. | `docs/DATAFORGE_MASTERY_MODEL.md` section 5; `lib/learning/assess.ts` (`ASSESS_RULES`); `PHASE5_D_NOTES.md`, `PHASE5_FC_NOTES.md` (H-06) |
| Event log and sync | Attempts, hints, reveals, Python and Daily checks, graded reviews and assessment items are logged once each, with dedupe. The log syncs through `profiles.state.events`. Python practice attempts now reach the account as events; `sqlp.py.stats` stays device-local. | `PHASE5_F_NOTES.md`; `lib/learning/events.ts` |

## 3. Data model and compatibility

- The change is additive. `Progress.version` stays 1. New optional fields: `Progress.events`; revision `stage`, `helps`, `understoodAt` and `understoodFrom`; `RemoteState.events` and `RemoteState.mockTopics`. Old records load through `{...EMPTY, ...p}`. Sources: `PHASE5_F_NOTES.md`, `PHASE5_FC_NOTES.md`, and the H review's "Checked and found sound".
- The assessment adds no `Progress` field. The past-run list is derived from `assess` events. Two local keys exist only while a run is in progress: `sqlp.assess.practice.active` and `sqlp.assess.practice.code.<slug>` (`PHASE5_D_NOTES.md` decision 6).
- Event rules (`PHASE5_F_NOTES.md`):
  - The log keeps the 1,000 newest events within 120 days and is pruned on every append and every merge.
  - Dedupe window: `DEDUPE_WINDOW_MS = 2000`. Ids are deterministic.
  - Merge is a union by id, and remote events are sanitised one by one.
  - Export and import include events.
- Fixes to event integrity (`PHASE5_FC_NOTES.md`, H-08):
  - `nextEvents` stores only valid events.
  - `read()` drops malformed events one by one, after backing up the raw text, instead of rejecting the whole record.
  - An imported file with damaged events is still rejected whole.
- Back-compat tests: `siteProgressCompat.test.ts`, `siteLearningEvents.test.ts`, `siteLearningEventsSync.test.ts` and `siteLearningEventsFC.test.ts`. The dashboard tests run with and without `events` (`PHASE5_E_NOTES.md`).
- Integrity fixes from F:
  - A double-submitted SQL answer counts once.
  - A Python pass is no longer counted twice in `sqlp.py.stats`.
  - `markRevealed` now pushes state to the account.
  - `mocks[].topics` survives sync through `mockTopics`.
- Performance (`PHASE5_F_NOTES.md`, Node, medians of 30):

| Measure | Worst case | Heavy learner |
| --- | --- | --- |
| Record size | 4,893 KB (96% of the 5 MB quota) | 1,044 KB (20%) |
| Events share | 144 KB (3%) | 144 KB (14%) |
| `JSON.stringify` per write | 20 ms | 4 ms |
| `mergeProgress` | 43 ms | 19 ms (14 ms without events) |
| State upload | 4,869 KB | 1,020 KB |
| 50,000 events pruned to the cap | 70 ms | |

  The worst-case size comes from `revision`, `daily` and `mistakes`, which have no cap, not from events. The model compute (mastery + due + recommend) on a cap-sized history took 7.6 ms (`PHASE5_E_NOTES.md`). All timings were measured on a desktop.

- Stale-bundle risk (F): a tab loaded before the deploy runs the old code, and its push drops `events` from the account copy. The next push from a current device re-uploads its local events. Events stored only on the account can be lost in between. `profiles.state` has no compare-and-swap. F's proposed real fix is a server table `attempt_events`, which needs a migration and was not done.

## 4. Review findings and their resolution

Important findings (`PHASE5_H_REVIEW.md`):

| Id | Finding | Resolution | Where |
| --- | --- | --- | --- |
| H-01 | Hint or solution opened after a clean solve made it "assisted" | Signals use `q.assisted`, which is fixed at the first solve. `recordHint`/`markRevealed` do nothing once the item is solved. The confirm text is aligned. | FA (signals), FB (recording, UI) |
| H-02 | Self-reported Daily reviews counted as mastery evidence | S9 skips `self` entries. `revisionStats` counts graded reviews only and reports self reviews separately. | FA, FC |
| H-03 | Old scorers still showed different verdicts | Old scorer, `legacyLevelOf` and the hardcoded weakness formula are deleted. `weak.ts`/`isWeak` is used on every surface. The dashboard struggling list uses `isWeak`. | FA; E ("After the fix round") |
| H-04 | Python "needed help" differed between the schedule and mastery | One threshold, `HELPED_MIN_LEVEL` (level 2). `helpHintLevelPython` is deleted. | FC (revision), FA (signals) |
| H-05 | "Mark understood" could un-master an item and push it past 14 days | Due date capped at 14 days. Un-marking restores exactly the previous schedule (`understoodFrom`). The R11 test now uses a mastered item. | FC |
| H-06 | Assessment counted "eventually passed" as correct | Correct now means first-try pass. A retried pass is `kind: "retry-pass"` and holds the difficulty. The results page shows both figures. | FC; E (dashboard rows) |
| H-07 | Solution, approach and "why" in the DOM and prerendered HTML of `/questions/<slug>` | Fixed in the rendered DOM and in `renderToString`. **Still open:** the full question, including the solution, is in the `<script id="__PAGE__">` hydration JSON and in the public `public/data/q/<slug>.json`. | FB ("Not fixed", item 1) |
| H-08 | One bad event made the whole record unreadable | Write-side `cleanEvent`. `read()` drops bad events. `loadRun` validates stored runs. | FC |
| H-09 | 250 stage 1–3 hints leak the answer (contract rule 6) | **Not fixed. Accepted debt**, documented in the generated hint report, section 12. | FB |
| H-10 | Mastered unreachable through a lower bound | `independentByDifficulty` in `TopicSignals`. Exact evidence text. | FA |

Minor findings:

| Id | Status | Detail |
| --- | --- | --- |
| M-01 | Fixed (FA) | Independence no longer decays when the first pass event is pruned |
| M-02 | Fixed (FB) | Rule `HINT.event-once`: one hint event per item per stage. Limit: a pruned event can be written again. |
| M-03 | Fixed (FA) | `retry.unresolved` uses `m.solved > m.lastAt` |
| M-04 | Fixed (FC) | A same-day review now says the schedule did not change |
| M-05 | Fixed (FC) | Assessment Skip guarded for 800 ms. A deliberate skip inside 800 ms is also ignored (accepted). **Open:** the `/review` session Skip button has the same double-click shape (FC "Left"). |
| M-06 | Fixed | FA made the `topics.ts` import static in `engine.ts`. At HEAD `revision.ts` imports `topics` statically. No notes file records that edit or confirms the Vite warning is gone. QA measured the entry chunk at +11,619 B. |
| M-07 | Fixed (FA, FC) | Thresholds are constants, and rule text is generated from them. The assessment setup reads `ASSESS_RULES.fixedMix`. |
| M-08 | Fixed (E) | `learnerView.assessmentRuns` is built on `assessmentHistory`. Assessment evidence still expires with events (120 days/1,000 events), as the mastery doc states. |
| M-09 | Partly fixed (FB) | Hint events always carry stage 1–4. **Open:** `attempt` events still write the ladder level (`lib/progress.ts` `lvl: prev.hintLevel`). Nothing reads it today. |
| M-10 | Open by decision | Old Python sessions stored a hint count, so one-hint solves now read as independent. No migration. Documented in hint report section 12. |
| M-11 | Partly fixed (FB) | Live region added to `HintLadder` and `ExplanationPanel`. **Open:** the legacy ladder still uses `confirm()`. No screen reader or axe run. |
| M-12 | Fixed with limits (FC) | A protected record still updates in-session stats. A failed Python check without code is deduped. On a protected record a double fire still counts twice. |
| M-13 | Fixed (FA) | `sqlOutcome` uses active time only. **Open (C, M-13):** difficulty, mistake count and failed attempts are not passed to the first-solve schedule. |
| M-14 | Fixed (FA) | `signals.dueNow` = `dueItems` per topic. **Open:** the review also named `dailyProgress.dueRevisions` (Daily page) as a third path. No note says it was changed. |
| M-15 | Fixed (E) | `useDayKey` refreshes `now` at local midnight, on focus and on visibility change. `catalogue()` is memoised. |
| M-16 | Mostly fixed (FA, FC) | 20 mastery criteria each have a pass and a fail fixture. The R11 test can now fail. **Open:** no note records a separate failing fixture for R12. |

## 5. Accepted debt and known limitations

- **Hint quality baseline (H-09).** The generated report (`docs/DATAFORGE_HINT_QUALITY_REPORT.md`, section 12) lists:
  - leak 250 (Python 27, Daily 223);
  - generic 1,100 (Python 138, Daily 962);
  - duplicate 39 (SQL 16, Daily 23);
  - short 4;
  - missing 1 (`daily:*@explanation`; 995 Daily guided exercises have no explanation).

  The gate only blocks *new* violations. A pass does not mean contract rule 6 is met. SQL has 0 leaks. The 27 Python leaks are deliberate fill-in-the-blank level 4 skeletons (`PHASE5_G2_NOTES.md`).
- **Solution in page bytes (H-07 remainder).** The rendered DOM is clean before the reveal. The hydration JSON and `public/data/q/*.json` still contain the solution. The closed panels for takeaway, `myMistakes` and follow-up answers can hint at the pattern (`PHASE5_FB_NOTES.md`).
- **Pre-existing e2e failures on `main`, not changed by Phase 5** (`PHASE5_QA_NOTES.md`):
  - `help-tours.spec.ts:13`: works only against the dev server.
  - `help.spec.ts:89`: predates the paper theme.
  - `sql-practice-release-matrix.spec.ts:667`: the compact step bar's play glyph has contrast **2.06:1 (needs 3:1)**. This is a real accessibility defect on the live site, and it is not fixed.
- **Other e2e failures:**
  - 5 failed because of intended Phase 5 changes; those tests were updated.
  - 2 were mobile overflow defects that also fail on `main`. They are fixed in `LearnHubPages.tsx`, so shipping Phase 5 fixes them on the live site.
  - 6 were load flakiness in an 11.5-hour run and pass alone on both builds.
  - 2 Phase 5 specs failed only in the long run and pass alone.
  - Failing tests were rerun one at a time. The notes record no second full-suite run.
- **QA fix that came from Phase 6 work.** `pyodide.worker.ts` now scans each source separately for imports, because a CSV in the file system hid `import pandas`. It was proven on the Phase 6 build. Whether live learners hit the bug is unverified.
- **Data limits** (`PHASE5_F_NOTES.md`, `PHASE5_C_NOTES.md`):
  - Counters merge by max, not by sum, across devices.
  - Python assessment history and `sqlp.py.stats` stay device-local.
  - `revision`, `daily` and `mistakes` have no cap; F proposed a mitigation that was not applied.
  - Two tabs are last-writer-wins.
  - `sweepStale` closes abandoned sessions only after 7 days.
  - Old `rev` flags may include ordinary misses.
  - `reviewBox`/`reviewDue` are still read as a fallback; removing them needs a migration.
  - Review re-solves do not start the solve timer.
- **Content limits:**
  - Daily exercises are not in the catalogue, so they never raise items or solves.
  - 168 of the 580 classifiable Daily exercises are unmapped (`PHASE5_A_NOTES.md`).
  - 21 SQL approach (level 2) steps are shared across sibling questions (G1).
  - G1 edited pitfalls in 11 `public/data/q` files. Regenerating from the upstream repo would overwrite them.
  - The Python practice page shows a flat list of hints, not the ladder.
- **UI limits:**
  - Python topic links go to `/practice/python` without a category filter. Pandas and NumPy topics link to `/daily`.
  - Help tour text in `help/content/library-career.ts` still says "Four cards" and "Ten skills" (E open issue; the text is still present at HEAD).
  - The planner and `/analytics` weak, foundation and strength insights stay empty until the engine chunk loads after mount.
  - Per-item assessment time is wall-clock, capped at 2 hours.

## 6. Not verified

Merged from all notes and de-duplicated:

- Firefox and WebKit (all agents and QA). Safari and Firefox storage-quota behaviour (F).
- Screen reader and axe passes (QA, FB, D, E, H).
- Real Supabase sync with events. There is no staging project; this is an owner action from Phase 1. Also unverified: the stale-bundle overwrite and two-tab races in a real browser (F, H, QA).
- Phone CPU profile. All timings are desktop. F's "multiply by 4 to 6" is an estimate.
- The coordinator did not run the rendered review at 820 px or the reduced-motion screenshot pass. Agent E's screenshots (1440, 820, 390, dark and paper) and the e2e overflow checks are the evidence (QA).
- `prod-smoke.spec.ts`, which targets the live URL.
- A Python or Pandas assessment item solved end to end in Pyodide (D, H), and the SQL draft behaviour on reload mid-run (H).
- Python practice page and Daily lesson hint buttons in a browser (B; unit-tested at the port level).
- Rendered planner, `/progress` "Practice next" and `LearningAnalytics` copy after the FA changes. No component test pins the new copy (FA).
- The Pyodide import-scan bug on the live `main` build (QA).
- An upstream rebuild of `public/data/q` (G1).

## 7. Owner decisions needed

1. **Deploy approval.** Approve pushing `phase5/learning-intelligence`, merging it to `main` and deploying, or hold. A deploy built on this machine must set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time. Without them, sign-in disappears from the built site, which happened on 2026-11-11. CI gets them from the repository variables.
2. **Accept the hint-quality debt (H-09)** as recorded, including the 27 Python skeleton leaks. G2 asks whether to relax the leak rule for skeletons or have the skeletons thinned.
3. **Solution text in the hydration JSON and the public question JSON (H-07 remainder).** Accept it for now, or schedule the fix. The fix strips those fields in `scripts/build-site.mjs` and loads them on demand (FB).
4. **Supabase.**
   - Set up a staging project so sync with events can be tested; this has been open since Phase 1.
   - Decide whether to add the `attempt_events` table, which needs a migration and would close the stale-bundle loss window (F).
5. **Storage growth.** Apply or defer F's proposed caps: trim `revision` history older than 60 days to 10 entries, and drop Daily drafts older than 30 days.
6. **Step bar contrast defect (2.06:1).** This is pre-existing and live. Schedule a fix.
7. **Pitfall edits upstream.** Port G1's pitfall edits to the upstream source before anyone regenerates `public/data/q`.

## 8. How to verify locally

From `frontend/` (commands from `PHASE5_QA_NOTES.md` and the contract):

```
npx tsc --noEmit -p tsconfig.json
npx eslint src
DAILY_PYTHON=<python 3.13 venv with pandas and numpy> TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4
DF_DIST=dist-site-p5qa node scripts/build-site.mjs
node scripts/serve-dist.mjs dist-site-p5qa --port 5609        # background
E2E_BASE_URL=http://localhost:5609 npx playwright test --project=desktop --project=mobile
```

Expected results: `tsc` and `eslint` exit 0; Vitest 10,150 passed and 10 skipped; 1,162 prerendered pages; the e2e failures listed in section 5.

Focused checks:

- Event and compat suites: `TZ=UTC npx vitest run src/test/siteLearningEvents src/test/siteProgressCompat --poolOptions.threads.maxThreads=2`
- Performance: `npx vite-node scripts/qa/phase5-perf.ts`
- Hint gate and report: `npx vite-node scripts/qa/hint-quality-report.ts`. Expect 0 violations outside the baseline and 0 stale entries.
- Phase 5 flows: `e2e/learning-intelligence.spec.ts`, `e2e/phase5-flows.spec.ts`

Source discrepancies:

- The entry-chunk delta was +11,565 B in `PHASE5_E_NOTES.md` (gzip -9, against a 13 KB threshold). QA measured +11,619 B (gzip -6). The contract budget is 15 KB. This report uses the QA figure.
- G1 says 21 SQL duplicate entries remain. The generated hint report and FB say 16. This report uses the generated report.
- The QA notes first labelled 8 failures "pre-existing" and 6 "load flakiness", although each list has 7 entries. The headings now say 7 and 7, and the total is still 23.
