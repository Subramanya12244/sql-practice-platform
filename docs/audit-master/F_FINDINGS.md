# Agent F findings: performance, reliability, data safety, accessibility, Theme/Motion Studio, test inventory

Stage 1 audit, read-only. Tree: `master/product-polish` at `b5d2019` (production code plus docs). Date 2026-12-06. Machine: macOS, Node 26.12.0, system Chrome.

## How this was checked

- **Dependencies.** The worktree had no `frontend/node_modules`, so `npm ci --prefer-offline --no-audit --no-fund` was run in `frontend/`. The lockfile is unchanged and identical to phase6's. The install scripts were not run (npm warned). esbuild and resvg work through their optional binaries. Other agents can now use this install.
- **Private build.** `DF_DIST=dist-site-mF node scripts/build-site.mjs`: exit 0, "Prerendered 1555 pages (1528 in sitemap)". It was built **without** the `VITE_SUPABASE_*` variables, so accounts are disabled in this build. Account-path checks were therefore done by reading code and the live bundle.
- **Bundle composition.** A second client-only build with `sourcemap: true` was made through a temporary script. Its source map was read by module path. Both the script and that build are deleted.
- **Browser checks.** Temporary Playwright scripts (`frontend/.tmp-mF-*.mjs`, deleted) ran against `node scripts/serve-dist.mjs dist-site-mF --port 5720`, using Chrome at 1440x900 and 390x844. Screenshots and the raw JSON are in `/private/tmp/claude-501/s/043377805808/scratchpad/mF/`.
- **No axe.** `@axe-core/playwright` and `axe-core` are not installed. Accessibility was checked with a manual in-page scan:
  - text contrast against the nearest opaque background (pseudo-elements, SVG and canvas excluded);
  - accessible names;
  - target size;
  - the first 12 Tab stops and their focus rings;
  - overflow;
  - running animations under reduced motion.
  A heuristic like this has false positives. Rows marked "false positive" below were checked by hand and dropped.
- **Live site.** Read-only, anonymous. There were 3 requests in total: the home HTML, its entry JS, and the response headers.
- **Targeted tests.** The command `TZ=UTC npx vitest run src/test/siteSyncSafetyAccount.test.ts src/test/siteChunkRecovery.test.ts src/test/siteThemePresets.test.ts src/test/siteMotionStudioConfig.test.ts src/test/siteThemeStudioStore.test.ts` gave "Test Files 5 passed (5), Tests 126 passed (126)".
- Two read-only sub-agents swept the test inventory and the hard-coded colours. Their file:line claims that are used below were spot-checked.

## Bundle figures (gzip -6)

| Asset | Raw | Gzip | vs Phase 5 QA (`PHASE5_QA_NOTES.md`) |
| --- | --- | --- | --- |
| Entry `site-EnW57Eg3.js` | 3,821,553 | **1,148,837** | 1,143,019 → +5,818 B |
| Entry `site-DP29579D.css` | 218,069 | **39,002** | 35,865 → +3,137 B |
| Entry total | 4,039,622 | **1,187,839** | +8,955 B since Phase 5. Per-phase budget 15 KB: within. Absolute size: see F-01 |
| Live entry `site-ZFzDuYAa.js` (production) | 3,821,631 | 1,148,893 | Same code, different hash |
| `pdf.worker-*.js` (Visual Notes PDF worker, includes pdfmake) | 1,398,580 | 597,255 | lazy |
| `pdfmake-*.js` (main-thread copy) | 1,360,652 | 581,983 | lazy |
| `pdf.worker.min-*.js` (pdfjs, PdfViewer) | 1,325,994 | 405,260 | lazy |
| `pglite.worker-*.js` | 1,254,147 | 211,637 | lazy (worker) |
| `cynefin-*` / `mermaid.core-*` / `cytoscape.esm-*` | 691K / 618K / 444K | 155K / 145K / 142K | lazy (mermaid) |
| `PdfViewer-*` | 369,122 | 109,026 | lazy |
| `registry-*` (Visual Notes) | 315,826 | 95,972 | lazy |

There are 1,247 JS files in `assets/`. Monaco (jsDelivr, `lib/monacoLoad.ts:15`) and Pyodide (jsDelivr, `lib/pyodide.worker.ts:14`) are not bundled and load on demand.

Entry composition, from source-map source characters (6.59 M in total):

| Part of the entry | Source characters |
| --- | --- |
| `src/site/lib/visual` | 1.48 M |
| `src/site/lib` (other) | 0.80 M |
| `src/site/pages` (about 70 pages, all eager) | 0.72 M |
| recharts | 0.65 M |
| `src/site/components/visual` | 0.50 M |
| @remix-run/router | 0.20 M |
| lodash (via recharts) | 0.15 M |
| react-dom | 0.13 M |
| dompurify | 0.09 M |
| react-resizable-panels | 0.08 M |
| decimal.js-light, react-smooth, d3-* (via recharts) | about 0.2 M |

The largest first-party modules in the entry are:

| Module | Characters |
| --- | --- |
| `lib/visual/git.ts` | 117K |
| `lib/visual/interview.ts` | 90K |
| `lib/visual/pyDiagnose.ts` | 89K |
| `lib/visual/linux.ts` | 89K |
| `components/visual/StatsLab.tsx` | 73K |
| `lib/visual/excel.ts` | 70K |
| `BusinessLab.tsx` | 56K |

## Findings

| ID | Module | Severity | Finding | Evidence | Root cause | Recommended fix | Files | Effort | Overlaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F-01 | Performance / bundle | High | Every page downloads, parses and hydrates a 3.82 MB (1.15 MB gzip) entry script. This includes the code of every page, Recharts with lodash and d3, and all the `/visual/*` lab engines (Git, Linux, Excel, Stats, Interview, Business). A phone CPU profile has never been taken (PHASE5/6 "Not verified"). | Bundle table above. `src/site/routes.tsx:6-79` statically imports about 70 page modules; `grep -c "lazy(" routes.tsx SiteApp.tsx` gives 0. Recharts is used only by `components/visual/ChartExplorer.tsx` and `BusinessLab.tsx`. | No route-level code splitting. Only Visual Notes, the Theme/Motion Studio and the Phase 6 lab routes use lazy wrappers. | Extend the SSR-safe lazy pattern in `components/vnotes/hub/LazyVisualNotes.tsx`: route `load()` awaits the chunk, and hydration keeps the server HTML. Start with the `/visual/*` pages (VisualPages.tsx and its labs), which carry Recharts and the heavy `lib/visual` engines. Then do Career, Admin, Community, ETL/DAG/Schema designer, Playground and the Portfolio export. Estimate from the source-map share (not measured): about 250-350 KB gzip off the entry for the `/visual/*` group alone. Add a size guard: a script that fails CI when the entry gzip exceeds a budget. | `src/site/routes.tsx`, new `src/site/components/visual/LazyVisualPages.tsx`, `scripts/check-bundle-size.mjs` (new) | L | B (routes.tsx is shared with navigation work); coordinator |
| F-02 | Data safety / privacy | Medium | Sign-out claims to clear this browser so a shared browser does not keep the account's data. It clears only the progress record, the dataSync keys (viz, project, dq) and the activity queue. It leaves the following in localStorage for the next person: Python practice stats, per-problem Python check history **including submitted code**, Python assessment history, assessment drafts, Phase 6 lab documents, debug drafts, case/pipeline state, résumé edits, Visual Notes recents and downloads, and the solve timer. The next learner who signs in on that browser sees them, and the dashboards attribute them to that learner. | `lib/auth.tsx:201-205` (`resetProgress(); clearLocalData(); clearActivity();`). `lib/dataSync.ts:122` covers only `sqlp.viz.`, `sqlp.project.`, `sqlp.dq.*`. Keys left behind (grep of literals): `sqlp.py.stats` (`lib/pyPractice.ts:32`), `sqlp.py.history.<slug>` (`pages/PythonPracticePages.tsx:31`), `sqlp.pyassess.history`, `sqlp.assess.*`, `sqlp.lab.*` (`lib/lab/store.ts`), `sqlp.debug.*`, `sqlp.case.*`, `sqlp.pipe.*`, `sqlp.resume.edits` (`lib/resume.ts:79`), `sqlp.vnotes.*`. | Clearing was written before Python practice, Phase 6 Lab, assessment and résumé storage existed, and was never extended. | Add one registry of per-learner local keys and prefixes, used both by sign-out and by "Reset progress". Keep theme, motion and UI preferences (`sqlp.theme*`, `sqlp.motionStudio*`, `df.sidebar.collapsed`). Add a unit test that fails when a new `sqlp.` key is not classified. Note that `sqlp.py.stats` is not synced (next row), so clearing it on sign-out loses it unless it is synced first. Owner decision below. | `src/site/lib/auth.tsx`, `src/site/lib/dataSync.ts` or new `src/site/lib/localData.ts`, test | M | C (Python practice), E (Lab, résumé), D (vnotes keys) |
| F-03 | Data safety / sync | Medium | Python practice solved state and per-problem history are local only. A learner who signs in on a second device sees Python problems as unsolved on `/practice/python`, `/progress`, `/performance`, `/mistakes` and `/history`. The event log does sync, but it is capped at 1,000 events and 120 days, so it cannot rebuild long-term solved state. | `lib/pyPractice.ts:49` comment: "Event log (syncs with the account, unlike sqlp.py.stats)". Readers of `readStats()`: `pages/PythonPracticePages.tsx:40`, `ProgressPage.tsx:44`, `PerformancePage.tsx:76`, `MistakeNotebookPage.tsx:61`, `HistoryPage.tsx:41`, `components/LearningAnalytics.tsx:32`. Cap: `lib/learning/contract.ts:78-79`. | Python stats were never added to `Progress` / `progressToState`. | Add an additive `py` map (attempts, passes, firstSolvedAt) to the synced state blob (`lib/account.ts` `progressToState` / `mergeProgress`), merged with max and earliest-solved. Keep reading `sqlp.py.stats` and migrate it into the blob once. No schema change: it lives in `profiles.state`. | `src/site/lib/progress.ts`, `src/site/lib/account.ts`, `src/site/lib/pyPractice.ts`, tests | M | C |
| F-04 | Reliability / sign-out | Medium | Sign-out can hang without limit when Supabase is reachable but stalled (captive portal, half-open connection). The 8 s guard covers only `finalFlush`. After it come an awaited `audit_log` insert, an awaited activity flush (3 upserts) and `sb.auth.signOut()`, none with a timeout. With `{force: true}` ("sign out anyway") the same awaits run, so the learner's explicit choice can also hang. No test covers a hung request. | `lib/auth.tsx:193` (awaited audit insert), `:198` (`await flushActivity()`), `:200` (`await sb.auth.signOut()`). `lib/progressSync.ts:208-216` (finalFlush has the only timeout). `lib/activity.ts:125-146`. Test list in `siteSyncSafetyAccount.test.tsx:47-148` has no hang case. supabase-js 2.118 removes the local session even when the server call errors (`GoTrueClient.js:3436-3446`), so a timeout here is safe. | Timeouts were added for the push, not for the audit and teardown calls. | Wrap the audit insert and the activity flush in `withTimeout` (`lib/withTimeout.ts` exists). Make the audit fire-and-forget through `send()`. Race `sb.auth.signOut()` against a timeout, then clear local state regardless. Add a unit test with never-resolving fakes for both the guarded and the forced path. | `src/site/lib/auth.tsx`, `src/test/siteSyncSafetyAccount.test.tsx` | S | none |
| F-05 | Data safety / verification | High (release risk) | Real Supabase sync has never been verified. Not verified: the two-device merge, failed-first-sync recovery, offline then online, sign-out with unsynced work, RLS, and the Phase 5/6 events and lab data. Every sync test uses an in-memory fake, and the live sync specs are env-gated and skipped. | `docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md:3`: "Status: **not run.**" `PHASE5_QA_NOTES.md` and `PHASE6_QA_NOTES.md` "Not verified: Real Supabase sync". `src/test/siteSupabaseSyncLive.test.ts` is skipped without `SUPABASE_STAGING_*`. `e2e/sync.spec.ts` is skipped without `E2E_SYNC=1`. | No staging project (owner action since Phase 1). The contract forbids creating accounts on the live site. | Owner: create a staging Supabase project. Then run the checklist plus `E2E_SYNC=1` and `siteSupabaseSyncLive`. Until then, do not describe sync as verified. | none (owner action), docs | M | coordinator |
| F-06 | Reliability / error handling | Medium | There is one app-wide error boundary. It sits outside the layout, so a render error on any page replaces the whole site, including the header and navigation. It shows the raw `error.message` (for example "Failed to fetch dynamically imported module: …" once the chunk-reload guard has used its single reload). Its only action is "Reload", which goes to `/` and loses the learner's place. It never resets on navigation. Only the exercise workspace has finer `PanelBoundary`s. Error boundaries have no tests. | `src/components/ErrorBoundary.tsx:26-40` (`window.location.assign("/")`, `{this.state.message}`). `src/site/Providers.tsx:11-17` (single boundary). `src/site/workspace/panels/chrome.tsx:36-43` (PanelBoundary, workspace only). Test inventory: no ErrorBoundary test. | Built once for the old app; route-level boundaries were never added. | Add a route-level boundary inside `SiteLayout` keyed by `location.pathname`, so navigation resets it and the nav stays usable. Map chunk-load and known errors to plain messages, keeping the raw text for the diagnostics log only (as `pyRunner.ts:92` already does). Offer "Try again" (reload the same URL) plus "Go home". Add unit tests. | `src/components/ErrorBoundary.tsx`, `src/site/components/SiteLayout.tsx` (one wrapper line), new test | S | B (SiteLayout) |
| F-07 | Accessibility | Medium | **Known, still present, reproduced here.** The play glyph in the compact step bar of the original SQL Practice visualizer is below 3:1 in both themes. The run reported 2.06:1 (82,76,66 on 28,25,22) and 1.93:1 (176,168,154 on 238,232,220). | Command: `E2E_BASE_URL=http://localhost:5720 npx playwright test e2e/sql-practice-release-matrix.spec.ts:667 --project=desktop --retries=0`. Result: "2 failed". Output: "compact bar play glyph colour 82,76,66 on 28,25,22 … Received: 2.06" and "… 176,168,154 on 238,232,220 … Received: 1.93" (assertion `:688`). Markup: `components/visual/classic/ClassicStepBar.tsx:79` (`vizc-bar-btn bg-ink text-surface`). CSS: `classic-ui.css:85` sets `color: rgb(var(--color-ink-muted))` on every `.vizc-bar-btn`. | `.vizc-bar-btn`'s muted colour overrides the `text-surface` utility on the ink-filled play button. `classic-ui.css:88` has the override for `.bg-accent` but not for `.bg-ink`. | Add the colour-only rule `.vizc-bar-btn.bg-ink, .vizc-bar-btn.bg-ink:hover:not(:disabled) { color: rgb(var(--color-surface)); }` next to `:88`. No structural change to the visualizer. Then rerun `:667` on desktop and mobile. | `src/site/classic-ui.css` | S | C (visualizer UX; original-visualizer rule 3 allows a colour fix) |
| F-08 | Accessibility / touch targets | Low | Several targets at 390 px are smaller than the WCAG 2.2 AA 24x24 minimum:<br>• `/questions`: filter checkboxes 13x13 and the "What do the difficulty levels mean?" help button 20x20.<br>• `/daily`: the streak help button 20x20, and 91 roadmap tick links 8x32. These ticks have `tabindex=-1` and only a title, so mouse and touch users get a target too small to tap reliably.<br>• Home: standalone CTA links ("Watch a query touch real rows" and 6 more) are 22 px tall. | Scan JSON `scratchpad/mF/a11y.json` ("small" lists). `/daily` tick: `<a tabindex="-1" class="rm-tick" … title="Day 1: …" href="/daily/day/1">`. | Compact visual design. | Pad the hit area (`::after` inset or min-height 24px) without changing the visual size. The ticks can keep their size if an equivalent list link exists (it does: "Start Day N"), but add `aria-hidden` consistency. | `src/site/pages/QuestionsPage.tsx` filter styles, `src/site/components/daily/*` roadmap CSS, `src/site/components/home/home.css` | S | B (home), C (questions, daily) |
| F-09 | Theme tokens / charts | Medium | Recharts grid, axes and tooltips use library defaults (grid `#ccc`, ticks `#666`, white tooltip), so they ignore every preset; in dark presets the tooltip is a white box. Recharts animations also ignore reduced motion. Heatmap cells use fixed indigo `rgba(99,102,241,…)`. The timeline slider uses `accent-[var(--color-accent,#6366f1)]`, but the token is a bare RGB triplet, so the value is invalid and the accent never applies. GROUP BY colours are 8 fixed hex values. The derived `--chart-*` tokens exist, but no real chart reads them. | `components/visual/ChartExplorer.tsx:31` (heatmap), `:66,:68,:70,:72` (`<CartesianGrid strokeDasharray="3 3" />`, `<Tooltip />`). `BusinessLab.tsx:99` (same, plus `:200,:215,:334` per sweep). `components/visual/Playback.tsx:45`. `components/visual/groupColors.ts:2`. `--chart-*` read only by `components/theme/LivePreview.tsx` (sweep). | Charts predate the Theme Studio. `scripts/check-theme-tokens.mjs` cannot see library defaults. | Add one shared `chartTheme` (grid, tick, tooltip, from `--chart-grid`, `--chart-tick`, `--chart-tooltip-*`). Pass `isAnimationActive={!reduced}`. Heatmaps use `--heat-0..4`. Fix Playback to `accent-[rgb(var(--color-accent))]`. Map GROUP_COLORS to `--chart-1..6` plus two more, or keep them fixed but test them against each preset. | `src/site/components/visual/ChartExplorer.tsx`, `BusinessLab.tsx`, `Playback.tsx`, `groupColors.ts`, new `src/site/lib/theme/chartTheme.ts` | M | none (visual pages unowned elsewhere) |
| F-10 | Theme Studio vs brief | Medium (product gap) | Presets now: **Forged ledger** (id `original`: charcoal `#11100f` and bone, with an ember `#ff6f31` accent; dark and paper variants), **Arctic Light** (exact owner hex values), Ocean Dark, Forest Technical, Minimal Light, Midnight and **Forge Ember** (orange primary on warm charcoal). Custom palettes work: save, rename, duplicate, delete, HEX validation, WCAG warnings. There is **no preset called "orange and black"**. Its closest matches are Forged ledger dark (black with orange accent, but bone buttons) and Forge Ember (orange buttons). Nothing tells the learner which one is "the original orange and black". | `lib/theme/presets.ts:3-11` (header list), `:80-235`. `docs/roadmap/PHASE4D_PORT_REPORT.md:7,15,59`. Screenshot `scratchpad/mF/desktop_settings_theme.png`. | 4B redefined "original" as the forged ledger. "Orange and black" was folded into Forge Ember. | Owner decision (below). The likely low-risk fix is a description or label only: rename Forge Ember's description to "The original orange and black: …", or add an alias preset id. Never change the `original` id or `sqlp.theme`. | `src/site/lib/theme/presets.ts`, `src/test/siteThemePresets.test.ts` | S | none |
| F-11 | Theme Studio vs brief | Low | The font picker is thin. Heading has 6 choices, body 4 (Instrument Serif, Inter, system serif, system sans), code 2 (JetBrains Mono, system mono). A stale comment says new custom themes default to "space-grotesk", which is not in the catalogue. `fontLoader.ts` and `useTheme.tsx` have no tests. | `lib/theme/fonts.ts:33-40`, `lib/theme/types.ts:38`. Test inventory. | Only self-hosted fonts already shipped were offered. | Add 2-3 self-hosted open fonts per role, but only if the owner wants them (each adds a font file on demand, not to the entry). Fix the stale comment. Add a fontLoader test. | `src/site/lib/theme/fonts.ts`, `types.ts`, `src/site/fonts/*`, test | M | none |
| F-12 | Motion Studio vs brief | Medium (product gap) | The brief asks for Minimal, Balanced, Expressive, Reduced Motion, speed, scroll reveals, parallax, hover, page transitions, animated backgrounds and 2.5D tilt. **Present:** the 4 profiles, speed (slow 1.6x, normal, fast 0.65x), and toggles for scroll reveal, hover, page transitions, scroll story and count-up. **Absent by design:** parallax, animated backgrounds and 2.5D tilt. **Expressive is identical to Balanced**, so picking it changes nothing, which reads as a broken control. | `lib/motion-studio/types.ts:37-45` (`expressive` equals `balanced`, with the comment "no parallax, tilt, ambient backgrounds"). | The forged-ledger identity has no such effects. | Owner decision. Either (a) add three opt-in, Expressive-only effects behind the existing gates (parallax on Home hero layers, a subtle animated ledger-grid background, 2.5D tilt on project plates and cards), all off under reduced or low-end; or (b) remove "Expressive" from the picker and say why. No silent no-op. | `src/site/lib/motion-studio/types.ts`, `config.ts`, `src/site/pages/MotionStudioRoute.tsx` and its page, effect CSS | M-L | B (home hero), E (project plates) |
| F-13 | Security / CSP | Low | The CSP allows scripts from all of `https://cdn.jsdelivr.net`, which means any npm package version. Monaco's loader script is injected without Subresource Integrity, and Pyodide is imported in the worker from the same host. A compromised or typo-squatted package on jsDelivr could run as first-party script. | Live header: `script-src 'self' 'wasm-unsafe-eval' 'sha256-…' https://cdn.jsdelivr.net https://static.cloudflareinsights.com`. `lib/monacoLoad.ts:39-53`. `lib/pyodide.worker.ts:14`. | Host-wide allow-list for simplicity. | Narrow the CSP sources to path prefixes: `https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/` and `https://cdn.jsdelivr.net/pyodide/v0.29.5/` (CSP supports paths). Keep the versions pinned. SRI on `loader.js` is possible; the AMD-loaded files cannot carry SRI. | `frontend/scripts/build-site.mjs` (CSP emission) or `public/_headers` | S | none |
| F-14 | Privacy copy | Low | The Portfolio export says "DataForge never stores your GitHub token". However, supabase-js persists the whole session, including `provider_token`, in localStorage (`persistSession: true`). That token can hold `repo` scope for the private-repository option. The claim is true of DataForge's own code but not of the browser state it creates. (Confirm in stage 2 by inspecting `localStorage['sb-…-auth-token']` after a GitHub connect on staging; not run here.) | `pages/PortfolioExportPage.tsx:44-45,133`. `lib/portfolioExport.ts:103`. `lib/supabase.ts:26`. | Copy written against DataForge's code path only. | Reword: "DataForge does not save the token itself; it stays in this browser's sign-in session until you sign out." Or clear `provider_token` from the stored session after use. | `src/site/pages/PortfolioExportPage.tsx`, `src/site/lib/portfolioExport.ts` | S | E (portfolio) |
| F-15 | Reliability / exports | Low | The ZIP download in the Portfolio export has no error handling: a failed `import("fflate")` (chunk) or `zipSync` throw becomes an unhandled rejection in an onClick, with no message and no busy state. | `pages/PortfolioExportPage.tsx:123`. | Inline handler. | try/catch with a toast, plus a busy flag. | `src/site/pages/PortfolioExportPage.tsx` | S | E |
| F-16 | Tests | Medium | These specs are stale and fail on every build:<br>• `e2e/help.spec.ts:89` (asserts `rgb(255, 255, 255)` at `:99`, but the page is the paper theme `rgb(252,250,245)`);<br>• `e2e/help-tours.spec.ts:13` (imports `/src/site/help/registry.ts` at `:18`, so it works only against the dev server);<br>• `e2e/sql-practice-release-matrix.spec.ts:667` (a real defect, F-07).<br>There is no automated WCAG scan, because `@axe-core/playwright` is not a dependency. Some areas have no tests at all: the error boundary, `lib/seo.tsx`, `PortfolioExportPage`, `ThemeStudioPage` render, `fontLoader.ts`, `motion-studio/env.ts`, and `supabase.ts` env handling. | Test inventory below. | Specs not updated with the 4B theme; tooling not added. | Fix help.spec to read the token (`--color-surface-raised`) instead of a literal. Make help-tours read the registry through the page (or skip it when `E2E_BASE_URL` is set). Add `@axe-core/playwright` as a devDependency, with one `a11y-axe.spec.ts` over the 12 pages in this audit, at desktop and mobile, failing on serious and critical issues. | `e2e/help.spec.ts`, `e2e/help-tours.spec.ts`, new `e2e/a11y-axe.spec.ts`, `package.json` / `package-lock.json` (devDependency only) | S-M | coordinator (lockfile change) |
| F-17 | Performance / mobile | Low | 1,247 JS files. Concept and guide markdown each become a tiny chunk through `import.meta.glob`. This is harmless over HTTP/2, but the entry carries a map of about 1,100 lazy import thunks. | `grep -oE 'import\("\./[^"]+"\)' site-*.js | wc -l` gives 1108. | Per-file globbing. | No action now; revisit after F-01. | none | - | A |

### Checked and dropped (false positives of the scan)

- **Home `∅` NULL glyph** (contrast 1.0 in the scan). The computed style is `background rgb(238,232,220)` with colour `rgb(17,16,15)`, which is readable. The scan missed the CSS-variable background (`components/home/home.css:141`).
- **Motion Studio preview rows** (contrast 1.0). These are preview tiles at opacity 0 before their demo plays.
- **Theme Studio "Disabled" sample button** (2.36 to 3.41 by preset). Disabled controls are exempt from WCAG 1.4.3.
- **Monaco's internal `ime-text-area` and `iPadShowKeyboard`** have no accessible name. They are `aria-hidden` editor internals.

## Accessibility results (manual scan, private build)

- 12 pages, each at 1440 and at 390:
  - Pages: `/`, `/daily`, `/daily/day/1`, `/questions`, `/questions/q01-product-revenue`, `/practice/python`, `/practice/python/average-ignoring-none`, `/visual-notes`, `/projects-lab`, `/dashboard`, `/settings/theme`, `/settings/motion`.
  - Every page has exactly one `h1` and `lang=en`.
  - No `img` lacks `alt`.
  - No horizontal overflow at 390.
  - No page errors or console errors.
- **Keyboard.** Over the first 12 Tab stops on each page, every focused element had a visible ring (outline or box-shadow); no `[NO-RING]` was seen. The order is logical: brand, search, help, theme toggle, section link, Theme and Motion Studio quick links, then content. A skip link exists (`a[href="#main"]`, sr-only until focused).
- **Contrast per preset.** Run for Forged ledger dark, Forged ledger paper, Arctic Light, Ocean Dark, Forest Technical, Minimal Light, Midnight and Forge Ember, each over `/`, `/questions`, `/daily/day/1`, `/dashboard`, `/projects-lab`, `/visual-notes` and `/settings/theme`. After the false positives above are dropped, there are no failures on six of the seven pages.
  - The one real borderline: muted digits in the Home tape (`10346`) at 4.49:1 on Ocean Dark and 4.40:1 on Forest Technical, just under 4.5. Fix: raise `textMuted` slightly in those two presets. `siteThemePresets.test.ts` checks muted text on surface, not on the Home tape background.
  - Screenshots: `scratchpad/mF/theme-<preset>-questions.png`.
- **Reduced motion.** `emulateMedia reducedMotion: reduce` sets `html[data-df-motion=reduce]`. `document.getAnimations()` showed no running animation longer than 50 ms on `/`, `/projects-lab`, `/dashboard` or `/daily`. The OS setting always wins (`lib/motion-studio/types.ts:9`).
- **Not done.** No screen reader pass. No Firefox or WebKit. No axe run (not installed).

## Reliability review notes (no defect unless listed above)

- **Chunk recovery.** `lib/chunkRecovery.ts` reloads once per minute on `vite:preloadError`. It is installed at `entry-client.tsx:16` with sessionStorage, and has 7 tests, which pass. In the built entry, all 1,108 dynamic imports, including `@supabase/supabase-js`, PGlite, formatSql and fflate, go through Vite's preload wrapper, so the event covers them. After the one reload, the failure lands in the global boundary (F-06).
- **Monaco CDN.** `lib/monacoLoad.ts` has a 10 s timeout, retries without a cached rejection, gives a plain-editor fallback, and shows the message "The code editor could not be loaded from its content delivery network…".
- **Pyodide CDN.** A load failure maps to `PY_START_MESSAGE` (the raw text goes only to diagnostics), and the worker is terminated so the next run gets a fresh one (`lib/pyRunner.ts:89-105`). There is also a heap recycle (PY-017).
- **Progress storage.**
  - `lib/progress.ts:157-199`: the record is read once and cached.
  - A corrupt record is backed up (3 copies are kept) and never overwritten.
  - A newer schema blocks writes.
  - Bad events are dropped one by one.
  - Storage that is blocked works in memory, with a notice.
- **Sync engine.** `lib/progressSync.ts`:
  - Every whole-state write is a read-merge-write.
  - A failed read never pushes.
  - Removals are tracked against a base.
  - Focus and online events re-merge.
  - A barrier initial sync.
  - finalFlush has an 8 s timeout.
  - Known and documented: no compare-and-swap. A two-device race inside a few hundred milliseconds can overwrite once, and the next write repairs it.
- **Sign-out under a failed sync.** Not blocked:
  - If unsynced work remains, the guarded path returns `{signedOut:false}` and raises a notice that offers "sign out anyway" (`force`).
  - The tests `siteSyncSafetyAccount.test.tsx:61,74` pass.
  - Remaining gap: a hung (not failed) request, F-04.
- **Secrets.**
  - `dist-site-mF` and `src` contain no JWT, `service_role`, `sb_secret_`, GitHub, AWS or private-key strings. The only hits are redaction test fixtures (`src/test/siteDiagnostics.test.ts:73`, `siteSupabaseSyncLive.test.ts:26,173`).
  - The live entry contains only the Supabase project URL and a `sb_publishable_…` key (public by design), and no `service_role`.
  - No `.env` file is tracked; only `.env.example` and `frontend/.env.site.example`.
- **Learner data exposure (server side).**
  - The public profile, leaderboard and portfolio are opt-in (`public_profile`, default false: `supabase/migrations/002_community.sql:6`). They are served by SECURITY DEFINER functions that filter on that flag (`005_public_portfolio.sql:8-32`).
  - `013_username_login_privacy.sql` removed the email-for-username leak.
  - All of this is verified statically only (`supabaseRls.test.ts`). No live RLS run was done (F-05).
- **Exports.**
  - The Visual Notes PDF runs in a worker (`lib/vnotes/pdf/pdf.worker.ts`).
  - It is capped at 40 notes per PDF (`lib/vnotes/pdf/doc.ts:35`) and tells the learner when it truncates (`index.ts:92`).
  - Diagram rasters are capped at 16 MP (`diagramExport.ts:105`).
  - Object URLs are revoked.
  - The portfolio ZIP is text only (small).
  - Peak memory was not measured, because the download path needs a UI flow that this audit did not script.

## Test inventory

There are 302 vitest files, all in `frontend/src/test`, and 39 Playwright specs in `frontend/e2e`.

Playwright configuration:
- Projects: `desktop` (1440x900) and `mobile` (390x844 touch), both on the Chrome channel.
- Opt-in through `E2E_ENGINES`: `firefox-*` and `webkit-*`.
- `retries: 1`, `workers: 1`, `timeout: 90s`.
- `baseURL` comes from `E2E_BASE_URL`, otherwise the dev server on 5174.

Files marked [PY] need a Python interpreter with pandas/numpy (`DAILY_PYTHON`). They skip when none is found.

**Vitest by area** (file count, main files):

- **Daily (10):**
  - `siteDaily` [PY]
  - `siteDailyAnswers`, `siteDailyDaywiseAudit`, `siteDailyPage`, `siteDailyPhase2(Ui)`, `siteDailyProgress`
  - `siteDailyA11yStates`
  - `siteWorkspaceDaily*`
- **SQL practice / classic visualizer / hints (about 45):**
  - `siteSql*`, `siteSqlPractice*` (original visualizer, stale data, viz data and UI)
  - `siteClassic*` (architecture, interaction, layout, teach, data, UI)
  - `siteHint*`, `siteSolve*`, `sitePracticeMotion*`, `siteMonacoTheme`
- **Workspace core (18):** SQL, data and visual adapters; the SQL safety policy and DB; links.
- **Python / Pyodide / stories (about 30):**
  - `sitePy*`, `siteRuntimeResiliencePy*`
  - `siteWorkspacePython*` [PY]
  - `siteStory*` (NumPy, pandas, Python [PY])
- **Visual engines (about 30):** `siteVisual*` (Excel, Git, Linux, Graph, Tree, Stats, RowFlow, SetOps, Interview, Business, PyTrace [PY]).
- **Visual Notes (19):** `vnotes*` (blocks, diagrams, pages, PDF, PDF export, playback, problems, sketch), `notesLayout`, `siteNotes*`.
- **Projects Lab / Lab / pipeline (28):**
  - `siteProjects*`, `siteProjectStatus`, `siteProjectSolutionGate`
  - `siteLab*` (capstones, dataset, debugPy, pipelinePy [PY]; cases, checks, debugSql, integration, runner, UI)
  - `siteGuided*`, `siteDag`, `siteEtl`, `siteCsvProfile`, `siteSchemaDesign`
- **Progress / sync / auth / security (21):**
  - `siteProgressCompat`, `siteDataSync`
  - `siteSupabaseSync{App,Merge}`, plus `siteSupabaseSyncLive` (env-gated, skipped)
  - `siteSyncSafety{Account,Engine,Storage,Ui}`, `siteLearningEventsSync`, `siteAccount`
  - `siteSecurity*`, `supabaseRls` (static)
  - `siteChunkRecovery`, `siteErrorLog`, `siteDiagnostics`, `siteRuntimeResilience`, `siteStressAndResource`
- **Theme / motion / design (27):**
  - `siteTheme{Apply,Contrast,Derive,Presets,StudioColor,StudioStore}`
  - `siteMotionStudio{Config,Primitives,Store,Ui,Wiring}`, `siteMotion`
  - `siteDesign{Contrast,Ledger,Tokens}`, `siteBrand*`, `siteAnim*` (9)
- **Navigation / home / help / SSR (15):** `siteNav*`, `siteSanityAudit`, `siteSearchScope`, `siteHome*`, `siteUxHome`, `siteHelp*`.
- **Learn / intelligence / mastery / revision (about 22):** `siteLearn*`, `siteLearning*`, `siteMastery*`, `siteRevision*`, `siteReviewSession*`, `siteFaFixes`.
- **Dashboard / assessment / mistakes / stats (about 26):** `siteDash*`, `siteAssess*`, `siteMock*`, `siteMistakes*`, `siteReadiness`, `siteStats*`, `sitePerformancePage`, `sitePlannerWeek`, `siteGamification`.
- **Content integrity (5):** `siteContent*`, `siteQuality`, `siteSweep`, `siteScenarios`.
- **Other:** `components`, `siteActivity`, `siteAdmin*`, `siteCareer`, `siteResume`, `sitePortfolioExport`, `siteGithubScope`, `siteExtras`, `siteTasks`, `siteTutor`.

**Playwright specs** (approximate test count):

- **Daily:** `daily` 5, `daily-daywise` 13, `daily-study` 1, `daily-workspace` 2.
- **SQL:**
  - `sql-practice-original-visualizer` 4
  - `sql-practice-release-matrix` 11 (multiplied by the theme loops)
  - `sql-practice-stale` 7
  - `sql-practice-visualizer-qa` 17
  - `visual-engines` 20
- **Python:** `story-python` 2, `story-numpy` 3, `story-pandas` 4, `visual-workspace` 16, `workspace` 9, `lesson-workspace` 9, `workspace-discovery` 10.
- **Visual Notes and visual pages:** `visual-notes` 12, `visual` 6.
- **Projects and Lab:** `projects-lab` 19, `phase6-lab` 13, `phase6-datasets` 7, `phase6-integration` 3, `guided-labs` 2.
- **Learn:** `learn-hub` 21, `learn-hub-release` 10, `learning-intelligence` 4, `phase5-flows` 9.
- **Theme and motion:** `theme-studio` 16, `motion-studio` 15, `motion` 12, `brand` 10.
- **Help, nav, a11y and UX:** `help` 10, `help-mobile` 3, `help-tours` 2, `a11y-basics` 5, `ux-redesign` 13.
- **Smoke and sync:** `smoke` 17, `prod-smoke` 4 (targets the live site), `sync` 4 (skipped unless `E2E_SYNC=1`).

**Stale specs (known):**
- `help.spec.ts:89`: hard-coded white background, `:99`.
- `help-tours.spec.ts:13`: source-path import, `:18`, dev server only.
- `sql-practice-release-matrix.spec.ts:667`: assertion `:688`, the real contrast defect F-07.

**Gaps:**
- No error boundary tests.
- No axe or WCAG automation.
- No test of `lib/seo.tsx`.
- No render test of `ThemeStudioPage`.
- No test of `fontLoader.ts`, `useTheme.tsx` or `motion-studio/env.ts`.
- `supabase.ts` is only ever mocked.
- `PortfolioExportPage` UI is untested.
- `SettingsPage` is touched only by help.spec.
- Pages untested by grep: `AdminPage`, `CommunityPages`, `FlashcardsPage`, `MindMapPages`, `CheatsheetPage`, `SchemaDesignerPage`.
- No hung-network sign-out test (F-04).
- Real sync is env-gated (F-05).
- Firefox and WebKit are never run by default.

## 1. Already done

**Theme Studio** at `/settings/theme`:
- 7 built-in presets, including **Arctic Light** with the owner's exact hex values (`presets.ts:27-33,93-117`) and an orange preset (Forge Ember).
- Custom palettes: save, rename, duplicate, delete, per-colour and full reset, HEX validation, and WCAG warnings that name the pair and the ratio.
- Heading, body and code font pickers with weights, body scale (0.9 to 1.2) and code size (12 to 20 px).
- Live preview.
- Pre-paint bootstrap, so a non-Original theme paints with no flash.
- Monaco follows the preset (`lib/monacoTheme.ts:144,201`).
- Persistence is additive: `sqlp.themeStudio.v1`, with legacy `sqlp.theme` kept and still written for Original, and a `.v1.backup`.
- Tests: `siteThemePresets` 35 and `siteThemeStudioStore` 42, both run here and passing; e2e `theme-studio` 16.

**Motion Studio** at `/settings/motion`:
- Minimal, Balanced, Expressive and Reduced profiles.
- Speed: slow, normal, fast.
- Five effect toggles.
- The OS `prefers-reduced-motion` always wins, and a low-end device or Save-Data also reduces motion (`motion-studio/env.ts:11-13`).
- The legacy `sqlp.visual.reduceMotion` is migrated and still written.
- Verified in the browser: reduced motion leaves no running animations.
- Tests: `siteMotionStudioConfig` 33, passing.

**Design tokens:**
- Daily, SQL practice and the visualizer, the Python workspace, Dashboard, Home, the Learn and assess components, and the Studios are fully token-driven (`scripts/check-theme-tokens.mjs --all` sweep).
- The Visual Notes paper sheet is intentionally fixed (print palette).
- The remaining bypasses are listed in F-09.

**Reliability:**
- Chunk-load recovery, Monaco and Pyodide CDN timeouts with retry, corrupt-progress backups and a newer-schema guard, the sync retry queue with status, and sign-out guarded with "sign out anyway".
- Every one of these is listed above with evidence.

**Security:**
- Only the publishable key is in the bundle.
- A strict CSP with script hashes, HSTS, `frame-ancestors 'none'` and `X-Frame-Options: DENY` (live headers).
- Opt-in public profile.

**Accessibility:**
- One `h1` per page, `lang`, a skip link and visible focus rings.
- No overflow at 390.
- Contrast passes in all presets on the pages scanned, apart from F-07 and the 4.4-4.5 Home tape digits.

**Bundle budget:** the per-phase +15 KB budget is held: +8,955 B since Phase 5 QA.

## 2. Stage 2 proposal

Fixes, in priority order:

1. **F-04: sign-out timeouts** (S). Change `src/site/lib/auth.tsx` and add tests in `src/test/siteSyncSafetyAccount.test.tsx`.
2. **F-02 and F-03: shared-browser clearing and Python sync**, done together so nothing is lost (M).
   - Python stats are added to the synced state blob, additively.
   - Then sign-out clears a registry of per-learner keys.
   - Owner decision needed on the scope (question 3).
   - Files:
     - `src/site/lib/auth.tsx`
     - `src/site/lib/progress.ts`
     - `src/site/lib/account.ts`
     - `src/site/lib/pyPractice.ts`
     - new `src/site/lib/localData.ts`
     - tests `src/test/siteLocalData.test.ts` (new) and `siteSupabaseSyncMerge.test.ts` (extend)
3. **F-06: route-level error boundary with friendly messages** (S). Files: `src/components/ErrorBoundary.tsx` and one wrapper line in `src/site/components/SiteLayout.tsx` (coordinate with B). Add a new test.
4. **F-07: compact step-bar glyph contrast**: one CSS rule (S). File: `src/site/classic-ui.css:88`. Coordinate with C, under original-visualizer rule 3.
5. **F-09: chart theming and Playback accent** (M). Files:
   - `src/site/components/visual/ChartExplorer.tsx`
   - `BusinessLab.tsx`
   - `Playback.tsx`
   - `groupColors.ts`
   - new `src/site/lib/theme/chartTheme.ts`
6. **F-01: route-level lazy loading for `/visual/*` first**, then more groups as time allows (L).
   - Files: `src/site/routes.tsx` (shared: I would take the import lines for the groups I move, and B keeps the rest), new `src/site/components/visual/LazyVisualPages.tsx`, new `scripts/check-bundle-size.mjs`.
   - Gate: same prerendered HTML, no hydration errors (#418/#419), entry gzip measured before and after.
7. **F-10, F-11, F-12: Theme and Motion Studio gaps**, after the owner decides.
   - Files: `src/site/lib/theme/presets.ts`, `fonts.ts`, `types.ts`, `src/site/lib/motion-studio/types.ts`, `config.ts`, the Motion Studio page, and the tests.
   - The Expressive effects in F-12 option (a) touch the Home hero (B) and the project plates (E).
8. **F-13: narrow the CSP to path prefixes** (S). Files: `frontend/scripts/build-site.mjs` / `public/_headers`. Also fix the two Home tape muted colours in Ocean Dark and Forest Technical (`presets.ts`).
9. **F-16: test fixes and the axe spec** (S-M). Files:
   - `e2e/help.spec.ts`
   - `e2e/help-tours.spec.ts`
   - new `e2e/a11y-axe.spec.ts`
   - `package.json` and `package-lock.json` (adding the `@axe-core/playwright` devDependency; needs coordinator approval)
10. **F-14 and F-15: portfolio copy and ZIP error handling** (S), unless E owns `PortfolioExportPage.tsx`, in which case I hand them over.

**Final QA (stage 2, owned by F).** Run it after the coordinator has integrated all agents' changes into one tree.

1. Static checks:
   - `npx tsc --noEmit -p tsconfig.json`
   - `npx eslint src`
   - `node scripts/check-theme-tokens.mjs`
   - `npm run check:motion-wiring`
2. Full vitest: `DAILY_PYTHON=<venv313> TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4`. Expect 302 files or more. The 2 known Daily venv failures (a107 i1, d062 ex2) are classified, not hidden.
3. Build and prerender:
   - Command: `DF_DIST=dist-site-mFqa node scripts/build-site.mjs`.
   - Build with the `VITE_SUPABASE_*` repository variables, so the account paths are in the build under test.
   - Then run `node scripts/check-prerender.mjs dist-site-mFqa`.
   - Compare the page count with 1,555 and the sitemap with 1,528.
4. Measurements:
   - Entry `site-*.js` plus `site-*.css` at gzip -6, against the baseline 1,148,837 + 39,002. Report the top 10 chunks.
   - The same composition script as in this audit.
   - A Lighthouse-style trace of `/`, `/questions/q01-product-revenue` and `/daily/day/1` at 4x CPU throttle: total long-task time and hydration time, before and after (baseline from this tree).
5. Full e2e:
   - Command: `E2E_BASE_URL=http://localhost:5720 npx playwright test --project=desktop --project=mobile`, with `retries: 1` and 1 worker, run in chunks by area so a long run can resume.
   - Exclude `prod-smoke`.
   - Rerun each failure alone, on both the new build and the `b5d2019` build, and classify it as intended change, fixed, pre-existing or flaky (same method as `PHASE5_QA_NOTES.md`).
   - After the spec fixes, the stale specs are expected to pass.
6. Accessibility:
   - The new axe spec, if approved, otherwise this audit's manual scan script, over the 12 pages, both viewports and all 8 preset variants.
   - Then the reduced-motion check.
   - Touch targets at 390.
7. Live verification after deploy (by the coordinator):
   - Run `prod-smoke`.
   - Do the 12-page console-error sweep anonymously.
   - Check that `/login` shows its form.
8. Notes: write `docs/audit-master/F_QA_NOTES.md`, with every command quoted and its result.

## 3. Open questions for the owner

1. **"Original orange and black".** Which look is it?
   - (a) Forged ledger dark: near-black with an ember accent and bone buttons, which is what ships now.
   - (b) Forge Ember: orange buttons on charcoal.
   - (c) A pre-4B palette that should be restored as its own preset.

   This decides whether F-10 is a label change or a new preset.
2. **Motion Studio "Expressive".** Should I add parallax, an animated background and 2.5D tilt as Expressive-only effects (F-12 a)? Or should Expressive be removed from the picker (b)? Today it is identical to Balanced.
3. **Sign-out on a shared browser.** Should sign-out also clear Python history and code, Lab work, assessment drafts and résumé edits from this browser (F-02)? Python stats would be synced first (F-03). Lab documents and résumé edits are not synced, so clearing them deletes them for good, unless they are synced too, which needs more work.
4. **Staging Supabase project** (F-05). Can one be created so the Phase 1 sync and security checklists can finally be run? Without it, sync stays unverified.
5. **`@axe-core/playwright` as a devDependency** (F-16). Do you approve it? It changes the lockfile but adds nothing to the shipped bundle.
