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
