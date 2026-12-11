# E: Search and navigation audit (Knowledge Library, stage 1)

Read-only audit of worktree `feature/knowledge-library` (base main 2df7715). Paths are relative to `frontend/src/site/` unless they start with `frontend/` or `docs/`. Live probes ran on https://dataforge.dataforge-learn.workers.dev on 2026-12-10, Chrome via `@playwright/test`. No account was used.

## 1. F3-02: early keystrokes lost on the Visual Notes hub

### 1.1 Root cause (proven)

The hub is not hydrated as a React tree at first. For its first 2 to 2.5 s it is **static server HTML with no event handlers**. Then a **new DOM subtree replaces it**, and that subtree starts from empty state.

1. `components/vnotes/hub/LazyVisualNotes.tsx:42-52` (`Host`): while the pages module `mod` is `null`, the route renders `<div key="ssr" dangerouslySetInnerHTML={{__html:""}} suppressHydrationWarning/>` (`:46`). React keeps the prerendered children as they are. It does **not hydrate them**, so the `<input>`, the selects, the buttons and the links carry no React props or handlers.
2. The chunk is fetched only **after** hydration. `useLivePages` loads it in a `useEffect` (`:33-38`). `VisualNotesHubRoute` / `VisualNoteRoute` (`:54-55`) have **no `preload` property**, so `routePreload` (`routes.tsx:552-555`) resolves at once. Then `entry-client.tsx:46` hydrates without the chunk. Every `lazyRoute` page instead loads its chunk in parallel before `hydrateRoot` (`lib/lazyPage.tsx:8-13,71-74`). Visual Notes is the one exception.
3. When the chunk arrives, `setM(x)` switches to `<div key="live">` (`LazyVisualNotes.tsx:47-50`). The key changes, so React **unmounts the static subtree and mounts a fresh one**. `VisualNotesHubPage` starts with `useState(EMPTY_FILTERS)` (`pages/VisualNotesPages.tsx:203`). The controlled input (`:269`, `value={f.q}`) renders `""` and React writes that to the new DOM node. Any typed text is discarded.

The live timeline (probe `repro3`, times from document start) shows the two serial waterfalls. The input is in the DOM at 22 ms. `hydrateRoot` runs at about 1.37 s, after `index.json` and `topics.json`. `VisualNotesPages-*.js` is requested only after that and finishes about 0.3 s later. The input gets `__reactProps` at about 1.67 s. On `/learn` the input gets props at the moment of hydration.

The same mechanism explains all three failing tests (`frontend/e2e/visual-notes.spec.ts`):
- `:35`: `fill()` goes into the static input. The swap then empties it, and the count stays "338 notes.".
- `:79`: the early click on the static `<a>` "Northwind" is a **full document navigation**, not a client navigation. The note is then `fromServer`, so it does not autoplay (`LazyVisualNotes.tsx:45`, `autoplayAllowed={!fromServer}` at `VisualNotesPages.tsx:441`). `data-vn-playing` never appears. Probe: 1 document request, playing attribute `null`.
- `:123`: "Reveal solution" is clicked on the static note page. The button has no handler, and the swap drops the click. Probe: the solution was still hidden 5 s later.

The tests pass on a local build only because localhost serves the chunk before Playwright acts.

### 1.2 The wider class (also reproduced on live)

Every prerendered page with a **controlled** search input loses text typed before hydration. Probe `repro2` typed "join" right after DOMContentLoaded. After 6 s the value was `""` on `/learn` (TopicLibrary), `/questions`, `/practice/python` and `/projects-lab`. The mechanism:
- React 18 attaches its listeners at `hydrateRoot`, so earlier `input` events are never seen. Hydration itself keeps the DOM value: `react-dom` 18.3.1 `postMountWrapper` skips the write when `isHydrating` ("prevents user text input from being lost during SSR hydration"). React state is still `""`.
- `lib/useUrlFilter.ts:13-19` then calls `setValue(parse(location.search))` after mount. That is a new object, so the page re-renders. The controlled update writes `node.value = ""`, and the typed text disappears. `LearnHero.tsx:90-103` (local `useState`) keeps the visible text, but its state is `""`, so submitting sends an empty query.

### 1.3 Reproduction steps

1. Live: open `/visual-notes` in a fresh profile. Type in "Title, summary or concept" within about 2 s of load. Within about 1 s the field empties and the count stays "338 notes.". Wait 8 s, type again, and it filters ("7 of 338 notes match." for "above average revenue").
2. Scripted (Playwright, channel `chrome`): `goto(…/visual-notes, {waitUntil:"domcontentloaded"})`, then `pressSequentially("above average revenue")`, then wait 6 s. Result: `valAfterType:"above average revenue"`, `valLater:""`, `countLater:"338 notes."`. A MutationObserver saw `[data-vn-host]` added twice (15 ms and 2623 ms), which is the swap. The "late" run (typing after 8 s) gives "7 of 338". The scripts are throwaway files in the session scratchpad (`repro*.cjs`), not in the repo.
3. Local build: `DF_DIST=dist-site-kl npm run build:site && node scripts/serve-dist.mjs dist-site-kl --port 4191`. Throttle the network (DevTools "Fast 3G", or `page.route` with a delay on `**/VisualNotesPages-*.js`) to open the window. Not run in this stage because the live repro was conclusive.

### 1.4 Fix pattern (the library search must follow it; F3-02 can use the same pattern)

A. **No post-hydration DOM swap for interactive pages.** Make the library route a `lazyRoute` (`lib/lazyPage.tsx:71`), or attach `preload` to its element, so `entry-client.tsx:46` loads the chunk before `hydrateRoot`. The first client render is then the real tree and it hydrates in place. For Visual Notes: `Object.assign(VisualNotesHubRoute, { preload: loadVisualNotesPages })` (and the same for `VisualNoteRoute`). Because `mod` is then set at hydration, `serverPath` (`LazyVisualNotes.tsx:29-31`) must come from "this is the hydration render", e.g. a module flag that `entry-client` sets before `hydrateRoot`. Otherwise a prerendered note would autoplay and blank itself, and `src/test/vnotesPages.test.tsx:187` pins that it must not.

B. **Adopt pre-hydration input.** Give the search input a ref. In a mount effect, read `ref.current.value`. If it is non-empty and differs from state, adopt it **before or instead of** the URL value. Precedence: DOM text typed by the user, then `?q=`, then empty. Put this in a shared `useHydratedQuery` hook, or extend `useUrlFilter` with an optional `domSeed` getter. Do not change the default behaviour of `useUrlFilter`: `src/test/siteMasterUrlFilters.test.ts` pins its round-trips.

C. **Keep the query in the URL** (`?q=&subject=&topic=&difficulty=`, through `useUrlFilter` with `replaceState`). Read it **after** mount only, because the prerender has no query string (see `VisualPages.tsx` `usePreset` and the comment about #418/#425). Never read `location.search` during render.

D. **No-JS / pre-hydration submit**: render the search as `<form method="get" action="/library" role="search">` with `<input name="q" type="search">`. Enter before hydration then performs a real GET to `?q=…`, which (C) applies after mount. Call `preventDefault` in the React submit handler.

E. Optional hardening: mark controls that only work in the client with `data-hydrated` / `disabled={!mounted}` only where an early click would be harmful (e.g. Reveal). Do not disable the search input. With (B) and (D) early typing works anyway.

`useSyncExternalStore` is not needed. `defaultValue`+`onInput` (uncontrolled) is acceptable, but (B) keeps the existing controlled style and is easier to test (jsdom: set `input.value` before `hydrateRoot`, then assert the filter).

## 2. Existing search infrastructure

| Search | Where | Index built | Ranking | Highlight | Keyboard | Debounce | URL |
|---|---|---|---|---|---|---|---|
| Global ⌘K / "/" dialog | `components/SearchDialog.tsx:10-85`, opened from `SiteLayout.tsx:138,176-189,201,239,311` | Runtime, on first open: `import("../lib/searchIndex")` then `buildIndex()` (`SearchDialog.tsx:29`), cached promise (`lib/searchIndex.ts:15-44`). Fetches all notes, patterns and guide **bodies** (plain-texted to 4 KB each), questions, exercises, shortcuts, maps, daily, and nav entries (`:20-41`) | `search()` `:49-71`: every word must match. Title prefix 30, title 20, text 3, whole-phrase-in-title +25, plus `KIND_WEIGHT` (`:46`). Limit 20 | none | ↑/↓/Enter, `role=combobox` + `aria-activedescendant` (`:53-63`); focus trap `nav/useModalFocus.ts` | none (sync over all docs per keystroke) | no |
| Help search | `help/search.ts:29-101`, UI `help/HelpPanel.tsx:382` | Runtime, from help content | Field-weighted: **title 10 > keywords 7 > text 2**, prefix and partial word hits, a `SYNONYMS` table (`:55-60`), phrase bonuses (title = q +40, startsWith +20, includes +12, keywords +8) | none | — | none | no |
| Visual Notes hub | `pages/VisualNotesPages.tsx:58-72` (`filterNotes`), UI `:264-278` | SSR page data: `data.vnotes` from `registry.listNotes()` (`routes.tsx:480-486`), embedded in `__PAGE__` (162 KB JSON for 338 notes; HTML 270 KB) | none: AND substring over `title summary tags topic`, catalogue order | none | native | none | no (state only, `:203`) |
| Learn topic library | `components/learn/TopicLibrary.tsx:21-48,101-104`, `lib/learnTopics.ts:257-308` | SSR page data | `score()`: all tokens in title/category/description/id; title startsWith phrase +60, includes +40, +6 per title token, +3 per category token; `discoveryOrder` when empty | none | native | none | yes, `useUrlFilter` |
| Questions / Python / Projects | `QuestionsPage.tsx:28,42,152-157`; `PythonPracticePages.tsx:60-96,247`; `ProjectsPages.tsx:50`, `components/projects/ProjectUi.tsx:201`, `lib/projectsLab.ts:95` | SSR page data | substring filters | none | native | none | yes, `useUrlFilter` |

Not installed: minisearch, fuse.js, flexsearch, lunr (`frontend/package.json:22-46`; no such folder in `node_modules`). The global index does **not** include Visual Notes or any concept library today.

### Recommendation: a small new module, reusing two pieces

Write a new `lib/library/search.ts` (about 150 LOC, no dependency). Base it on the **field-weighted matcher of `help/search.ts`**, which already does title > keywords > text with word-prefix hits and synonyms. Extend it to the brief's order with these weights: title 10 > keyword 7 > tag 5 > subject/topic 3 > summary 2. Keep: phrase bonuses, all-tokens-must-match, `normalise()`, `SYNONYMS` (move it to a shared file so help and the library share one table). Add:
- **Precomputed fields**: one entry is `{id, title, summary, keywords[], tags[], subject, topic, difficulty, related[], href}`. Tokenise once at index load (normalised word arrays per field), not per keystroke. At 600-900 entries × about 30 tokens this is about 25 k strings, a full scan takes under 2 ms, and no debounce is needed. Use `useDeferredValue(q)` to keep typing smooth on low-end phones.
- **Dedup**: collapse by `id`, and by `href` when an alias entry points at the same page. Tie-break by subject order, then title.
- **Highlight**: return the matched token spans per field (`[start,end][]`). Render them with `<mark>` from **text segments** (never `dangerouslySetInnerHTML`).
- **Facets**: the subject/topic/difficulty counts come from the same pass.
- **Keyboard**: copy the combobox pattern of `SearchDialog.tsx:53-76` (↑/↓/Enter/Escape, `aria-activedescendant`, `aria-live` count as in `VisualNotesPages.tsx:280`). On the page: "/" focuses the field (it conflicts with the global "/" handler at `SiteLayout.tsx:181`, so the page input must stop propagation, or the global handler must skip when the page registers its own field).
- **Empty states**: copy `VisualNotesPages.tsx:295-298` (no entries / no match + Clear filters). Add "Did you mean" from the synonym table and suggest the top 5 tags.
- **Mobile**: one full-width input, facets in a `<details>` disclosure (as Toc at `VisualNotesPages.tsx:478-499`), 44 px targets (`ln-input min-h-[44px]`).

Global search integration: add `kind: "Concept"` docs to `buildIndex()` (`lib/searchIndex.ts:24-41`) from the **same** library index file, with a `KIND_WEIGHT` between Lesson and Note. Do not fold the library matcher into `search()`: the brief's field weights do not fit `SearchDoc {title,text}`. Keep `src/test/siteSearchScope.test.ts` green.

Index delivery: build the library index at **build time** into a static JSON (`public/data/library-index.json`, hashed or cached by the SW, like `index.json`). Do **not** embed 600-900 entries in every page's `__PAGE__` the way the hub does (162 KB already for 338). SSR the library hub with the first page of results plus the facet lists for SEO and no-JS. The client fetches the index in parallel with hydration (in the route `load` / `preload`) and filters it.

## 3. Navigation

- One definition: `NAV_GROUPS` in `lib/navigation.ts:31-135` (six groups, `more: true` for the "More" sub-list, `desc` counts from `lib/contentRegistry.ts`). Helpers: `activeItem` `:181`, `activeGroup` `:198`, `breadcrumbFor` `:215`, `mergedTrail` `:240`.
- It renders in four places, all driven by `NAV_GROUPS`: desktop sidebar `components/AppSidebar.tsx:104` (keyboard roving `:74-87`); mobile drawer `components/SiteLayout.tsx:255-310` (accordion, opens on the current group `:171-174`); footer columns `SiteLayout.tsx:340` (main items only); global search Tool docs `lib/searchIndex.ts:26`. Other consumers: `pages/QuestionPage.tsx`, `pages/DailyPages.tsx`, `pages/LabIndexPage.tsx`, `help/Onboarding.tsx`, `help/content/platform.ts`, `lib/diagnostics.ts`. Study-material cross-links are a separate list: `components/vnotes/StudyMaterialsLinks.tsx:7-13`, and an inline copy in `pages/NotesPages.tsx:69`.
- **Insertion point**: the Learn group, `lib/navigation.ts:49-64`. Learn already has **7 main items** (`:50-56`), and `src/test/siteNav.test.tsx:82` caps main items at 7. Options:
  1. Recommended: put `{ to: "/library", label: "Visual Knowledge Library", desc: "…" }` in place of "Visual Notes" as a main item at `:52`, and move "Visual Notes" to `more: true`. The library becomes the single front door for notes, and every route stays reachable.
  2. Add it as `more: true` (no test change except the route lists). It is less discoverable.
  Either way, add `/library` to `STUDY_MATERIALS` (`StudyMaterialsLinks.tsx:7`) and to the inline copy at `NotesPages.tsx:69`. Use a `/library/...` prefix so `activeItem`/`breadcrumbFor` file every library page under it (longest-prefix rule `navigation.ts:181-195`). Do not use `/visual-notes/...`.
- **Tests that pin nav contents** (update them with option 1):
  - `src/test/siteNav.test.tsx:21-22` (group labels and ids), `:57`, `:64-73` (crumbs), `:77` (**Learn main list, exact**), `:82` (≤7), `:84` (`/visual-notes` label), `:89-93` (route list; add `/library`), `:110-111` (Visual Notes trail).
  - `src/test/vnotesIntegration.test.tsx:71-79` (pins `vn.more` falsy, so option 1 breaks it).
  - `src/test/siteSanityAudit.test.ts:9-22` and `src/test/siteNavFocus.test.tsx:38` (every item is a route).
  - `src/test/siteHelpContent.test.ts:44`, `src/test/siteLabIntegration.test.tsx:207-208`, `src/test/siteNavMotion.test.tsx:241`.
  - e2e: `frontend/e2e/visual-notes.spec.ts:259-261,277-320` (entry points, `study-materials`), `frontend/e2e/learn-hub.spec.ts:221`, `frontend/e2e/learn-hub-release.spec.ts:109`, `frontend/e2e/a11y-axe.spec.ts:21` (add `/library` to the axe list).

## 4. Contextual "Related concept notes" link points

Rule for every slot: one additive `<RelatedConcepts ids={…} />` line (0-4 links, renders nothing when empty). Compute the ids in the route `load()` (SSR-stable, no client fetch, no hydration mismatch), the same way `notes`/`patterns` are attached to questions today (`routes.tsx:196-199`).

| Page | Insertion point | Metadata available to map |
|---|---|---|
| SQL question (`pages/QuestionPage.tsx`) | Inside the existing "Learn the concepts" block `:277-284`, as a third link group after patterns (`:282`). Widen the guard at `:277` to include `data.concepts`. A secondary option is the link row under the editor `:485-488`. Do not touch the SQL content, `PracticePanel`, or the visualizer. | `q.topic` (16 slugs), `q.concepts[]` (246 free-text labels, e.g. "GROUP BY", "COALESCE"), `q.tables`, `q.number` (notes list it in `note.questions`, `routes.tsx:197`); `topicOfSql()` gives `sql:<topic>` (`lib/learning/topics.ts:176`) |
| Python exercise (`pages/PythonPracticePages.tsx`) | The "Theory / Visual notes" link line `:412-415`; append a link group there | `ex.topic` (note slug, e.g. `python-pandas`), `ex.category`, `ex.concepts[]`, `ex.skill`; `topicOfPython()` (`topics.ts:185`) gives `python:*` / `pandas:*` / `numpy:arrays` |
| Data Engineering tracks (`pages/DataEngineeringPage.tsx`) | The per-track button row `:223-230` (beside Mind map / Flashcards) | `t.id` (python, etl, warehouse, spark, airflow, dbt, cloud), `t.topics[]` = note slugs, `note.projects` |
| Theory note (`pages/NotesPages.tsx`) | `RelatedPanel` at `:272-276` (add a `concepts` prop) | `n.slug`, `n.related[]`, `n.questions[]` |
| API: `/visual/api` (`pages/VisualPages.tsx`) | The shared `Page` wrapper `:81-90`, after `<VisualHelp>` `:86`, keyed by `help` id (`api`, `etl`, `data`, …), so every `/visual/*` tool gets the slot | `HelpId` / path; `TEMPLATES` keys (`lib/visual/dailyVisual`) |
| API exercises | No dedicated route exists. API practice is (a) Python exercises with pagination/429/retry concepts (5 files in `content/python/*.md`), which the Python slot covers, and (b) project `/projects-lab/rest-api-to-postgres`: `pages/ProjectsPages.tsx:454` ("before you start" prerequisites line) | `project.prerequisites[]` = note slugs (e.g. `python-api-integration`, `etl-retries`), `project.technologies[]` |
| Lab cases / debug / pipeline | `LAB_TOPIC_PATH` pages (`topics.ts:141-144`); slot beside each page header (owner of `components/lab6`) | lab topic ids `sql:etl`, `sql:validation`, `python:pipeline-design` |
| Daily lesson (`pages/DailyPages.tsx`) | `Resources` card `:65-89` (rendered at `:239` and `:327`). Add `kind: "Concept note"` entries in `resolveLinks` (`lib/dailyLinks.ts:14-27`), which keeps the card untouched | `day.id` (d001…, a…/e…), `day.phase`, `day.topics[]`, `links.notes[]`; `topicOfDaily({phase, topicHint: title})` (`topics.ts:204`) |
| Visual Note page (`pages/VisualNotesPages.tsx`) | `Related` `:454,505-532`. `RelatedLink.kind` already has `"concept"` (`lib/vnotes/types.ts:151`) and the group "Concepts" (`:510`). The providers only need to emit library links | `note.tags[]`, `note.topic`, `note.subject`, `source` ids |
| Learn topic page `/learn/topic/:slug` | Topic bundle (`lib/learnTopics.ts:323+`) | topic id = note slug or module id (`learnTopics.ts:168,181`) |

### Mapping strategy (data-driven, no per-page code)

1. **The concept entry declares its sources** (front matter / JSON in the library content, validated at build time):
   `sources: { notes: ["left-join"], topics: ["sql:left-join"], tags: ["LEFT JOIN","anti-join"], dailyPhases?: [...], projects?: [...], tools?: ["api"] }`.
   The existing currencies are theory-note slugs (used by questions, projects, daily, tracks and learn topics) and `TopicId`s from `lib/learning/topics.ts` (one taxonomy for sql/python/pandas/numpy/lab). Reuse them and invent no new keys.
2. **Build step** (`scripts/build-content-registry.ts` already exists; add a `--check`-style validator) writes `content/library/related.json`, a reverse index:
   `{ byNote: {slug: [conceptId…]}, byTopic: {TopicId: […]}, byTag: {normalisedTag: […]}, byTool: {helpId: […]}, byDay: {dayId: […]} }`. Precompute `byDay` with `topicOfDaily` + `links.notes`, so pages never run regexes.
3. **A resolver** `relatedConcepts(keys, limit=4)` ranks candidates by key strength: exact note slug 3 > TopicId 2 > tag 1. It sums the scores, dedups, and takes the top N. Each route `load()` calls it with the keys of that page (table above).
4. **Tag normalisation** for the free-text SQL concepts: lowercase, strip punctuation and parentheses ("INNER JOIN (multi-table)" becomes "inner join"), then an alias table in the same JSON (`"coalesce" → "null-handling"`). A unit test asserts that every one of the 16 SQL topics, 6 Python categories, 4 pandas topics and numpy maps to at least 1 concept, and lists the unmapped tags (a coverage report, not a failure).

## 5. Risks

- **Hydration mismatches**: reading `?q=`, localStorage (recent, favourites) or `matchMedia` during render. Use the post-mount pattern (`useUrlFilter`, `useMounted` as in `VisualNotesPages.tsx:51-55`). Results that depend on the query must render only after mount. SSR renders the unfiltered first page.
- **Swap-style hosts** (`LazyVisualNotes`, `lazyPage` failure path `lazyPage.tsx:50-62`) silently drop input and clicks. The library must preload (fix A). Add an e2e test that types within 200 ms of `domcontentloaded` and asserts the filtered count, and run it against a throttled build.
- **StrictMode double effects**: the DOM-seed read must be idempotent. Hold it in a ref, as `useUrlFilter.ts:12-14` does.
- **"/" key conflict** with the global search shortcut (`SiteLayout.tsx:181-183`). `isTypingTarget` already skips inputs, but the page must decide which field "/" focuses.
- **Bundle size**: the entry budget is JS 285 KB / CSS 47 KB gz (`frontend/scripts/check-bundle-size.mjs:15-18`). Keep the search module and the library pages in a lazy chunk. `SearchDialog` is in the entry, so add only an import there, never the index. The page-data size for 900 entries if embedded is about 400 KB of HTML per page. Use the static JSON plus SW caching instead.
- **SEO/no-JS**: a GET form plus the SSR first page keeps the library crawlable. `?q=` pages must not be prerendered or canonicalised (`Seo path="/library"`).
- **Nav tests**: option 1 changes 3 unit tests and 2 e2e files (§3). Plan the edits in the same commit.
- **Live-only flakiness**: the F3-02 class passes on localhost. QA must run the library e2e on live or on a throttled serve-dist, not only on the local build.
