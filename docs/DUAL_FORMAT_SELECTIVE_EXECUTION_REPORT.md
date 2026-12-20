# Dual-format library: selective execution report

Worktree `sql-practice-platform-dualformat`, branch `feature/dual-format-library`. Period: 2026-12-16, about 20:50 IST (selective brief), to 2026-12-18 (review round R and release).

Owner instructions, in order:
1. Selective execution brief, 2026-12-16.
2. In-progress work policy, 2026-12-16.
3. "Take up only in review and complete, and deploy the published one", 2026-12-18.
4. "Deploy once done", 2026-12-18.

The durable work log is `docs/dual-format/PARKED.md`.

## 1. Agents activated
| Agent | Scope | Model |
|---|---|---|
| A | Cheat sheet: 1 source converted. Later it was idle; its review of the SQL lessons passed to HL1 and HL2. | Opus |
| B | Shortcuts: kept the 6 published, re-checked the 1 in review, converted 8. | Sonnet |
| C | SQL lessons: re-checked 5, converted 13. HC review of B's 8 shortcuts. | Opus |
| D | UI status integration and QA: statuses, Coming soon, progress counts, links, e2e. No conversions. | Opus |
| P1, P2, P2b, P2c | Finished the parked categories' near-complete work (policy: review or minor corrections only). | Opus |
| X5 | Minor-fix applier for P2b and P2c findings. | Sonnet |
| HL1, HL2, HRA, HRD, HRE | Round R: first reviews of every note still in review. | Opus |
| HRX | Round R: re-checks of notes fixed after earlier reviews. | Sonnet |

## 2. Agents and work parked
- **Parked categories:** Daily lessons, Theory notes, SQL guides, SQL patterns and Mind maps. They received no new conversions.
  - Only near-complete items were finished: items already in review that needed review or minor fixes.
  - No [major] rework was started.
- **Parked tasks:** R1, R2, R3, H6s, H7s, H8, H9, D4 and B2s, as listed in `PARKED.md`. They stay parked.
- **Not started:** 301 sources stay parked and untouched. Learners see "Coming soon" for them.

| Parked category | Published, kept | In review, finished | Outcome | Not started, untouched |
|---|---:|---:|---|---:|
| Daily lessons | 16 | 64 | All 64 published after review and fixes; 0 remain | 152 |
| Theory notes | 22 | 18 | All 18 published; 0 remain | 127 |
| SQL guides | 19 | 14 (13 review, 1 draft) | All published; 0 remain | 0 |
| SQL patterns | 0 | 0 | No files; nothing to finish | 22 |
| Mind maps | 4 | 13 | All 13 published | 0 |

Blockers: none remain for these categories. The 301 not-started sources need new conversions, which the brief does not authorise.

## 3. Task IDs
- **Agents:**
  - Selective phase: A a479ed08a8b54da4f, B ae6c532e52d687449, C a8de0f66ab186f1bd, D adf8060b1014fa87b, P1 ae294e9c4fe8e554b, P2 afab60527a63ee94d, P2b ae5761b286af13227, P2c a394e5fe881e5f095, X5 a1e7f1da24d1b46ec.
  - Round R: HL1 a929ebaecce7a5f73, HL2 acaeb273e5c0b562c, HRA a18f763585af6b32f, HRD affbddd918db818cd, HRE af549dec56b486761, HRX ac650304becd14121.
- **Batches:** `docs/dual-format/batches.json`. C3, F8, F9, F10, C4 and D4 were assigned during this period.

## 4. Completed (active categories)
| Category | Total | Converted this period | Published | In review | Not started |
|---|---:|---:|---:|---:|---:|
| Cheat sheet | 1 | 1 | 1 | 0 | 0 |
| Shortcuts | 15 | 8 | 15 | 0 | 0 |
| SQL lessons | 18 | 13 | 18 | 0 | 0 |

## 5. Reviewed
Every published note passed both a content review and a visual review, by a reviewer who is not its author. Rules:
- **Content review:** the source and the note are read side by side, and code is copied verbatim.
- **Re-running:** every number and output is re-run. Python uses CPython in `.venv-daily`; SQL uses PGlite on the site's Northwind.
- **Visual review:** a Playwright scan at 390 px and 1280 px, in light and dark, plus a PDF read-back check.
- **Fixes:** the lead or X5 applied each fix, and the original reviewer re-checked it.

Reviews this period:
- Parked work: P1 re-checked 37 notes, P2 / P2b / P2c first-reviewed 3 chunks of 16 notes each, and HP1 / HP2 re-checked the fixes.
- Active categories: C re-checked 5 lessons, C (HC) reviewed B's 8 shortcuts, HL1 / HL2 reviewed 13 lessons and the cheat sheet, and B (HB) checked interview-revision.
- Round R: 38 first reviews (HL1, HL2, HRA, HRD and HRE) and 19 re-checks of fixes (HRX 9, round-R fix re-checks 10).

## 6. Published
- **Totals:** 67 notes when the selective brief arrived; 204 now, of 505 sources.
  - By type: day 80, note 40, guide 33, lesson 18, map 17, shortcut 15, cheatsheet 1.
- **Counted from the files:** `npm run dual:status` reports `problems: 0`, and `docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md` is regenerated.

## 7. Remaining in review
None: 0 in review, 0 draft. No note was published without both reviews passing; the gate in `src/test/handwrittenNotes.test.ts` enforces this.

## 8. Not started
301 sources: 152 day, 127 note, 22 pattern. They stay parked, and learners see "Coming soon" with no date and no "being generated" wording.

## 9. UI integration (agent D)
- **Learner view:**
  - "Published" items show "Open handwritten notes", "Read original theory" and the downloads.
  - Every unpublished item shows "Coming soon": no handwritten link, no badge, and no route in the non-preview build.
  - A printed page without a published note shows "Handwritten notes · Coming soon" (`FormatSwitcher`, `data-testid="dual-coming-soon"`).
- **Category progress:** shows total, published, in review, not started and %.
  - Drafts are never counted as published, and no topic is counted twice.
  - The counts are checked against `inventory.json`.
- **Maintainer view:** shows the internal statuses only in the preview build.
  - Learners never see agent ids, token data or review comments. The production-build test checks that review fields and unpublished chunks are absent.
- **Untouched:** the SQL Editor, Visualizer, SQL Problems and SQL execution.

## 10. Tokens
See `docs/DUAL_FORMAT_TOKEN_EFFICIENCY_REPORT.md`, which reports measured API usage only.
- **Selective phase:** 9 subagents, 254,052,858 tokens.
- **Round R:** 6 subagents, 79,265,648 tokens.
- **Lead:** 34,767,384 tokens since the brief.
- **Unavailable:** helper agents without transcripts are listed in that report as unavailable.

## 11. Tests (real runs, 2026-12-18)
- **Lint and typecheck:** `npx tsc -b` exit 0. `npm run lint` exit 0.
- **Full `npx vitest run`** (the per-agent QA PDF tests are excluded; they are local tools and are not committed): 15,112 passed, 5 failed, 51 skipped. The 5 failures:
  - `dualStatus` "every unpublished note file …" and `dualSwitcher` "draft/review notes are not shown". Both needed an unpublished note file, and none is left after round R. Both now also cover pending sources: 15/15 pass.
  - `siteStatsStreak`: fails under the local IST time zone and passes with `TZ=UTC`, which CI uses. The file is unchanged from `main`.
  - `siteVisualTraceScale`: a time budget that ran out under load. It passes when re-run alone.
  - `siteVisualCoverage`: fails only because the new note files were not yet committed. It checks that the git working tree is clean.
- **Per note:** the handwritten gate passes for every note (examples executed in CPython or PGlite). All reviewers' Playwright scans and PDF tests are clean; the details are in `docs/dual-format/qa/*_REPORT.md`.
- **PDF engine fix:** `lib/vnotes/pdf/doc.ts` `code()` lost content: when a code block's caption and notes made the last chunk taller than a page, pdfmake dropped it silently. They now go below the block. A scan of all 203 then-published PDFs found no other note with missing code lines.
- **Release checks:** the CI steps run before the push are listed in section 14.

## 12. Files changed
- **Content:** `frontend/src/site/content/handwritten/<type>/*.ts`, 204 note files.
- **Generated:** `content/klib/generated/*.json`.
- **Code:** `frontend/src/site/lib/dual/*` (status, registry, selection, export plan, printed PDF). Also `components/dual/*` (switcher, badges, progress), `lib/vnotes/pdf/doc.ts`, the diagram layouts (`lib/vnotes/diagrams/*`) and the page integrations under `pages/*`.
- **Tests:** `frontend/src/test/dual*.ts(x)`, `handwrittenNotes.test.ts`, `exampleRunners.ts` and `dualSources.ts`. The e2e specs are `frontend/e2e/dualStatus.spec.ts` and `dual-integration.spec.ts`.
- **Docs:** `docs/dual-format/*` (briefs, PARKED.md, SOURCE_ISSUES.md, inventory and the QA reports) and this report.
- **Not committed:** QA screenshots (`docs/dual-format/qa/screens/`, 188 MB), per-agent QA specs and PDF tests (`e2e/dual-qa-*`, `src/test/dualQaPdf*`), and Playwright output folders. They stay on disk as local evidence.

## 13. Known issues
- **Engine defects, no note failed:** see `PARKED.md`, "Open renderer defects" and items 10–17. They include:
  - raw markdown and backticks in SVG and PDF tables;
  - `>=` and `<>` ligatures in the SVG monospace font;
  - mid-token wraps at 390 px;
  - edges routed through other nodes;
  - a missing "≪" glyph in the PDF;
  - an empty first PDF page in the cheat sheet, because the mind map moves to page 2.
- **Printed-source errors:** found during review and listed in `docs/dual-format/SOURCE_ISSUES.md`. The notes correct or label each one.
- **Firefox and WebKit:** not run. Chromium only.

## 14. Next batch and release
- **Next, needs the owner's go-ahead:** convert the 301 parked sources. Suggested order: SQL patterns (22), then the theory notes, then the remaining daily lessons. Use the round-R pattern: one shared preview build, single-owner review sets, the lead applies minor fixes, and the original reviewer re-checks.
- **Release:** the owner said "deploy once done". The release section below records the commit, the push and the live check.

### Release (2026-12-18)
- **Commits on `main`:** `f79676f` is the Knowledge Library report, rebased from the old e514079. `a4593d7` adds the dual-format library with 204 published notes. `35c4724` is the CI fix. `75a5670` became the base by a clean rebase.
- **Secrets check:** the pre-commit hook blocked the first commit attempt. Three teaching connection strings were flagged as false positives: e091's `user:password` caption, Airflow's `etl_user:s3cret`, and Airflow's f-string template `etl_user:{raw}`. The owner approved exact-value exceptions scoped to those files in the workspace hook `.claude/hooks/pre-commit-secrets.py`, which is not in this repo. The detection patterns did not change. The hook's 21 regression tests pass. The printed Markdown lessons did not change.
- **First deploy, run 50274847661, failed** in the frontend tests: 6 handwritten-note examples failed. Their printed output had been checked on CPython 3.14 locally, but CI ran Python 3.13.
  - Four of the six (d009, d025, d023, e092) print a different unhashable-type or date-range error message on 3.13.
  - d022: Python 3.13 itself imports `random` at startup, so the example's shadowing `random.py` crashed it.
  - python-virtual-environments: Linux venvs also list a `lib64` folder.
  - Nothing was deployed; the live site kept the previous release.
- **Fix, `35c4724`:** the lesson-test interpreter in `deploy.yml` is now Python 3.14. The venv example (line 9) leaves out `lib64`. Reviewer HP1 re-checked that note's content and visual and passed both.
- **Second deploy, run 50284673003, succeeded.** Every step passed, including the Cloudflare deploy.
- **Local gate before the push:** tsc, lint, Python blocks (96), the content registry, build:site (2031 pages), check:prerender and check:bundle all passed. The bundle came in at JS 264,433 B and CSS 43,441 B gzip.
  - Full vitest with TZ=UTC: 15,506 passed and 3 failed: siteHomeMotion, siteNavFocus and the a176 Python equivalence test. The failures were timeouts under load, and all three passed on a rerun alone (160/160).
  - Gap: the local gate used Python 3.14 while CI used 3.13, so it did not catch the first CI failure.
- **Live check (dataforge.dataforge-learn.workers.dev):**
  - HTTP 200 for `/`, `/login` (sign-in form present), `/knowledge-library` and these notes: python-virtual-environments, day e091, airflow-connections, lesson joins, `cheatsheet/main`, `shortcut/postgresql` and day a116.
  - `/patterns/remove-duplicates` shows "Coming soon".
  - Production pages carry an empty `author` and no reviewer notes.
- **Not verified:** real Supabase sync, and browsers other than Chromium. Live pages were checked over HTTP, not in a browser.

## 15. Round TN: theory notes (2026-12-19)

**Owner instructions:**
1. "Resume Theory Notes Conversion (127 Sources)", 2026-12-19. It applies the round-R process with no screenshots, and it does not touch the 40 published theory notes, Daily Lessons or SQL Patterns.
2. "once done deploy these", given during the round.

The round brief is `docs/dual-format/THEORY_NOTES_ROUND.md`. The durable log is `docs/dual-format/PARKED.md`. Per-agent reports are in `docs/dual-format/qa/tn/`.

### Counts
| | SQL | Data Engineering | Total |
|---|---:|---:|---:|
| Converted | 65 | 62 | 127 |
| Reviewed (first review) | 65 | 62 | 127 |
| Passed first review | 47 | 46 | 93 |
| Small fixes (lead applied, a different reviewer re-checked) | 17 | 16 | 33 |
| Substantial rework (kept In review, not published) | 1 | 0 | 1 |
| **Published** | **64** | **62** | **126** |
| Still not started | 0 | 0 | 0 |

### Library totals
The library holds 505 sources:
- 330 are published: 204 before this round and 126 now.
- 1 is in review: `note:recursive-cte`.
- 174 are not started: 152 Daily Lessons and 22 SQL Patterns. Both categories stay parked.

Learners see "Coming soon" for every unpublished resource.

### Per batch
| Batch | Converter | Reviewer | Notes | First pass | Fixed and re-checked | Major |
|---|---|---|---:|---:|---:|---:|
| sql-note-01 | TS1 | HTS1, HX3 | 13 | 9 | 4 | 0 |
| sql-note-02 | TS2 | HTS2 | 13 | 12 | 0 | 1 |
| sql-note-03 | TS3 | HTS3, HX2 | 13 | 7 | 6 | 0 |
| sql-note-04 | TS4 | HTS4, HX4 | 13 | 9 | 4 | 0 |
| sql-note-05 | TS5 | HTS5, HX8 | 13 | 10 | 3 | 0 |
| de-note-02 | TD2 | HTD2, HX1 | 9 | 5 | 4 | 0 |
| de-note-03 | TD3 | HTD3, HX2 | 14 | 12 | 2 | 0 |
| de-note-04 | TD4 | HTD4, HX7 | 14 | 11 | 3 | 0 |
| de-note-05 | TD5 | HTD5, HX5 | 14 | 11 | 3 | 0 |
| de-note-06 | TD6 | HTD6, HX6 | 11 | 7 | 4 | 0 |

**Process:**
- Converters (T*) and first reviewers (H*) ran on Opus. Each batch had a single owner, and the gate requires a reviewer other than the author.
- The lead applied [minor] fixes using each reviewer's exact "wrong | right" text. Each fix reset the affected review side to pending.
- A fresh Sonnet agent (HX*) then re-checked the fix against the pre-fix copy, the gate and the QA JSON. Every re-check passed.

### Substantial rework (not published)
- **`note:recursive-cte` (sql-note-02):** HTS2 found that the note says employee 1 (Nancy) has a NULL `reports_to`.
  - In `public/data/northwind.sql` the later UPDATE (lines 719–722) sets her manager to 2. Only Fuller (2) is NULL.
  - The note's hierarchy and outputs rest on that claim, so the defect is [major]. The note stays In review with changes requested.

### Visual QA without screenshots
- **Static check:** `src/test/dualQaStaticTn.test.ts` checks diagram references and records long labels and crowded diagrams.
- **PDF check:** `src/test/dualQaPdfTn.test.ts` checks headings, the first and last line of each code block, out-of-page text, overlaps and blank pages.
- **DOM scan:** `e2e/dual-qa-tn.spec.ts` checks HTTP status, theme, horizontal overflow, the format switcher, SVG health, headings, contrast and console errors. It runs at 390 px and 1280 px, light and dark. The lead ran it once per batch on a shared preview build, plus a re-scan after each set of fixes.
- **Screenshots:** none. Every scan reported 0 PNG files.
- **Defects found:** two layout defects were found from text evidence and fixed in the note content:
  - dbt-models: 2 px overflow at 390 px.
  - dense-rank: 10 px overflow at 1280 px.
  - No renderer code changed.
- **Limitation:** pixel-level rendering is not verified. Examples are SVG label wrapping, edge routing in dense diagrams, and long output cells at 390 px. Each reviewer recorded these.

### Source issues
- 38 printed-source issues from this round are listed in `docs/dual-format/SOURCE_ISSUES.md` under "Round TN". The printed Markdown was not edited. Each note states the verified behaviour.
- The earlier `guide:exists-vs-in` row in that file was wrong about Nancy and is corrected.

### Tests (real runs, 2026-12-19)
- **Passed:**
  - `tsc -b`, `lint`, `check:klib-index` and the Python blocks (`scripts/check_python_blocks.py`).
  - `check:content-registry`.
  - `build:site` with the production Supabase variables: 2283 pages prerendered, 2256 in the sitemap.
  - `check:prerender`: no failed Suspense boundaries.
  - `check:bundle`: entry JS 264,425 B gzip (budget 285,000) and CSS 43,444 B gzip (budget 47,000).
- **Full vitest with TZ=UTC: 17,278 passed and 3 failed.**
  - `dualQaStaticTn` and `dualQaPdfTn` failed because they asserted that `TN_IDS` was set. These are this round's ad-hoc QA tools. Both now skip when `TN_IDS` is unset, and their `afterAll` no longer writes `adhoc-*.json`. The e2e spec `dual-qa-tn.spec.ts` got the same guard. Both modes were re-run: skipped without ids, and passing with ids.
  - `siteVisualCoverage` flagged the 253 new, not-yet-committed content files as untracked. After staging, it passed 22 of 22.
- **Per batch:**
  - The gate (`handwrittenNotes.test.ts`) passed for every batch, before and after the verdicts were written.
  - The static and PDF checks passed for every batch and every fix set.
  - The DOM scan, at 390 px and 1280 px in light and dark, found no defects in its last run for every batch and fix set. It wrote 0 PNG files.
- **Backend pytest** did not run locally, because the local `.venv-daily` has no `sqlglot`. This round changed no backend file. CI installs `backend/requirements.txt` before it runs these tests.

### Outstanding issues
- **`note:recursive-cte`:** [major] rework needed (wrong Nancy NULL claim); it stays In review. Learners see "Coming soon".
- **Published guides `exists-vs-in` and `self-join`:** they may repeat the wrong Nancy-NULL claim. They are outside round TN and were not checked or changed.
- **Shared PGlite example runner:** temp tables leak between notes. Converters guard with `DROP ... IF EXISTS` and `DISCARD TEMP`. A runner-level fix needs a full-suite check first.
- **Not verified:**
  - Pixel-level rendering: no screenshots, by rule.
  - Browsers other than Chromium.
  - Real Supabase sync.

### Release (2026-12-19)
- **Commit `9dc1a63` on `main`:** round TN theory notes, 366 files. It was a fast-forward from `5535e0b`, and the secrets hook did not block it.
- **Deploy run 50513622818 succeeded.**
- **Live check (dataforge.dataforge-learn.workers.dev), over HTTP:**
  - `/` and `/knowledge-library` return HTTP 200.
  - These handwritten notes return 200 with the right h1: self-join, spark-caching, dwh-star-schema, etl-full-load and dense-rank.
  - The dwh-star-schema fix text ("some engines add a dedicated star join") is live.
  - `/notes/self-join` links to its handwritten note.
  - `/notes/recursive-cte` shows "Coming soon" and has no handwritten link. `/handwritten/note/recursive-cte` returns 404, because it is not prerendered while it is in review.
- **Not verified:** real Supabase sync, and browsers other than Chromium. No screenshots were taken.

## 16. Round PR: SQL Patterns and the recursive-cte rework (2026-12-19 to 2026-12-20)

**Owner brief:** "DataForge — Priority Execution: SQL Patterns + Outstanding Note Rework", 2026-12-19.
- Authorized: convert the 22 SQL Patterns, finish the rework, run reviews, apply fixes, run local validation.
- Not authorized: Daily Lessons, commit, push, merge, deploy, screenshots.

**Where things are:**
- Round brief: `docs/dual-format/PATTERNS_ROUND.md`. It reuses the round TN rules.
- Durable log: `docs/dual-format/PARKED.md`.
- Reports: `docs/dual-format/qa/tn/` (TP2, TP3, TR1, HTP2, HTP3, HRC, HX9 and HX10).

### SQL Patterns
| | sql-lesson-pattern-02 | sql-lesson-pattern-03 | Total |
|---|---:|---:|---:|
| Eligible (reconciled from `inventory.json` and `batches.json`) | 10 | 12 | 22 |
| Converted (`handwritten/pattern/<ref>.ts`) | 10 | 12 | 22 |
| Reviewed (first review: HTP2, HTP3) | 10 | 12 | 22 |
| Passed first review | 6 | 10 | 16 |
| Small fixes (lead applied, a different reviewer re-checked: HX9, HX10) | 4 | 2 | 6 |
| **Published** | **10** | **12** | **22** |
| Small fixes pending | 0 | 0 | 0 |
| Substantial rework pending | 0 | 0 | 0 |
| Not started | 0 | 0 | 0 |

**Patterns:**
- **pattern-02:** anti-join, conditional-aggregation, consecutive-dates, customers-without-orders, earliest-latest-transactions, find-duplicates, gaps-and-islands, hierarchical-queries, inactive-customers, latest-record-per-group.
- **pattern-03:** missing-records, month-over-month-growth, moving-average, nth-highest, pivot-report, remove-duplicates, running-total, second-highest, self-referencing, top-n-per-group, unmatched-records, year-over-year-growth.
- The 4 lessons in pattern-02 were already published and were not touched.

**Infrastructure:** no engine or page code changed. The pattern pages already had the format switcher and the "Coming soon" state. The registry glob, the `/handwritten/pattern/<ref>` route and the printed-source case for `pattern` already existed.

**Small fixes:** the reviewers' exact "wrong | right" text was used for each.

| Pattern | Fix |
|---|---|
| anti-join | A `WHERE` filter on the right side empties an anti-join (0 rows against products 6, 9, 17 and 46 when the filter is in `ON`). Only `IS NULL` on the join column gives the anti-join plan. |
| customers-without-orders | The printed `LEFT JOIN … o.order_id IS NULL` runs as a Hash Right Join plus a filter, not as an anti-join. |
| hierarchical-queries | The quoted error now reads "recursive query "org" column 5 …". |
| latest-record-per-group | `LIMIT` is not standard SQL; the standard form is `FETCH FIRST 1 ROW ONLY`. |
| self-referencing | The tie list in the pairs caption is complete. |
| year-over-year-growth | The shortened table no longer skips rows silently. |

**SQL testing:**
- Every runnable example is `run: "pglite"` and is re-run by the gate (`handwrittenNotes.test.ts`): 156 tests for pattern-02 and 160 for pattern-03, all passing.
- Every claim about site data and every captioned Northwind table was re-run in PGlite 0.5.10 (PostgreSQL 18.6) on the whole `public/data/northwind.sql`.
  - TP3 re-ran them, and HTP3 re-ran them again on its own, because the gate does not run captioned tables.
  - Destructive examples run inside `BEGIN … ROLLBACK` or on tables unique to the pattern.

**Site-data finding:** the site's Northwind has orders in only 12 of 36 months. Each affected pattern states this with real values:
- month-over-month `LAG` compares months 3–4 apart, and its self-join is NULL on every row;
- the "3-month" moving average spans 7–8 calendar months;
- the year-over-year same-month join is NULL on every row.

**Source issues:** 20 printed-pattern issues were added to `SOURCE_ISSUES.md` under "Round PR". The printed Markdown is unchanged.

### Existing rework: `note:recursive-cte`
- **Note:** "Recursive CTEs" (SQL theory note, module CTEs). Route `/notes/recursive-cte`; author TS2.
- **What the first review found (HTS2, round TN, [major]):** the note said employee 1 (Nancy) has a NULL `reports_to` in the site data. In `northwind.sql`, lines 719–722 set her manager to 2, so only Andrew Fuller (2) is NULL. The claim appeared in:
  - the setup;
  - a callout;
  - the levels diagram (`provenance: "real"`);
  - three outputs.
- **What TR1 changed (Sonnet):**
  - applied all 7 of HTS2's replacements: Nancy reports to 2 in the setup, the callout is removed, a caption is fixed, the levels diagram is redrawn from a real run (2; then 1, 3, 4, 5, 8; then 6, 7, 9), and the org, path and CYCLE outputs are corrected;
  - fixed one more error it found: the reports-of-2 walkthrough now says "1 and 3 to 9";
  - re-checked every other statement.
- **Independent review (HRC, Opus):** content and visual both **passed**.
  - Reviewed the whole note, not only the changes.
  - All 7 SQL outputs and the diagram values match a fresh run on the site data.
  - The 3 quoted error messages are word for word.
  - All 8 printed code blocks are verbatim.
  - The recursion semantics are correct.
- **Status:** **Published** locally. It is not committed or deployed; that needs the owner's approval.

### Library after round PR
The library has 505 sources:
- **353 published:** 330 before this round, plus 22 patterns and recursive-cte.
- **0 in review.**
- **152 not started:** all are Daily Lessons, which stay parked.

`npm run dual:status` reports 0 stale, 0 awaiting QA, 0 changes requested and 0 problems.

### Validation (real runs, 2026-12-20)
- **Passed:**
  - `tsc -b`, `lint`, `check:klib-index`, Python blocks and `check:content-registry`.
  - `build:site` with the production Supabase variables: 2329 pages prerendered, 2302 in the sitemap.
  - `check:prerender`.
  - `check:bundle` (budget ok).
- **Full vitest with TZ=UTC: 17,584 passed and 6 failed, with 5 unhandled errors.**
  - **`dualSwitcher`** was a real break caused by this round. Its fixture fell back to `pattern:anti-join` as "a printed source with no published note", and that pattern is now published. The fallback is now a pending Daily lesson, `day:d034`, with a comment explaining why. The test passes.
  - **Load timeouts:** `siteDailyPhase2Ui`, `siteHomeMotion`, `siteVisualTraceScale` and the `siteVisualEquivalencePython` a176 case timed out or found nothing under full-suite load. Each passed when re-run on its own: 70 of 70 for the first three, and 1 of 1 for a176.
  - **`siteVisualCoverage`** flags 45 untracked content files: 22 pattern files, 22 generated `hw-pattern--*.json` and `hw-note--recursive-cte.json`. It passes once they are tracked, as in round TN. No commit was made, because the brief does not authorize one.
  - **The 5 unhandled errors** were logged by the same load-heavy files. They are not separate failures.
- **Backend pytest** did not run locally, because the local `.venv-daily` has no `sqlglot`. No backend file changed.
- **Per batch:**
  - The gate, the static and PDF checks, and the DOM-only scans at 390 px and 1280 px, light and dark, were clean for every batch, fix set and the rework.
  - The scans wrote 0 PNG files.

### Technical issues and blockers
- **Blockers:** none for content.
- **Release:** commit, push and deploy need the owner's approval; the brief does not authorize them.
- **Still open:**
  - The shared PGlite runner still leaks temp tables between notes. Patterns use table names unique to each pattern.
  - The published guides `exists-vs-in` and `self-join` may still repeat the wrong Nancy-NULL claim. This is outside round PR and was not checked.
- **Not verified:** pixel-level rendering (no screenshots, by rule), browsers other than Chromium, and real Supabase sync.

### Git status (worktree `sql-practice-platform-dualformat`, branch `feature/dual-format-library`, HEAD `dd23ae8`, nothing committed)
- **Modified:** `handwritten/note/recursive-cte.ts`, `test/dualSwitcher.test.tsx`, `klib/generated/{dual,dual-progress,dual-progress-internal,sql}.json`, `docs/dual-format/{PARKED,SOURCE_ISSUES}.md`, `inventory.json`, `DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md` and both execution reports.
- **New:**
  - `handwritten/pattern/*.ts` (22);
  - `klib/generated/hw-pattern--*.json` (22) and `hw-note--recursive-cte.json`;
  - `docs/dual-format/PATTERNS_ROUND.md`;
  - the round PR reports and QA JSON in `docs/dual-format/qa/tn/`.
- **Left out of any commit, as before:** the older untracked QA specs and tests (Dec 15–18), `qa/screens/`, and local reruns of `qa/*-pdf.json`.

### Release approval (2026-12-20)
- The owner replied "deploy it once done" to the round PR summary. That approves the commit, the push to `main` and the deploy.
- After staging the 88 round PR files, `siteVisualCoverage` and `dualSwitcher` passed 25 of 25.

### Release (2026-12-20)
- **Commit:** `2e18c19` on `main`, 88 files, fast-forward from `dd23ae8`. The secrets hook did not block it.
- **Deploy:** run 50585614349 succeeded.
- **Live check (dataforge.dataforge-learn.workers.dev), over HTTP:**
  - `/` returns 200.
  - `/patterns/anti-join`, `/patterns/remove-duplicates` and `/patterns/year-over-year-growth` return 200 and link to their handwritten pages.
  - `/handwritten/pattern/{anti-join,gaps-and-islands,self-referencing,year-over-year-growth}` return 200 with the right h1.
  - The anti-join fix text is live.
  - `/notes/recursive-cte` now links to `/handwritten/note/recursive-cte`, which returns 200 with the corrected content.
  - The pending Daily lesson `/daily/day/34` still shows "Coming soon" and has no handwritten link.
- **Not verified:** real Supabase sync, browsers other than Chromium, and screenshots (by rule).
