> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Agent A notes: creative direction and design system

## What was built
- Studio kit: `frontend/src/site/components/studio/*` (StudioPage, ControlGroup, Swatch, Segmented, Switch, Slider, Field + CONTROL_CLASS, Notice, index). Signatures in `docs/roadmap/PHASE4D_STUDIO_KIT.md`.
- Tokens: `frontend/src/site/styles/tokens.css` (imported at the top of `site.css`): primary, cta/on-cta, focus, selected, disabled, scrim, clause, code colours, fonts (system fallbacks), font scale, code size, radius, space, layout, z-index, overlay shadow, `--motion-*` as `calc(Nms * var(--motion-scale, 1))`, easings; `.df-range`. `tailwind.config.js` maps colours (`primary cta on-cta focus selected disabled scrim code.*`), `fontFamily`, `transitionDuration`, `transitionTimingFunction`, `borderRadius`, `zIndex`, `maxWidth`, `boxShadow.overlay` to variables (each with a literal fallback so the local app, which does not load tokens.css, still renders). `src/index.css` body font reads `--font-body`; `html { font-size: calc(100% * var(--font-scale, 1)) }`.
- Theme library: `lib/theme/contrast.ts`, `derive.ts`, `apply.ts`, `presets.ts`; `lib/chartColors.ts` (`useChartColors`, `tooltipStyle`).
- Presets: original (dark + light, exact site.css values), arctic-light (exact owner palette), ocean-dark, forest-technical, minimal-light, midnight, forge-ember.
- Global components: `ui.tsx` Button primary uses `bg-cta text-on-cta`; new `Eyebrow`, `SectionHeading`, `Rule`, `Kbd`; Tooltip uses `z-dropdown`; backdrops use `bg-scrim`; prose code blocks and tokens read the code tokens; focus ring reads `--color-focus`.
- Hard-coded colour cleanup: `scripts/check-theme-tokens.mjs`; unowned files cleared or exempted with reasons.
- Docs: `docs/DATAFORGE_DESIGN_SYSTEM.md`, `docs/roadmap/PHASE4D_STUDIO_KIT.md`.

## Tests (all run, all pass)
`src/test/siteThemeContrast.test.ts` (9), `siteThemeDerive.test.ts` (16, includes 200 random themes), `siteThemePresets.test.ts` (35, computed AA audit of every preset and Original, plus parity of Original with site.css), `siteThemeApply.test.ts` (5). Also ran `siteMotion.test.ts` and `siteIconAndMotionUi.test.tsx`: pass (C already updated the motion test for the new tokens). eslint clean on my files. `tsc --noEmit`: only errors are in D's old home tests (`siteHomeMotion`, `siteUxHome`: imports of removed home components), not mine.

## Measurements
- Preset audit: every pair passes (text/muted/faint/accent/accent-muted on 4 surfaces, on-accent and on-cta fills, status text and fills, selected row, 6 code colours, focus 3:1, 6 chart colours 3:1); borders >= 1.3:1 on new presets (Original ships at about 1.12 to 1.17).
- 200 random themes: derived colours always pass AA/3:1 on the derived surface ramp.
- Original pixel check (Chrome, baseline dist at e517704 vs my build, reduced motion): 390x844 dark /cheatsheet /schema /flashcards /learn /notes: 0 differing pixels. 390x844 light /notes: 0. Other differences were explained: welcome-tour popup timing (appears in one build and not the other), D's two new sidebar links on desktop, and the Achievements level numeral (108 px, white to `text-on-accent`, deliberate: white on bright teal is 1.7:1). Not verified: full-page Original diff on pages other agents changed.
- check-theme-tokens: whole repo 631 findings at first run; owner A now 0 (exempted: brand, notes export palettes, print report, share image, tour scrim, PDF canvas, ER diagram panel, mask alpha, sweep sheen). Remaining by owner at last run: B 23 (monacoTheme, color.ts, store.ts), D 1, E 131, local app 150 (not themed).

## Screenshots (1440x900 `d-*`, 390x844 `m-*`; routes home, dashboard, questions, question, settings, learn)
Dir: `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/afd86842-e063-49ee-bb0e-454d9cc2ee59/scratchpad/agent-a/shots/` named `<d|m>-<original-dark|original-light|arctic-light|ocean-dark|forest-technical|minimal-light|midnight|forge-ember>-<route>.png`. Themes were applied by injecting the CSS from `applyTheme` after load (`gen.ts`, `shoot.mjs` next to it). Pixel-diff pages: `.../agent-a/diff/`. Looked at: arctic questions/question/learn/mobile home, forge-ember dashboard/mobile settings, minimal-light dashboard, ocean-dark settings, original-light questions.

## Found, not mine to fix
- B: Monaco stays dark (`forge-dark`) under Arctic Light (and the other presets): `lib/monacoTheme.ts` must read the `--color-code-*` / editor colours.
- D: dashboard hero (`components/dash`) draws soft accent/secondary radial glows; the brief says no glows. Also `/dashboard` throws React hydration error #418 (20 per load) in this integrated build; baseline has 0. Likely D's in-flight dashboard markup (text/date mismatch), not CSS.
- E: `check-theme-tokens` shows 131 findings in visual labs, VizView, PracticePanel, `groupColors.ts`.
- `site.css` has pre-existing invalid `rgb(var(--color-border))` and `rgba(var(--color-accent), 0.4)` (border is an rgba string, not a triple); left alone to keep Original unchanged.

## Rejected
- Renaming any existing variable; new `deriveTokens` signature (kept the 3 args, added an optional 4th `resolveFamily`); changing frozen `types.ts` (preset extras `highlight`/`ramp` live in `derive.ts`); global `::selection`/`accent-color` for Original (emitted only for themed palettes, so Original keeps browser defaults); replacing the PageHeader gradient dot (Original visual).

## Could not verify
Firefox/WebKit; Theme Studio integration with B's store (my screenshots inject CSS directly); full-page Original diff on pages touched by D/E; sign-in UI (no Supabase env).

## For B, C, D, E
- B: call `applyTheme(def, overrides, fonts, resolveFamily)`; cache the returned `css` in `sqlp.themeStudio.css`; the pre-paint script only injects it and sets class/`color-scheme`. Use `auditContrast(derivePalette(def, overrides))` for warnings.
- C: `--motion-*` are scaled by `--motion-scale` on `<html>`; Tailwind `duration-*` follow.
- D/E: use `useChartColors()`, `bg-cta text-on-cta`, `text-on-accent`, `bg-scrim`, `bg-code-bg`; named z layers; `SectionHeading`/`Eyebrow`/`Rule`/`Kbd`.
