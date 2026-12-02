# Phase 4 animation foundation: how to use it

For the Stage 2 agents (H, D, P, L, N). Everything is in `frontend/src/site/lib/anim/` (logic), `frontend/src/site/components/anim/` (primitives) and `frontend/src/site/styles/anim.css` (imported by the primitives; import it yourself only if you use its classes without a primitive). Import from `../lib/anim` and `../components/anim`.

## Rules the foundation enforces for you

- GSAP 3.15.1 (exact) and ScrollTrigger load only through `import()` in `lib/anim/gsapLoader.ts`, in their own chunks (`index-*.js` about 70 KB raw and `ScrollTrigger-*.js` about 43 KB raw). Never `import ... from "gsap"` (a unit test fails the build of the foundation if any file does; do the same in your own files: use `useGsapContext` and take `{ gsap, ScrollTrigger }` from its callback).
- Under reduced motion (OS setting or the in-app "Animations" switch, which lives in Settings, Appearance, and in the visualizer) and on low-end devices (`saveData`, 2 GB or less, 2 cores or fewer) GSAP is never requested: `loadGsap()` resolves `null`.
- The first render (server and client) is the static final layout. Hide things only inside the `useGsapContext` callback (for example with `gsap.from`), which runs after hydration and after the library arrives. Never set an initial hidden style in markup or CSS (the only hiding in `anim.css` is the bubble popover, scoped to `[data-enhanced="true"]`).
- Cleanup is automatic: unmount, a dependency change, or switching Reduce motion on calls `ctx.revert()` and kills the ScrollTriggers inside the scope.

## Hooks and helpers (`lib/anim`)

| API | Use |
| --- | --- |
| `useReducedMotionGate()` | `{ ready, reduced, lowEnd, canAnimate }`. First render is `{ ready: false, reduced: true, canAnimate: false }`. Follows the OS setting and the in-app switch live |
| `useGsapContext(scopeRef, ({ gsap, ScrollTrigger }, ctx) => { ... }, deps, { enabled, pauseWhenInactive })` | Runs a scene scoped to `scopeRef.current`. `enabled: false` turns it off (for example below `CINEMATIC_LIMITS.stackBelowPx`). Free-running tweens pause while the scene is off screen, the tab is hidden, or heavy work runs; scroll-driven tweens are left alone |
| `useSplitReveal(rootRef, { trigger: "load" \| "scroll", mask })` | Reveals the `data-split-piece` spans of a `SplitText` inside `rootRef`. `"load"` plays only if the library arrives within 400 ms of mount, so there is no late flash; `"scroll"` uses ScrollTrigger with `once` |
| `usePointerDepth()` / `DepthCard` + `DepthLayer` | 2.5D tilt, mouse only; keyboard focus gives a lifted pose; inert on touch, reduced motion and during heavy work. Writes CSS variables, no React state per move |
| `markHeavyWork(key, busy)` / `useHeavyWorkBusy()` | Call `markHeavyWork("sql-run", true)` before a PGlite query or a Pyodide run and `false` in `finally`. Scenes pause and pointer depth goes inert meanwhile. The P agent should wire this where a run starts |
| `observeActive(el, cb)` / `useInViewActive(ref)` | In view AND tab visible AND no heavy work. `observeActive` returns its dispose |
| `nextPipelineId(ids, current, key)` | Pure arrow/Home/End navigation over a flow |
| `stickerRotation(seed)` | Deterministic resting tilt (never `Math.random` in render) |
| `CINEMATIC`, `CINEMATIC_EASE`, `CINEMATIC_LIMITS`, `sec()` | The cinematic token tier: settle 320, reveal 600, scene 900, hero 1200 ms; eases `power3.out`, `power2.inOut`; tilt at most 7 degrees; pins at most 1.5 viewport heights; stack below 768 px. `MOTION` (100 to 280 ms) is unchanged and stays for everyday UI. `anim.css` carries the same numbers as `--cine-*` (a test keeps them equal) |
| `isMotionReduced()`, `canAnimateNow()`, `subscribeMotionPref()` | Non-React access to the gate |

## Components (`components/anim`)

| Component | Behaviour |
| --- | --- |
| `Bubble` (`kind` sql, python, data-engineering, neutral) | Pill with a detail. Mouse hover, keyboard focus, and tap or click each show the detail; Escape closes; `aria-expanded` and `aria-controls`; the popover stays inside the viewport. Before hydration, with JS off, and in print the detail is a caption under the pill |
| `Sticker` (`tone`, `state` earned, locked, new; `href` or `onClick`) | Resting tilt that straightens and lifts on hover (hover devices only) and focus. A real link or button. State is written in words |
| `PipelineNode`, `PipelineEdge`, `PipelineNodeGroup` | Inside an `<svg>`. Nodes are `role="button"` with `tabIndex 0`, name and description in the SVG, Enter and Space select, arrows, Home and End move (group), focus previews like hover (`onPreview`), a tap selects |
| `SplitText` (`as`, `mode` words or chars, `mask`) | The real text once in a `sr-only` span; the visual copy is `aria-hidden` split spans. Put the heading element in `as` |
| `DepthCard`, `DepthLayer` | See above |

## Proof tools

- `frontend/scripts/check-anim-lazy.mjs` builds the client with a probe that statically imports the whole foundation and checks that the entry chunk has no GSAP, that GSAP is in its own chunks and that no eagerly loaded chunk contains it. `--no-probe` checks the build as it is. `--baseline <dist-site dir>` prints the entry delta.
- `frontend/scripts/measure-motion.mjs`: see `PHASE4_BASELINE.md`.
- `frontend/e2e/anim-harness/` (dev only; not in any production build or route): `index.html`, `harness.tsx`, `run.mjs`. `node e2e/anim-harness/run.mjs --shots <dir>` starts a Vite dev server on port 5411, runs 31 real-Chrome checks (lazy GSAP request, none under system or in-app reduced motion, native scroll reaches the end, tilt on mouse and not on touch, keyboard and touch alternatives, no horizontal overflow at 390 px, no console errors) and writes screenshots.

## Not done here (Stage 2 or the coordinator)

- No route page uses the foundation yet, so the production build does not contain GSAP at all today (entry chunk +343 B raw, +90 B gzip, from the Settings row).
- `markHeavyWork` is not wired into the SQL or Python runners (they belong to the P agent's files).
- Firefox and WebKit were not run.
