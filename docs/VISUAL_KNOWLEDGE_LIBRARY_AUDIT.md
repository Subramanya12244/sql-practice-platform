# DataForge — Visual Knowledge Library: audit

Date: 2026-12-10 · Base: main `2df7715` · Branch `feature/knowledge-library` (local only)

This audit consolidates five read-only stage 1 audits, each run by a real Claude Code subagent:

| Agent | Scope | Detailed file |
|---|---|---|
| A | Content inventory, coverage, duplicates, broken content, ID scheme, gap list | `docs/kl-audit/A_CONTENT_AUDIT.md` |
| B | Routes, loading, registries, user state, tests/CI, architecture | `docs/kl-audit/B_ARCHITECTURE_AUDIT.md` |
| D | Visual building blocks, Theme Studio, PDF pipelines, accessibility, component proposal | `docs/kl-audit/D_VISUAL_AUDIT.md` |
| E | Search, early-typing bug F3-02, navigation, contextual link points | `docs/kl-audit/E_SEARCH_NAV_AUDIT.md` |
| F | Baseline tests/build/bundle, PDF stack, QA plan | `docs/kl-audit/F_BASELINE.md` |

The decisions that follow from it are in `docs/roadmap/KNOWLEDGE_LIBRARY_CONTRACT.md`.

## 1. Existing content sources (counted in the repository, not taken from the brief)

| Source | Route | Count | Library kind |
|---|---|---|---|
| Theory notes `content/notes/<category>/*.md` | `/notes/:slug` | **167**: 65 SQL; 102 track notes (python 21, etl 15, spark 15, airflow 14, cloud 13, warehousing 13, dbt 11) | Concept |
| SQL concept guides `content/concepts/*.md` | `/concepts/:slug` | **33** | Concept |
| SQL lessons `content/lessons` | `/learn/:slug` | **18** | Concept |
| Daily lessons `content/daily/days` | `/daily/day/:n`, `/daily/:path/day/:n` | **270**: d001–d090, a091–a180, e091–e180. Each runs 1,744–3,646 words of theory | Concept (by reference) |
| Patterns `content/patterns` | `/patterns/:slug` | **22** | Concept / Revision |
| Mind maps `content/mindmaps` | `/mindmaps/:slug` | **17** | Mind Map |
| Shortcuts (13 categories, 113 items) + 2 pages + cheat sheet | `/shortcuts`, `/shortcuts/:slug`, `/cheatsheet` | 13 / 2 / 1 | Revision |
| Visual Notes | `/visual-notes/:kind/:key` | **338**: 13 dataset (6 base + 7 lab), 5 subject maps, 320 problem (150 SQL, 170 Python) | Visual / Dataset / Problem |
| Lab datasets | `/datasets/:slug` | 7 | Dataset |
| Interactive tools | `/visual/*` | 13 (no nav entry today) | Visual (tools) |
| Learn topics | `/learn/topic/:slug` | 178 (167 notes + 11 analytics phases) | Index over the above |

The brief's figure of "6 dataset notes" is out of date: 7 lab dataset notes come from `LAB_META`. The brief's ~331 figure has grown to 338.

## 2. Existing routes and components worth reusing
- **Visual Notes system** (`lib/vnotes`, `components/vnotes`):
  - typed block schema;
  - seeded hand-drawn pen;
  - SSR-safe `renderDiagram()` (flow, mindmap, ER, table, dataframe, array, transform, trace) that returns one SVG for screen, PDF and PNG;
  - Player with reduced-motion and keyboard support;
  - pdfmake worker with study book (combined, ≤40 notes per part) and ZIP (fflate, already a dependency). Both report progress and list missing notes instead of skipping them.
- **`/visual/*` simulators:** pure API, ETL and DAG simulators, plus the playback bar and provenance badge.
- **`help/search.ts` ranking** (title 10 > keywords 7 > text 2, prefix, synonyms) is the base for library search. No search package is installed.
- **Route pattern:** lazy page chunk + `load()` with `await import()`, the same as Visual Notes (`routes.tsx:478-498`).

## 3. Duplicates and overlaps (canonical choice → linked as "also see")
| Concept | Places | Canonical |
|---|---|---|
| Window functions | guide, 13 notes, lesson 14, d049–d053, mind map, shortcuts, SQL subject map, topic page | existing note; others linked |
| Each of 6 join types | guide + note | note |
| Anti-join | 4 near-identical patterns | one pattern |
| Nth / second highest | 2 guides + 2 patterns | guide |
| Pivot / conditional aggregation | 2 guides, 3 notes, 2 patterns | note |
| API auth and pagination | e105/e106 and a163 | engineer lesson |

29 of the 33 guides are already linked from note front matter. The library lists every item once (unique `kind:ref` ids) and groups overlaps under one topic. It does not copy text.

## 4. Missing theoretical topics (gap list)
A full matrix against every target topic is in A §2. Summary:
- **APIs/HTTP:** no note category. REST, methods, status codes, auth, pagination, rate limits and errors are taught in Daily e101–e108. Client-server, HTTP fundamentals, lifecycle, headers, path vs query params, bodies, OAuth 2.0, idempotency, webhooks, versioning and OpenAPI have no theory.
- **Python:** no theory for type hints, OOP principles (polymorphism, encapsulation), async, memory management or debugging. Generators, decorators and context managers exist only inside Daily lessons.
- **Data Engineering:** no theory for fundamentals, Kafka, observability, lineage, governance or file formats.
- **SQL:** no theory for stored procedures/functions, locks/concurrency or triggers.
- **Developer tools:** nothing on Docker (no Dockerfile coverage anywhere), backend architecture, FastAPI, PostgreSQL server administration, cloud fundamentals, deployment, CI/CD or testing strategy.
- **Pandas/NumPy:** fully taught in Daily d063–d085. No new long-form notes are needed.

## 5. Broken or inaccessible content
- **Links:** 0 broken internal links. A scanned 450 content links and 277 route strings, and found 0 dangling front-matter or mind-map references (497 mind-map links resolve). There are no stub files.
- **Not reachable from navigation:** the 13 `/visual/*` tools and `/workspace`.
- **Prerender gap:** the `/shortcuts/:slug` list is hard-coded, so a third shortcuts page would not be prerendered.
- **Inconsistent metadata:** concept guides have no difficulty or subject, notes have no tags, and difficulty uses two scales (Beginner–Expert vs Easy/Medium/Hard). The library maps both onto Beginner/Intermediate/Advanced.
- **F3-02, early typing lost:**
  - Visual Notes hub (E reproduced it live): the hub hydrates without its page chunk, then a `key="live"` remount resets `useState` and wipes the input. The same remount explains the 3 failing Visual Notes e2e tests.
  - `/learn`, `/questions`, `/practice/python`, `/projects-lab`: typed text is also wiped, because `useUrlFilter` resets controlled inputs after mount.
- **Accessibility:** vnotes ink is fixed light hex, so Theme Studio colours and fonts never reach note text. `/study-notes` PDF small text measures 2.6:1 contrast. `/visual` tabs lack tab panels and arrow-key support.

## 6. Baseline (F)
- **Checks:** `tsc -b` and lint pass.
- **Build:** 1,563 prerendered pages; `check:prerender` clean.
- **Entry bundle (gzip):** JS 262,265 B of 285,000 B; CSS 43,291 B of 47,000 B. Only 3.7 KB of CSS headroom remains.
- **Vitest:** 350 files, 0 real failures. 3 files fail only when `.venv-daily` (pandas/numpy) is missing; a venv has now been created in the worktree.
- **e2e and accessibility:** the Visual Notes hub/download specs pass on a local build, and axe passes on 12 pages.

## 7. Proposed architecture (adopted)
1. **One registry of `LibraryEntry` records** with stable ids that reuse the existing bookmark prefixes (`note:`, `guide:`, `vn:`, `map:`, `day:` …, and `klib:` for new notes). Each entry points to the existing page (`source.href`).
   - Bare slugs cannot be ids: 25 of them collide across content types.
   - No slug is renamed, so read status, interview-practice records and synced data keep working.
2. **Build-time generated index** (committed JSON, drift-tested, loaded with `import()`). It is not in `public/data` (unhashed, cached for 1 hour) and not built in the browser.
3. **New theory as typed `ConceptNote` files** in a 20-section structure, checked by `tsc`, with no markdown/regex parsing.
   - Every SQL and Python example is executed in tests (PGlite / CPython) and compared with its stated output. Anything not executed is labelled "Illustrative".
4. **Rendering through the Visual Notes system,** extended with:
   - sequence/lane, architecture and labelled concept-map diagrams;
   - comparison grids;
   - a palette layer: on screen, `--kl-*` CSS variables, light/dark and theme fonts; in PDF, the fixed print inks.
   Concept notes convert to `VisualNote`, so the existing PDF, study-book and ZIP pipeline exports them.
5. **Routes:** `/knowledge-library`, `/knowledge-library/:subject` and `/knowledge-library/:subject/:id`, all in lazy chunks. Every existing route stays.
6. **Search:** a dependency-free ranked search with the early-typing fix pattern (no post-hydration remount, DOM value read on mount, `?q=` in the URL, `<form method="get">`).
7. **Contextual links:** a data-driven resolver from question/exercise tags, learning-topic ids and note slugs to concept notes. The links are additive slots on the SQL question, Python exercise, Data Engineering, `/visual/*`, Daily and Visual Notes pages. SQL Problems content is not changed.
8. **User state:** local-only stores for recently viewed and concept progress. Library ids are never written into `progress.read`/`progress.recent`, which would inflate XP and change continue targets.

## 8. Reuse and migration strategy
- **No migration of existing content.** Everything stays at its URL, and the library references it.
- **New concept notes are written only where theory is missing,** plus a small set of visual entry notes for the flagship topics in the brief (CTEs, correlated subqueries, window functions, joins, logical order, decorators, generators, context managers, REST/status codes/auth/pagination/retries, ETL vs ELT, batch vs streaming, Pandas GroupBy/merge, NumPy broadcasting). Those topics exist today only as long-form text. Each flagship note is short and visual, and links the long-form source as "deeper reading".
- **Planned scope: 52 concept notes,** about 40 gap topics and 12 flagship visual entries, owned by four content agents. The final report counts only notes that exist and pass their checks.
- **Nav:** "Knowledge Library" takes the Visual Notes main slot in the Learn menu (a test caps it at 7 items), and Visual Notes moves to "More".
- **No backend, Supabase or schema change.**
