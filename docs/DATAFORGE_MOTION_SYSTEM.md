# DataForge motion system (Motion Studio)

One configuration decides how much the app moves. The learner controls it at `/settings/motion` (profile, speed, five effect switches, live preview); every primitive reads it, so no page needs to know about it. This extends the Phase 4 foundation (`docs/roadmap/PHASE4_FOUNDATION.md`); it is not a second system.

The forged-ledger site (Phase 4B) deliberately has few effects: no parallax, tilt, ambient backgrounds or cursor effects. The Studio therefore shows only the five effects that something on the site actually reads. Adding an effect means adding a consumer first; `scripts/check-motion-wiring.mjs` fails on a switch nobody reads.

## Architecture

```
localStorage sqlp.motionStudio.v1 (JSON)  +  legacy sqlp.visual.reduceMotion
        |  store.ts: parse/validate/migrate/write/reset (pure core, blocked-storage safe)
        v
config.ts getMotionConfig() = prefs  x  OS prefers-reduced-motion  x  low-end device  x  touch-only
        |  memoised; subscribeMotionConfig / useMotionConfig (useSyncExternalStore)
        +--> rootSync.ts: <html data-df-profile data-df-speed data-df-motion data-df-fx-* style=--motion-scale>
        |        (set once in entry-client, again on every change; the pre-paint snippet in site.html sets the same names before first paint)
        +--> primitives (lib/anim, components/nav/use*.ts, components/Motion.tsx)
        +--> CSS: site.css --motion-* = calc(Nms * var(--motion-scale, 1)); anim.css --cine-* likewise; html[data-df-fx-hover="off"] rules
```

Files: `frontend/src/site/lib/motion-studio/{types,store,env,config,rootSync,prepaint,index}.ts`, Studio `pages/MotionStudioRoute.tsx` (lazy wrapper, in the entry chunk; it renders only a fallback until mounted so the lazy page never suspends during prerender) and `pages/MotionStudioPage.tsx` + `components/motion/**` (own chunk).

### Rules for the effective values
* `reduced` = OS `prefers-reduced-motion: reduce` OR profile "reduced" OR low-end device (`saveData`, <= 2 GB, <= 2 cores). The OS setting always wins; the old in-app "full" override of the OS was removed on purpose.
* `fx[key]` = `prefs.effects[key]` AND NOT `reduced` AND (for `hover`) a pointer that can hover (not touch-only).
* `dur(ms)` = `ms x speedScale` (Slow 1.6, Normal 1, Fast 0.65), 0 when reduced.
* Server render and the first hydration render see `STATIC_MOTION_CONFIG` (reduced, everything off): markup matches and nothing is hidden before JavaScript runs.

### How speed reaches each kind of animation
* CSS durations: `--motion-*` and `--cine-*` are `calc(Nms * var(--motion-scale, 1))`, and the Tailwind `duration-*` classes read those variables.
* GSAP: `useGsapContext` sets one `gsap.globalTimeline.timeScale(1 / speedScale)` before it builds a scene, and rebuilds the scene when the speed changes. `sec()` stays a plain constant. Scrubbed tweens follow the scroll position, so speed does not change them.
* Scripted and Web Animations: `cfg.dur(ms)`, `CountUp` and `usePageTransition`.

### Persistence and migration
`sqlp.motionStudio.v1` = `{ version: 1, profile, speed, effects: {5 booleans}, customised }`. `customised` is derived from the effects on read. Invalid JSON, a wrong shape or a future version is ignored (never repaired in place, never thrown on). No valid value: legacy `sqlp.visual.reduceMotion === "reduce"` gives the Reduced profile, anything else Balanced. The legacy key is kept in step ("reduce" while the profile is Reduced, removed otherwise) so older tabs agree; `sqlp.motionStudio.prev` remembers the profile to return to when "Reduce motion" is switched off. Local to the browser, never inside the synced Progress object. Blocked storage: the choice lives in memory for the tab.

## Profiles

| Profile | Scroll reveal | Hover | Page transitions | Scroll story | Count-up |
| --- | --- | --- | --- | --- | --- |
| Minimal | off | on | on | off | off |
| Balanced (default) | on | on | on | on | on |
| Expressive | on | on | on | on | on |
| Reduced Motion | off | off | off | off | off |

Expressive equals Balanced today: the site has no further effect to add. The profile is kept so a future effect can land there first. Selecting a profile replaces the switches with its row and clears "Custom". Flipping a switch sets "Custom" while the switches differ from the profile's row. The default (Balanced, Normal) behaves exactly as the site did before the Studio existed.

## What each switch controls

| Switch | Consumers |
| --- | --- |
| Scroll reveal | `Reveal` (components/Motion.tsx), `useSplitReveal`, the Home story copy |
| Hover movement | the question-list pointer highlight (`QuestionListMotion`) and the `anim.css` catch-all for Tailwind `hover:-translate-*`, `hover:scale-*` lifts (QueryDiagram, Daily pages). Colour changes on hover stay. |
| Page transitions | `usePageTransition` (route change) |
| Scroll story | scroll-driven GSAP scenes through `useGsapContext` (Home story, project pipeline) |
| Count-up | `CountUp`, bar fills |

## How a component consumes it

* Scroll reveal: `<Reveal>` (components/Motion.tsx). Content is visible on the server, before hydration, for blocks already on screen and whenever the switch is off.
* Headline reveal: `SplitText` + `useSplitReveal` (gated by scroll reveal).
* A GSAP scene: `useGsapContext(ref, setup, deps, { effect })`; default effect is `"scrollStory"`, a one-shot scroll-in passes `"scrollReveal"`, `false` opts out. The scene rebuilds when the speed changes.
* Hover: any Tailwind `hover:-translate-*` / `hover:scale-*` class (the catch-all in `anim.css` removes those lifts when hover is off); for your own CSS add `html[data-df-fx-hover="off"] .your-class:hover { transform: none; }`.
* Route and panel transitions: `usePageTransition`, `useDisclosureMotion`, `usePresence` (durations already scaled).
* Anything else: `const { fx, reduced, dur } = useMotionConfig()` (React) or `getMotionConfig()` (handlers). Never `matchMedia("(prefers-reduced-motion")`, a bare IntersectionObserver reveal, or a literal duration.
* `useReducedMotionGate()`, `canAnimateNow()`, `isMotionReduced()`, `useReducedMotion()` keep their signatures. The gate now also has `fx` and `speedScale`.

## Performance rules the primitives enforce
Transform and opacity (plus colour) only; no layout animation; no continuous JS loop and no endless CSS loop; IntersectionObserver for scroll effects; reads before writes in a frame; everything cleaned up on unmount or when its switch turns off; GSAP stays lazy (`scripts/check-anim-lazy.mjs`) and is never requested when its effect is off or motion is reduced; the Studio chunk is separate from the entry.

## Proof tools
* `scripts/check-motion-wiring.mjs` (`--strict`, `--json`): fails when an effect key is not read outside `lib/motion-studio`/the Studio, and with `--strict` when no page-level file uses the primitive that carries it.
* Unit tests `siteMotionStudio{Store,Config,Primitives,Ui,Wiring}`; e2e `e2e/motion-studio.spec.ts`.
* The pre-paint snippet (`MOTION_PREPAINT_SNIPPET`) is checked against `computeMotionConfig` + `motionRootAttributes` for 14 stored, OS and device cases.
