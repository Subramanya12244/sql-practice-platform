# DataForge Phase 7: career readiness (implementation plan)

Status: plan only. Not started, and not to be started until Phase 6 is completed, integrated and approved. It builds on the Phase 5 learner model and the Phase 6 content (datasets, case studies, debugging challenges, capstones). All activity records evidence through `lib/learning/*`; there is no second assessment, mastery or progress system.

## 1. Goal and non-goals

Give learners transparent, evidence-based preparation for SQL and data roles: interview practice under realistic conditions, debugging practice, role assessments and a verified portfolio.

Non-goals and hard rules:
- DataForge never claims a learner is "job-ready" because they finished content. Every verdict names its criteria and the evidence behind them, and says what is not measured.
- No payments, subscriptions, advertising, paid AI, or external AI services.
- No fabricated scores; no hardcoded percentages; assessment items are executed and graded by real code.

## 2. What already exists

| Feature | Existing | Gap |
| --- | --- | --- |
| Mock interviews | `MockInterviewPage`, `mock.ts`, `mockReport.ts` (per-topic, quality notes, revision areas), SQL only, timed, level chosen by the user | Not adaptive; no performance history page; no Python/ETL interviews |
| Readiness | `readiness.ts` (SQL only, 5 weighted dimensions, minimum evidence per topic, levels Strong/Developing) | Own scale, separate from the six mastery states; Python/Pandas/ETL not included |
| Assessments | Phase 5 `/assessment/practice` (topic-wise, adaptive, SQL and Python); server-graded assessments (Supabase, migration 011) | No role-specific blueprints; server results not in mastery |
| Interview answers | `career.ts` answer practice with spaced review (`Progress.answers`) | Not linked to assessments |
| Planner and career pages | `plannerWeek.ts`, `CareerPages`, company-type prep, resume builder (`resume.ts`) | Not evidence-driven by role |
| Portfolio | `portfolioExport.ts`, `PortfolioExportPage`, projects status and review | No public shareable page; no verified-skills section |
| Debugging | Phase 6 debugging challenges (planned) | Not an arena with timing and history |

## 3. Design principles

1. One evidence pipeline: every item answered writes attempt events (and `assess` events for assessments); results are derived, never stored as scores.
2. Role blueprints are data: a blueprint lists topics, difficulty mix, item counts, time limits, and the pass criteria per section with their rationale. Criteria are constants shown to the learner.
3. A readiness statement is a table of criteria with met/not met and the evidence, never a single score. Below minimum evidence it says "not enough evidence".
4. Honest limits shown on every readiness view: what DataForge cannot measure (communication, system design depth, domain knowledge, live pair programming).
5. Reuse: assessment engine (`assess.ts`), mastery model, recommendations, hints (disabled in timed interviews, available in practice), revision (`dueItems`), portfolio and project status.

## 4. Workstreams

### 7.1 SQL Interview Arena
Topic-based interview questions (reuse the 150 questions plus Phase 6 case-study tasks tagged as interview-grade), difficulty progression via `nextDifficulty`, timed rounds (single question timers and full-round timers), real query execution on PGlite, explanation after the attempt (item's own explanation), performance history (rounds taken, per-topic accuracy trend from events, time per difficulty vs target), review of missed items feeding the Mistake Notebook and revision. Replaces or wraps the existing mock interview so there is one interview flow; `mock.ts` history stays readable.

### 7.2 Python Debugging Arena
Broken scripts (from Phase 6 debugging challenges plus new ones), error identification step (the learner chooses the root cause category before fixing, graded against the authored answer), code correction executed on Pyodide with hidden tests, output validation, explanation of root causes, time limits optional, history by error category (feeds repeated-mistake detection).

### 7.3 Data Analyst Assessment
Blueprint: SQL (business queries on a Phase 6 dataset), Python and Pandas (cleaning and aggregation), data interpretation (questions answered from a displayed result set or chart, graded against computed answers, no free-text grading), analytical reasoning (choose and justify a metric from options with authored rationales). Sections have separate pass criteria; the report lists section results, topic breakdown, missed concepts, recommended next steps.

### 7.4 Data Engineer Assessment
Blueprint: SQL (modelling, window functions, performance reasoning with EXPLAIN reading), Python (ETL functions), ETL execution (run a small pipeline in the Phase 6 playground against a validator), database fundamentals (constraints, normalisation, transactions as executable scenarios), data validation (write rules that catch injected faults), pipeline design (ordering and failure-handling choices graded against authored rubrics of checkable decisions, not essays).

### 7.5 Portfolio builder
Collect completed capstones and projects (status derived with the existing completion rule and review status), show descriptions, technologies, verified completion (automated validators passed, with dates and attempt counts), highlighted skills from the mastery model (states with the criteria met), and assessment results as dated records. Output: a shareable static page and an export (HTML and print-to-PDF), generated client-side from the learner's data; sharing means an exported file or an opt-in public page (needs an owner decision on hosting and privacy). Never includes code or answers by default; the learner chooses what to include. A "verified" badge only for items passing automated validators; self-checked items are labelled as self-reported.

## 5. Data and storage

- Additive: blueprint definitions as content; results as `assess` events plus compact history entries (capped); portfolio selections as one small additive record. No change to existing keys. Any server persistence (shareable portfolio, assessment attempts) needs a migration the owner applies; none is required for a local-only first release.
- Quota: use the compact/capped storage mitigation decided in Phase 5/6 before adding records.

## 6. Phasing

| Stage | Deliverable |
| --- | --- |
| 0 | Contract: blueprint format, criteria format, readiness statement model, event/ref extensions; decide fate of old `readiness.ts` (it must not remain a second scale: map it to the criteria table) |
| 1 | SQL Interview Arena (adapts mock interview, history) |
| 2 | Python Debugging Arena |
| 3 | Data Analyst and Data Engineer assessments (blueprints, item content with verification, reports) |
| 4 | Portfolio builder and export |
| 5 | Integration: dashboard rows, recommendations, readiness criteria views, revision hooks |
| 6 | Independent review and QA, report |

Agents follow the Phase 5 pattern: contract first, one owner per concern, reviewer after integration, QA last.

## 7. Acceptance criteria

- Every assessment item runs real code with a validator that fails wrong answers (negative tests); no simulated results.
- Readiness views show criteria with evidence and the minimum-evidence rule; no single opaque score; limits statement present.
- Timed modes: timer accuracy tests, not-reached versus wrong handled, reload mid-run resumes, double-submit safe.
- Interview history and trends computed from events; results survive reload and sync as events do.
- Portfolio export includes only verified or clearly self-reported items, never solutions unless selected, works offline, prints well.
- Existing flows preserved (mock interview history, answer practice, resume, routes, saved progress, Phase 5 behaviour).
- Lint, types, production build, prerender, unit, integration and browser tests executed and reported honestly.

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Overclaiming readiness | Criteria tables, evidence minimums, limits statement, review wording with the owner |
| Item content volume and correctness | Verification by execution only, negative tests, quality gate on hints and explanations |
| Subjective sections (design, reasoning) | Only checkable decisions with authored rationales; no free-text auto-grading |
| Two readiness scales | Retire the old scale into the criteria table in stage 0 |
| Privacy of a shareable portfolio | Local export first; public page only with an explicit owner decision |
| Time-limit fairness on slow devices | Timer on active time with the existing heartbeat rules; show device-speed caveat |

## 9. Decisions needed from the owner before starting

1. Phase 6 approved, built and deployed.
2. Wording and limits for readiness statements.
3. Local export only, or an opt-in public portfolio page (hosting, privacy, moderation).
4. Whether server-graded assessments (Supabase) should become the interview source for integrity, or stay client-run.
