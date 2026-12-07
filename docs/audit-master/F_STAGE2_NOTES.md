# Agent F, stage 2 notes

Running log of stage 2 changes for F (performance, reliability, data safety, accessibility, themes). Findings: [F_FINDINGS.md](F_FINDINGS.md). Decisions: [DATAFORGE_MASTER_PRODUCT_AUDIT.md](../DATAFORGE_MASTER_PRODUCT_AUDIT.md) D1-D13. No commits, no stash. Private builds go in `frontend/dist-site-mF`, which is deleted at the end.

Other agents are editing the same tree at the same time. Earlier in stage 2, `npx tsc` reported errors in their in-progress files (`workspace/progressPort.ts`, `siteIconAndMotionUi.test.tsx`, `siteProjectsMotionView.test.tsx`); the final run below is clean.

## F-01: route-level lazy loading

Files:

- `frontend/src/site/lib/lazyPage.tsx` (new). It provides `lazyPage` and `lazyRoute`. Each page module becomes its own chunk.
  - `preload` is cached, and a failed attempt is forgotten so that the next call retries.
  - The host is a `display: contents` div, so it adds no box and changes no layout.
  - If the chunk failed before hydration, the host keeps the server HTML verbatim. This is the same pattern as `components/lab6/*Routes.tsx` and `LazyVisualNotes.tsx`.
- `frontend/src/site/routes.tsx`:
  - The 57 eager page imports (91 components) became one block of `const XPage = lazyRoute(() => import("./pages/X"), (m) => m.XPage);` lines.
  - Route entries are unchanged: they still read `element: <XPage />`.
  - New `routePreload(route)` reads the `preload` that the element type carries.
  - `loadPage` awaits the data and the chunk together, so prerender and client navigation render synchronously.
  - `NotFoundPage` stays eager.
  - **For B and E (guest route entries):** add the page as one `lazyRoute` line in the block, then use it in the table as before.
- `frontend/src/site/entry-client.tsx`:
  - It fetches the current route's chunk in parallel with index and topics before `hydrateRoot`, so the first render is the real page and hydration matches.
  - A failed chunk is caught. The element then keeps the server HTML, and chunkRecovery reloads once.
- `frontend/vite.site.config.ts`: `cssCodeSplit: false`.
  - Pages are now lazy, and their component CSS (`home.css`, `learn.css`, `anim.css`, xyflow) would otherwise move into per-chunk CSS. That CSS arrives only with the JavaScript, so a prerendered page would paint unstyled first.
  - One stylesheet keeps today's behaviour. The file is now named `style-*.css` instead of `site-*.css`.

Measurements, gzip -6 (`gzip -6 -c <file> | wc -c`):

| Asset | Before (b5d2019, stage 1) | After (this tree) |
| --- | --- | --- |
| Entry JS | `site-EnW57Eg3.js` 3,821,553 raw / **1,148,837** gz | `site-BH6t515i.js` 834,408 raw / **253,630** gz (-895,207 B, -78 %) |
| Entry CSS | `site-DP29579D.css` 218,069 / **39,002** gz | `style-CLSIdcDU.css` 237,106 / **41,956** gz (+2,954 B: CSS that used to be split, now in the one sheet) |
| Total | 1,187,839 | **295,586** |

Build command: `DF_DIST=dist-site-mF node scripts/build-site.mjs`. Result: exit 0, "Prerendered 1562 pages (1535 in sitemap)". The extra pages come from other agents' new routes.

`frontend/scripts/check-bundle-size.mjs` (new) reads the module script and the stylesheet that `index.html` links, then gzips them at level 6.
- Budgets: JS 285,000 B and CSS 47,000 B, which is the new size plus about 12 %. Override with `BUNDLE_BUDGET_JS` or `BUNDLE_BUDGET_CSS`.
- The script is in `package.json` as `check:bundle` and runs in `.github/workflows/ci.yml` and `deploy.yml` after `check:prerender`.
- `node scripts/check-bundle-size.mjs dist-site-mF`: "entry js: 253,613 B gzip (budget 285,000) ok", "entry css: 41,937 B gzip (budget 47,000) ok", exit 0.
- `BUNDLE_BUDGET_JS=200000 node scripts/check-bundle-size.mjs dist-site-mF`: "OVER BUDGET", exit 1.

Browser check: temporary script `.tmp-mF-hyd.mjs` (deleted at the end of stage 2), Chrome at 1440, against `serve-dist.mjs dist-site-mF --port 5720`. It covered 36 URLs: home, Daily, questions, Python, every heavy `/visual/*` page, Visual Notes, projects-lab, dashboard, both Studios, learn, notes, career, portfolio, the lab and datasets pages, workspace, query-visualizer, account, login, flashcards, mindmaps, etl-builder, and three 404s.
- Every URL returned 200 (404 for the three 404s), had its `h1`, set `data-hydrated=true`, and showed full `main` text.
- 31 of 36 had no page error. `/projects-lab` and `/notes` showed #425/#418/#423, and each 404 page logged only its expected 404 resource error.
- Client navigation from `/` to `/visual/charts` rendered the page without errors.
- **Mismatches on `/notes` and `/projects-lab` are a build race, not the lazy loading.** The server HTML says "Theory notes" (A's new copy) while the client renders the old "SQL notes". `NotesPages.tsx` (14:20:45) and `ProjectsPages.tsx` (14:21:06) were saved while the client bundle was compiling; its entry file is stamped 14:21:10. The live site has no error on either page. To recheck in a quiet tree.

## D-13: 404 hydration under a prefix

File: `frontend/src/site/entry-client.tsx`.
- **Cause:** the host serves the prerendered 404 page (rendered for `/404`) for any unknown URL. The layout reads the real URL (sidebar, breadcrumbs), so hydration did not match.
- **Fix:** when the embedded path differs from `location.pathname`, the client renders fresh with `createRoot` instead of `hydrateRoot`.
- **Result** (same sweep): `/questions/q999-nope`, `/visual-notes/sql/q999-nope` and `/no-such-page-xyz` returned 404 with "Page not found". The only console line was the expected "Failed to load resource: … 404". No #418 or #423.

## F-06: page-level error boundary

- `frontend/src/components/ErrorBoundary.tsx` (rewritten):
  - **`RouteErrorBoundary`** sits inside the layout and resets when `resetKey` (the page path) changes.
    - Shows a plain-language message, "Try again", "Reload page" and "Go to the home page".
    - The raw message appears only under a collapsed "Technical details" and in the diagnostics log.
    - A chunk-load error (Chrome, Firefox and Safari wording) dispatches `vite:preloadError`, so `lib/chunkRecovery.ts` makes its single reload. It then offers "Reload page" rather than "Try again".
  - **`ErrorBoundary`** (app level) uses the same copy. "Reload page" now reloads the same URL instead of going to `/`.
- `frontend/src/site/SiteApp.tsx`: wraps the page element in `RouteErrorBoundary`.
  - It goes there rather than in B's `SiteLayout.tsx`. SiteApp is where the page element is chosen, and nobody owns it, so no guest edit was needed.
  - It adds no DOM, so the SSR markup is unchanged.
- Test: `src/test/siteErrorBoundary.test.tsx` (new). It covers navigation surviving an error, Try again, reset on navigation, chunk errors handed to chunkRecovery, the app-level fallback, and classification.

## F-04 and F-02: sign-out (D10)

- `frontend/src/site/lib/auth.tsx`:
  - `signOut(opts?: SignOutOptions)` with `{ force?, removeLocalData? }`.
  - Every network step is time-limited:
    - finalFlush (8 s, as before);
    - the audit row is now fire-and-forget through `send()`;
    - the activity flush has `withTimeout`, at `signOutLimits.stepMs` (5 s);
    - `sb.auth.signOut()` has `withTimeout`. If it stalls, `dropStoredSession()` removes `sb-*-auth-token` (and its PKCE verifier) and the session state is cleared, so the browser is signed out anyway.
  - `removeLocalData: true` runs `clearLearnerData()`.
  - The unsynced guard is unchanged. With unsynced work nothing is removed, even with `removeLocalData`.
- `frontend/src/site/lib/localData.ts` (new) is a registry of every `sqlp.` / `df.` storage key, by kind: `synced`, `learner` (browser-only work), `preference` or `session`. It provides `kindOf`, `clearLearnerData` and `clearSyncedCopies`.
- `frontend/src/site/pages/AuthPages.tsx` (AccountPage; unowned) adds the checkbox "Also remove this account's data from this browser". Its explanation says the data is kept only in this browser, that ticking deletes it for good, and that theme and motion settings stay. It is off by default.
- The header menu sign-out (B's `SiteLayout.tsx`) and the unsynced dialog (`SyncNotices.tsx`) are unchanged. Plain sign-out never removes browser-only work.
- Tests:
  - `src/test/siteSignOutSafety.test.tsx` (new):
    - a never-answering `auth.signOut`;
    - "sign out anyway" with every request stalled, the activity flush included;
    - plain sign-out keeps the work, while `removeLocalData` removes it and keeps theme and motion;
    - `removeLocalData` does not bypass the unsynced guard;
    - `dropStoredSession`.
  - `src/test/siteLocalData.test.ts` (new) scans the source for storage literals and fails on an unclassified key. It has already caught B's new `df.goal.v1`, now classified as `preference`.

## F-03: Python solved state synced (no migration)

- The data lives in `profiles.state`, which is an existing JSON column, as an additive `pyStats` field. No new table, column or Supabase migration is needed.
- `frontend/src/site/lib/pyStats.ts` (new):
  - `PyStat` and `sanitizePyStats`.
  - `mergePyStats`: higher counts, earliest first solve, latest check, with a pass winning a tie. It is commutative, idempotent and associative.
- `frontend/src/site/lib/progress.ts`:
  - `Progress.pyStats?`.
  - On load, a one-time merge of this browser's `sqlp.py.stats`, done only when there is something to merge, so an old record loads unchanged.
  - New functions `recordPyStat`, `absorbLocalPyStats` and `subscribeProgress`.
  - `resetProgress` marks the migration as done, so old local counters do not flow back into a reset record.
- `frontend/src/site/lib/account.ts`: `RemoteState.pyStats`, merged in `mergeProgress` (absent on both sides stays absent) and written by `progressToState`.
- `frontend/src/site/lib/pyPractice.ts`:
  - `readStats()` = local copy merged with the record.
  - `recordPyAttempt` also writes `recordPyStat`.
  - `subscribeStats` also fires on progress changes, such as an account merge.
  - `PyStat` is re-exported from `pyStats.ts`.
- `auth.tsx`: before the final push, `absorbLocalPyStats()`. After a successful sign-out, `clearSyncedCopies()` removes `sqlp.py.stats`, now classified `synced`.
- Test: `src/test/siteSyncPyStats.test.ts` (new). It covers the merge laws, sanitising, the `profiles.state` round trip, the one-time merge, the reset guard, and `absorbLocalPyStats`.

## CI: content-registry drift check (coordinator add-on)

- Added `npm run check:content-registry` as a workflow step before "Prerender production site" in both `.github/workflows/ci.yml` and `deploy.yml`.
- I chose the workflow over `build-site.mjs` so that private and local builds are not blocked by registry drift, while CI and deploy fail on it.
- Run here: `npm run -s check:content-registry` gave "src/site/content/registry.json is current.", exit 0.

## Test runs (early)

- `TZ=UTC npx vitest run src/test/siteSyncPyStats.test.ts src/test/siteSignOutSafety.test.tsx src/test/siteSyncSafetyAccount.test.tsx src/test/siteSupabaseSyncMerge.test.ts src/test/siteProgressCompat.test.ts src/test/siteDataSync.test.ts src/test/siteSyncSafetyEngine.test.ts src/test/siteSyncSafetyStorage.test.ts src/test/siteLearningEventsSync.test.ts src/test/sitePyPractice.test.ts src/test/siteLocalData.test.ts src/test/siteRevision.test.ts`
  - First run: 5 failed.
    - The new `df.goal.v1` key was unclassified.
    - My own test expectation was stale.
    - `siteProgressCompat` "loads unchanged" failed because the migration marker was added even with nothing to merge. Fixed: the marker is now added only when local counters exist.
  - Rerun of the 4 affected files: "Test Files 4 passed (4), Tests 30 passed (30)".
- `TZ=UTC npx vitest run src/test/siteErrorBoundary.test.tsx`: "Tests 5 passed (5)".

## F-07: Classic toolbar "ink" button contrast

- `frontend/src/site/classic-ui.css`: one rule after `.vizc-bar-btn.bg-accent`, with an F-07 comment. This is the only change to that file.
  ```css
  .vizc-bar-btn.bg-ink, .vizc-bar-btn.bg-ink:hover:not(:disabled) { color: rgb(var(--color-surface)); }
  ```
- Verified by `e2e/sql-practice-release-matrix.spec.ts:667` on the final build (results under "Final checks").

## F-16: stale specs and the axe scan

- `e2e/help.spec.ts:89`: compares the panel background with a probe element painted `rgb(var(--color-surface-raised))` instead of the literal `rgb(255, 255, 255)`, and asserts the light and dark backgrounds differ.
- `e2e/help-tours.spec.ts`: loads `src/site/help/registry.ts` outside the page, because the registry uses `import.meta.glob` and imports JSON. It no longer imports `/src` inside the page, so it runs against a built site.
  - First version: an in-process vite server with `ViteNodeServer`/`ViteNodeRunner`. It hung the Playwright worker: one run was still stuck after 5 h 47 min, and the 900 s test timeout never fired. I killed both runs.
  - Final version: `execFileSync(node_modules/.bin/vite-node, ["e2e/help-sections.print.ts"], { timeout: 120_000 })`, the same way `npm run content:registry` runs. The new helper `e2e/help-sections.print.ts` prints the section ids, titles, homes, pending flags and tours as JSON. It does not match Playwright's spec pattern. Standalone, it ran in 1.3 s.
- New `e2e/a11y-axe.spec.ts`: axe-core over the 12 pages of the stage-1 audit, desktop and mobile, tags wcag2a/2aa/21a/21aa/22aa. It fails on serious and critical issues and logs moderate and minor ones. Excluded: `.monaco-editor` and the Visual Notes sketch layer.
- `frontend/package.json`: devDependency `"@axe-core/playwright": "4.10.2"`. The lockfile gained only `@axe-core/playwright` 4.10.2 and `axe-core` 4.10.3. **Coordinator: lockfile change.**
- First axe run (build from before the fixes below): `E2E_BASE_URL=http://localhost:5720 npx playwright test a11y-axe --project=desktop --project=mobile --retries=0` gave "5 failed, 19 passed (9.2m)". Three real issues:
  - `target-size` (serious), `/questions` and the question page: the `HelpTooltip` button is 20x20.
  - `aria-prohibited-attr` (serious), `/dashboard`: `<p class="df-bigfig" aria-label=…>`.
- Fixed by two guest edits (below). Final result under "Final checks".

## F-08: touch targets

- Guest edit, `frontend/src/site/help/HelpTooltip.tsx` (unowned), one line: the trigger is `h-6 w-6` instead of `h-5 w-5`, so the hit area is 24x24 (WCAG 2.2 AA) and the layout grows by 4 px. A first try with `-m-0.5` to keep the 20 px footprint failed axe ("partially obscured … 22px by 24px"), so the margin was dropped. This one component is the `/questions` difficulty help, the `/daily` streak help and every help "?" button.
- Guest edit, `frontend/src/site/pages/LearnPages.tsx` (dashboard big figure, not B's Continue block), one block: the `aria-label` on the `<p>` moved into an `sr-only` span. Screen readers read the same sentence.
- Left for the owners (axe does not flag them as serious; listed in F_FINDINGS F-08):
  - C: `/questions` filter checkboxes 13x13 (`pages/QuestionsPage.tsx`).
  - C: `/daily` roadmap tick links 8x32 with `tabindex=-1` (`components/daily/*`).
  - B: home standalone CTA links 22 px tall (`components/home/home.css`).

## F-09: chart theme tokens

- New `frontend/src/site/lib/theme/chartTheme.ts`: `chartGrid`, `chartTick`, `chartAxisStroke`, `chartTooltip` (from `--chart-grid`, `--chart-tick`, `--chart-tooltip-bg`, `--chart-tooltip-border`), `heatColor(t)` (from `--heat-3`, capped at 60 % so cell text keeps 4.5:1), `useChartAnimation()` and `chartAnimate()` (off under reduced motion).
- `components/visual/ChartExplorer.tsx`, `BusinessLab.tsx`: colour and animation props only. Grid, axes and tooltips use the helpers. Heatmaps use `heatColor`. ChartExplorer series pass `isAnimationActive={chartAnimate()}`; BusinessLab was already `false`.
- `components/visual/groupColors.ts`: the 8 fixed hex values became theme tokens (secondary, success, warn, danger, hot, info, accent, ink-muted).
- `components/visual/Playback.tsx`: `accent-[rgb(var(--color-accent))]` (the old value was invalid, so the accent never applied). Colour only; no Playback logic touched.
- Test: `src/test/siteChartTheme.test.ts` (new), 6 tests. `node scripts/check-theme-tokens.mjs`: "0 hard-coded colour finding(s)".

## F-10 (D4): Original is "orange and black"

- `lib/theme/presets.ts`: the Original (Forged ledger, id `original`) description is now "The original orange and black: warm charcoal with an ember-orange accent and bone buttons, plus a paper variant." Ids, colours and `sqlp.theme` are unchanged.
- `components/theme/ThemeGallery.tsx`: every preset card shows its description; Original adds "Follows your dark / light / system choice."

## F-11: more fonts (no downloads)

- `lib/theme/fonts.ts`: 8 new system character stacks, no font files and no font host: Humanist sans, Geometric sans, Industrial sans, Rounded sans, Transitional serif, Old-style serif, Slab serif, Alternative code. Each ends in a generic family. Heading now has 13 choices (was 6), body 9 (was 4), code 3 (was 2).
- `lib/theme/types.ts`: stale comment fixed (the default heading is `instrument-serif`, not "space-grotesk").
- Existing saved fonts are unchanged: ids are only added. The existing test "needs no download" covers the new entries.

## F-12 (D5): Expressive is distinct; opt-in ambient background

- New effect `ambient` (a faint ember and steel glow drifting slowly behind the page).
  - `lib/motion-studio/types.ts`: `MotionEffects.ambient`. On only in the Expressive row; Balanced (the default), Minimal and Reduced keep it off. New `OPTIONAL_EFFECT_KEYS = ["ambient"]`.
  - `store.ts` `parseMotionPrefs`: a stored preference without `ambient` reads it as off. It still rejects a missing original key or a non-boolean value. Reading never rewrites storage.
  - `config.ts`: `OFF` gains `ambient: false`; the effective flag is off under OS reduced motion, the Reduced profile and low-end devices, like every effect.
  - `prepaint.ts` and the copy in `frontend/site.html` (unowned; the existing test requires the two to be identical): 6 effects; index 5 may be absent and then reads as off. The CSP hash is computed by the build.
  - `components/motion/motionStudioModel.ts`: label "Ambient background", description, and a new Expressive summary.
  - CSS in `frontend/src/site/site.css` (unowned; appended block): `html[data-df-fx-ambient="on"] body::before`, transform-only, two passes (about 96 s at normal speed, scaled by `--motion-scale`) and then it rests, because `siteMotion.test.ts` forbids decoration that moves forever. Hidden under `prefers-reduced-motion` and in print. No JavaScript, so no bundle cost.
  - `scripts/check-motion-wiring.mjs` (unowned): `ambient: /data-df-fx-ambient/` in the page-level primitive table. `node scripts/check-motion-wiring.mjs --strict`: "every effect switch has a consumer."
- Existing preferences: Minimal, Balanced, Reduced and custom toggles load exactly as saved, with ambient off. A saved Expressive keeps its five switches and also stays without the new background; the Studio then shows "Expressive (Custom)". I chose this over switching the background on for them, because D5 says opt-in.
- Not built (D5 "only if time allows"): parallax and 2.5D tilt. `DepthCard`/`usePointerDepth` exist but no page uses them; wiring them needs B (home) and E (project plates).
- Tests: new `src/test/siteMotionStudioMigration.test.ts` (8 tests: legacy five-key preferences per profile, custom toggles, no rewrite, missing original key still invalid). Updated for the sixth effect: `siteMotionStudioStore` (Expressive differs from Balanced; Balanced ambient off), `siteMotionStudioConfig` (two pre-paint cases with five-key stored JSON), `siteMotionStudioUi` (6 switches, "6 of 6"), `siteMotionStudioWiring` (key list).
- Browser check on the final build (temporary script, deleted): default `data-df-fx-ambient="off"` and `body::before` `content: none`; Expressive with ambient on gives `"on"` and animation `df-ambient-drift`; a five-key Expressive preference gives `"off"` and the summary "Expressive (Custom), Normal speed, 5 of 6 effects active"; with `reducedMotion: "reduce"` it is `"off"`. No page errors. Screenshot: `scratchpad/mF/ambient-expressive.png`.

## F-13: CSP narrowed to the pinned jsdelivr paths

- `scripts/build-site.mjs`: `script-src`, `connect-src`, `style-src` and `font-src` allow only `https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/` and (script and connect) `https://cdn.jsdelivr.net/pyodide/v0.29.5/`, instead of the whole host. The paths are read from `lib/monacoLoad.ts` and `lib/pyodide.worker.ts` at build time, and the build fails if either is not found, so a version bump cannot leave the policy behind.
- Emitted header on the final build: `script-src 'self' 'wasm-unsafe-eval' 'sha256-…' https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/ https://cdn.jsdelivr.net/pyodide/v0.29.5/ https://static.cloudflareinsights.com`.
- `serve-dist.mjs` applies `_headers`, so the local checks ran under this policy. Monaco loaded on `/questions/q01-product-revenue` with no console errors. Pyodide is covered by `e2e/master-loop-python.spec.ts` (results under "Final checks").

## F-14, F-15: for E (portfolio files)

E owns `pages/PortfolioExportPage.tsx`. Both are still open there; I did not edit the file.
- F-14 (line ~153): "DataForge never stores your GitHub token" is not true of the browser state, because supabase-js persists `provider_token` in the session. Suggested copy: "DataForge does not save the token itself. It stays in this browser's sign-in session until you sign out."
- F-15 (line ~143): the ZIP button's `onClick` has no try/catch, so a failed `import("fflate")` or `zipSync` is an unhandled rejection with no message. Suggested: wrap it in try/catch, use the existing `busy` state, and show the error.

## F-17

No action, as planned. After F-01 the entry still carries the lazy thunk map for concept and guide markdown; it is inside the bundle budget.

## README (test and build numbers)

- `README.md` lines 140, 143, 167: "324 test files" (counted with `ls frontend/src/test | grep -cE "\.test\.(ts|tsx)$"`). I did not write a test count, because the full suite is not run until stage 3. Build: "1,563 static HTML pages (1,536 listed in sitemap.xml), robots.txt and 150 OpenGraph cards", from the final private build, plus the registry and bundle checks.
- **Stage 3:** add the test count from the full run.

## Guest edits and unowned files touched (each one block unless noted)

- `src/site/pages/AuthPages.tsx` (AccountPage): the "Also remove this account's data from this browser" checkbox (F-04).
- `src/site/pages/LearnPages.tsx`: dashboard big figure `sr-only` label (axe).
- `src/site/help/HelpTooltip.tsx`: 24 px trigger (F-08).
- `src/site/SiteApp.tsx`: the `RouteErrorBoundary` wrap (F-06).
- `src/site/entry-client.tsx`: route preload and the 404 `createRoot` path (F-01, D-13).
- `src/site/site.css`: appended ambient block (F-12).
- `frontend/site.html`: the pre-paint snippet copy (F-12).
- `scripts/check-motion-wiring.mjs`: one table line (F-12).
- `src/test/siteSupabaseSyncLive.test.ts`: `pyStats` added to its list of pushed state keys (F-03; the hygiene test compares it with `progressToState`).
- `vite.site.config.ts`, `.github/workflows/ci.yml`, `deploy.yml`, `package.json`, `README.md` numbers.

## Failures seen that are not mine (for the coordinator)

- `src/test/siteHelpContent.test.ts`, 2 failures in the current tree:
  - `projects-scenarios: control "Export Notes (PDF)" not found anywhere in app source`. The help content names a control that no longer exists (help content is A's).
  - 37 tooltip names "vs /^(?!More)/". That regex comes from `e2e/ux-redesign.spec.ts`, modified by another agent, which makes every tooltip name ambiguous for the test.

## F-05: real Supabase sync (owner action; F documents)

Not run: it needs a staging Supabase project and test accounts, and the contract forbids creating accounts on the live site. Owner checklist for a staging run (build with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` of the staging project, or sign-in is hidden):
1. Two browsers, same account. Solve a SQL question in A and a Python problem in B. Reload both: each shows both solves (Python via the new `pyStats` field in `profiles.state`, no migration).
2. Offline then online: in A, go offline (DevTools), solve two questions, come back online. B shows them after a reload.
3. Sign out with unsynced data: offline in A, solve one, then sign out while still offline. The final push fails (8 s limit), nothing is erased, and the "not synced" notice offers a backup. Back online, sign out again: it succeeds and B shows the solve. Then "Sign out anyway" while offline must finish within about 5 s per step.
4. Sign out with the box ticked: `localStorage` keeps only preference keys (`sqlp.theme`, `sqlp.themeStudio.v1`, `sqlp.motionStudio.v1`, ...). The list is `LOCAL_KEYS` in `lib/localData.ts`.
5. The automated stand-ins that did run are the fake-client suites: `siteSignOutSafety`, `siteSyncSafety*`, `siteSupabaseSync*`, `siteSyncPyStats` (results above and below).

## Final checks (stage 2, private build `dist-site-mF`)

Static checks and unit tests:
- Build: `DF_DIST=dist-site-mF node scripts/build-site.mjs`, exit 0, "Prerendered 1563 pages (1536 in sitemap)".
- Bundle check: `node scripts/check-bundle-size.mjs dist-site-mF`:
  - "entry js: 259,934 B gzip (budget 285,000) ok"
  - "entry css: 42,496 B gzip (budget 47,000) ok"
  - The JS entry grew from 253,630 B at the F-01 measurement, as other agents' work landed.
- `npx tsc --noEmit -p tsconfig.json`: exit 0, no output.
- `npx eslint <every file I changed or added>`: exit 0, 0 errors. The 7 warnings are "File ignored" for e2e, scripts and `vite.site.config.ts`, which the eslint config ignores.
- `node scripts/check-theme-tokens.mjs`: 0 findings.
- `node scripts/check-motion-wiring.mjs --strict`: "every effect switch has a consumer."
- Targeted vitest, `TZ=UTC npx vitest run siteAccount siteChartTheme siteClassicArchitecture siteDailyProgress siteDataSync siteErrorBoundary siteHomeMotion siteLearnHub siteLearningEventsSync siteLocalData siteMotion siteNavFocus siteProgressCompat siteRuntimeResilience siteSanityAudit siteSignOutSafety siteSupabaseSync siteSyncPyStats siteSyncSafety siteTheme siteUxHome vnotesPages siteIconAndMotionUi siteDashMotion`:
  - First run: "Test Files 2 failed | 41 passed (43), Tests 2 failed | 610 passed | 6 skipped".
    - `siteMotion` "site.css has no infinite animation": my ambient animation was infinite. I made it two passes.
    - `siteSupabaseSyncLive` key-list hygiene: I added `pyStats` to its list.
  - Rerun of those files plus `siteSupabaseSyncMerge` and `siteSyncPyStats`: "Tests 54 passed | 6 skipped (60)". The 6 skipped are the live tests that need Supabase credentials.
  - `TZ=UTC npx vitest run siteMotionStudio src/test/siteThemeStudioStore.test.ts`: "Test Files 7 passed (7), Tests 150 passed (150)".
  - `TZ=UTC npx vitest run siteHelpCore siteVisualHelp siteHelpContent siteDashboard siteDashLearner siteLearnTopicAudit siteMotionStudio siteThemeStudio`: "2 failed | 398 passed". Both failures are in `siteHelpContent` and are not mine (see "Failures seen that are not mine").

Browser checks (Chrome, `serve-dist.mjs dist-site-mF --port 5720`, which applies `_headers` and so the narrowed CSP):
- `E2E_BASE_URL=http://localhost:5720 npx playwright test e2e/a11y-axe.spec.ts e2e/help.spec.ts e2e/sql-practice-release-matrix.spec.ts:667 e2e/master-loop-python.spec.ts --project=desktop --project=mobile --retries=0 --workers=2`: "1 failed, 71 passed (8.5m)".
  - **axe: all 24 pass** (12 pages, desktop and mobile; no serious or critical violations).
  - `help.spec.ts`: all pass, including :89.
  - `master-loop-python.spec.ts`: passes on desktop and mobile. Pyodide loads from `cdn.jsdelivr.net/pyodide/v0.29.5/` under the narrowed CSP and runs the checks.
  - `sql-practice-release-matrix.spec.ts:667`:
    - Desktop passes, both themes.
    - Mobile [light] fails after the F-07 contrast assertion has passed. The failure is the later click on "Step bar: back": the bar is "not visible" after "forward", and `rowflow-live` intercepts the pointer. This is mobile layout in the Classic visualizer (do-not-touch), not contrast. Rerun result below.
- `E2E_BASE_URL=http://localhost:5720 npx playwright test e2e/help-tours.spec.ts --project=desktop --retries=0`: "1 failed" (3.4 min).
  - The spec now runs against a built site: 21+ tours were walked.
  - It finds two real stale tour targets, `query-visualizer/go` and `sql-practice/submit`. Their selectors in `help/content/sql.ts` (A's file) no longer match the page: `main button.inline-flex.bg-accent` and `#editor button[class*="border-accent/40"]`.
  - The ENOENT trace errors in the log came from running it at the same time as the other run (shared `test-results/`). They are not a test failure.
- Temporary verification script, deleted: Monaco loads on `/questions/q01-product-revenue` under the CSP with no console errors. `/notes`, `/projects-lab`, `/dashboard`, `/settings/motion`, `/nope-404` and `/questions/zzz-missing` hydrate with their h1 and no console errors. The earlier `/notes` and `/projects-lab` hydration errors were the build race noted under F-01 and are gone.
- Mobile rerun of the F-07 spec: `E2E_BASE_URL=http://localhost:5720 npx playwright test e2e/sql-practice-release-matrix.spec.ts:667 --project=mobile --retries=0 --repeat-each=2` gave "4 passed (38.5s)" (light and dark, twice each). The earlier mobile failure was flaky under the 2-worker load. **F-07 passes at desktop and mobile.**

## Left open after stage 2 (F)

- F-05: owner staging run (checklist above).
- F-12: parallax and 2.5D tilt are not built (D5 "only if time allows"). They need B (home hero) and E (project plates).
- F-14, F-15: for E (suggested code above).
- F-08 remainder: for C (filter checkboxes, Daily ticks) and B (home CTAs). Axe does not flag them as serious.
- Help-tour targets `query-visualizer/go` and `sql-practice/submit` are stale, for A (`help/content/sql.ts`).
- The two `siteHelpContent` failures, for A and the author of the `ux-redesign.spec.ts` change.
- README: add the vitest test count after the stage-3 full run. Row A-05 ("test and build numbers left to F") can then move to Fixed.
- Not verified here: Firefox and WebKit, and real Supabase. The private build had no `VITE_SUPABASE_*`, so sign-in UI was not exercised in the browser; the sign-out logic is covered by the fake-client unit tests.

## Cleanup

My serve process (port 5720), `frontend/dist-site-mF`, the `frontend/.tmp-mF-*` scripts and my `frontend/test-results` artifacts were removed at the end of stage 2. Other agents' servers were not touched.
