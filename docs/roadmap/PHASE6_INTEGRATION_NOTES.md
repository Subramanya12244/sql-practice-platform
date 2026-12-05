# Phase 6 stage 5: integration notes (learner model, notebook, dashboard, navigation)

Date 2026-12-05. Branch `phase6/data-engineering-lab` (on Phase 5 QA 3742854, stages 0 to 4 committed, HEAD a197872). Agent: stage 5 integration owner (port 5708). No git write commands were run. Nothing was committed.

## Done

1. **Lab item catalogue.** `frontend/src/site/content/lab/items.json` lists 138 graded lab items as Phase 5 `ItemRef`s plus a title: `{ ref, topic, difficulty, domain, title }`.
   - 60 case tasks (`case:<id>#<task>`), 30 debugging challenges (`debug:<id>`), 6 pipeline stages (`pipe:<id>#transform`, `pipe:<id>#analyse` for the 3 scenarios) and 42 capstone tasks (`cap:<slug>#<task>`).
   - It is generated from the content by `src/test/siteLabItems.test.ts`, and the same test fails if it drifts (regenerate with `LAB_ITEMS_WRITE=1`).
   - Topic rules (in the test header):
     - case tasks and debugging challenges: their own authored `topic` and `difficulty`;
     - pipeline: only the stages the learner writes (Transform, Analyse) are items, topic `sql:etl`, difficulty Medium (scenarios have none). Extract, Validate and Load events are still recorded but are not items: they run on bundled data;
     - capstones: Python tasks `python:etl`; SQL tasks under the `### Validate` heading `sql:validation`; every other SQL task `sql:etl`; difficulty from the project level (all six are Advanced, so Hard).
   - Size 25.3 KB raw, 4.4 KB gzip -9; in the build it is its own chunk (`assets/items-*.js`, 4,648 B gzip), never the entry chunk.
   - Module `lib/lab/items.ts` (`LAB_ITEMS`, `labItem`), plus the data-free `lib/lab/refs.ts` (`isLabRef`, `labItemPath`, `labRefFallbackTitle`) for entry-chunk code.
   - The Phase 5 catalogue is extended in its one place: `catalogue(index, exercises, lab?)` in `lib/learning/topics.ts`. The third argument is optional and additive. Without it the result is exactly the Phase 5 catalogue (same memoised array), so assessments (`assess.ts`, `PracticeAssessment`), the recommender's item picks and the facade's `items` never see a lab ref. Only `signals.ts` passes `LAB_ITEMS`.
2. **Topics.** `topics.ts` gains the four `LAB_TOPIC_PROPOSALS` that have items, appended after the Phase 5 list, so its order and ids are unchanged:

   | Topic | Label | Items |
   | --- | --- | --- |
   | `sql:etl` | ETL with SQL | 36 (6 pipeline stages, 30 capstone SQL tasks) |
   | `sql:validation` | Data validation | 12 (5 case tasks, 1 debugging challenge, 6 capstone Validate tasks) |
   | `sql:window-business` | Window functions on business data | 1 case task (prerequisite `sql:window-functions`) |
   | `python:pipeline-design` | Pipeline design | 1 debugging challenge |

   - `sql:modelling` has no item and is not added. No new `Domain`.
   - `sources` is `{}`: the frozen `Topic.sources` names only Phase 5 sources, and the lab index is these items' source.
   - `LAB_TOPIC_IDS` and `LAB_TOPIC_PATH` are exported. `LAB_TOPIC_PATH` maps each lab topic to its lab page. `recommend.ts topicRoute` and `learningInsights.ts modelPath` use it (one line each), so a lab topic links to `/lab/...`, never to `/topics/<slug>` (404) or `/practice/python`.
   - Topic counts per domain become SQL 19 (16 + 3), Python 7 (6 + 1), Pandas 4, NumPy 1.
3. **Signals (rule S13 in `signals.ts`).** Lab items join the catalogue inside `topicSignals`, in a lab branch of the existing per-item loop. No new structure.
   - Lab items have no counters. Their graded `attempt` events are the attempts, and the event log is their completion record: solved = a passing attempt event, and the solve time is the first one.
   - Incorrect is the larger of the failed events and the Notebook count. A pruned failure still counts through the Notebook.
   - Help uses the existing S5 code: a `hint` event at a helped stage (lab stage 2, 3, or 4 = reference) or a `reveal` at or before the first pass makes the solve assisted. Stage 1 is free. A hint after the pass changes nothing. More than 2 attempts makes the solve neither independent nor assisted.
   - Runtime failures are never written (`stageEvent` returns null for `phase: "runtime"`), so they never reach the signals (tested through `recordItem`).
   - `items` (S1): in a lab topic every lab item counts. In a Phase 5 topic a lab item counts only once the learner attempted or solved it. A learner without lab evidence therefore gets exactly the Phase 5 signals, and the mastery bar of, for example, `sql:aggregations` (60% of items for mastered) does not rise from 6 to 21 items because the lab exists.
   - Mastery, recommendations and weak topics read these signals unchanged. `retry.unresolved` now also handles lab mistakes (topic from the catalogue, title from the catalogue, link `labItemPath`).
4. **Capstones.** `lib/lab/record.ts recordProjectCheck(slug, taskId, result)` records `cap:<slug>#<task>` through `recordItem`, with the same rule as `withTaskResult`: a result with `phase` (Python did not start, or Stop) is not an attempt. The hook is one line in `pages/ProjectsPages.tsx` `TaskPanel.record`, only for projects on a lab dataset (`labDatasetSlug`). The project progress write is unchanged and comes first.
5. **Mistakes and revision.**
   - `buildNotebook` lists lab refs (`debug:` and `case:`) from the stored entries. The title, difficulty and `labItemPath` link come from an optional `lab` input. `MistakeNotebookPage` loads `lib/lab/items` after mount; signals passes it. Without it a row is titled from its ref.
   - The row topic is the slug for SQL and Python topics, so a lab row files with the questions of the same topic. Pandas and NumPy topics keep the full id. `reviewTopicOf` handles both and returns null for lab topics (nothing to revise there).
   - On `/mistakes` a lab row's action is "Try it again in the lab" (link to the lab page) instead of "Retry in a revision session".
   - Case studies now file mistakes. `CaseTaskPanel` files a failed check:
     - a wrong result: `classifySqlMistake("Wrong result", task.topic)`;
     - an SQL error: the already classified `kind`;
     - a timeout: `other`.
     A pass calls `markMistakeSolved`.
   - `dueItems` does **not** schedule debugging challenges. See decision 2.
   - `setMistakeUnderstood` writes no revision entry for a lab ref (one-line guard in `progress.ts`). Without the guard, "I understand this now" on a lab row would create a `revision["debug:..."]` item that nothing can review.
6. **Lab records (`LAB_KEYS`): dropped.** Decision 1 below. `PHASE6_CONTRACT.md` "Persistence" is updated, and `LAB_KEYS` is marked `@deprecated` in `lib/lab/contract.ts`. It is not deleted, so nothing breaks.
7. **Dashboard.** `LearnedSheet` (lazy chunk) shows a `lab.practice  verified checks` group under the projects group, as ledger rows (no card). The group is shown in the "nothing learned yet" state too.

   | Row | Shows | Read from |
   | --- | --- | --- |
   | SQL case studies | `N of 60`, `lab.cases · N passed a check, K of them with help · M tried, not passed yet` | event log, through the lab's own `itemStatus` |
   | Debugging challenges | `N of 30` | event log |
   | Pipeline stages you write | `N of 6` | event log |
   | Capstone projects | `N of 6`, complete and in progress | `projectStatus` (via `projectActivity`) |

   - Totals come from the catalogue.
   - Everything is computed after mount (`lib/lab/activity.ts labActivity`, pure). Until the catalogue chunk loads the group says "Reading your lab work.", never a number.
8. **Navigation.** The Labs group (where the data profiler and the older labs live) now starts with Datasets (`/datasets`), SQL case studies (`/lab/cases`), Debugging challenges (`/lab/debug`) and Pipeline playground (`/lab/pipeline`).
   - The detail pages crumb back to their section.
   - The Projects entry description said "12 guided data projects". It now says "18 guided data projects, six of them capstones", because stage 4 added six (18 `.md` files counted).
9. **Small fixes.**
   - `PHASE6_DATA_FINANCE_LOGISTICS_NOTES.md`: the unmatched bank lines total is **+12168.66**, not -12168.66. Checked on PGlite: 9 lines, 3 deposits +30900.00 and 6 debits -18731.34; the dataset answer is `[["9","12168.66"]]`. Corrected in the note.
   - Each dataset's `related` now lists the `case:<id>#<task>` refs of its two case studies (8 or 9 per dataset):
     - edited in the 7 generators;
     - regenerated with `DATASET_WRITE=1 DATASET_ONLY=<slug>`;
     - compared with the previous snapshots: only the `related` key differs, and `outcomes` (answers) are identical for all 7.
     - `related` is not rendered anywhere (grep), so no page changes.
     - `siteLabItems.test.ts` now also checks that every lab ref in a `related` list exists in the catalogue. The dataset test only checks the regex.

## Files

New:
- `frontend/src/site/content/lab/items.json` (generated)
- `frontend/src/site/lib/lab/items.ts`, `lib/lab/refs.ts`, `lib/lab/activity.ts`
- `frontend/src/test/siteLabItems.test.ts` (7 tests), `frontend/src/test/siteLabIntegration.test.tsx` (19 tests)
- `frontend/e2e/phase6-integration.spec.ts` (3 tests x 2 projects)

Edited e2e (intended change): `frontend/e2e/phase6-datasets.spec.ts`, one locator scoped to the page's own breadcrumb.
- this file

Edited (owned by stage 5 per the contract: topics additions, navigation, dashboard rows):
- `lib/learning/topics.ts`: lab topics, `LAB_TOPIC_IDS`, `LAB_TOPIC_PATH`, optional `lab` argument of `catalogue`.
- `lib/navigation.ts`: four Labs entries, Projects description.
- `components/dash/LearnerSheets.tsx`: `LabGroup`, `labLines`.

Minimal hooks in files owned by others (rule 11; each re-read before the edit):
- `lib/learning/signals.ts`: S13 doc, import, `catalogue(..., LAB_ITEMS)`, the lab branch (6 lines), the untouched-item skip (1 line), `lab: LAB_ITEMS` for `buildNotebook`.
- `lib/learning/recommend.ts`: `topicRoute` lab line; `ruleRetry` two lab lines; imports.
- `lib/learningInsights.ts`: `modelPath` lab lookup.
- `lib/mistakes.ts`: optional `lab` input, lab rows loop, `labRowTopic`, `reviewTopicOf` for full ids and lab topics.
- `lib/progress.ts`: `setMistakeUnderstood` lab guard, import.
- `lib/lab/record.ts`: `recordProjectCheck`.
- `lib/lab/contract.ts`: `@deprecated` comment on `LAB_KEYS`.
- `pages/MistakeNotebookPage.tsx`: lazy catalogue load, lab action link.
- `pages/ProjectsPages.tsx`: one-line capstone hook and import.
- `components/lab6/cases/CaseTaskPanel.tsx`: mistake filing on failed checks, `markMistakeSolved` on pass.
- `lib/lab/datasets/generate/{sales,hr,customer,ecommerce,inventory,finance,logistics}.ts` (`related`), and the regenerated `content/datasets/*/dataset.json`.
- Docs: `docs/roadmap/PHASE6_CONTRACT.md` (Persistence), `docs/roadmap/PHASE6_DATA_FINANCE_LOGISTICS_NOTES.md` (sign).

Tests updated for the intended topic change (said here per rule 9):
- `siteLearningTopics.test.ts`: SQL 16 + 3, Python 6 + 1, and the Phase 5 mapping checks run on the Phase 5 topics (`phase5()` filter).
- `siteDashLearnerModel.test.ts`: totals `[19, 7, 4, 1]`, "16 not started", proficient 18.
- `siteDashLearnerEngine.test.ts`: totals.
- `siteDashLearnerUi.test.tsx`: "19 topics ... 16 not started".
- `phase5Doubles.ts`: `topicsDouble` gains the two new exports (empty), because modules that import them are loaded under that mock.

## Decisions

1. **`LAB_KEYS` records dropped, not written.**
   - Why the event log is enough: it already holds every fact the records would hold (attempts, first pass, pass time, last status). The lab pages already read status from it (`itemStatus`), and the signals and the dashboard now read the same.
   - Why not write them: writing them would add a second per-item attempt tracker (forbidden by rule 3) with its own merge, validation and sync path, and no new fact.
   - Known cost, stated in the contract: the event log keeps 1000 events for 120 days. A lab pass older than that, or pushed out by 1000 newer events, is no longer shown as passed (lab pages, S13, dashboard). Capstones are not affected (project progress is durable).
   - If the owner wants durable lab completion, the additive fix is one first-pass map on `Progress` (ref to ISO time), not these records. Not done here.
2. **No spaced revision for debugging challenges.** The revision model does not take a new ref type cleanly:
   - `revisionSession.kindOf` maps every ref that is not `sql:`, `py:` or `daily:` to `"day"`, so a `debug:` item would be described as a Daily lesson day and dropped (`DAY_BY_ID` miss);
   - `describeItem` builds titles synchronously from loader data that has no lab items (the catalogue is a lazy chunk by design);
   - `SessionRunner` has one body per kind and grades SQL and Python items itself; a debug item would need a third grading path (the lab's regression check on a dataset);
   - `ItemKind`, the `/review` kind filter and `scheduledItems` would all need a new branch.

   That is a new revision item type across four Phase 5 files, not a ref. Instead lab mistakes appear in the notebook and in `retry.unresolved` recommendations with links to the lab. Revision of lab work is a candidate for Phase 7.
3. **Lab items do not grow untouched Phase 5 topics** (S13, above). Counting all 138 items at once would have changed every learner's mastery thresholds without any new evidence, and Phase 5 behaviour must stay unchanged.
4. **Pipeline Transform runs in SQL or Python under one ref.** `pipe:<id>#transform` has no language (frozen `LAB_REF`), so a Python transform run is evidence for `sql:etl` too. Extract, Validate and Load are not items.
5. **Capstone topics come from the section heading.** The task JSON has no topic. The rule is deterministic from the content and documented in the generator test.
6. **Case-study mistakes.** A wrong result is filed like a wrong SQL question result (by topic). A timeout is `other`.

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/items.ts src/site/lib/lab/refs.ts src/site/lib/lab/activity.ts src/site/lib/lab/record.ts src/site/lib/learning/topics.ts src/site/lib/learning/signals.ts src/site/lib/learning/recommend.ts src/site/lib/learningInsights.ts src/site/lib/mistakes.ts src/site/lib/progress.ts src/site/lib/navigation.ts src/site/pages/MistakeNotebookPage.tsx src/site/pages/ProjectsPages.tsx src/site/components/dash/LearnerSheets.tsx src/site/components/lab6/cases/CaseTaskPanel.tsx src/site/lib/lab/datasets/generate/*.ts src/test/siteLabItems.test.ts src/test/siteLabIntegration.test.tsx src/test/siteLearningTopics.test.ts src/test/siteDashLearner*.ts* src/test/phase5Doubles.ts
DAILY_PYTHON=<venv python> TZ=UTC npx vitest run src/test/siteLearning* src/test/siteRevision* src/test/siteMistakes* src/test/siteDash* src/test/siteLab* src/test/siteNav* src/test/siteProgress* src/test/siteProject* src/test/siteReviewSession* src/test/siteAssess* src/test/siteMastery* --poolOptions.threads.maxThreads=3
LAB_ITEMS_WRITE=1 TZ=UTC npx vitest run src/test/siteLabItems.test.ts        # regenerate the catalogue after a content change
DF_DIST=dist-site-p6i node scripts/build-site.mjs && node scripts/check-prerender.mjs dist-site-p6i
node scripts/serve-dist.mjs dist-site-p6i --port 5708                       # background
E2E_BASE_URL=http://localhost:5708 npx playwright test e2e/phase6-integration.spec.ts e2e/phase6-lab.spec.ts e2e/phase6-datasets.spec.ts e2e/phase5-flows.spec.ts --project=desktop --project=mobile --retries=0 --output=<private dir>
```

## Verification evidence (what I ran and saw)

- `npx tsc --noEmit -p tsconfig.json`: no output (clean), after the last change.
- `npx eslint` on every touched source and test file (list under "How to test"): exit 0. The e2e folder is ignored by the eslint config.
- Vitest, the command under "How to test" (siteLearning*, siteRevision*, siteMistakes*, siteDash*, siteLab*, siteNav*, siteProgress*, siteProject*, siteReviewSession*, siteAssess*, siteMastery*; with DAILY_PYTHON): **51 files passed, 1379 tests passed, 1 skipped**.
  - The suites include the new `siteLabItems` (7 tests) and `siteLabIntegration` (19 tests).
  - The first run, before the intended test updates, had 9 failures. Each was a topic count or the `topicsDouble` missing the new exports; all are listed above.
- Datasets: `DATASET_WRITE=1 DATASET_ONLY=<slug>` for each of the 7 datasets (8 passed each). A JSON diff against copies taken before showed only `related` changed and `outcomes` identical. The full `siteLabDataset` suite passed inside the run above.
- Finance check on PGlite (a throwaway test, deleted): `9` lines, total `12168.66`, debits `-18731.34`, deposits `30900.00`.
- Private builds, `Prerendered 1223 pages (1196 in sitemap)` both times. `node scripts/check-prerender.mjs dist-site-p6i`: no failed Suspense boundaries.
- **Entry chunk** (`assets/site-*.js` referenced by `index.html`, gzip -9):

  | Build | Raw | Gzip -9 |
  | --- | --- | --- |
  | Baseline: HEAD a197872 (`git archive HEAD`, same scripts, shared node_modules) | 3,811,340 B | 1,142,165 B |
  | This change | 3,814,982 B | 1,143,384 B |
  | Change | +3,642 B | **+1,219 B** |

  - Phase use so far: about 1.8 KB (stages 1 to 4, per their notes) + 1.2 KB (stage 5) = about 3.0 KB of the 10 KB budget.
  - The lab catalogue is not in the entry: "Every region has too many orders" and "lab.practice" occur 0 times in the entry chunk. The catalogue is `assets/items-*.js` (4,648 B gzip).
  - The entry growth is the four nav entries, the lab topics, `refs.ts`, the notebook and progress hooks, `recordProjectCheck` and the case-panel mistake calls.
- **E2E**, private build on port 5708. A stale server was already listening on 5708; I stopped it by its PID (`lsof -t`) before starting mine.
  - `e2e/phase6-integration.spec.ts`, desktop and mobile, `--retries=0`: **6 passed**. The final run had **16 passed, 2 skipped** together with the datasets spec; the 2 skipped are that spec's screenshot tests, which need `E2E_SHOTS`.
    1. A case task is solved with its reference on PGlite, and a debugging challenge fails then is fixed. `/dashboard` then shows `0 of 60` before and `1 of 60` / `1 of 30` after, and the SQL ledger gains the Aggregations row with its reason. `/mistakes` lists the fixed challenge as "Solved since" with its lab link.
    2. A failed check on `sql-paid-revenue` shows in `/mistakes` as "Still open", with the lab link, and "Try it again in the lab" opens the challenge.
    3. Navigation: from the sidebar (desktop) and the mobile menu (390), each of the four lab links opens its page, with "Labs" in the header trail on desktop.

    Each test asserts no console errors and no horizontal overflow (on `/dashboard`, `/mistakes`, the debug page and the four lab pages).
  - `e2e/phase6-lab.spec.ts e2e/phase6-datasets.spec.ts e2e/phase5-flows.spec.ts`, desktop and mobile: **69 passed, 20 skipped, 1 failed** (5.6 min).
    - The failure was mine: `phase6-datasets` "index lists every dataset" clicked `getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Datasets" })`, which now matches two links, because the header trail links Datasets since `/datasets` is in the navigation.
    - Intended change: the spec now scopes to the page's own trail (`#lab6-datasets-page`). Rerun: passed (desktop and mobile).
    - The 20 skips are the specs' own desktop-only Python tests on mobile and their `E2E_SHOTS` screenshot tests. I did not inspect each skip reason.
- Cleanup: my server on 5708 was stopped. `dist-site-p6i`, the baseline tree and its `dist-site-p6i-base` (scratchpad) were deleted. No `dist-site-p6i-server` existed.

## Open issues / not verified

- **Lab completion is bounded by the event log** (1000 events, 120 days). See decision 1. Owner decision on a durable first-pass map.
- **No revision for lab items.** See decision 2.
- **Duplicate `data-testid="breadcrumbs"`.** The lab pages render their own trail as well as the header trail. On desktop both are visible, so `getByTestId("breadcrumbs")` is ambiguous on `/lab/*` and `/datasets` (seen in my e2e; the spec now scopes to the banner). Not changed: it is the stage 3 UI's markup.
- **Capstone check attempts use `r.ms`** when `runSqlTask`/`runPythonTask` set it. Otherwise `sec` is 0, so capstone solves never feed time pressure (S8). Same for case and debug items (no `sid`).
- **`cap:` evidence only from checks made after this change.** Earlier capstone passes stored in project progress are not back-filled as events (no events are invented). The dashboard capstone line uses project status, so it is complete. The topic signals for `sql:etl` and `sql:validation` see only new checks.
- **Python debugging and Python pipeline paths** were not exercised by my e2e. The stage 3 spec covers them on desktop (`phase6-lab.spec.ts`).
- Not run: the full Vitest suite, the full e2e suite, Firefox and WebKit, a phone CPU profile, a screen reader, a rendered visual review of the new dashboard group (no screenshots taken; at 390 only the e2e overflow and console checks ran).
