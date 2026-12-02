# Phase 4 (motion and interaction experience): shared contract

Coordinator document for the Phase 4 implementation agents. Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-phase4`, branch `phase4/motion-experience`, base `origin/main` `5e579ef` (Phase 3 is deployed). Frontend in `frontend/` (`npm ci` done, real `node_modules`).

## The owner's brief (verbatim intent)

Reference for interaction language only: https://www.awwwards.com/sites/chande-bootcamp-2026 (its listed elements: bubble hover, sticker wall, image/gallery scroll, interactive navigation, footer interaction, event agenda, WebGL). Do NOT copy its branding, copy, assets or layouts. Translate the language into DataForge's own identity (the anvil-of-rows brand, the existing colour tokens and type) as a premium developer-learning platform. NOT a conventional 3D dashboard.

Prioritise: (1) scroll-driven storytelling with GSAP and ScrollTrigger; (2) interactive bubble-hover for SQL, Python and Data Engineering concepts; (3) animated typography and section transitions; (4) horizontal scrolling project galleries; (5) sticker-wall-style learning elements; (6) smooth navigation transitions; (7) animated learning milestones and progress connections; (8) interactive SVG data pipelines; (9) layered 2.5D cards with pointer-responsive depth; (10) selective WebGL/Three.js only where it genuinely improves the experience (default: none; justify any use in the report, with a static fallback).

By route: Home (immersive intro, scroll story, typography); Dashboard (floating progress cards, bubbles, animated statistics); SQL Practice (polished query-execution transitions; the original visualizer `VizViewClassic` keeps its behaviour); SQL Problems list (interactive question cards, animated progress feedback); Python Practice (smooth editor/output/feedback transitions); Daily Learning (animated journey and milestone reveals); Project Lab (horizontal gallery, interactive data-pipeline SVG); Navigation (smooth transitions, responsive animated menus).

## Non-negotiable principles

- High intensity only during meaningful interactions. No constant background animation; nothing loops except a loading cue that stops.
- Scroll animations never trap or hijack scrolling: native scroll only (no smooth-scroll library, no scroll-jacking, no `overflow:hidden` pinning of the whole page for long). Pinned sections are short, and the page below stays reachable with keyboard, wheel, touch, and Page Down.
- Every animation is interruptible (user input cancels or reverses it; never blocks input).
- No forced horizontal scrolling on mobile: horizontal galleries become vertical stacks or native swipe carousels with no scroll-jacking below a breakpoint.
- `prefers-reduced-motion: reduce`: no scroll-linked or pointer-linked motion, no entrance choreography; content is simply present. Also an in-app "Reduce motion" switch if one exists (check Settings; if absent, add one in Settings only).
- Every pointer-only interaction has a keyboard / touch alternative with the same information (focus = hover, tap = hover, visible focus ring).
- Animate `transform` and `opacity` only (plus `clip-path`/`filter` only for a few, measured, short effects). No layout-thrashing properties, no animating `width/height/top/left`.
- Pause hidden animations (IntersectionObserver, `document.hidden`) and release resources (kill ScrollTriggers/timelines on unmount, `gsap.context().revert()`, dispose any WebGL context).
- No content is hidden until JS runs: server-rendered HTML must be fully readable and in its final layout. Initial states are applied by JS after hydration only, and only on elements below the fold or in an intro that tolerates it. No hydration mismatches (UX-001 lesson: nothing date- or viewport-dependent in the first render).
- Performance budgets: GSAP and ScrollTrigger and any Three.js are loaded lazily (dynamic `import()`), never in the initial/entry chunk and never for a visitor with reduced motion. Measure before and after (see Baseline); do not regress LCP/CLS/TBT on any route beyond a small margin and report the numbers. Keep PGlite and Pyodide execution responsive (no long main-thread animation work while a query or Python run is in progress; animations pause or simplify then).
- Static fallbacks everywhere (reduced motion, no JS, WebGL unavailable, low-end device).

## Preserve (hard)

Routes and slugs, learner progress and its storage format, the Phase 1-3 behaviour (sync safety, statistics rules, answer checking), the original SQL Practice visualizer `VizViewClassic` (wrapper-level transitions only; its steps, data and test ids unchanged), existing tests (do not edit an existing test to make it pass; if a change is intentional, update it and say so). The existing motion token set (`lib/motion.ts` = Tailwind durations = `site.css --motion-*`, kept equal by a unit test) stays valid for existing UI; add a separate "cinematic" tier for the new scenes rather than changing existing tokens.

## Rules for agents

1. TDD where it makes sense (logic: reduced-motion gating, loaders, disposal, fallbacks, ordering, a11y alternatives). Visual work is verified in a real browser: screenshots at 1440x900 and 390x844, with and without reduced motion, and a short written note per route of what you saw. A "looks fine" claim needs a screenshot path.
2. No git write commands (no add, commit, push, merge, rebase, reset, checkout, switch, stash, clean, worktree, branch). No deploy. No Supabase calls. Never open `.env`; never print secrets.
3. Dependencies: `gsap` (exact 3.15.1, the no-charge standard licence, includes ScrollTrigger) is approved, installed by the foundation agent only; `three` (exact 0.187.0) is approved only if a scene is justified. Nothing else without telling the coordinator.
4. Ownership below. Do not edit another agent's files; if you must, stop and report to the coordinator. Shared files (`site.css`, `routes.tsx`, `SiteLayout.tsx`) are owned as listed; put your styles in your own new CSS file imported by your own component, not in `site.css`.
5. Targeted tests only: `cd frontend && TZ=UTC DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python npx vitest run <files>`; never the whole suite. `npx tsc --noEmit -p tsconfig.json`; `npx eslint <files>`. Known environmental failure: `siteVisualCoverageWorkspace` (Node 22.15 cannot import `.ts` scripts). Playwright: `--output=<private dir under scratchpad>`, system Chrome (`channel: "chrome"`), `serviceWorkers: "block"`, serve the production build with `node scripts/serve-dist.mjs --port <port>` (not `vite preview`); dev servers `cd frontend && npx vite --config vite.site.config.ts --port <port> --strictPort`; stop servers at the end. Ports: F 5411, H 5412, D 5413, P 5414, L 5415, N 5416.
6. Write files early and often (a rate limit must not lose work). Final message: files changed, what each does, measured numbers (bundle, LCP/CLS/TBT or frame times), screenshots, what could not be verified, what another agent must know. Be factual; do not claim "smooth" without a measurement.

## Baseline (foundation agent produces `docs/roadmap/PHASE4_BASELINE.md` before any visual change)

Production build bundle sizes (entry chunk raw/gzip: currently `site-*.js` 3.57 MB raw / 1.09 MB gzip, UX-006); per-route Lighthouse-style metrics (LCP, CLS, TBT, total JS transferred) for `/`, `/dashboard`, `/questions`, `/questions/q01-product-revenue`, `/practice/python/chunk-generator`, `/daily`, `/projects` at desktop and mobile throttled profiles (use `lighthouse` via npx if it can run offline from cache, else Playwright tracing: PerformanceObserver for LCP/CLS/longtask, plus a scripted scroll/hover frame-time sample). Note the known open item: `/daily` frame interval p95 33 ms in a scripted hover+scroll sweep before Phase 4. The same script is re-run after, on the same machine, with the user's own browser load noted.

## Ownership and sequence

Stage 1 (alone): **F foundation**. Stage 2 (parallel, after F finishes and the coordinator reviews): H, D, P, L, N.

| Agent | Scope | Files |
| --- | --- | --- |
| F: foundation | gsap dependency; `lib/anim/` (lazy GSAP loader, `useReducedMotionGate`, visibility/inView pause, `useGsapContext` with cleanup, pointer-depth hook, bubble/sticker/pipeline primitives with keyboard and touch alternatives, cinematic token tier, in-app Reduce motion switch if missing); the baseline doc; a measurement script `frontend/scripts/measure-motion.mjs`; unit tests `siteAnim*.test.ts(x)`; a `/design-lab`-style hidden page is NOT allowed in production routes (use a dev-only harness under `frontend/e2e` or the scratchpad) | `frontend/src/site/lib/anim/**`, `frontend/src/site/components/anim/**`, `frontend/src/site/styles/anim.css`, `package.json` + lock, `docs/roadmap/PHASE4_*.md`, scripts, tests |
| H: home | `/` intro, scroll story, animated typography, concept bubbles (SQL / Python / Data Engineering), sticker-wall learning elements | `pages/HomePage.tsx` and new `components/home/**` |
| D: dashboard and daily | `/dashboard` floating progress cards, bubbles, animated statistics; `/daily` animated journey, milestone reveals, progress connections | the dashboard and daily pages/components and new files under `components/dash/**`, `components/daily-motion/**` |
| P: practice | SQL Practice query-run transitions (wrapper level around `VizViewClassic`, results, errors), SQL question list (`/questions`) interactive cards and progress feedback, Python practice editor/output/feedback transitions | `QuestionsPage.tsx`, `QuestionPage.tsx` (wrapper-level only), `PracticePanel.tsx` (transitions only), `PythonPracticePages.tsx` (transitions only), new `components/practice-motion/**` |
| L: project lab | `/projects` horizontal gallery (mobile: native swipe or stack), interactive SVG data pipeline for each project, layered 2.5D cards | `ProjectsPages.tsx`, new `components/projects-motion/**` |
| N: navigation | `SiteLayout.tsx` route transitions (interruptible, no blocked input, focus management preserved), animated responsive menu, search dialog transition; UX-004/UX-005/UX-014 only if they sit in files you touch (focus trap, Escape, restore focus) | `components/SiteLayout.tsx`, nav components, `routes.tsx` (only if needed for transitions) |

Roadmap section 4 items (UX-001, UX-002, UX-004 to UX-016) are a separate track: not in this contract unless named above. Do not mix them in.

## Definition of done

Per route: screenshots (desktop, mobile, reduced motion), measurement before/after, reduced-motion and keyboard check, no console errors, no hydration errors, no horizontal page overflow at 390 px, tests for the logic, tsc and eslint clean for owned files.
