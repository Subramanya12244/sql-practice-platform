# Phase 4D port: Theme Studio and Motion Studio on the forged ledger

Branch `phase4d/studios-on-4b`, based on production `main` at `508713e` (Phase 4B "forged ledger"). Source: the unfinished Phase 4D worktree, read only. Only the two Studios and their entry points were ported. None of the 4D page redesigns (Home, Dashboard, Daily, Practice, Projects, Learn, nav chrome layout, footer) and no repo-wide colour sweep came with them.

## What shipped

* **Theme Studio** at `/settings/theme`: built-in presets (Forged ledger, Arctic Light, Ocean Dark, Forest Technical, Minimal Light, Midnight, Forge Ember), custom colours with HEX validation and WCAG warnings that name the pair and ratio, a font picker, save / rename / duplicate / delete custom themes, per-colour and full reset, live preview.
* **Motion Studio** at `/settings/motion`: profiles Minimal, Balanced, Expressive, Reduced Motion; speed Slow 1.6x / Normal / Fast 0.65x; five effect switches; live preview; Replay.
* Entry points: two sidebar links (Theme Studio, Motion Studio), a Settings "Appearance" block, the quick theme select in the theme toggle, the "Animations" select (now a shortcut to the motion profile).
* Pre-paint: one inline script in `site.html` applies a saved theme from `sqlp.themeStudio.css` and the motion attributes (`data-df-*`, `--motion-scale`) before first paint.
* Monaco follows the editor colours and code font stack of the active theme.

## Default parity (nothing changes unless the learner opts in)

* "Forged ledger" is exactly what `main` ships: the Original preset derives an empty token map, injects no style tag and writes no cache. Dark and paper follow the existing `sqlp.theme` setting, which is untouched.
* Pixel check against a clean `main` build (same Chrome, reduced motion, dark and light, 1440 and 390 wide, seven routes): identical except the two new sidebar links on desktop and the Settings page (the Appearance block). Home is pixel-identical.
* Home layout shift with the font files held 1.5 s: 0.0027 at 1440 and 0.0000 at 390, identical to `main`. `/dashboard` 0.0127 and 0.0001, identical to `main`. No hydration error (#418) on `/dashboard`, `/`, `/settings` in either build (the #418 seen in the 4D source did not reproduce on `main`, so nothing was carried over).

## Decisions that differ from the 4D source

* **Tokens**: the 4B tokens are RGB triplets (`rgb(var(--x) / a)`). `lib/theme/derive.ts` was rewritten to write exactly the 4B names (surface ramp, ink ramp, accent, steel, hot, heat ramp, control edge, logo-mark colours, status, chart, code). Shape (radius, chamfer, rules) is never written: the cut corners and hairlines stay whatever the colours. The accent replaces ember only through `--color-accent`; the primary colour fills the primary Button through `--color-cta` (`bg-cta text-on-cta`, default equal to ink).
* **Fonts**: only the self-hosted faces (Instrument Serif, Inter, JetBrains Mono) and system stacks. The 4D source loaded Google Fonts; the 4B CSP has none and the site sends no request to a font host. A test and an e2e assert no font link and no request to a font host.
* **Motion effects reduced from eight to five.** The source's parallax, tilt, animated backgrounds and cursor effects have no consumer on the 4B site and were not ported, with `AnimatedBackdrop`, `useParallax`, `useCursorSpotlight`, `useReveal` and the shared reveal observer. Remaining: scroll reveal, hover movement, page transitions, scroll story, count-up. `scripts/check-motion-wiring.mjs --strict` fails on any switch nobody reads.
* **Expressive equals Balanced today.** The profile is kept so a new effect can land there first.
* **Speed**: CSS durations use `calc(Nms * var(--motion-scale, 1))` (tokens and Tailwind `duration-*`). GSAP gets one `globalTimeline.timeScale(1/speed)` set by `useGsapContext`, which rebuilds the scene when the speed changes. `sec()` is unchanged.
* **OS reduced motion always wins.** The old in-app "full" override of the OS setting is gone (the 4D source made the same change).
* **Low-end devices** now also set `data-df-motion="reduce"` pre-paint.
* **Lazy Studio routes** render only a fallback until mounted, otherwise React error #419 breaks prerender (`check-prerender.mjs` passes).

## Entry size

Gzip level 9 of the files `index.html` loads, against a clean `main` build: JS +13,347 B, CSS +1,340 B, total +14,687 B (14.34 KB, budget 15 KB). The derivation and the writer (`derive.ts`, `apply.ts`, `runtimeApply.ts`) are loaded on demand, only when a saved theme has to be written or removed; the default path runs a few lines at start-up. Studio pages, kit, preview and Studio-only maths are separate lazy chunks. GSAP stays lazy (`check-anim-lazy.mjs` OK).

## Defects fixed along the way

* `CountUp` wrote `textContent`, replacing React's text node, and its cleanup snapped to the value its effect started with. After an animation, a later render with count-up off (the Studio switch) showed a stale number. It now writes into React's text node and snaps to the latest value. Unit test added.
* Hard-coded colours in the ported files: `scripts/check-theme-tokens.mjs` (scoped to the Studio files; `--all` for everything) reports 0 findings. Two exemptions carry a reason (the browser theme-color meta cannot read a CSS variable; the fallback table in the derivation).

## Existing tests changed on purpose

* `siteMotion`, `siteAnimTokens`: `--motion-*` and `--cine-*` are `calc(Nms * var(--motion-scale, 1))`; Tailwind durations are `var(--motion-x, Nms)`.
* `siteAnimGate`: the OS setting can no longer be overridden by the old "full" value; the choice is stored in `sqlp.motionStudio.v1` plus the legacy key.
* `siteClassicVisualizerUi`, `siteVisualRowFlow`: the Animations select's first option value is `profile` (was `system`).
* `siteDesignTokens`: Tailwind font families read `--font-body`, `--font-code`, `--font-heading` with the same fallback stack second; `body` uses `var(--font-body)`.
* `siteDesignLedger`: the primary button is `bg-cta text-on-cta` (was `bg-ink text-surface`); the default token equals ink, so the look is unchanged.

## Verification

* `npx tsc --noEmit`: clean. `npx eslint src`: clean.
* Full vitest run with the Python interpreter for the Daily suites: 229 files passed; 8 files / 17 tests fail identically on a clean `main` build (Python-runtime and date-dependent suites: `sitePyContentLibrary`, `siteStatsStreak`, `siteStoryPython`, `siteStoryPythonUi`, `siteVisualInterview`, `siteVisualTraceScale`, `siteWorkspacePythonStepper`, `siteWorkspacePythonUi`). `siteDaily.test.ts` did not finish within the 15 minute limit on this machine (it runs real Python over every Daily lesson and touches nothing changed here); it was not compared against `main`.
* Playwright against a private production build (`DF_DIST=dist-site-studios`, port 5541), desktop and mobile Chrome: `theme-studio`, `motion-studio`, `ux-redesign`, `brand`, `motion`, `smoke`, `a11y-basics` all pass; no console or page errors; no horizontal scroll at 390.
* Screenshots reviewed at 1440x900, 820x1180 and 390x844: default and a custom preset, reduced motion on and off.
* Not run: Firefox and WebKit (not installed in this environment), Supabase sync of Studio preferences (the preferences are local only by design).

## Open items for the owner

* Expressive is currently identical to Balanced.
* "Customize a copy" of Forged ledger approximates the original palette (ink-faint and accent-muted are derived, not copied).
* The `forge-ember` preset gives orange primary buttons by design.
* The hover switch covers the question-list pointer highlight and Tailwind hover lifts only; add a consumer before adding more switches.
