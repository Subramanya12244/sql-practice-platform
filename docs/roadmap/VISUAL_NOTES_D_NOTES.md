# Visual Notes: Agent D notes (Player, viewer pages, routes)

Status: built and tested in the worktree. Nothing is committed, pushed or deployed.

## Files

| File | What it does |
|---|---|
| `frontend/src/site/routes.tsx` | Adds 2 routes (+22 lines, one import): `/visual-notes` and `/visual-notes/:kind/:key` |
| `frontend/src/site/components/vnotes/hub/LazyVisualNotes.tsx` | Route elements in the entry bundle (tiny), plus `loadVisualNotesPages()` |
| `frontend/src/site/pages/VisualNotesPages.tsx` | Lazy chunk: `VisualNotesHubPage`, `VisualNotePage`, `filterNotes`, `loadFullPythonNote`, `VnPageData` |
| `frontend/src/site/components/vnotes/Player.tsx` | Player controls and DOM adapter (`Player`, `statusText`) |
| `frontend/src/site/lib/vnotes/playback.ts` | Pure timeline and controller (`TIMING`, `buildTimeline`, `collectSections`, `PlaybackController`, …) |
| `frontend/src/site/lib/vnotes/prefs.ts` | `VN_KEYS.prefs` store (`useVnPrefs`, `writePrefs`, `parsePrefs`) and a generic `createLocalStore` |
| `frontend/src/site/lib/vnotes/recent.ts` | Recently viewed notes (`VN_KEYS.recent`, last 20) and a read-only view of downloads (`useDownloads`) |
| `frontend/src/site/styles/vnotes-motion.css` | Hidden and animated states, active only under `[data-vn-playing]` |
| `frontend/src/test/vnotesPlayback.test.ts` | 12 tests |
| `frontend/src/test/vnotesPages.test.tsx` | 16 tests |

## Decisions

### SSR with a lazy page chunk (no fallback-only prerender)
The Theme and Motion Studio wrappers prerender only a fallback. That does not work here: a note must be in the HTML for SEO
and no-JS, and the contract says "SSR ⇒ complete notes". So `LazyVisualNotes.tsx` works like this:
- Each route's `load()` awaits `loadVisualNotesPages()`, and the module is cached. The server render and every client navigation
  then render the real page synchronously. There is no Suspense, so error #419 cannot happen. `check-prerender` passed on the build.
- On the first hydration render of a prerendered page, the chunk has not loaded yet. The host `<div data-vn-host>` renders with an
  empty `dangerouslySetInnerHTML` and `suppressHydrationWarning`. React then keeps the server HTML exactly as it is.
  After mount the chunk loads, and a host with a different key replaces it with the live page. The two DOMs look the same.
- `fromServer`: if the note was already on screen from the prerender, autoplay does not start. Starting it would blank the
  visible note and then redraw it. The learner presses Play instead. When a note opens through client navigation (in-app links,
  the hub), autoplay runs.
- Page-data fields `vnote` and `vnotes` are typed locally (`VnPageData` in VisualNotesPages.tsx). `types.ts` was not
  touched; F can move these fields into `PageData`.

### Player
- `playback.ts` order: document order of `[data-vn-anim]` inside each `[data-vn-section]`. Inside one `<svg>`, elements are
  ordered by ascending `data-vn-step` (stable sort). An element with no step takes the step of the element before it.
  Elements in the same SVG with the same step start together.
- Each unit starts after 70% of the previous unit's longest duration, so the writing flows. If a section is longer than
  12 s at 1×, it is compressed in proportion. The minimum element duration is 120 ms.
- Speed factor = Motion Studio `speedScale` ÷ local speed (0.5, 1, 1.5, 2). Example: "slow" (1.6) at 2× gives 0.8.
- Durations go on each element as `--vn-dur: <ms>ms`.
- The root gets `data-vn-playing` only while playing or paused, and `data-vn-paused` while paused. "Done" and "Show everything"
  remove the attribute.
- CSS uses keyframe animations instead of transitions, so Pause can freeze a stroke mid-way (`animation-play-state`).
  Checked in Chrome: the value stays within one frame of the pause point.
- Content change during playback (a spoiler revealed, or the full Python note loaded) switches the note to **Show everything**.
  The revealed solution must not wait, hidden, until playback reaches its section.
- If the learner scrolls past the current section while playing, playback jumps to the section in view. If they do this while
  paused, everything is shown, so the learner never sees blank paper.
- Scrolling: an explicit Previous or Next always scrolls. Autoplay, Play, Replay and automatic advance scroll only if the section
  top is not already in the upper 60% of the viewport. The target position is below the sticky site header and the sticky Player.
- Keyboard: the Player group is focusable. Space plays or pauses when the group itself has focus; on a focused button, Space
  presses that button. ← and → move between sections.
- `aria-live="polite"` status text, for example "Playing. Section 3 of 9: Approach".
- `visibilitychange` (tab hidden) pauses. Unmount clears all timers. React StrictMode effect re-runs are handled, and a test covers this.
- Reduced motion: `useMotionConfig().reduced`, which covers the OS setting, the Reduced profile and low-end devices. No timeline
  is built, `data-vn-playing` is never set, and Play, Replay, Speed and Autoplay are disabled. A notice reads "Animation is off
  because reduced motion is on (in your system settings). The whole note is shown." and links to `/settings/motion`.
  Previous and Next still move through the sections.
- The CSS is defensive as well. Every rule sits inside `@media (prefers-reduced-motion: no-preference)` and under
  `html:not([data-df-motion="reduce"])`. Hiding uses only clip-path, opacity, stroke-dashoffset and `scale`; there is no
  `display:none` and no `visibility:hidden`, so content stays in the accessibility tree.

### Timings per kind (base ms at 1×)
| kind | duration | animation |
|---|---|---|
| text | 180 + 16 per character, clamped 240–1200 | clip-path `inset()` opening left to right (written, not faded) |
| stroke | by `getTotalLength()` (or a `data-vn-len` hint): <60 px 280, <240 460, <600 700, else 950 | `stroke-dasharray:1` with dashoffset 1→0 (`pathLength="1"`) |
| stroke with a `stroke-dasharray` attribute | same as stroke | fades in, because drawing it would lose the dash |
| pop | 340 | opacity 0→own value, `scale` .92→1 (individual property, so an SVG `transform` attribute is kept) |
| mark | 520 | SVG: `scale` x 0→1 from the left; HTML (inline): clip sweep |
| fade | 320 | opacity 0→own value |

Pop and fade have no `to` keyframe, so they end at the element's own value. A dims unfocused diagram parts with an `opacity`
attribute, and that dimming is kept (checked in Chrome: ends at 0.5). The gap between sections is 600 ms × factor.

### Spoilers
- SQL: `revealSpoilers` = the question is solved (`progress.questions[n].solvedAt`, the same rule as the question page) OR
  the learner pressed Reveal. Reveal also calls `markRevealed(n)` if the question is unsolved, as the question page does.
  The question number is found through `note.source.problemSlug` in `data.index`.
- Python: the prerendered note has no solution sections. A gate offers "Reveal solution notes" and "Try the exercise first".
  On reveal, or when the exercise is passed (`progress.lessons["py:<slug>"]`), the browser calls
  `loadPythonNoteWithSolution(slug)` from Agent C's `providers/python.ts` through a dynamic import. That loads the full task
  and the trace. The rebuilt note replaces the sections and is passed to the download menu as `fullNote`. It is never part
  of SSR data. (The earlier glob fallback for `problems/index.ts` was removed when C's API landed.)

### Hub
- Three groups: Dataset notes and Subject notes as cards; Problem notes grouped by "Subject · Topic".
- Topic groups are collapsed buttons that render their rows only when opened, in pages of 12 with "Show N more". They open by
  themselves when a filter is active and 60 or fewer problem notes match. With about 330 notes the page renders at most about
  40 group rows plus the cards.
- Search matches title, summary, tags and topic; every word must match. Filters: subject (SQL, Python, Pandas, NumPy, Data
  Engineering), topic (the list narrows to the chosen subject), dataset, difficulty, and Clear. The result count is `aria-live`.
- Also on the hub: recently viewed (6 newest of 20), favourites (bookmarks `vn:<NoteId>`), download markers, empty states, and
  a status badge on notes that are not complete.
- Bookmark prefix check: `vn:` keys are ignored safely by every other consumer. LearnPages `bookmarkLink` returns null for an
  unknown kind, PythonPracticePages filters `py:` keys, and StudyNotes looks up exact keys. The one effect is that the Learn
  hub ResourceShelf counts all bookmarks ("saved"), so Visual Notes favourites are included in that number. That is arguably right.

### Downloads key shape
`VN_KEYS.downloads` = `{ [noteId: NoteId]: isoDate }`. Agent E writes it (`recordDownloads` in `lib/vnotes/pdf`), and the
shapes match. `recent.ts` only reads it and validates each entry (a valid note id and an ISO date). E writes localStorage
directly, so the hub picks up a new download on its next mount, not live in the same tab. The hub is a different page, so this
does not matter in practice.

### SEO
- The hub uses Seo with a breadcrumbs JSON-LD.
- Note pages: title `"<title>: visual notes"`, `type: article`, a clipped summary, and a breadcrumbs JSON-LD.
- Notes with status `needs-review` get `noindex`. F or the owner may change this.

## Measurements

- Entry chunk (`assets/site-*.js`, gzip -9). The baseline is the untouched tree: client build into the scratchpad,
  `site-D0_nYDOk.js` 3,777,291 B raw, **1,128,581 B gzip**. With D's routes (`DF_DIST=dist-site-vn-d npm run build:site`,
  run on 2026-12-05): `site-0qxpv7-9.js` 3,780,335 B raw, **1,129,599 B gzip**. The difference is **+1,018 B gzip**,
  within the 3 KB target.
- Entry CSS: 35,416 → 35,582 B gzip (+166 B). That covers Tailwind classes used by the new pages, plus whatever A or E
  added to site CSS at that moment.
- Lazy chunks: `VisualNotesPages-*.js` was 55.8 KB raw when A's blocks were still a stub; it now also pulls in A's design system.
  `registry` chunk ≈ 1 KB, with providers in their own chunks.
- The build prerendered 1168 pages, including `/visual-notes` and the 6 dataset notes B's provider served at that moment.
  `node scripts/check-prerender.mjs dist-site-vn-d`: no failed Suspense boundaries. The build output was deleted afterwards.

## Verified (commands and results)

- `cd frontend && npx tsc -b`: clean, whole project, at the end.
- `npx eslint <D files + 2 tests>`: clean.
- `npx vitest run src/test/vnotesPlayback src/test/vnotesPages`: 28 passed.
  - The page tests mock A's blocks with a stand-in that keeps the props contract and emits §5 attributes. They also mock
    `usePage`, and the registry (through `vi.doMock`) for the route test.
- Production build, served by a small static server that maps `/x` to `/x/index.html` like the host does. `vite preview`
  does not do that: it served the `/` page for `/notes` and the others, which caused a false #418.
  - Results on `/notes`, `/questions`, `/visual-notes` and `/visual-notes/dataset/northwind`: 0 console errors.
  - On the direct load of the note, the 21 SSR sections were kept, no autoplay ran ("Ready to play"), and Play worked.
  - Client navigation from the hub to `/visual-notes/dataset/hr` autoplayed, with 0 errors.
- Dev server (`vite --port 5197`) with a test-only Playwright route that replaces `/src/site/lib/vnotes/registry.ts` in the
  browser with a mock returning `FIXTURE_NOTE` and some extra metas. No app code was changed for this; the script is in the
  session scratchpad, not the repo.
  - With A's real blocks: 297–301 `[data-vn-anim]` elements, playback writing section 1, 0 console errors.
  - With OS reduced motion: `data-vn-playing` absent and Play disabled.
- CSS in real Chrome (setContent with the stylesheet):
  - Hidden states are correct.
  - Pop ends at the element's opacity attribute (0.5).
  - Pause freezes the animation.
  - Under `prefers-reduced-motion: reduce` nothing is hidden.

## Screenshots (`docs/visual-notes/screenshots/`)
- `d-hub-390.png`, `d-hub-1440.png`: hub with mocked metas.
- `d-note-390-playing.png`, `d-note-1440-playing.png`: fixture note mid-playback, with A's real blocks.
- `d-note-390.png`, `d-note-1440.png`: after Show everything, full page.
- `d-note-1440-reduced.png`: OS reduced motion.
- `d-prod-northwind-1440-playing.png`: production build, Northwind dataset note. It was taken while A's blocks were still a
  stub, so it shows the page frame only.

The app's own welcome tour pops up over some of them; the script tries to skip it, and it reappears after a delay.

## Open issues / for F

1. Entry points, nav entry and coverage report are F's (contract §4 F). Links to notes should be client-side `<Link>`s so
   autoplay applies.
2. Optional: move `VnPageData` (`vnote`, `vnotes`) into `PageData` in `types.ts`.
3. The hub embeds every NoteMeta in its page JSON (about 330 entries). That is fine for size, but F should check the HTML
   weight once all providers are live.
4. Pop on SVG uses `scale` with `transform-box: fill-box`. On an element that also has a `transform` attribute (translate),
   the scale origin is slightly off during the 340 ms pop. A should put `pop` on an inner element without `transform`, or
   on a `<g>` whose child carries the translate.
5. Firefox and WebKit were not run. `clip-path: inset()` on SVG `<text>` and the individual `scale` property need checking
   there (Safari 14.1+ and Firefox 72+ support `scale`).
6. Animation frame time was not profiled. Hundreds of elements per note animate only clip-path, opacity, scale and
   dashoffset. Dashoffset and clip-path are not composited, so F should profile a big ER note.
7. `serverPath` (no autoplay for the prerendered page) is per page-load. Returning to that same path later in the visit by
   client navigation also skips autoplay. This is harmless; Play is one click.
