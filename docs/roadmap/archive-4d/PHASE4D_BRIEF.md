> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4 owner brief (condensed from the owner's task; the full wording is authoritative where this differs)

DataForge Phase 4: premium creative redesign, motion experience and Theme Studio. Live app https://dataforge.dataforge-learn.workers.dev. Implementation task, not an audit. Do not commit, push, merge or deploy; wait for explicit approval.

## 1 Creative direction
Interaction quality of an Awwwards-recognised site (reference: awwwards.com/sites/chande-bootcamp-2026): scroll-driven storytelling, smooth section transitions, interactive hover, dynamic reveals, layered composition, playful but controlled interaction, interactive navigation, immersive page transitions, strong type hierarchy, micro-interactions. Do not copy its branding, layout, illustrations or assets. Personality: technical, intelligent, premium, editorial, modern, immersive, interactive without distraction, fast. Avoid: generic SaaS templates, excessive gradients, random floating glass cards, glow borders, excessive rounding, purposeless blobs, emoji as icons, repeated identical sections, animation that only impresses, fake 3D. Every visual and motion decision serves learning.

## 2 Theme Studio (real feature)
Presets: Original DataForge (keep, selectable, never silently replaced); Arctic Light (Deep Petrol #153C4A, Ocean Teal #247D91, Signal Mint #63D6C2, Pale Ice #DCEFEB, Cloud Background #F4F8F7; complete coherent light theme, proper contrast and states); a small set: Ocean Dark, Forest Technical, Minimal Light, Midnight.
Custom colours: primary, secondary, accent, background, surface/card, text, muted text, border, code-editor colours. Colour picker + editable HEX, live preview, reset one colour, reset whole theme, save, rename, duplicate, delete custom themes, HEX validation, contrast warnings and readability warnings (warn, never silently change the learner's colours), coherent hover/focus/active/disabled/selected states. Arbitrary combinations must not make the app unusable.
Typography: independent fonts for headings (default Space Grotesk), body (Inter), code/SQL/Python editors (JetBrains Mono); curated compatible alternatives; live preview; size controls; weights where supported; consistent everywhere; good code readability; no unnecessary external font weights; local/system fallbacks.
Persistence: anonymous = existing local persistence; authenticated = sync only if the current architecture supports it safely; no new backend; never overwrite user data; handle invalid/outdated prefs; preserve existing users' theme on upgrade. Migration: existing users keep their current appearance unless they choose another; Arctic Light available as preset.

## 3 Motion Studio
Profiles: Minimal, Balanced, Expressive, Reduced Motion. Default Balanced for new and existing users unless a preference exists. Always respect OS prefers-reduced-motion. Speed: Slow / Normal / Fast through one centralised motion configuration. Individual toggles (must really affect the app, no dead switches): scroll reveal, parallax, hover animations, page transitions, animated backgrounds, interactive 2.5D tilt, scroll-driven storytelling, cursor-following decorative effects (if used). Live motion preview (change profile, speed, toggles, see it immediately, reset). Persist like themes.

## 4 Site-wide motion and interaction (a coherent system, not fade-ins everywhere)
Homepage: immersive landing, editorial hero, animated type, controlled text reveals, layered elements, scroll-triggered section transitions, interactive feature demos, distinctive learning-path presentation, interactive statistics and progress visuals, memorable footer interaction. Hero says what DataForge does immediately. Fully usable without animation.
Navigation: smooth states, designed hovers, clear active-route indicator, subtle transitions, responsive mobile nav, keyboard accessible, fast and predictable.
Dashboard: polished learning workspace: progress visualisation, daily progress, SQL and Python progress, project completion, streaks where data supports them, weak-topic and revision entry points, section transitions, progress feedback. Animation explains state, never delays information.
SQL Practice: PRESERVE the original SQL Practice visualizer (do not replace with SQL Cinema, no competing visualizer). Improve presentation: step transitions, execution-state changes, animated result updates, subtle query feedback, panel transitions, hierarchy, hover/focus. Preserve execution, PGlite, question data, filters, progress, routes. DO NOT MODIFY SQL PROBLEMS.
Python/Pandas/NumPy: meaningful motion for execution, output, errors, step explanations, DataFrame/array visualisation. No fake execution animation: real results are the source of truth. Preserve Pyodide.
Daily Learning: smooth section transitions, progress feedback, clear completion states, interactive topic navigation, polished path presentation. Preserve all lesson content, routes, progress, navigation. Do not regenerate curriculum.
Projects Lab: immersive presentation, progress visualisation, interactive task states, completion feedback, scroll storytelling where apt, polished code/output, subtle 2.5D depth where it adds value. Preserve definitions, tasks, validation, completion records.

## 5 Design system
Centralise colour, typography, spacing, layout widths, border/radius, shadows, surfaces, focus, motion durations, easings, z-index, breakpoints. All themes share one semantic token architecture. No hardcoded theme colours in components without a documented reason. Code editors, charts, dialogs, tooltips, dropdowns, empty states all follow the theme.

## 7 Technical and performance safeguards
Transforms and opacity; no layout-triggering animation; no continuous JS loops unless essential; IntersectionObserver for scroll; lazy-load non-critical media; no large 3D libraries; no paid animation service; no mandatory external AI API; few dependencies; dynamically load expensive visuals; clean up listeners/observers; no leaks; limit simultaneous animated elements; code editors stay responsive; never block SQL/Python execution; graceful fallback without animation/WebGL. 2.5D/WebGL selective. Degrade on MacBook Air-class and mobile.

## 8 Accessibility
prefers-reduced-motion; keyboard-accessible nav; visible focus; semantic HTML; accessible labels for theme and motion controls; sufficient contrast; no colour-only information; no hover-only essential content; no motion that prevents reading; no forced animation before interaction; focus handled when dialogs/menus open and close. Reduced Motion disables non-essential parallax, tilt, scroll-driven movement and decorative animation.

## 9 Preservation
Routes and deep links, auth, Supabase, account sync, user data, progress, SQL content, original SQL visualizer, PGlite, Pyodide, Pandas/NumPy exercises, Daily curriculum, Projects and completion, local persistence, build and deploy architecture. No mock interfaces, no hardcoded progress, no fake charts or execution results, no removed features, no unrelated repos, no new paid services, no auto deploy. Conflict between a visual idea and functionality: keep functionality, document it.

## 10 Acceptance
Theme Studio: all built-ins render; Original kept; Arctic Light palette exact; custom colours apply globally; fonts apply to right categories; save/rename/duplicate/delete; invalid values safe; contrast warnings; persistence survives reload; existing users keep their theme.
Motion Studio: four profiles; speed observable; toggles work; live preview; Reduced disables non-essential effects; OS setting respected; nothing blocks interaction.
Application: home and nav; dashboard progress correct; SQL Practice with original visualizer; SQL Problems untouched; SQL, Python, Pandas, NumPy execution; Daily lessons and progress; Projects tasks and completion; auth and persistence; mobile and desktop.
Quality: lint, type check, production build, unit and integration tests, browser regression where available, before/after screenshots at desktop and mobile, console errors, broken routes and assets, performance before/after. Never report a test as passed unless executed.

## 11 Report (coordinator writes docs/DATAFORGE_PHASE_4_IMPLEMENTATION_REPORT.md)
Audit, agents and task IDs, ownership, features, design system and theme architecture, motion architecture, persistence, screenshots, performance before/after, accessibility, tests with real results, limitations, manual verification still required, changed files and migration.
