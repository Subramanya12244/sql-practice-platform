> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4D, agent C notes (Motion Studio and animation system)

Architecture, API and consumption rules: `docs/DATAFORGE_MOTION_SYSTEM.md`. This file: what changed, decisions, evidence.

## Files
New: `frontend/src/site/lib/motion-studio/{store,config,env,rootSync,prepaint,index}.ts`; `lib/anim/{useReveal,revealObserver,useParallax,useCursorSpotlight}.ts`; `components/anim/AnimatedBackdrop.tsx`; `components/motion/{MotionPreview,SpeedRuler,ProfilePicker,EffectSwitches}.tsx`, `motionStudioModel.ts`, `motionStudio.css`; `pages/MotionStudioPage.tsx`, `pages/MotionStudioRoute.tsx`; `scripts/check-motion-wiring.mjs`; tests `siteMotionStudio{Store,Config,Primitives,Ui,Wiring}`; `e2e/motion-studio.spec.ts`; docs.
Edited (mine): `lib/anim/{motionGate,tokens,useGsapContext,usePointerDepth,useSplitReveal,index}.ts`, `lib/visual/motion.ts`, `lib/motion.ts` (comment only), `components/Motion.tsx` (Reveal via shared observer, CountUp speed), `components/anim/index.ts`, `components/nav/{usePageTransition,useDisclosureMotion,usePresence}.ts`, `components/visual/MotionToggle.tsx`, `styles/anim.css`.
Edited (shared, one small edit each): `routes.tsx` (import + one route line), `entry-client.tsx` (import + `installMotionRootSync()`).

## Decisions
* Studio route wrapper is lazy but only requests the chunk after mount (a lazy component that suspends in SSR logs React error #419 and drops the server HTML; verified in the first build, gone in the second). Studio chunk is ~20 KB raw / 8 KB gz and not in the entry.
* `useGsapContext` takes `effect` (default `"scrollStory"`), so existing scenes (HomeStory scrub, ProjectPipeline) are wired without page edits. `useSplitReveal` uses `"scrollReveal"`.
* Hover-off: `anim.css` selectors plus an attribute catch-all for Tailwind `hover:-translate-*`, `hover:scale-*`, `hover:rotate-*` and `group-hover:` variants (works on any page without touching components). D/E CSS with their own hover lifts must add their own `html[data-df-fx-hover="off"]` selector.
* Fine-pointer is detected as NOT `(hover: none) and (pointer: coarse)` so test doubles and browsers without the query count as desktop.
* `isMotionReduced()` now includes low-end devices (it already did through `canAnimateNow`); `useReducedMotion()` (visualizers) keeps OS or Reduced profile only, so low-end devices keep the animated board as before.
* Studio preview uses `previewSticky={false}` because a sticky preview would not scroll, which would make the parallax sample static.
* Rejected: a JS-driven cursor trail, WebGL, a second IntersectionObserver per reveal, per-effect storage keys, writing `--motion-scale` 0 for reduced (CSS reduced rules already exist), editing `site.css` (A's), a `window.matchMedia` listener per subscriber.

## Existing tests deliberately changed
* `siteAnimGate.test.tsx`: OS setting can no longer be overridden by legacy "full"; storage now holds three keys.
* `siteMotion.test.ts`, `siteAnimTokens.test.ts`: custom properties live in `styles/tokens.css` as `calc(Nms * var(--motion-scale, 1))`; Tailwind durations are `var(--motion-x, Nms)`; `anim.css` allows exactly two infinite loops and two keyframes (the backdrop, only under `data-motion="running"`).
* `siteVisualRowFlow.test.tsx`, `siteClassicVisualizerUi.test.tsx`: MotionToggle option values are `profile` / `reduce` (was `system` / `reduce` / `full`).
* `siteAnimAlternatives.test.tsx`: pointer-depth tests select the Expressive profile (Balanced has tilt off).
* `siteAnimStatic.test.tsx`: `[data-df-spotlight] .df-spot` may default to opacity 0 (created after hydration).

## Evidence
* Vitest (own + affected): siteMotionStudio* (Store 34, Config 33, Primitives 26, Ui 12, Wiring 2) plus siteAnim*, siteMotion, siteNavMotion, visualizer and workspace tests that touch motion: all pass when run alone (VizView tests time out only while a build runs in parallel).
* `node scripts/check-motion-wiring.mjs --strict`: all 8 effects read by primitives and used by page-level files.
* e2e `e2e/motion-studio.spec.ts` against `dist-site-c` on 5523: see final report for the last run.
* Screenshots: `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/afd86842-e063-49ee-bb0e-454d9cc2ee59/scratchpad/agent-c/shots/` (`desktop|mobile` x `expressive|os-reduced`, `-top` and `-full`).
* Entry chunk (whole worktree, all agents): 3,799,971 B raw / 1,134,465 B gz vs baseline 3,732,669 / 1,110,971 (+67 KB / +23.5 KB). C's own entry-resident code measured with esbuild: about 12.4 KB raw / 4.7 KB gz. Entry has no GSAP (no `3.15.1` string).

## Open
Firefox and WebKit not run. Real-device touch not tested (Chrome mobile emulation only). `check-motion-wiring` is not in package.json scripts (not my file).
