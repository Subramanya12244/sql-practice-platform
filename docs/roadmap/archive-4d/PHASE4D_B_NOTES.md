> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4D, agent B (Theme Studio): notes

Status: implementation done; final production-build verification recorded at the bottom.

## What was built

| Area | Files |
| --- | --- |
| Store, migration, CRUD | `frontend/src/site/lib/theme/store.ts` (`sqlp.themeStudio.v1`, cache `sqlp.themeStudio.css`), `runtime.ts` (apply + cache write, microtask-coalesced), `useTheme.tsx` (hooks) |
| Colour | `lib/theme/color.ts`: HEX validation, `COLOR_META`, `evaluateContrast` / `contrastWarnings` on A's `contrast.ts` (warn only) |
| Fonts | `lib/theme/fonts.ts` (catalogue: 6 heading/body sans+serif, 2 body-only, 4 code, 2 system), `fontLoader.ts` (one `<link id="df-theme-fonts">`, display=swap, de-duplicated against what the head ships) |
| Pre-paint | `frontend/site.html` inline script extended |
| Monaco | `lib/monacoTheme.ts` (`studioThemeData`, `editorThemeFor`; Forge themes kept for Original), `components/CodeEditor.tsx`, `src/components/SqlEditor.tsx` |
| UI | `pages/ThemeStudioPage.tsx`, `components/theme/{ThemeGallery,MiniPreview,ColorControls,FontControls,ContrastPanel,ThemeActions,LivePreview,LazyThemeStudio}.tsx` |
| Wiring | `contexts/ThemeContext.tsx`, `components/ThemeToggle.tsx`, `pages/SettingsPage.tsx` (Appearance block), `routes.tsx` (one import line + one route line) |
| Tests | `src/test/siteThemeStudioStore.test.ts` (30), `siteThemeStudioColor.test.ts` (35), `e2e/theme-studio.spec.ts` (14) |

## Decisions

* **Account sync: local only.** Progress/profile state (`profiles.state`, per-question rows) is the synced schema and has no safe place for appearance; adding one would touch that schema. The Studio says so in its help text. No backend change.
* **Original**: legacy `sqlp.theme` (dark/light/system) stays authoritative and is never written by the Studio. Original's palette is read-only in the Studio ("Customize a copy" duplicates the variant on screen into a custom theme). Original's fonts are editable; with default fonts Original writes no CSS, no cache and no `df-theme-vars` element (zero change).
* **Live edits** (`ThemePrefs.overrides` / `fonts`) belong to the active theme. Selecting another theme drops colour edits; fonts persist across built-ins and reset on a custom theme (which carries its own). "Save changes" writes edits into the active custom theme; "Save as custom theme" snapshots what is on screen.
* **Pre-paint cache format**: `sqlp.themeStudio.css` = `/*df{"v":1,"id":"...","mode":"light"|"dark"|null,"fonts":"<google css2 href>"|null}*/` + CSS from `applyTheme`. The bootstrap ignores it unless `prefs.version===1`, header id equals `prefs.activeId`, size under 60 kB and the CSS has no `@`, `url(`, `expression` or backslash. The font href must start with the Google css2 origin and match a strict character class.
* **Bad data**: invalid JSON, wrong shape, version other than 1, over 200 kB: Original applies and `StudioState.ignored` is set (the Studio shows a notice). A future-version blob is copied to `sqlp.themeStudio.v1.backup` before the first write so it is not destroyed. Individually tampered custom themes (bad id, colours, mode, name) are dropped; the rest survive. A deleted active custom theme falls back to Original.
* **Fonts**: new custom themes and every non-Original preset default to Space Grotesk / Inter / JetBrains Mono; Original keeps Inter / Inter / JetBrains Mono. Per selected family only the weights the UI uses are requested (body 400-700, heading 600/700 + chosen, code 400/600 + chosen). No size-adjust: I do not have verified fallback metrics for these families and will not invent them; `display=swap` plus system stacks is what limits breakage.
* **Editors**: while the theme is pristine Original, Monaco keeps exactly its old font/size (CodeEditor 13 px default Monaco font, SqlEditor 14 px IBM Plex Mono stack). Any other theme, or edited Original fonts, applies the Studio code font, weight and size. Monaco `remeasureFonts()` runs after the font loads so the cursor does not drift.
* **`index.html`** (local app) unchanged: no Studio route exists there and nothing writes Studio prefs on that origin. `ThemeProvider` still starts the runtime, which is a no-op for Original.
* **Lazy route**: `LazyThemeStudioPage` renders only the fallback (title + h1) on the server and first client render, then mounts the lazy chunk after `useEffect`. A lazy component that suspends during prerender leaves `<!--$!-->` and `scripts/check-prerender.mjs` fails (see "For others").

## Rejected ideas

* Silently correcting low-contrast colours (brief forbids; the panel only warns).
* Per-theme font storage in `ThemePrefs` (types are frozen; fonts-on-top-of-theme is enough).
* Editing Original's colours in place (would break "Original never silently replaced").
* Syncing prefs through `profiles.state` (see above).
* One `<link>` per font request (contract says one link; the link grows to the union instead).

## For others

* **A**: `deriveFullTokens(originalDefinition(mode))` gives Original a blue `--color-cta` (from `primary #7c9bff`) in the gallery card, while the real Original buttons are teal. Cosmetic, only in the mini preview. Everything else I needed from A was there (`applyTheme` returning `css`, `fontStackResolver` param, `deriveFullTokens`, studio kit).
* **C**: `MotionStudioRoute` uses `lazy` + `Suspense` directly in the route element; on my first build `scripts/check-prerender.mjs` reported both `/settings/motion` and `/settings/theme` with a failed Suspense boundary. I fixed mine with a mounted gate (see `components/theme/LazyThemeStudio.tsx`); the motion page needs the same.
* **D**: `ThemeToggle` now renders a link to `/settings/theme` (testid `theme-toggle-studio-link`) when a non-Original theme is active; `useTheme()` also returns `themeId`, `themeName`, `isOriginal`.
* **E**: `PracticePanel` still passes `themes={{...FORGE_THEMES, define}}` to `SqlEditor`; that prop now only means "public site", and the editor takes its theme from the Studio. No change needed there.

## Verification

See the end of this file (appended after the production-build run).

### Verification (run 2026-12-03/04, Chrome via Playwright, private build `dist-site-b`, port 5522; dist deleted afterwards)

* `npx tsc --noEmit -p tsconfig.json`: exit 0 (whole project).
* `npx eslint` on all my files plus `lib/theme/**`: no findings.
* `TZ=UTC npx vitest run src/test/siteThemeStudioStore.test.ts src/test/siteThemeStudioColor.test.ts`: 77 passed (store 42, colour/fonts/Monaco 35). Includes the real `site.html` inline script run in jsdom (Arctic cache applies; bad caches ignored: other theme id, `url()`, `@import`, backslash, broken header, future version, blocked storage) and a check that the Motion Studio snippet is in it verbatim.
* `node scripts/build-site.mjs` (DF_DIST=dist-site-b): 1161 pages prerendered; `node scripts/check-prerender.mjs dist-site-b`: no failed Suspense boundaries; one inline script in `/settings/theme`, its sha256 is in the CSP `script-src`.
* `E2E_BASE_URL=http://localhost:5522 npx playwright test e2e/theme-studio.spec.ts --project=desktop --project=mobile`: 27 passed, 1 skipped (the toggle test is desktop-only by design). Covers: every preset, Arctic Light exact palette by computed style (Cloud `rgb(244, 248, 247)`, Deep Petrol `rgb(21, 60, 74)`, `--color-brand` `36 125 145`, Pale Ice `220 239 235`, Signal Mint `99 214 194`), custom colour global + reload, invalid HEX, contrast warnings, save/rename/duplicate/delete, no-flash with all scripts blocked, corrupted/truncated/future/tampered storage, legacy `sqlp.theme=light`, fonts per category + single link, Original unchanged fonts, Monaco font + editor background.
* Entry bundle: `site-*.js` 3,732,669 B (baseline) to 3,800,239 B (this worktree, all agents together, +1.8%). The Studio UI is a separate 26.8 kB chunk. I did not isolate my own share of the entry growth (store, fonts, colour, runtime plus A's derive/presets are imported by `ThemeContext`).
* `node scripts/check-theme-tokens.mjs --owner=B`: 0 findings (hex examples in messages are exempted with a reason; `monacoTheme.ts` is exempt for the Original Forge tables).

### Screenshots (Chrome, looked at)

Directory: `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/afd86842-e063-49ee-bb0e-454d9cc2ee59/scratchpad/agent-b/shots/`
`{desktop,mobile}-{original,arctic,lowcontrast}-{top,full}.png` and `{desktop,mobile}-lowcontrast-warnings.png`. Desktop is 1440x900, mobile 390x844. The low-contrast set is Arctic Light with Text `#c9d6d3`, Muted `#a9bbb8`, Accent `#7fd9c9`: five error warnings, each naming the pair and ratio with "Edit ..." links. Fixed after looking: gallery card names were truncated ("Original Dat..."), and the Original card showed Arctic's mode instead of Original's own variant.

### Not verified

* Firefox / WebKit (not run).
* Google Fonts download itself: in this environment the e2e checks the declared stacks and the `<link>`; actual glyph arrival was not asserted. Failure and timeout handling (`getFontStatus`) is code-only, no browser test.
* Signed-in behaviour (prefs are local by design; no Supabase run).
* Monaco in a real Python editor page (checked on `/playground` only).
* Cross-tab `storage` event sync (implemented, not tested).
