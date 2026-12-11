# E — Search and navigation: stage 2 notes

Owner: Agent E. Scope (contract §4): `lib/klib/search.ts`, `components/klib/search/*`, `lib/klib/context.ts`,
`components/klib/RelatedConcepts.tsx`, `lib/searchIndex.ts`, F3-02 (`LazyVisualNotes.tsx`, `VisualNotesPages.tsx`),
`lib/useUrlFilter.ts` (only if small), additive slots in `QuestionPage.tsx`, `PythonPracticePages.tsx`,
`DataEngineeringPage.tsx`, `VisualPages.tsx`, `dailyLinks.ts`, `VisualNotesPages.tsx` Related.

Status: CP5 done (2026-12-11); see Open issues.

## E ↔ B search index shape (proposal, please confirm or amend here or in B_STAGE2_NOTES.md)

E builds against these two shapes. Until B's files exist, E's code tests against fixtures and degrades to "no results" /
"no related notes" (it never breaks the build: the generated files are read through `import.meta.glob`, which yields an empty
map when a file is missing).

1. **Search entries** (hub search). `LibrarySearch` takes a prop `loadEntries: () => Promise<LibraryEntry[]>`.
   B passes the loader from `lib/klib/registry.ts` (any `import()`-based function returning every published entry, all
   subjects). Fields E reads: `id, kind, title, subject, topics, category, difficulty?, summary, keywords, tags, source.href,
   source.type, status`. E filters `status === "published"` itself and dedups by `id` then `source.href`.
   Mount: `<LibrarySearch loadEntries={loadAll} subject? initialEntries? />` — `subject` pins a subject page,
   `initialEntries` (optional, small: ≤ 24) is what SSR shows before a query (B may omit it; the component then shows the
   suggestion state).

2. **Context index** (contextual links + ⌘K concept docs): `src/site/content/klib/generated/context.json`, written by B's
   `build-klib-index` by calling E's pure `buildContextIndex(conceptNotes, entries)` from `lib/klib/context.ts` (so B only
   writes the JSON; E owns the logic and its tests). Shape (`KlibContextIndex` in `lib/klib/context.ts`):
   ```ts
   {
     version: 1,
     concepts: { id: "klib:sql-cte", title, href, subject, category, summary, topics: string[], tags: string[],
                 keywords: string[], covers: { tags?: string[]; learningTopics?: string[]; notes?: string[] } }[], // published only
     entryKeys: Record<string /* "tool:<slug>" */, { topics: string[]; tags: string[] /* keywords + tags */ }>  // visual-tool entries only
   }
   ```
   Expected size: ~25 KB raw for 52 notes plus entry topics. Loaded only with `import()` from route `load()` (SSR and client
   navigation) and from the ⌘K index; never in the entry chunk.

**Status (2026-12-11): B confirmed the shape in B_STAGE2_NOTES.md.** `lib/klib/context.ts` now exists and exports
`buildContextIndex(conceptNotes, entries)` → B: please write its result to `generated/context.json` from `build-klib-index`
(pretty or compact JSON, both fine; drift-tested with the other files). `entryKeys` changed from the first proposal: tool entries
have no `topics`, so the resolver uses their `keywords`+`tags` as tag keys (rank 1) and `topics` (rank 2) if B ever adds them.

## Done
- `lib/klib/search.ts` + `src/test/klibSearch.test.ts` (15 tests).
- `lib/klib/context.ts` (`buildContextIndex`, `resolveRelated`, `pageKeys`, `relatedForPage`, `loadContextIndex` via
  `import.meta.glob`) + `src/test/klibContext.test.ts` (8 tests).
- F3-02: `LazyVisualNotes.tsx` route elements carry `preload` (chunk loads before hydrateRoot, hub/note hydrate in place);
  `fromServer` from explicit `isHydrationRender()` (`__PAGE__` present and `<html data-hydrated>` not yet set). Hub: DOM-seed
  of q/subject/topic/dataset/difficulty after mount, then `?q=` (`hubFiltersFromDom`), `<form method="get" action="/visual-notes">`
  with named fields; link to `/knowledge-library` under the study-materials row.
- `lib/useUrlFilter.ts`: generic pre-hydration fix (`typedBeforeHydration`: the focused text/search input whose value differs from
  its prerendered defaultValue is merged into the parsed address as `q`/its name). Covers /learn TopicLibrary, /questions,
  /practice/python, /projects-lab without touching those pages. `src/test/klibEarlyTyping.test.tsx` (5 tests).

- `components/klib/search/LibrarySearch.tsx` (+ `search.css` as `?inline`): GET form, DOM-seed then `?q=&kind=&subject=&difficulty=`
  after mount, replaceState sync (other params kept; B's browse filter uses `browse/in/level`), lazy `loadEntries` with the query
  buffered, 120 ms debounce, combobox + listbox (`a[role=option]`, aria-activedescendant, ↑/↓/Home/End/Enter/Escape), kind labels
  and icons (concept: accent border; problem: dashed), `<mark>` from ranges, facet counts in the selects, empty state with
  "did you mean" + live suggestion chips, 44 px targets. `src/test/klibLibrarySearch.test.tsx` (7 tests).
- `components/klib/RelatedConcepts.tsx` + slots: QuestionPage "Learn the concepts" block (guard widened, additive line),
  PythonPracticePages "Theory / Visual notes" line, DataEngineeringPage per-track row (slot = track id), VisualPages `Page` wrapper
  (every /visual/* tool), VisualNotesPages note `Related` ("Concept notes" group), `dailyLinks.ts` (`kind: "Concept note"` from the
  day's theory notes). Nothing renders when nothing relates.
- `lib/searchIndex.ts` (⌘K): `Concept` docs from `context.json` (title/summary/keywords; loaded inside the already-lazy index) and
  a "Knowledge Library" Tool doc when the nav has none. KIND_WEIGHT Concept 6.5 (between Lesson and Note).
- e2e: `e2e/klib-search.spec.ts` (early typing on /knowledge-library and /visual-notes with scripts held back 1.5 s, Enter before
  hydration, keyboard, highlight, filters, empty state, mobile 390, VN hub link) and `e2e/klib-context.spec.ts` (q148 → window
  functions note incl. prerendered HTML, q06 → sql-cte, /visual/api → API notes, client navigation, no empty box on /visual/charts).
  (Contract lists `e2e/klib-*.spec.ts` under F; the lead's brief asked E for these two files. F: please keep them.)

## Guest edits
- `src/site/routes.tsx` (B): `loadPage` sets `data.klibRelated` for paths matching `KLIB_CONTEXT_PATH` via
  `import("./lib/klib/context")`; the regex mirrors `CONTEXT_PATH` (unit test pins equality). Marked `// E guest edit (klib)`.
- `src/site/types.ts` (B): `PageData.klibRelated?` (type-only import). Marked.

## Tests run
- vitest: klibSearch (15), klibContext (8), klibLibrarySearch (7), klibEarlyTyping (5): all pass. Existing suites touching the
  edited files (vnotesPages, vnotesIntegration, siteSearchScope, siteContent, siteMasterUrlFilters, siteNavMotion, siteDailyPage,
  siteVisual*, siteSqlPractice*, sitePyContentNotes, siteWorkspaceVisualData, siteRuntimeResiliencePython): pass when run per
  file (some time out under a 21-file parallel run). `siteVisualCoverage` "lesson files are untouched" fails only on C's new
  untracked `content/klib/**` files (not E).
- `tsc -b`: no errors in E files (remaining errors were B/D work in progress at the time). eslint on every E file: clean.
- Build `dist-site-e` #1: 1609 pages, check-prerender clean, entry JS 262,984 B / CSS 43,328 B gzip (baseline 262,265 / 43,291;
  the delta includes other agents' work). Chunks: context module 1.7 KB gz, context.json 7.8 KB gz, searchIndex 1.3 KB gz;
  B's search.json chunk 80 KB gz (loaded on the hub after mount).
- e2e on build #1 (desktop): 12/14 passed; both early-typing tests failed because build #1 hydrated with React #425/#418/#423:
  the client bundle was compiled before B's 11:35 edit to `StudyMaterialsLinks` and the SSR bundle after (parallel-agent build
  race, verified in the emitted chunk). Rebuilt.
- Build `dist-site-e` #2: 1619 pages, check-prerender clean, entry JS 262,984 B / CSS 43,328 B gzip (unchanged by E's later edits).
- e2e on build #2, desktop (`serve-dist :4195`, chrome, SW blocked): klib-search 13/13 (incl. early typing on /knowledge-library,
  /visual-notes, /questions, /practice/python, /learn, /projects-lab; Enter before hydration), klib-context 5/5 (mobile 390 project: the same 18/18), visual-notes
  spec: all pass incl. the three F3-02 tests (:35 hub search, :79 autoplay from in-app link, :123 reveal). The downloads test
  failed once with ENOENT on Playwright artifacts (another agent cleared the shared `test-results/`) and passed when rerun with a
  private `--output`.
- Lead note applied: LibrarySearch renders its CSS with `<style dangerouslySetInnerHTML>` (React escapes text children).

## Finding worth keeping
With the F3-02 fix the Visual Notes pages really hydrate now (before, the chunk loaded after hydration and a re-keyed host
replaced the DOM, which also hid any SSR/client mismatch on those pages). A hydration mismatch on /visual-notes now makes React
client-render the whole root, which (like the old swap) drops early text. Keep SSR and client identical there.

## Open issues
- `search.json` (B) is 80 KB gzip and loads on the hub after mount; trimming summaries/keywords or splitting per subject would
  make search start faster on slow phones (B's file; E's component needs only the fields listed above).
- LearnHero (/learn top search) keeps its own `useState`, so text typed before hydration stays visible but its Search button
  submits an empty query; the generic fix only covers fields driven by `useUrlFilter` (TopicLibrary, questions, python, projects).
- Tool entries carry no KLIB `topics`; /visual/* links come from tool keywords matched to `covers.tags` (rank 1 only). Adding
  topics to `adapters/tools.ts` (B) would make those links stronger.
- Concept-note pages (`/knowledge-library/:subject/:id`) have no "related practice" slot from E; they already list `related`.
- Hydration of /visual-notes is now real: any future SSR/client mismatch there makes React client-render the root and drop
  early input (see "Finding worth keeping").
