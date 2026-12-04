# Phase 4d triage (everything except the Theme Studio and Motion Studio)

Source: worktree `sql-practice-platform-phase4d`, branch `phase4d/theme-motion-studio`, base `e517704`, about 636 uncommitted files (124 modified, 512 untracked). Target: this branch (`triage/4d-rest`, from `origin/main` 508713e, which ships Phase 4B "the forged ledger"). The two Studios are being ported separately to `sql-practice-platform-studios` and are out of scope here.

Phase 4d was built on the navy/teal look that Phase 4B replaced. Its page redesigns therefore do not apply to main. This document records what was classified, what was ported, what was dropped, and where everything that was not committed lives.

## Classification

| Group (4d files) | Class | Decision | Why |
| --- | --- | --- | --- |
| Home: `HomePage`, `home/*` (hero, QueryLab, LearningPath, NextSteps, TopicIndex, sections, `home.css`), removal of HeroPipeline, ConceptBubbles, StickerWall | a | Drop | Page redesign. 4B ships its own home. |
| Shell: `SiteLayout` header/footer/Appearance menu, `AppSidebar` sliding marker and icons, `nav.css`, `SiteFooter`, `AppearanceMenu`, `popover.tsx` | a | Drop (look); port the keyboard behaviour | The look is superseded. The roving focus and the drawer focus trap are independent of the look and were ported. The Appearance menu and Studio links depend on the Studios. |
| Dashboard: `ProgressLedger`, `dashLedger`, `WeekBars`, `DashMotion`, `ledger.css`, `LearnPages` edits | a | Drop | Page redesign. 4B already redesigned the dashboard. |
| Learning workspaces (agent E): `ResultsPanel` row arrival and diff note, `ExecChip`, Python state chip and error banner, `cellChange.css`, original-visualizer step animations, Daily `Meter` and sticky step strip, Projects progress rail, story rail, `OutputBlock`, CSS confetti | a | Drop | Presentation and motion polish built on the old look and, in part, on the Motion Studio profile. 4B's `ResultsPanel` already shows the verdict with icon plus text, so the emoji fix is moot. The original SQL visualizer is not touched on purpose. |
| Token sweep: `text-white` to `text-on-accent`, `bg-black` to `bg-scrim`, amber/rose to tokens, `site.css`, `tailwind.config.js`, `tokens.css`, `monacoTheme`, `chartTheme.css`, `chartColors`, `theme-exempt` comments | a | Drop, hand to the Studios | Written against the navy/teal tokens. The derived-token system belongs to the Theme Studio. |
| Contrast fixes F7, F8, F10, F11 | a | Drop | Tuned to teal on navy. Checked against main: `accent-dim/60`, `opacity-70` chip counts and the ink-faint-on-tint cases do not exist in 4B code. `.btn-primary` (legacy local app only) is listed below. |
| `useGsapContext` finished-tween check (BL-1) | b | Port | Real bug, independent of the look. The hunk is byte-identical to the one in the studios worktree (verified with `git merge-file`: clean merge, result equals the studios file). |
| `Bubble` focus tracking (BL-6) | b | Port | Real keyboard bug (focus fell to `<body>`). `Bubble` has no consumer on main today, so this is latent. Test included. |
| Sidebar roving tabindex, `navFocus.ts`, `activeItem()` | b | Port, 4B markup | One tab stop for the sidebar, arrows, Home and End. No visual change. |
| Mobile drawer modal focus (Tab trap, Close button, focus returns to the menu button), `<main tabIndex=-1>` for the skip link | b | Port, 4B tokens | Independent of the look. |
| Onboarding focus restore (F1) | b | Port | Dismissing the welcome card dropped focus to `<body>`. |
| Daily screen-reader states (requirement rows "Done:" or "To do:", day list status, step done) | b | Port (small) | The icons are `aria-hidden`, so the state was invisible to a screen reader. |
| `build-site.mjs` `DF_DIST`, `serve-dist.mjs` re-reads `_headers`, `.gitignore` for `dist-site-*` | b | Port | Tooling. Parallel private builds, and no stale CSP hash after a rebuild. |
| `scripts/qa/{lib,sweep,a11y,perf,perf-table,reduced-motion,contrast}.mjs` | b | Port | Generic route sweep, a11y, perf and contrast audits. Studio rows degrade to "N/A". |
| `scripts/qa/{persistence,motion-locks,keyboard,shots}.mjs` | b (Studios) | Not ported | They test Studio storage and controls, or the 4d sidebar and popover. List for the coordinator. |
| `useReveal`, `revealObserver`, `useParallax`, `useCursorSpotlight`, `AnimatedBackdrop`, `check-motion-wiring`, `check-theme-tokens`, Studio e2e specs, `motion-studio/**`, `theme/**` | b (Studios) | Not ported | Already present in `sql-practice-platform-studios`, or Studio-only. |
| `e2e/home-nav.spec.ts`, `e2e/learning-workspaces-e.spec.ts`, the `ux-redesign.spec.ts` edit | a | Drop | They assert the 4d home and workspaces. |
| Hydration determinism of home and dashboard (418) | a | Drop | D could not reproduce it either. Re-checked on the main build: see Evidence. |
| Metric-matched Inter and JetBrains Mono fallback fonts (CLS at the web-font swap) | b (Studios) | List only | Lives in `tokens.css`, a Studio file, and is tuned to the old font stacks. Needs re-measuring against 4B's fonts. |
| `docs/roadmap/PHASE4D_{BRIEF,CONTRACT,A..F_NOTES}.md` | c | Archived in `docs/roadmap/archive-4d/` | With a header saying the direction was not shipped. |
| `docs/DATAFORGE_DESIGN_SYSTEM.md`, `DATAFORGE_MOTION_SYSTEM.md`, `PHASE4D_STUDIO_KIT.md` | c | Not committed here | Describe the Studio token and motion architecture, not main. They belong to the Studios port. Kept in the archive below. |
| `docs/audit/**` (28 JSON files, 387 files with screenshots, 139 MB), `frontend/bl1-*.png` | c | Not committed | Raw audit dumps and screenshots. Private. |

## What was ported (files)

* `frontend/src/site/components/AppSidebar.tsx`, `lib/navFocus.ts`, `lib/navigation.ts` (`activeItem`), test `siteNavFocus.test.tsx`.
* `frontend/src/site/components/SiteLayout.tsx` (drawer uses `useModalFocus`, Close button, focus on open and on close, `main` focusable).
* `frontend/src/site/help/Onboarding.tsx`, `components/anim/Bubble.tsx` with `siteBubbleFocus.test.tsx`, `lib/anim/useGsapContext.ts` with a new case in `siteAnimFixes.test.tsx`.
* `pages/DailyPages.tsx`, `components/daily/LessonUi.tsx`, `components/daily/LessonWorkspace.tsx`, with `siteDailyA11yStates.test.tsx` and one added assertion in `siteLessonWorkspace.test.tsx`.
* `frontend/scripts/build-site.mjs`, `serve-dist.mjs`, `frontend/scripts/qa/*`, `.gitignore`.

No existing test was changed except that one added assertion (additive). An earlier draft inserted an attribute between `data-nav-group` and `data-active` and broke `siteNav.test.tsx`; the markup was reordered rather than the test edited.

## Needs the Studios port (for the coordinator)

* The Appearance menu, the two Studio links in the sidebar and the drawer, and `APPEARANCE_LINKS` in `navigation.ts`.
* `html[data-df-fx-hover="off"]` rules, the `:root[data-df-motion="reduce"]` twins in `site.css` (F12), `.btn-primary` `text-on-accent` in `src/index.css` (F10, legacy app only), chart colours from `--chart-*` (`chartTheme.css`, `chartColors.ts`), Monaco theme hookup.
* QA scripts `persistence`, `motion-locks`, `keyboard`, `shots`.
* Font fallback `@font-face` blocks (re-measure CLS with 4B fonts).
* Open 4d findings still unfixed: form control borders about 1.2:1 (BL-8), home links under 24 px target size.

## Where the unshipped work lives

Nothing was deleted from the source worktree. A copy is kept outside every worktree in `/Users/subramanyaacharya/Downloads/project/_phase4d-archive/`: the full tracked diff against e517704 (`phase4d-tracked-changes-vs-e517704.patch`), the untracked code and docs (`phase4d-untracked-code-and-docs.tgz`), the audit JSON and screenshots (`phase4d-audit-and-screenshots.tgz`), and file lists. It is not in git on purpose.

## Evidence

* `npx tsc --noEmit -p tsconfig.json` and `npx eslint src`: clean.
* Targeted Vitest (`TZ=UTC`, 2 threads): the new and changed tests (`siteNavFocus` 6, `siteBubbleFocus` 2, `siteAnimFixes` 3, `siteDailyA11yStates` 1, `siteLessonWorkspace` 11) and 23 existing files that touch the layout, sidebar, help, daily, anim and visual code (223 tests): all pass.
* Full Vitest (`TZ=UTC`, `DAILY_PYTHON` set): 234 files, 9336 passed, 10 skipped, 0 failed. None of the known load-only failures appeared.
* Private build `DF_DIST=dist-site-4drest node scripts/build-site.mjs`: 1159 pages prerendered, served on port 5561 (removed afterwards; `dist-site` was never written).
* Real Chrome (Playwright, `channel: "chrome"`, `serviceWorkers: "block"`), 1440x900 and 390x844, on `/`, `/dashboard`, `/notes`, `/daily/day/3`, `/questions`: 10 of 10 loads with no page errors (so the dashboard 418 from the 4d notes does not occur on main).
* Keyboard checks on that build (all pass): the sidebar has exactly one tab stop and it is the current page; Tab crosses the sidebar in one press; ArrowDown, End and Home move between rows; the mobile drawer puts focus on Close, keeps Tab inside it for 70 presses, and Escape returns focus to the menu button; dismissing the welcome card leaves focus on `<main>`, not `<body>`.
* Ported QA scripts run against the build: sweep (mobile) 68 routes, 0 problems, all 200; a11y 12 of 12 routes ok; reduced motion 10 of 10 routes with 0 running animations and 0 transforms.
* Screenshots read: mobile drawer (Menu heading and Close button, 4B look), desktop sidebar with focus ring, `/daily/day/3`. Scratch path: `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/4drest/shots/`.

Not verified: Firefox and WebKit, real touch, screen reader speech.
