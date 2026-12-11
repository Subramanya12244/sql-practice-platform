# Visual Knowledge Library — implementation contract (stage 2)

Owner brief: "DATAFORGE — UNIFIED VISUAL KNOWLEDGE LIBRARY" (2026-12-10). Audit: `docs/VISUAL_KNOWLEDGE_LIBRARY_AUDIT.md` and `docs/kl-audit/*`.
Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-library`, branch `feature/knowledge-library`, base main `2df7715`.

## 0. Release restrictions (owner, verbatim intent)
- Implement and test locally only. **No commit, push, merge, deploy, production env change or destructive migration.** The lead stops with a review report.
- Do not change SQL Problems (question content/data). Do not rewrite the SQL editor or visualizer. Do not delete or rename existing notes, routes or slugs.
- No paid APIs, subscriptions or new external services. No new npm dependency without lead approval (none is expected: fflate, pdfmake and pglite are already present).
- Never present illustrative output as executed. Never invent benchmark numbers. Do not claim coverage from a heading.

## 1. Architecture (decided)
- **Discovery layer**: `LibraryEntry` (src/site/lib/klib/types.ts). Every existing item is listed **by reference** (`source.href` = its current page). No text copied.
- **New theory**: typed `ConceptNote` files, `src/site/content/klib/<subject>/<id>.ts` (`export default defineConceptNote({...})`). Exemplar: `content/klib/sql/sql-cte.ts`.
- **Index**: `scripts/build-klib-index.*` runs pure adapters over existing content + concept notes and writes committed JSON under `src/site/content/klib/generated/` (summary + per subject). Drift test fails with a "regenerate with npm run klib:index" message. Loaded only via `import()` in `lib/klib/registry.ts`.
- **Routes** (new, all lazy, no static imports from routes.tsx):
  - `/knowledge-library` hub (search, subject nav, kind/difficulty/subject filters, recently viewed, recommended, topic coverage).
  - `/knowledge-library/:subject` subject landing (target-topic map with honest coverage, entries grouped by kind/category).
  - `/knowledge-library/:subject/:id` concept note page (new notes only). Existing items keep their own pages.
  - Optional `/knowledge-library/export` (study-pack builder) if the export UX needs a page (F decides with B).
- **Rendering**: concept notes render with the Visual Notes block/diagram system (+ new diagram kinds), and convert with `toVisualNote()` so the **existing** pdfmake worker, study book (combined PDF) and ZIP pipeline export them. No third PDF stack.
- **User state**: local-only `sqlp.klib.recent.v1` (recently viewed, any entry id) and `sqlp.klib.progress.v1` (concept notes read). Never write `progress.read` / `progress.recent` (XP and continue targets). Bookmarks: reuse existing keys, `klib:<id>` for new notes. No Supabase/schema change.
- **Nav**: Learn menu main slot "Knowledge Library" → `/knowledge-library` replaces the Visual Notes slot; Visual Notes moves to "More" (still reachable from the library, its hub and every note). Update pinned nav tests in the same change.
- **Budgets** (CI limits 285,000 B JS / 47,000 B CSS gzip): entry JS ≤ **265,000 B**, entry CSS ≤ **46,000 B**. `cssCodeSplit:false` merges all imported CSS into the entry, so library/sheet/widget CSS beyond a small shared base must ship as `?inline` strings rendered in a `<style>` element by the lazy component (SSR-safe). No React.lazy/Suspense on prerendered pages (check:prerender).
- **Search**: new dependency-free `lib/klib/search.ts` (ranking title > keyword > tag/topic > summary, prefix + synonyms, dedup, `<mark>` highlight, facets, debounce, keyboard nav), index from the generated JSON. Early typing must never be lost (see E audit fix pattern: no post-hydration remount; read DOM value on mount; `?q=` in URL; `<form method="get">`).

## 2. Entry id scheme (adapters MUST produce exactly these; content MUST use only these)
| Prefix | Source | Exists when | href |
|---|---|---|---|
| `note:<slug>` | content/notes/*/<slug>.md | file exists | `/notes/<slug>` |
| `guide:<slug>` | content/concepts/<slug>.md | file exists | `/concepts/<slug>` |
| `lesson:<slug>` | content/lessons | file exists | `/learn/<slug>` |
| `day:<id>` | content/daily/days/<id>.md (d001–d090, a091–a180, e091–e180) | file exists | B's adapter (common `/daily/day/:n`, path `/daily/:path/day/:n`) |
| `pattern:<slug>` | content/patterns/<slug>.md | | `/patterns/<slug>` |
| `map:<slug>` | content/mindmaps/<slug>.json | | `/mindmaps/<slug>` |
| `vn:<kind>:<key>` | Visual Notes registry | | `/visual-notes/<kind>/<key>` |
| `shortcut:<id>` / `cheatsheet:main` | shortcuts json + pages, cheatsheet.md | | `/shortcuts…`, `/cheatsheet` |
| `dataset:<slug>` | lab datasets | | `/datasets/<slug>` |
| `tool:<slug>` | `/visual/<slug>` interactive tools | | `/visual/<slug>` |
| `klib:<id>` | content/klib/<subject>/<id>.ts | file exists, status published | `/knowledge-library/<subject>/<id>` |

Practice links use real slugs: `/questions/<slug>` (public/data/index.json), `/practice/python/<slug>`, `/daily/...`, `/projects-lab/<slug>`, `/lab/cases/<id>`, `/visual/<slug>`. Target topic ids: `src/site/lib/klib/topics.ts` (frozen ids).

## 3. Concept-note rules (C agents)
- Follow `ConceptNote` exactly; `tsc -b` checks every file. File path `content/klib/<subject>/<id>.ts`, id prefix by subject (`sql-`, `python-`, `api-`, `de-`, `pandas-`/`numpy-`, `dev-`).
- Required: learn ≥3, definition, why, howItWorks ≥1, visual ≥1 (a real diagram: DiagramSpec or a vnotes diagram block), examples ≥1 with line walkthrough, mistakes ≥2, whenToUse ≥2, whenNotToUse ≥1, interview ≥3, revision ≥3. Omit irrelevant optional sections instead of padding.
- **Examples**: SQL examples run in PGlite (`run:"pglite"`, self-contained `setup`); Python examples run in CPython (`run:"cpython"`, stdlib + pandas + numpy only, no network/files outside cwd; a local `http.server` in a thread is allowed to demonstrate real HTTP). Outputs are pasted from real runs and verified by `src/test/klibExamples.test.ts`. Everything else is `run:"none"`, labelled illustrative, with `outputNote`.
- **No duplication**: where a full existing note/guide/Daily lesson already teaches the topic, the concept note is the short visual entry point and links it in `deeperReading`; do not re-write the long-form text. Never copy paragraphs.
- Accurate terminology; PostgreSQL 18 / Python 3.12+ semantics; cite standards by name in `references` (no URLs needed). No benchmark numbers.
- `interactive` may reference only `WidgetId`s; D2 registers them. If a widget is not delivered, the reference is removed before QA.
- Run: `cd frontend && npx vitest run src/test/klibExamples.test.ts` and `npx tsc -b` before reporting.

## 4. Ownership
| Owner | Owns (exclusive write) |
|---|---|
| Lead | `lib/klib/types.ts`, `lib/klib/topics.ts` (ids frozen), `src/test/klibExamples.test.ts`, this contract, final report. Changes to types: message the lead. |
| **B** library core | `lib/klib/{subjects,adapters/*,registry,recent,progress,index helpers}.ts`, `scripts/build-klib-index.*`, `content/klib/generated/**`, `pages/KnowledgeLibraryPages.tsx` (+ `components/klib/library/*` hub/subject UI), `routes.tsx`, `site/types.ts` PageData, `lib/navigation.ts` + nav tests (`siteNav.test.tsx`, `siteSanityAudit.test.ts`, `vnotesIntegration.test.tsx` nav part, `e2e/visual-notes.spec.ts` nav part), sitemap/SEO, `help/content/*` + `src/test/helpValidate.ts`, `scripts/contentCounts.ts`/registry, `package.json` scripts, `StudyMaterialsLinks.tsx`, `NotesPages.tsx`/`MindMapPages.tsx` cross-link rows. Registry tests (`src/test/klibRegistry.test.ts`). |
| **C1** content | `content/klib/sql/*` (except sql-cte.ts, lead) and `content/klib/python/*` |
| **C2** content | `content/klib/apis/*` |
| **C3** content | `content/klib/data-engineering/*`, `content/klib/pandas-numpy/*` |
| **C4** content | `content/klib/devtools/*` |
| **D** visual system | `lib/vnotes/{types.ts,ink.ts,sketch/*,diagrams/*}` (additive), new diagram renderers (sequence/lanes/architecture/conceptmap/comparison), palette/theme layer, `components/vnotes/*` block views (additive), `lib/vnotes/pdf/doc.ts` block rendering, `lib/klib/toVisualNote.ts`, `components/klib/sheet/*` incl. `ConceptNoteView.tsx`, klib sheet CSS (inline). |
| **D2** widgets | `components/klib/widgets/*`, `lib/klib/widgets/*` (pure simulators), widget registry + `WidgetMount` (client-only lazy load, SSR shows static caption). Reuse /visual/* simulators by import; do not edit VisualPages.tsx (E owns its slot). |
| **E** search + nav context | `lib/klib/search.ts`, `components/klib/search/*` (`LibrarySearch`), `lib/klib/context.ts` (practice page → concept resolver, data-driven), `components/klib/RelatedConcepts.tsx`, `lib/searchIndex.ts` (+ tests), F3-02 fix in `components/vnotes/hub/LazyVisualNotes.tsx` / `pages/VisualNotesPages.tsx` hub search, `lib/useUrlFilter.ts` (only if the generic fix is small and tested), additive slots in `QuestionPage.tsx`, `PythonPracticePages.tsx`, `DataEngineeringPage.tsx`, `VisualPages.tsx`, `dailyLinks.ts`, `VisualNotesPages.tsx` Related. |
| **F** export + QA | `lib/klib/export.ts`, `components/klib/export/*` (selection tray, preview, progress, errors), extensions to `lib/vnotes/pdf/{book,zip,worker}` orchestration (coordinate with D on doc.ts), `e2e/klib-*.spec.ts`, `docs/kl-audit/F_STAGE3_QA.md`. |

Shared-file rule: if you must touch a file you do not own, make the smallest change, mark it `// <agent> guest edit (klib): why`, and record it in your notes. Never reformat others' files.

## 5. Checkpoints (each agent writes `docs/kl-audit/<X>_STAGE2_NOTES.md`: done, files, tests run, open issues)
- **CP1 (B)**: adapters + generated index + registry + three routes prerender; hub lists existing entries; nav updated; registry tests pass (unique ids, every related/prereq/deeperReading id resolves, every href is a prerendered route, no duplicate entries).
- **CP2 (D)**: `ConceptNoteView` renders `sql-cte` on screen (light/dark, theme fonts, reduced motion) and `toVisualNote(sql-cte)` exports via the existing PDF builder; new diagram kinds render in SSR and PDF.
- **CP3 (C1–C4)**: assigned notes complete, `klibExamples` green, tsc green.
- **CP4 (D2)**: widgets registered, keyboard-operable, reduced-motion, labelled "Conceptual simulation" unless driven by a real engine.
- **CP5 (E)**: library search (early typing test), F3-02 fixed with e2e, contextual links on the listed pages.
- **CP6 (F)**: single / subject pack / multi-select combined PDF / ZIP with preview, progress, errors, no silent skip; then full QA (stage 3).

## 6. Test commands
- Python: `<repo>/.venv-daily` exists in this worktree (pandas, numpy). Daily tests also pick it up.
- `cd frontend && npx tsc -b && npm run lint && TZ=UTC npx vitest run <files>`; full suite with `--poolOptions.threads.maxThreads=4 --poolOptions.threads.minThreads=1 --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1`.
- Build (parallel-safe, one dir per agent): `DF_DIST=dist-site-<agent> npm run build:site && node scripts/check-prerender.mjs dist-site-<agent> && node scripts/check-bundle-size.mjs dist-site-<agent>`. Never build into the default `dist-site` during stage 2. Serve with `node scripts/serve-dist.mjs` pointed at your dir (read its usage). e2e against `node scripts/serve-dist.mjs` (not vite preview), Playwright channel chrome, service workers blocked.
- Several agents work in this tree at once: do not run `git stash`, `git checkout -- .`, `git clean`, or any formatter over files you do not own. Do not commit.
