# B — Knowledge Library: architecture audit (stage 1, read-only)

Worktree `sql-practice-platform-library`, branch `feature/knowledge-library`, base `main` 2df7715. All paths are relative to `frontend/`
unless they start with `docs/`, `scripts/` (repo root) or `.github/`. Measured sizes come from the latest local production build
(`../sql-practice-platform-sqlnext/frontend/dist-site`, 2026-12-09): **1,562 prerendered pages**, entry JS **261,883 B gzip**, entry CSS **43,310 B gzip**.

## 1. Routes, lazy pages, data, prerender, sitemap, SEO, nav

**Route table.** `src/site/routes.tsx`
- `SiteRoute { path, element, load(params), paths() }`: routes.tsx:121-127. The table is `routes`: routes.tsx:159-533. `notFoundRoute` (`/404`): routes.tsx:535-540.
- `matchRoute` returns the **first** match in table order (routes.tsx:542-549). Put a static path before a param path that would also match it.
- `routePreload` reads `element.type.preload` (routes.tsx:552-555). `loadPage` awaits `load()` and the chunk preload together. A `null` from `load()` means 404 (routes.tsx:558-563).
- Lazy pages: one `lazyRoute(() => import("./pages/X"), m => m.X)` line per page (routes.tsx:27-119). Implementation: `src/site/lib/lazyPage.tsx:33-74`.
  React.lazy is banned because a suspending lazy component under `renderToString` writes `<!--$!-->` (React #419) (lazyPage.tsx:5-16).
  `scripts/check-prerender.mjs:10-33` fails CI on that marker.
- There is a second lazy pattern for pages whose data loader needs the chunk: `components/vnotes/hub/LazyVisualNotes.tsx:1-40`.
  Here `load()` awaits `loadVisualNotesPages()` and `import("./lib/vnotes/registry")` (routes.tsx:478-498).
  **This is the template for the library:** the registry and pages are imported dynamically inside `load()`/`paths()`, so nothing joins the entry chunk.

**Data flow.**
- Build: `scripts/build-site.mjs` builds the client and SSR bundles (lines 29-35), swaps in a filesystem `getJSON` fetcher (line 39), and calls `allPaths()`.
  `allPaths()` is the flattened `paths()` of every route (`src/site/entry-server.tsx:15-18`). Each path renders through `render()` (entry-server.tsx:20-41).
  Page data is embedded as `<script id="__PAGE__">`, without `index`/`topics` (build-site.mjs:56-62).
- Client: `entry-client.tsx:35-55` hydrates from `__PAGE__`. It first fetches `/data/index.json` and `/data/topics.json`, and awaits the route chunk.
- **SPA navigation runs `load()` in the browser** (`SiteApp.tsx:47` → `loadPage`). Every loader must therefore be cheap in the browser too.
  Example: `/notes` → `loadNoteIndex()` fetches all 167 note chunks (learning.ts:173-183).
- Page-data fields are typed in `PageData` (`src/site/types.ts:110-153`). The vnotes fields use type-only imports so that nothing joins the entry (types.ts:150-152).
- Redaction hook: `redactPageData` (lib/pyExercises.ts:234-237) is applied in entry-server.tsx:23.

**Sitemap.** It is generated automatically. Every prerendered path whose page does not set `noindex` goes into `sitemap.xml` (build-site.mjs:74, 87-96).
Priority depends on path depth. No hand-kept list exists: a new route reaches the sitemap through `paths()` alone.

**SEO.** `src/site/lib/seo.tsx`
- `HeadData` (lines 8-17) is collected during SSR through `HeadCollector` (line 20), written by `<Seo>` (line 69), and rendered by `renderHeadTags` (line 35).
- Helpers: `breadcrumbs()` JSON-LD (line 102), `stripMarkdown`/`clip` (lines 127-139), `canonical()` (line 26).
- If a library page shows the same text as an existing page, it must canonicalise to the source page (see risk R6).

**Navigation.** `src/site/lib/navigation.ts`
- `NAV_GROUPS` (lines 31-135) holds six groups. Learn is lines 45-65. Consumers: `AppSidebar.tsx:104`, `SiteLayout.tsx:261` (mobile drawer) and :340 (footer columns), `help/Onboarding.tsx:45`, `pages/LabIndexPage.tsx`, and `searchIndex.ts:26` (every nav item becomes a "Tool" search doc).
- `activeItem` (line 181) and `breadcrumbFor` (line 215) use the longest nav item path that covers the URL.
  A single `/knowledge-library` item therefore covers `/knowledge-library/**` for breadcrumbs and highlighting.
- `mergedTrail` (line 240) handles pages that name their own crumbs.
- **Command palette:** ⌘K `SearchDialog` (`components/SearchDialog.tsx:9-30`, mounted at `SiteLayout.tsx:311`). It imports `lib/searchIndex.ts` **lazily** (SearchDialog.tsx:29).
  `buildIndex()` (searchIndex.ts:18-44) loads every note, pattern and guide body in the browser.

**Checklist for a new route family (`/knowledge-library`, `/knowledge-library/:subject`, `/knowledge-library/:subject/:id`):**
1. routes.tsx: add the `lazyRoute` lines (or a LazyVisualNotes-style wrapper) and the table entries.
   Write the path as a literal `path: "/…"`: the help test scrapes that regex (`src/test/helpValidate.ts:21`).
   `load()`/`paths()` must use `await import("./lib/klib/registry")` and never a static import.
2. types.ts `PageData`: add optional `klib*` fields, as type-only `import("…")` types.
3. navigation.ts: add one Learn item `{ to: "/knowledge-library", … }`. Learn already has **7 main items**, and the test caps main items at 7 and pins the list (`src/test/siteNav.test.tsx:77`, `:82`).
   Either add the library with `more: true`, or demote an item and update the pinned list. This is an owner decision.
4. Sitemap: nothing to do. Mark pages `noindex` only where they are thin.
5. Help (optional but expected): unknown routes fall back to the platform guide (`help/registry.ts:30-36`), so `siteHelpContent.test.ts:33-35` passes anyway.
   An own section in `help/content/library-career.ts` or `learning.ts` must pass `checkSection`.
   Its links are validated by `brokenLink` (helpValidate.ts:50-64). `/knowledge-library/:subject/:id` links need a new `DYNAMIC` entry there (helpValidate.ts:44-47), or the test fails.
   Do **not** nest under `/learn/…`: `/learn/:slug` (routes.tsx:318-326) and the help `["/learn/", "lessons"]` rule would capture it.
6. Search: add a library kind to `searchIndex.ts`. That changes the `SearchDoc.kind` union, `KIND_WEIGHT` (line 46) and `siteSearchScope.test.ts`/`siteContent.test.ts`.
7. Cross-links: `components/vnotes/StudyMaterialsLinks.tsx:8`, plus the hard-coded "More study materials" rows in `NotesPages.tsx:69` and `MindMapPages.tsx:44`.
8. Tests to add: a render test that walks every internal href through `matchRoute` (pattern: `siteLearnHub.test.tsx:96-113`), a page-data size cap, and a `paths()` count.

## 2. How content loads today, and its entry cost

| Source | Loader | Mechanism | Entry cost |
|---|---|---|---|
| Concept guides `content/concepts/*.md` (33), cheatsheet, lessons (18), interview sets (4) | `lib/content.ts:5-74` | `import.meta.glob(…, {query:"?raw"})`, lazy: one chunk per file; regex frontmatter (`lib/frontmatter.ts`) | Glob maps and parsers only (content.ts is statically imported by routes.tsx:5) |
| Theory notes `content/notes/*/*.md` (167), patterns (22), shortcuts JSON+MD, mind maps JSON (17) | `lib/learning.ts:111-115` | Lazy glob. `loadAllNotes` loads **all** notes for any index (lines 173-183) | Maps and parsers (routes.tsx:19-21 is static) |
| Daily `content/daily/days/*.{md,json}` (270+270) | `lib/daily.ts:85-86` | Lazy glob; **`curriculum.json` is bundled eagerly** | Large: the curriculum JSON is in the entry chunk (`"analyst-capstone"` found in `site-*.js`) |
| Python exercises (170), projects (18), scenarios (16) | `pyExercises.ts:27`, `projects.ts:24`, `scenarios.ts:20` | Lazy glob ?raw | Maps and parsers |
| Lab cases and debug JSON, lab datasets | `lib/lab/content.ts:8-9`, `lib/lab/datasets/loader.ts:10` | Lazy glob (but `components/lab/DatasetUsedIn.tsx:6-7` uses **eager** globs) | Small |
| Learn hub topics | `lib/learnLoad.ts` → `learnTopics.ts` (imports daily, workspaceLinksData) | Joined at load time from the above | In the entry (routes.tsx:7 is static) |
| Visual Notes (338) | `lib/vnotes/registry.ts:8-28` | Providers loaded with `import()`. `listNotes()` loads every provider, and the python provider globs all 170 python .md (`providers/python.ts:18`) | **None**: dynamic import only (routes.tsx:483, 492, 497) |
| SQL bank | `lib/data.ts:19-41` | `fetch("/data/…json")`, swapped for `fs` at build (build-site.mjs:39) | None (cached `/data/*` for 1 h, `public/_headers`) |
| Help | `help/registry.ts:9` eager glob, loaded through `help/registryLoader.ts:7` `import()` | Lazy | None |
| Content counts | `lib/contentRegistry.ts:23` imports `content/registry.json` | Bundled | Under 1.5 kB (test `contentRegistry.test.ts:40`) |

**What generates `public/data` today:**
- `scripts/build_public_data.py` (repo root, Python) writes `index.json`, `topics.json`, `q/*.json`, `schema.json` and `northwind.sql` from the sibling question repo.
- `scripts/build_datasets.py` writes `public/data/datasets/*`.
- `frontend/scripts/build-expected-output.ts` rewrites the samples.
- All of these run by hand and their output is committed. None runs in CI.

**The CSS budget is the tight one.** `vite.site.config.ts:40` sets `cssCodeSplit: false`: every CSS file imported by any lazy chunk is merged into the one entry stylesheet, and so are Tailwind classes.
The current size is 43,310 / 47,000 B gzip, which leaves **about 3.7 kB**. Library styling must reuse the existing utilities, `ledger.css` and `vnotes.css` classes.

**How to build the unified index without bloating the entry (recommended):**
- A build-time generator `scripts/build-klib-index.ts` (vite-node) writes `src/site/content/klib/generated/{summary.json, <subject>.json}`, committed.
  - It uses the same adapters the app uses. For vnotes it calls `listNotes()` with `setJsonFetcher` pointed at `public/`, exactly as `scripts/contentRegistryBuild.ts:9-14` does.
  - A vitest drift test (copy `src/test/contentRegistry.test.ts:33`) fails when the files are stale, so **no `deploy.yml` edit is needed**.
  - Optional: a `check:klib-index` npm script.
- The app loads these files only through `await import("../content/klib/generated/sql.json")` inside klib modules. Vite emits them as hashed, immutable, lazy chunks. They work in SSR without `setJsonFetcher`.
- A `public/data/*.json` file would instead be unhashed and served with `max-age=3600`, so for up to one hour after a deploy it could disagree with the prerendered HTML.
- Do **not** run the adapters live in a browser `load()`. That would download every note, guide and python .md on SPA navigation, the same cost `/visual-notes` and ⌘K already pay.
- Estimated size: about 600 entries (167 notes, 33 guides, 338 vnotes, 17 maps, ~20 shortcut and revision pages, new concept notes) × ~350 B ≈ 210 kB raw (~35 kB gzip).
  - The hub embeds only `summary.json` (counts per subject×kind, featured items) in `__PAGE__`. It fetches the full lists after mount for search and filters.
  - Each subject page embeds only its own subject file.
  - For comparison, `/visual-notes` already ships a 270 kB HTML file with 338 metas embedded, and `/notes` ships 389 kB.

## 3. Metadata shapes today, and the proposed types

**Existing shapes:**
- `NoteMeta` (theory): learning.ts:7-22. Fields: slug, title, category, difficulty, description, prerequisites, related, questions, patterns, guides, projects, minutes, version.
- `PatternMeta`: :27-36.
- `ShortcutCategory`/`ShortcutItem`: :41-55.
- `MindMap`/`MapNode`/`MindMapMeta`: :57-73. Nodes link `note`, `pattern`, `questions`.
- `MarkdownPage`: :75-80.
- `ConceptGuide`: types.ts:57-65. Fields: slug, title, description, keywords, questions, related, body.
- Learn topics: `Subject = "sql"|"python"|"analytics"|"engineering"` (learnTopics.ts:20-28), `ResourceType` (:47-57).
- Vnotes: `NoteKind = dataset|sql|python|subject`, `NoteSubject = sql|python|pandas|numpy|data-engineering` (vnotes/types.ts:14-17), `NoteMeta` (:162-176), `VisualNote` (:177-191), `NoteSection` (:131-140), blocks (:47-127).
- **The two subject vocabularies differ.** The library needs one mapping table.

**Proposed layout** (all of it new files, lazy, owned by the library core):
```
src/site/lib/klib/types.ts            LibraryEntry, ConceptNote, KlibSubject, KIND/SUBJECT constants (types + tiny consts only)
src/site/lib/klib/subjects.ts         KlibSubject list, labels, map from learnTopics.Subject / vnotes NoteSubject / NoteCategory
src/site/lib/klib/adapters/{theoryNotes,guides,vnotes,mindmaps,shortcuts,datasets,concepts}.ts  source -> LibraryEntry[] (pure)
src/site/lib/klib/registry.ts         listEntries(subject?), getEntry(id), loadConceptNote(id) — reads generated JSON via import()
src/site/lib/klib/recent.ts, progress.ts  local stores (§4)
src/site/lib/klib/toVisualNote.ts     ConceptNote -> VisualNote (reuse viewer blocks + PDF pipeline)
src/site/content/klib/<subject>/<id>.ts   one ConceptNote per file, `export default defineConceptNote({...})`
src/site/content/klib/generated/*.json    build output of scripts/build-klib-index.ts (committed, drift-tested)
src/site/pages/KnowledgeLibraryPages.tsx  hub / subject / note pages (one lazy chunk)
```
Use TypeScript files for concept notes, not markdown and not regex parsing: `tsc -b` then type-checks every note in CI.
Load them with `import.meta.glob("../../content/klib/*/*.ts")` **inside `registry.ts` only**, so each note becomes its own chunk.

```ts
export type LibraryKind = "concept" | "visual" | "problem" | "dataset" | "mindmap" | "revision";
export type KlibSubject = "sql" | "python" | "pandas" | "numpy" | "analytics" | "data-engineering";
export type Difficulty = "Beginner" | "Intermediate" | "Advanced";       // map Easy/Medium/Hard and Expert onto these
export interface LibrarySource {
  type: "klib" | "theory-note" | "concept-guide" | "vnote" | "mindmap" | "pattern" | "shortcut" | "cheatsheet" | "lab-dataset";
  ref: string;            // slug / NoteId / shortcut id — the existing key, never a copy
  href: string;           // the canonical existing page (or /knowledge-library/... for klib notes)
}
export interface LibraryEntry {
  id: string;             // `${source.type}:${ref}` — stable, unique, used by recent/bookmark/progress
  kind: LibraryKind;  title: string;  subject: KlibSubject;  category: string;  difficulty?: Difficulty;
  summary: string;  keywords: string[];  tags: string[];
  prerequisites: string[];  related: string[];   // LibraryEntry ids
  estMinutes?: number;  source: LibrarySource;
  status: "complete" | "partial" | "needs-review" | "planned";
  progressKey?: string;   // existing key to read progress from: "note:<slug>", "vn:<NoteId>", "map:<slug>", "klib:<id>"
}
type Md = import("../vnotes/types").Md;  type Diagram = import("../vnotes/types").DiagramBlock;
export interface ConceptNote {
  version: 1; id: string; subject: KlibSubject; category: string; title: string; difficulty: Difficulty;
  summary: string; keywords: string[]; tags: string[]; estMinutes: number; prerequisites: string[]; related: string[];
  learn: Md[];                                   // 1 What you'll learn
  definition: Md;                                // 2
  why: Md;                                       // 3 Why it matters
  analogy: Md;                                   // 4
  howItWorks: { title: string; md: Md }[];       // 5
  visual: Diagram[];                             // 6 reuse vnotes diagram blocks (flow/er/table/transform/...)
  syntax: { lang: "sql" | "python" | "text"; code: string; parts?: { token: string; md: Md }[] }; // 7
  example: { datasetId?: string; lang: "sql" | "python"; code: string; md?: Md };            // 8
  steps: { title: string; md: Md; table?: Diagram }[];          // 9 step-by-step
  expectedOutput: { columns: string[]; rows: (string | number | boolean | null)[][]; totalRows?: number }; // 10
  mistakes: { wrong: string; right: string; why: Md }[];        // 11
  whenToUse: Md[]; whenNotToUse: Md[];                          // 12-13
  interview: { q: string; a: Md; level?: Difficulty }[];        // 14
  relatedLinks: { entryId?: string; href: string; label: string }[]; // 15 (validated against routes)
  practice: { kind: "sql" | "python" | "case" | "debug"; ref: string; href: string; label: string }[]; // 16 real ids only
  revision: Md[];                                               // 17 revision summary (feeds "Revision Notes")
  keyTerms?: { term: string; md: Md }[]; edgeCases?: Md[]; performance?: Md[]; // 18-20 (optional; confirm the 20-section list with content owner)
}
```
- Problem Notes = vnotes `sql:`/`python:` entries (href `/visual-notes/sql/<key>`, practice href `/questions/<slug>`).
- Dataset Notes = vnotes `dataset:` entries plus the lab `/datasets/:slug` pages.
- Revision Notes = `/shortcuts/interview-revision`, `/shortcuts/comparisons`, `/cheatsheet`, the shortcut categories (`/shortcuts#id`) and the `revision` field of each klib note.
- Existing theory notes and guides appear as `kind: "concept"` entries. Their `source.href` points to `/notes/:slug` and `/concepts/:slug`: the library refers to them and copies no text.

## 4. Progress, recent and bookmark stores

- `sqlp.public.progress` (lib/progress.ts:120), the `Progress` record (:44-103):
  - `bookmarks?: string[]` (:56) with keys `note:`, `pattern:`, `map:`, `q:`, `py:`, `vn:<NoteId>`, written by `toggleBookmark` (:572-577), capped at 200.
  - `recent?` (:58), up to 12, written by `recordVisit` (:579-584). Used on note, pattern and map pages (NotesPages.tsx:129, PatternsPages.tsx:61, MindMapPages.tsx:72).
  - `read?: Record<slug, iso>` (:60), written by `markNoteRead` (:586-598).
- **Sync** (Supabase `profiles.state` jsonb): `progressToState` sends `bookmarks` and `read`, and does **not** send `recent` (account.ts:194-196).
  The merge is a union (account.ts:134-135). Local removals are remembered (progressSync.ts:65, 109-115).
  Other tables are `progress`, `mock_sessions` and `audit_log` (progressSync.ts:78-152), plus `project_progress`, `query_visualization_sessions` and `data_quality_*` (dataSync.ts:130-161).
  Study-note PDFs go to `study_notes` and the bucket (lib/notes/library.ts:43-60).
  **No sync table exists for library data, and none is needed.**
- Vnotes: `sqlp.vnotes.recent.v1` (newest first, 20), `sqlp.vnotes.downloads.v1` and `sqlp.vnotes.prefs.v1` (vnotes/types.ts:213). All are local.
  They use `createLocalStore` (vnotes/prefs.ts:17-50), and favourites reuse the synced bookmarks as `vn:<id>` (vnotes/types.ts:212).
- Theme: `sqlp.themeStudio.v1` and `.css` (lib/theme/store.ts:19-20).

**Rules for the library:**
- Bookmarks: toggle the **existing** key for referenced items (`note:<slug>`, `map:<slug>`, `pattern:<slug>`, `vn:<id>`), and use `klib:<id>` only for new concept notes.
  Caveat: `learnSavedCount` counts every non-`vn:` key (components/learn/PracticeResources.tsx:97), while the dashboard list drops keys it cannot resolve (LearnPages.tsx:247-250).
  Extend both or exclude `klib:` there.
- Do **not** write library ids into `progress.read`. Every key in `read` earns XP (gamification.ts:145) and is counted as a read note (PracticeResources.tsx:100), and the readiness and career pages read it by note slug.
  Read the existing `read[slug]` for theory-note entries through `noteStatus` (noteStatus.ts:4-8). Keep klib note progress in a new local store `sqlp.klib.progress.v1` (`{version:1, read:{id:iso}}`).
- Recent: use a new `sqlp.klib.recent.v1` store (copy of vnotes/recent.ts:9-34). The "Recently viewed" panel **merges three stores read-only**: `progress.recent`, the vnotes recent store and the klib recent store, deduplicated by href.
  Do not push library ids into `progress.recent`. It holds only 12 entries, it drives `continueTarget.ts:90` and `learnPaths.ts:349-369`, and its validator shape is fixed (progressValidate.ts:58).
- Syncing klib progress later would mean adding a field to `Progress` and `RemoteState` and to the merge, removal and validate code. That is a separate, owner-approved step.

## 5. Tests and CI that the work touches

- CI order (`.github/workflows/deploy.yml:37-69`): `tsc -b` → lint → `vitest run` → backend pytest → `check_python_blocks.py` → `npm run check:content-registry` (vite-node `scripts/build-content-registry.ts --check`, which compares `content/registry.json` with a fresh count) → `build:site` → `check:prerender` → `check:bundle`.
- `contentRegistry.test.ts:33` runs the same build and fails on drift. :40 caps the file at 1,500 B.
  Adding a `klibConceptNotes` count means editing `scripts/contentCounts.ts:33-120`, `ContentCounts` (contentRegistry.ts:25-64), regenerating, and adding a recount test.
- `siteNav.test.tsx`: groups pinned (:21-22), no duplicate paths (:50-52), **Learn main list pinned and max 7** (:77, :82), legacy paths still present and every nav item resolves (:88-94). `siteSanityAudit.test.ts:11-21` pins similar facts. `siteNavFocus`, `siteNavMotion` and `siteHomeMotion` render the nav.
- `siteHelpContent.test.ts`: every route resolves to help (:33-35), pending tripwire (:38-40), platform guide names every group (:42-45). `helpValidate.ts:21` route scrape, :44-64 link validator.
- Search: `siteSearchScope.test.ts`, `siteContent.test.ts:11,132`.
- Learn topics: `siteLearnHub.test.tsx:96-102` pins 178 topic paths. This is safe as long as klib notes are not added as theory notes.
- Vnotes: `vnotesIntegration.test.tsx:65-78` (nav and crumbs), `vnotesPages.test.tsx`.
- e2e specs (not in CI): `e2e/learn-hub.spec.ts`, `e2e/visual-notes.spec.ts`, `e2e/a11y-axe.spec.ts`.
- Optional audits: `scripts/check-theme-tokens.mjs` (hard-coded colours; add the klib files to its scan set), `check-motion-wiring.mjs`.
- No test pins the total prerender page count or the sitemap count. Build time grows linearly at about 1,562 pages today.

## 6. Risks and recommended architecture

**Recommended architecture (one page):**
1. **Index:** a static, generated, lazy index. `scripts/build-klib-index.ts` runs the pure adapters over existing sources and writes `content/klib/generated/summary.json` plus one JSON file per subject.
   A vitest drift test guards it. The app reads the files only through `import()` in `lib/klib/registry.ts`. No backend and no `public/data` file.
2. **Routes** (literal paths, before any catch-all):
   - `/knowledge-library`: hub, embeds the summary.
   - `/knowledge-library/:subject`: embeds the subject's entries. `paths()` lists the subjects.
   - `/knowledge-library/:subject/:id`: **klib concept notes only**. `paths()` lists the klib ids. `load()` returns `null` for an unknown id.
   - Referenced entries link to their existing canonical pages. Existing routes and bookmarks are untouched.
3. **Pages:** one lazy chunk `pages/KnowledgeLibraryPages.tsx` via `lazyRoute`. All `load()` and `paths()` code does `await import("./lib/klib/registry")`, so routes.tsx gains zero static imports.
4. **Concept notes:** typed `ConceptNote` TS modules, one chunk per note.
   - `toVisualNote()` maps the sections onto vnotes blocks. The existing viewer components then render them, and the existing PDF and ZIP pipeline exports them (`renderNotePdf` at vnotes/pdf/index.ts:24, `buildNotesZip` at :250, injectable `RegistryDeps` at :89-94).
   - Validate SQL examples and expected output against PGlite in a test, as the vnotes problem notes do.
5. **Client state:** local `sqlp.klib.recent.v1` and `sqlp.klib.progress.v1`. Bookmarks use the existing synced keys. No Supabase change.
6. **Styling:** Theme Studio works automatically if pages use the existing token classes or `rgb(var(--…))`. Add little or no new CSS, because the CSS headroom is about 3.7 kB. Vnotes paper is intentionally fixed ink (styles/vnotes.css:2-8).

**Shared files: one owner each.** Every other agent works only in new files and sends change requests to the owner.

| Shared file | Why | Suggested owner |
|---|---|---|
| `src/site/routes.tsx` | route table, lazyRoute lines | Integration owner (Agent B / lead), single PR |
| `src/site/types.ts` (`PageData`) | new `klib*` fields | Integration owner |
| `src/site/lib/navigation.ts` + `src/test/siteNav.test.tsx` (:77 list) + `siteSanityAudit.test.ts` | Learn item, 7-item cap | Integration owner (needs an owner decision on placement) |
| `src/site/lib/searchIndex.ts` + `siteSearchScope`/`siteContent` tests | Library kind in ⌘K | Search/library-core owner |
| `src/site/help/content/*.ts` + `src/test/helpValidate.ts` (DYNAMIC) | help section, link validation | Help/content owner |
| `scripts/contentCounts.ts`, `content/registry.json`, `lib/contentRegistry.ts` | klib counts | Library-core owner (regenerate once at merge) |
| `src/site/lib/vnotes/types.ts`, `vnotes/pdf/doc.ts` (`KIND_LABEL` at :405) | only if a `"concept"` NoteKind is added for PDF | Vnotes contract owner, or avoid (R4) |
| `components/vnotes/StudyMaterialsLinks.tsx`, `NotesPages.tsx:69`, `MindMapPages.tsx:44` | cross-links | UI owner |
| `components/learn/PracticeResources.tsx:97`, `pages/LearnPages.tsx:247` | `klib:` bookmark counting | Integration owner |
| `package.json`, `.github/workflows/deploy.yml` | optional `check:klib-index` | Integration owner (prefer a vitest drift test and no workflow edit) |

**Risks:**
- **R1 Entry bundle:** a single static import of klib or vnotes code from routes.tsx, navigation.ts or a layout component pulls it into the 262 kB entry. The JS budget is 285 kB. Use `import()` only, and check `check:bundle` on every PR.
- **R2 CSS budget:** about 3.7 kB of headroom, and CSS is not split. New card or grid styles must reuse existing classes.
- **R3 Prerender:** any Suspense or React.lazy produces `<!--$!-->` and CI fails. Pages need `preload` (lazyRoute) or the LazyVisualNotes pattern. A `load()` that returns more than needed bloats every embedded `__PAGE__`, so cap it with a size test.
- **R4 PDF reuse:** the vnotes PDF code expects `NoteKind ∈ dataset|sql|python|subject` (`parseNoteId` regex at vnotes/types.ts:21, `KIND_LABEL[n.kind]` at doc.ts:405).
  A klib note needs either a contract change (`"concept"` kind, excluded from `PROVIDERS`/hub) or a conversion that reuses `subject`. Decide this before export work starts.
- **R5 Progress pollution:** writing library ids into `read` or `recent` inflates XP, read counts and "continue" targets. Keep them in separate local stores.
- **R6 Duplicate content and SEO:** library pages that re-render existing note text would duplicate the canonical page. Use references and links, and give klib notes their own canonical URL.
- **R7 Nav test churn:** Learn is at its 7-item cap. Adding the library as a main item changes pinned tests and the owner's D13 grouping. Get approval.
- **R8 Stale index:** the generated JSON drifts whenever any source changes (a new vnote, note or map), so the drift test fails on unrelated PRs. Document the regenerate command in the failure message, as the registry test does.
- **R9 Subject taxonomy:** three vocabularies exist (learnTopics, vnotes, note categories). Mismatched mapping leads to wrong filters, so pin the mapping table with a test.
- **R10 Browser cost on SPA navigation:** `load()` runs client-side, so never call the vnotes `listNotes()` or `loadAllNotes()` from library loaders. Read the generated index instead.
