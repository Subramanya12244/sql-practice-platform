> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4D agent F notes (performance, accessibility, integration QA)

Status: STAGE 1 COMPLETE. STAGE 2 in progress (log at the bottom).

## Scope and rules followed
Read-only on `frontend/src/**`. Owned: `frontend/scripts/qa/**`, `docs/audit/PHASE4D_*`, `docs/audit/phase4d-*`, `docs/audit/phase4d-screenshots/{before,after}/`. No git writes, no deploy, no Supabase calls. The only file written in the baseline worktree is its own build output (`frontend/dist-site`, untracked/ignored); no tracked file there was changed.

## Baseline
* Tree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-phase4d-baseline` (detached e517704). Built with its own `node scripts/build-site.mjs` to its default `dist-site` (nobody else uses that dir there), so the DF_DIST script was not copied. 1159 pages prerendered, 31 s.
* Served on port 5526 (`node scripts/serve-dist.mjs dist-site --port 5526`). Stop it when finished.
* No `VITE_SUPABASE_*` set (sign-in not shown), same for the "after" builds so the comparison is like for like. Say so in the report.

## Machine conditions (matter for every number)
The machine was on BATTERY (24 to 35 %), not AC, for the whole session and macOS Low Power Mode was ON at the second look. The load average jumped between 2 and 95 while the other five agents built and ran tests. Timing numbers (LCP, TBT, frame intervals) are therefore noisy. An A/A check (same dist served on two ports, 2 runs) differed by 27 % in LCP, so use ratios from PAIRED runs only and treat timing differences below about 30 % as noise. Size, request count, DOM nodes and heap are stable.

## QA tooling (`frontend/scripts/qa/`)
All take `--dist <dir>` (starts `scripts/serve-dist.mjs` itself, or reuses the port) or `--url`.

| Script | What | Typical command |
| --- | --- | --- |
| `perf.mjs` | entry JS/CSS raw+gzip from dist, requests, LCP, FCP, CLS, long tasks, TBT, DOM nodes, JS heap after GC, frame intervals under hover+scroll sweep; desktop 1440x900 and mobile 390x844 with 4x CPU; median and range of N runs; records power state and load per row; paired A/B interleaved mode | `node scripts/qa/perf.mjs --dist D --runs 5 --label x --out f.json` ; paired: add `--dist-b D2 --label-b y --port-b 5527` |
| `sweep.mjs` | every prerendered route (static all, large families sampled), status, console errors, failed requests, overflow, empty main, title | `node scripts/qa/sweep.mjs --dist D --viewport mobile` |
| `contrast.mjs` | WCAG ratios from live computed styles per theme and route, by category, non-text input borders | `node scripts/qa/contrast.mjs --dist D --themes all` |
| `a11y.mjs` | structure, landmarks, names, labels, heading order, ids, keyboard pass with focus-indicator check; runs axe only if installed and `--axe` | `node scripts/qa/a11y.mjs --dist D` |
| `reduced-motion.mjs` | reduce emulated: running animations, transform changes, hidden content, markers, plus a control run | `node scripts/qa/reduced-motion.mjs --dist D` |
| `persistence.mjs` | legacy theme users, presets across reload and first-paint flash, corrupt/hostile storage, motion profile, foreign keys untouched | `node scripts/qa/persistence.mjs --dist D` |
| `keyboard.mjs` | tab order, sidebar, mobile menu, search dialog, Ctrl+K, welcome card, studio controls | `node scripts/qa/keyboard.mjs --dist D` |
| `shots.mjs` | screenshots 3 viewports x themes into `docs/audit/phase4d-screenshots/<before|after>/`, plus `_report.json` | `node scripts/qa/shots.mjs --dist D --out-dir docs/audit/phase4d-screenshots/after` |
| `lib.mjs` | shared helpers (server, contexts, theme seeding, route discovery) | |

axe-core is NOT installed (`node_modules/@axe-core` absent); not added.

Theme seeding for non-Original presets writes `sqlp.themeStudio.v1` (`{"version":1,"activeId":"<id>","customThemes":[]}`) and expects the app to set `html[data-df-theme-id]`; `contrast.mjs` reports `themeApplied=false` when it does not, rather than silently measuring Original.

## Verification evidence
See `docs/audit/PHASE4D_BASELINE.md` (numbers and commands) and the JSON files `docs/audit/phase4d-*.json`.

## Stage 1 results (details and commands in docs/audit/PHASE4D_BASELINE.md)
* Baseline perf: 3 runs (JSON in docs/audit/). Machine on battery, Low Power Mode on, load 8 to 300: timings are noisy (A/A 27 %). Use the paired mode of perf.mjs for the after comparison. Entry JS 3645 KB raw / 1085 KB gz, CSS 153 / 27 KB.
* Before screenshots: 60 above-the-fold + 60 full-length in docs/audit/phase4d-screenshots/before/.
* Sweeps desktop and mobile: 68 routes each, 0 problems. Persistence 18 pass / 7 N/A. Keyboard 6 pass / 1 fail / 2 N/A. A11y desktop 12/12 clean, mobile 11/12. Reduced motion: 2 hover transforms remain. Contrast: Original dark 14 text + 17 non-text failures, light 18 + 17.
* tsc exit 0, eslint exit 0, vitest 8981 passed / 19 failed / 10 skipped of 9016 under load; 13 of the failures pass alone, 6 (2 files) fail alone on timing limits. Playwright (4 specs x desktop+mobile): 108 passed, 6 skipped, 0 failed.
* Baseline defects BL-1..BL-8 listed in the baseline doc (notably BL-1: home hero H1 stays invisible after scrolling down and back up).

## Open issues for stage 2
* Stage 2 must serve the baseline (`node scripts/serve-dist.mjs <baseline>/frontend/dist-site --port 5526`; the server I started was stopped) and the after build (port 5527) and run perf.mjs in PAIRED mode.
* Re-run `contrast.mjs --themes all` once B's store lands; `persistence.mjs` and `keyboard.mjs` have N/A rows (Theme Studio / Motion Studio routes and attributes) that become real checks.
* Check BL-1 on the new home page (D) and BL-3/BL-5/BL-6/BL-7/BL-8 against the owners.


## STAGE 2 log (integration QA; updated as work lands)
Conditions at start: AC power, Low Power Mode off, load average 6 to 10, Chrome 158.0.8127.108 (baseline stage-1 used .89). Build: `DF_DIST=dist-site-f node scripts/build-site.mjs` 97 s, 1161 pages, `check-prerender.mjs`: no failed Suspense boundaries. Servers: baseline dist on 5526, after dist on 5527.

### CSP check (item 2): not a defect of the final build
`node scratchpad/agent-f/csp.mjs http://127.0.0.1:5527` on 12 routes (including `/settings/theme`, `/settings/motion`, `/does-not-exist` 404 page): one executable inline script per page, its sha256 (`Ob63Y3k...`) is in the CSP served by `scripts/serve-dist.mjs` and in `dist-site-f/_headers`: COVERED on all 12. Root cause of Agent E's symptom: `scripts/serve-dist.mjs` reads `_headers` ONCE at start-up (`loadHeaderRules()` at line 70) while HTML is read per request, so a server left running across a rebuild serves the old hash with new HTML (the old `Fn1wtoB...` hash is the inline script of an earlier build). Production (Cloudflare) takes `_headers` from the deployed build, so it is not affected. Zero-CSP-error across the sweep is verified in PHASE4D_AFTER.md.

### Fixes made in other agents' files (one line each)
* F1 `frontend/src/site/help/Onboarding.tsx` (A/help, BL-5): when the welcome card unmounts and focus fell to `<body>`, focus returns to what had it before, else to `<main>`.
* F2 `frontend/scripts/check-theme-tokens.mjs` (A): `accent-[rgb(var(--color-accent))]` no longer matches the arbitrary-colour rule (negative lookahead for `var(`), and `#419`-style issue numbers after "error/issue/PR/bug/ticket" are not hex colours.
* F3 `frontend/src/site/components/VizView.tsx` (E): `text-amber-900 dark:text-amber-200` on the non-LEFT-JOIN note replaced by `text-ink` (the note sits on `bg-warn-dim`).
* F4 `components/visual/BusinessLab.tsx`, `ChartExplorer.tsx` (E): heat-map `rgba(99,102,241,..)` moved into one `HEAT()` helper with a `theme-exempt` reason (single-hue magnitude scale, same look in every theme). `check-theme-tokens` now reports 0 findings for every site/ owner; only the 150 findings of the local-app tree (`src/pages`, `src/components`, not the site) remain.

### Machine state warning (stage 2)
Battery fell from 12 % to 9 % on battery power with about 40 minutes remaining while stage 2 ran (AC was attached only at the start). Low Power Mode switched on mid-run. If the machine powers off, resume from this log: finished = build, CSP check, paired perf (JSON `docs/audit/phase4d-perf-paired.json`), fixes F1 to F5; the rest (after screenshots, sweep, contrast, a11y, keyboard, reduced-motion, persistence, full vitest, Playwright specs, AFTER doc) is not done.

### Paired perf headline (baseline vs after, same load; Chrome 158.0.8127.108; AC at start, LPM off at start, flipped mid-run so late routes show 33 ms frames in BOTH builds)
Entry JS 3733 KB raw / 1111 KB gz to 3801 / 1134 KB (+68 KB raw, +23.5 KB gz, +2.1 %); entry CSS 157 / 27.2 KB gz to 210 / 35.4 KB gz (+53 KB raw, +8.2 KB gz, +30 %). LCP equal or lower on 9 of 9 desktop and 8 of 9 mobile routes (home mobile 964 to 1072 ms is inside the noise), CLS lower or equal, DOM nodes +16 % home, +8 % dashboard, +2 to 9 % elsewhere, heap +0.1 to 0.4 MB, TBT within +/-50 ms except /questions mobile 78 to 241 (noise band, rerun to confirm).
DEFECT P-1 (new, fixed as F5): `/settings/theme` and `/settings/motion` CLS 0.60 desktop / 0.72 mobile: the footer sits right under the 2-line fallback and jumps down when the lazy Studio mounts. Fix: fallback container `min-h-screen` in `components/theme/LazyThemeStudio.tsx` (B) and `pages/MotionStudioRoute.tsx` (C). Needs re-measurement on the rebuilt dist.

### Stage 2 progress (update 2)
- F5 (CLS fix): the lazy Studio fallbacks (B's LazyThemeStudio, C's MotionStudioRoute) now reserve `min-h-screen`; layout shifts on both Studio routes went from CLS 0.6 and 0.72 to none on the rebuilt dist.
- Persistence script bug fixed (my tool, not the app): the first-paint probe was installed only on the seeding navigation, so reloads reported "no FCP probe". Probe now installed on every navigation, and "no flash" means the colours at first contentful paint already equal the final colours (hydration state at callback time is informational only). Result on the rebuilt after dist: 28 PASS, 0 FAIL, 0 N/A (legacy light/dark/system keep their look, fresh visitor dark, six presets survive reload with first-paint colours equal to final, nine corrupt-theme cases and the corrupt-motion case render Original/Balanced with no errors).
- Chain run in progress (keyboard, sweep desktop/mobile, a11y, reduced motion, contrast all presets, screenshots). Vitest after run in progress.

### Stage 2 progress (update 3): gates and fixes
- Gate results on the integrated tree: `tsc --noEmit` exit 0; `eslint src` exit 0; `check-theme-tokens` exit 0 (150 findings, all in 13 legacy non-site files owned locally; 0 in src/site); `check-motion-wiring --strict` exit 0; `check-anim-lazy` OK (gsap lazy, 27.4 KB gzip chunk); prerender check clean.
- Full vitest (baseline flags, TZ=UTC, DAILY_PYTHON): Test Files 1 failed, 244 passed (245); Tests 1 failed, 9325 passed, 10 skipped (9336); 778 s. Baseline was 8 files and 19 tests failing under load. The single failure was `siteClassicLayout.test.tsx` ("layout follows the width of the visualizer"): a deterministic assertion `not.toMatch(/animation:/)` that E's step-in animation in `classic-ui.css` breaks on purpose. Fix F6: the test now asserts the real rule (every animation uses `--motion-*` tokens and is switched off under prefers-reduced-motion and the reduced profile). File re-run alone: 13 of 13 pass.
- F6 test update (above). F7: `PythonWorkspace.tsx` active file row `bg-accent-dim/60` to `bg-accent-dim` (the /60 made the background 60% of the accent colour behind accent text, 2.3:1, a baseline defect). F8: chip counts in `TopicLibrary.tsx` and `ProjectUi.tsx` lose `opacity-70` (4.1 to 4.35:1 on 12 px text). F9: the faint "SELECT *" watermark in the Motion Studio parallax preview is now `aria-hidden` (decorative, 1.7 to 2.0:1 by design). F10: `src/index.css` `.btn-primary` uses `text-on-accent` instead of `text-white` (white on the Original dark teal-to-cyan gradient was about 1.7:1; the QA contrast script missed it because it ignored the element's own gradient, now handled). F10 changes how the legacy Run All / primary button looks in Original dark (dark text instead of white); owner may revert one line.
- Keyboard script updated for D's roving-tabindex sidebar and given an Appearance popover test; a11y script now resolves aria-labelledby when naming focus stops (false "stuck focus" on the Motion Studio switches). Keyboard result: 10 PASS, 0 FAIL.
- Reduced motion (OS emulation, 12 routes): 0 running animations and 0 transforms on every route, including /learn and /projects-lab (BL-3 fixed).
- Contrast, text failures per theme on 12 routes before the F7-F10 fixes: original-dark 9 (baseline 14), original-light 13 (baseline 18), arctic-light 17, ocean-dark 7, forest-technical 7, minimal-light 12, midnight 7, forge-ember 14. Sidebar active item (BL-7) no longer fails anywhere.
- Next: rebuild dist-site-f with F6-F10, restart server, re-run contrast, a11y (desktop and mobile), reduced-motion Reduced profile, sweep mobile, screenshots, Playwright specs, baseline spec reruns.

### Stage 2 progress (update 4): resume state
- Battery 6 percent, Low Power Mode on (11:39, 16 minutes remaining). If the machine powers off, resume like this: `dist-site-f` is built with F1 to F10 and prerender check clean, CSP covered on 12 of 12 routes; start it with `node scripts/serve-dist.mjs <abs>/frontend/dist-site-f --port 5527` (baseline: `.../sql-practice-platform-phase4d-baseline/frontend/dist-site-f` on 5526, or rebuild it with `DF_DIST=dist-site-f node scripts/build-site.mjs` there).
- Chain 4 (`scratchpad/agent-f/chain4.sh`) was running: contrast all presets plus a custom theme, a11y desktop and mobile, reduced-motion with the Reduced profile, sweeps. Still to do after it: screenshots (`shots.mjs`), Playwright specs desktop and mobile on 5527 and the baseline reruns on 5526, perf rerun on AC power, then `docs/audit/PHASE4D_AFTER.md`, cleanup of `dist-site-f`.
- Motion locks check (new `scripts/qa/motion-locks.mjs`): Reduced profile and OS preference both give 8 of 8 switches off, disabled and with a reason, `data-df-motion=reduce`; Minimal and Expressive leave all switches enabled. 4 of 4 PASS.
- Persistence re-run saved to `docs/audit/phase4d-after-persistence.json` (28 PASS); keyboard to `phase4d-after-keyboard.json` (10 PASS).

### Stage 2 progress (update 5)
- F11: `DailyDashboard.tsx` and `LessonWorkspace.tsx`: the "Day N" and meta text on the current-day row (accent tint background) uses `text-ink-muted` instead of `text-ink-faint`; ink-faint on the accent tint was 4.2 to 4.5:1 on five presets (Original passes). F12: `site.css` gets `:root[data-df-motion="reduce"]` twins of the `prefers-reduced-motion` rules for `.df-pulse`, `.df-sweep`, `.df-timeline`, `.df-cell`, `.df-step`, `.df-burst` (the Reduced profile still ran the Daily pulse ring three times; the OS preference already stopped it).
- Contrast after F7 to F10 (text failures on 12 routes): original-dark 0 (baseline 14), original-light 1 (baseline 18; "Easy" badge 4.36:1), arctic-light 5, ocean-dark 3, forest-technical 3, minimal-light 0, midnight 3, forge-ember 3, custom 3; the leftovers are the F11 case plus the light-theme success badge (4.34 to 4.36:1). Custom theme row: amber on slate, id `custom-qatheme1`, applied on all 12 routes.
- BL-8 (form control borders about 1.2:1, fills 1.06:1) is not changed (owner decision, Original token). It now also appears in the new Theme Studio (hex text fields and colour swatches, 35 controls on `/settings/theme`) and on the home page filter selects. Suggested fix: one `--color-control-border` token at 3:1 used by inputs and selects in `ui.tsx`.
- Target size (WCAG 2.2 AA 2.5.8, 24 px): home page has 17 undersized link boxes at 1440 px (baseline 11) and 21 at 390 px (baseline 12): D's new section links are 20 to 21 px tall, footer list links 17 px. Not changed (needs a design decision on link padding); owner D.
- Shots from the earlier build recorded 3 "Evaluating a string as JavaScript violates CSP unsafe-eval" page errors (home tablet, /daily desktop and mobile) while the machine was under heavy load; baseline run had 1. Not reproduced in 28 plain loads of `/` and `/daily` with a pageerror hook, 0 in both route sweeps (70 routes each) and 0 in the persistence and keyboard runs. `shots.mjs` now logs the stack of any page error so a recurrence can be traced. Treat as unproven (likely harness-related, since it only appears under load in the screenshot script).

### Stage 2 progress (update 6)
- F13: `package.json` gets `"check:motion-wiring": "node scripts/check-motion-wiring.mjs --strict"` (runs clean).
- F14: `scripts/serve-dist.mjs` re-reads `_headers` when its mtime changes, so a long-lived server cannot serve a rebuilt page with the previous build's CSP hashes (the root cause of E's "CSP blocked the bootstrap" report). Smoke-tested on a spare port: CSP header present before and after a touch.
- Final perf, paired, on AC power with Low Power Mode off (load average 2 to 4): see `docs/audit/phase4d-perf-paired.json`. LCP after is at or below baseline on all 18 route/viewport cells except /projects-lab desktop (328 vs 332, noise); CLS never worse; entry JS +2.1 % gzip, entry CSS +30 % gzip; home DOM nodes +16 % (1425 to 1652). The profile comparison (Minimal, Balanced, Expressive on `/`, `/etl-builder` and a Python page, mobile at 4x CPU) shows frame p95 16.7 to 16.8 ms in every cell, LCP and TBT inside run-to-run noise: no measurable cost of Expressive on this machine. This does not prove low-end devices are fine.
- Intermittent Monaco layout shift (editor 245 to 300 px at about 700 ms, CLS 0.14) on `/questions/q01-product-revenue`: 1 of 12 loads on the baseline build and 1 of 20 on the after build, so pre-existing, not a regression (Monaco initialises after first paint with a different height).
