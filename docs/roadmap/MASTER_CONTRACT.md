# Master product audit and polish: coordination contract

Owner brief: "DATAFORGE — MASTER PRODUCT AUDIT, UX IMPROVEMENT & RELEASE READINESS" (2026-12-06).

## Where the work happens

- Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-master`.
- Branch: `master/product-polish`.
- Base: `b5d2019`, which is production `main` (`5098669`) plus the Phase 6 QA notes.
- Live site: https://dataforge.dataforge-learn.workers.dev. It runs this exact code, minus that one docs commit.

## Hard rules for every agent

1. Do not commit, push, merge, rebase or deploy. Never use `git stash`. Never touch another worktree. The coordinator integrates.
2. Do not delete features, duplicate existing functionality, invent content (datasets, questions, schemas, results), or ship placeholders as complete. Do not add paid APIs or AI integrations.
3. Preserve the original SQL Practice Visualizer:
   - Do not turn it into SQL Cinema.
   - Do not change SQL Problems for a visualizer task.
   - See `docs/SQL_PRACTICE_ORIGINAL_VISUALIZER_RESTORATION.md` and `docs/SQL_VISUALIZER_ORIGINAL_ARCHITECTURE.md`.
4. Preserve user progress, saved theme and motion preferences, auth and sync:
   - Storage keys and event formats stay readable.
   - Any migration must be additive.
5. Keep every existing route and deep link working.
6. Do not report anything as passing unless you ran it. Quote the command and the result.
7. Privacy:
   - No personal data in requests to outside services.
   - Do not create accounts on the live site.
   - Live checks are read-only: anonymous browsing, light traffic.
8. Machine load: up to six agents share one laptop.
   - Run targeted tests only: `TZ=UTC npx vitest run <files>`.
   - Never run the full vitest suite or the full Playwright suite; agent F and the coordinator own those.
   - For private builds use `DF_DIST=dist-site-m<letter>`. Delete them when done.
   - Python tests: `DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python`.
   - Two Daily tests fail with that venv on every tree (a107 i1 and d062 ex2): known, not yours.
9. Usage limits: if you are cut off, the coordinator resumes you. Keep your notes file current so nothing is lost.

## Stage 1: audit (read-only)

- Each agent writes only `docs/audit-master/<LETTER>_FINDINGS.md`.
- Do not change source files in stage 1.
- Treat earlier reports and memory as leads to verify, not facts.

Findings format:

- One table row per finding.
- `ID` (for example A-07) | Module | Severity (Blocker / High / Medium / Low) | Finding | Evidence | Root cause | Recommended fix | Files | Effort (S/M/L) | Overlaps.
- Evidence is a file:line, or a live URL plus what you observed.
- Overlaps names any other agent's area the fix touches.

End the file with three sections:

1. **Already done:** what the brief asks for that already exists and works, with evidence.
2. **Stage 2 proposal:** the fixes you would implement, in priority order, and the exact files you need to own.
3. **Open questions for the owner:** only real decisions.

## Areas

- **A. Content accuracy and curriculum consistency.**
  - Every count shown anywhere (home, nav descriptions, hubs, page headers, meta descriptions) against the real records.
  - The source of truth per content category, and any existing registry.
  - Daily Learning: the 90-day common curriculum, the Analyst and Engineer paths, and the 180 vs 270 figures.
  - SQL questions, Python, pandas and NumPy exercises, notes, cheat sheets, mind maps, flashcards, interview content, Visual Notes, projects and datasets.
  - Available vs published vs completed vs planned.
- **B. Navigation, homepage and first-time experience.**
  - Six destinations, contextual navigation, breadcrumbs, mobile navigation, footer.
  - The homepage message, CTAs and demos.
  - First-time onboarding (choose a goal, the first lesson, the first exercise).
  - Returning-user Continue Learning, and the dashboard entry point.
- **C. Learning experience and SQL/Python integration.**
  - Daily Learning lesson flow.
  - SQL practice discovery, filters, prerequisites, feedback, reference comparison and the original visualizer.
  - Python, pandas and NumPy practice (Pyodide, expected output, feedback).
  - The loop: mistakes, then revision, then mastery.
  - Assessments and flashcards.
- **D. Visual Notes and study materials.**
  - Dataset and problem note completeness and accuracy.
  - The sketchnote design, animation controls, motion settings and reduced motion.
  - Downloads: single PDF, dataset and topic collections, multi-select, combined book, ZIP, preview, progress and error states. PDFs come from structured content, not screenshots.
  - `/study-notes`, SQL notes, cheat sheets and mind maps as study materials.
- **E. Projects Lab, Labs and career readiness.**
  - Projects: business problem, requirements, dataset, architecture, steps, outputs, skills, completion criteria, summary, and honest completion.
  - Datasets, case studies, ETL, data quality and debugging, plus the pipeline.
  - Portfolio and portfolio export.
  - Career, interview preparation and readiness.
- **F. Performance, accessibility, reliability, data safety, Theme Studio and release QA.**
  - Bundle and route chunks, lazy loading, rerenders and export memory.
  - Error boundaries, chunk and CDN failures, retries, empty and loading states.
  - Local persistence, Supabase sync, conflicts, sign-out under sync failure, secrets in frontend code.
  - Keyboard, focus, labels, contrast, reduced motion.
  - Theme Studio and Motion Studio against the brief:
    - presets: original orange/black, Arctic Light, custom palettes;
    - fonts;
    - motion levels and toggles;
    - design-token consistency across modules.
  - An inventory of the existing automated tests and what each covers.
