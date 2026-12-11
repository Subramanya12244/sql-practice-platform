# DataForge — Visual Knowledge Library: implementation report

Date: 2026-12-11 · Base: main `2df7715` · Branch `feature/knowledge-library`
Audit: `docs/VISUAL_KNOWLEDGE_LIBRARY_AUDIT.md` · Contract: `docs/roadmap/KNOWLEDGE_LIBRARY_CONTRACT.md` · Agent records: `docs/kl-audit/`

## 1. How the work was done (real Claude Code subagents)

| Agent | Role | Stage | Record |
|---|---|---|---|
| A | Repository and content audit | 1 | `kl-audit/A_CONTENT_AUDIT.md` |
| B | Library architecture: registry, adapters, generated index, routes, hub and subject UI, nav, registry tests | 1–2 | `B_ARCHITECTURE_AUDIT.md`, `B_STAGE2_NOTES.md` |
| C1 | Concept notes: SQL and Python (15) | 2 | `C1_STAGE2_NOTES.md` |
| C2 | Concept notes: APIs and HTTP (17) | 2 | `C2_STAGE2_NOTES.md` |
| C3 | Concept notes: Data Engineering, Pandas/NumPy (11) | 2 | `C3_STAGE2_NOTES.md` |
| C4 | Concept notes: Developer Tools and Backend (8) | 2 | `C4_STAGE2_NOTES.md` |
| D | Visual system: notebook sheet, diagram kinds, theme/palette layer, concept → PDF | 1–2 | `D_VISUAL_AUDIT.md`, `D_STAGE2_NOTES.md` |
| D2 | Second Agent D instance: 17 interactive teaching widgets | 2 | `D2_STAGE2_NOTES.md` |
| E | Search, early-typing fix (F3-02), contextual links, ⌘K | 1–2 | `E_SEARCH_NAV_AUDIT.md`, `E_STAGE2_NOTES.md` |
| F | PDF/ZIP export, then full QA | 1–3 | `F_BASELINE.md`, `F_STAGE3_QA.md` |

Lead work:
- the contract, `lib/klib/types.ts` and `lib/klib/topics.ts`;
- the example-execution test harness and the exemplar note `sql-cte`;
- integration, and wiring the 5 unused widgets into notes;
- QA defect fixes (§11) and this report.

Usage limits interrupted the agents three times. Each one resumed from its saved state; no work was redone and no agent was replaced.

## 2. Original architecture
Learning material lived in separate silos:
- theory notes (`/notes`, 167);
- SQL concept guides (`/concepts`, 33);
- SQL lessons (18);
- Daily lessons (270, many of them full theory);
- patterns (22);
- mind maps (17);
- shortcuts (13 categories) and the cheat sheet;
- Visual Notes (338: 13 dataset, 5 subject maps, 320 problem);
- 13 interactive `/visual/*` tools (no nav entry).

No page distinguished theory from exercise notes, and no search spanned them all. The Visual Notes hub lost typing done during page load (F3-02).

## 3. Implemented architecture
- **Discovery layer:** `LibraryEntry` records (`lib/klib/types.ts`), built by pure adapters (`lib/klib/adapters/*`) over every existing source.
  - Existing items are listed **by reference**: `source.href` is the page that already exists, and no text is copied.
  - Ids reuse the site's bookmark prefixes (`note:`, `guide:`, `day:`, `vn:`, `map:` …) plus `klib:` for new notes. No slug was renamed, so progress, bookmarks and synced data are untouched.
- **Generated index:** `npm run klib:index` writes committed JSON to `content/klib/generated/` (summary, one file per subject, search, refs, context).
  - A drift test (`check:klib-index`) fails if the index is stale.
  - The JSON loads only through `import()` (hashed lazy chunks).
- **New theory:** 52 typed `ConceptNote` files in `content/klib/<subject>/<id>.ts`, checked by `tsc`. There is no markdown or regex parsing.
- **Rendering:** concept notes use the existing Visual Notes block and diagram system, extended by D.
  - `toVisualNote()` lets the **existing** pdfmake worker, study book and ZIP pipeline export them, so there is no third PDF stack.
- **User state:** local-only stores, all registered in `lib/localData.ts`, so they appear in "export / clear my data":
  - `sqlp.klib.recent.v1` (recently viewed)
  - `sqlp.klib.progress.v1` (concept notes read)
  - `sqlp.klib.pack.v1` (study pack)
  - `sqlp.klib.sheet.v1` (paper/slate preference)

  Library ids are never written into `progress.read`/`progress.recent`, so XP and continue targets are unaffected. There is no Supabase or schema change.

## 4. Routes
**New** (all in one lazy page chunk; 59 new prerendered pages, 1,563 → 1,622):
- `/knowledge-library`: search; subject rows with honest coverage bars; tabs for the six kinds (theory and exercise notes never mixed); subject and difficulty filters, combined in the URL; recently viewed; suggestions labelled by source (unread prerequisites of what you viewed, else Beginner foundations; no fake popularity); study-pack tray.
- `/knowledge-library/:subject` (6): target-topic map (covered by a concept note / covered by existing theory / not yet covered), entries grouped by category, subject pack export.
- `/knowledge-library/:subject/:id` (52): concept note sheet, related entries, Mark as read, Download PDF, Add to study pack.

**Preserved:**
- Every existing route and slug.
- `/visual-notes` is unchanged, apart from the F3-02 fix and a library link.
- **Nav:** "Knowledge Library" takes the Visual Notes slot in Learn, and Visual Notes moves to "More" (a pinned test caps Learn at 7 items). Visual Notes stays reachable from the library, its hub and every note.

## 5. Subjects and coverage (from the generated index, not from labels)
Index: **841 entries**.
- By kind: concept 455, problem 320, dataset 20, revision 18, mindmap 17, visual 11.
- By subject: SQL 375, Python 189, Data Engineering 182, Pandas/NumPy 45, APIs 33, Dev tools 17.

| Subject | Target topics | New concept note | Existing theory only | Not covered |
|---|---|---|---|---|
| SQL | 26 | 9 | 17 | 0 |
| Python | 24 | 11 | 13 | 0 |
| APIs and HTTP | 26 | 24 | 1 | 1 (API integration projects: the project exists as a lab page, not as theory) |
| Data Engineering | 27 | 13 | 14 | 0 |
| Pandas and NumPy | 14 | 6 | 8 | 0 |
| Developer Tools | 12 | 10 | 2 | 0 |
| **Total** | **129** | **73** | **55** | **1** |

"Existing theory only" means a full theory note, guide or Daily lesson that the library links to. A topic counts as covered only when an entry really teaches it; the mapping is in `lib/klib/adapters/topicCoverage.ts` and pinned by tests. Analytics-only material (Excel, Power BI, statistics) is outside the six subjects the brief names and is **not** listed (see §13).

## 6. Concept notes created: 52 (all published, all passing their checks)
| Subject | Notes |
|---|---|
| SQL (8) | sql-cte, sql-logical-order, sql-joins, sql-correlated-subquery, sql-window-functions, sql-stored-procedures-functions, sql-triggers, sql-locks-concurrency |
| Python (8) | python-type-hints, python-oop-principles, python-async, python-memory-management, python-debugging, python-decorators, python-generators, python-context-managers |
| APIs (17) | api-client-server, api-http-fundamentals, api-request-response-lifecycle, api-headers, api-url-path-query-params, api-request-bodies, api-oauth2, api-idempotency, api-filtering-sorting, api-webhooks, api-versioning, api-openapi, api-rest-architecture, api-status-codes, api-authentication, api-pagination, api-retries-rate-limits |
| Data Engineering (8) | de-fundamentals, de-kafka, de-data-observability, de-data-lineage, de-data-governance, de-file-formats, de-etl-vs-elt, de-batch-vs-streaming |
| Pandas/NumPy (3) | pandas-groupby, pandas-merge, numpy-broadcasting |
| Dev tools (8) | dev-docker, dev-backend-architecture, dev-fastapi, dev-postgresql-server, dev-cloud-fundamentals, dev-deployment, dev-ci-cd, dev-testing-strategy |

- **Gap notes vs visual entry notes:** about 37 are gap notes, topics that had no theory anywhere. The other 15 are short visual entry notes for the brief's flagship topics, which existed only as long-form text: CTEs, logical order, joins, correlated subqueries, window functions, decorators, generators, context managers, REST, status codes, authentication, pagination, retries, ETL vs ELT, batch vs streaming, GroupBy, merge, broadcasting. Each one links the long-form source under "deeper reading" and copies none of it.
- **Structure:** each note follows the 20-section structure: what you'll learn, definition, why, analogy, how it works, visual, syntax, worked examples with a line walkthrough and output, mistakes, when / when not, interview Q&A, related and deeper reading, practice, revision. Irrelevant sections are omitted rather than padded.

**Examples: 136, of which 103 are executed and verified on every test run** (`src/test/klibExamples.test.ts`):

| Kind | Count | How it is checked |
|---|---|---|
| SQL, executed | 32 | Each runs in a fresh PGlite (PostgreSQL 18) database, using its own visible "Sample data"; the result must equal the printed table. |
| Python, executed | 71 | Each runs in CPython (stdlib, pandas, numpy, pydantic); stdout must equal the printed output. API examples use a real local `http.server`. |
| Illustrative | 33 | Shown with "Illustrative output" and an explanation: HTTP messages, curl, Dockerfiles, YAML, Kafka/Spark clients, a pdb session, a mypy report, a two-session deadlock (PGlite has one connection). |

**Reuse and duplicates:**
- **Reused, not copied:** 789 existing items are listed by reference:
  - 403 theory/guide/lesson/Daily entries;
  - 320 problem notes, 20 dataset notes, 11 visual/subject maps, 17 mind maps and 18 revision sheets.
- **Duplicates prevented:**
  - every entry has one id, so the overlaps found in the audit (window functions in 8 places, joins in guide + note, anti-join ×4, nth-highest, pivot) list each item once, grouped under one topic;
  - no new note re-states a topic whose full theory already existed except the 15 visual entry notes above, which link that theory rather than re-writing it;
  - the content agents copied no paragraphs.

## 7. Search and discovery
- **`lib/klib/search.ts`** (dependency-free):
  - ranking is title > keyword > tag > topic/subject/category > summary;
  - prefix matching, two-way synonyms (cte/with, join/joins, http/https, df/dataframe…), phrase bonus;
  - dedup by id, then by href;
  - facet counts for kind/subject/difficulty;
  - "did you mean" and suggestion chips that offer only queries with results;
  - `<mark>` highlights built from text ranges, never HTML from content.
- **`LibrarySearch`:**
  - combobox/listbox keyboard pattern; results labelled by kind;
  - debounced, with `?q=` in the URL;
  - `<form method="get">` so Enter works before hydration;
  - the index loads lazily and text typed meanwhile is kept and then searched.
- **Early typing (F3-02):**
  - **Root cause:** the Visual Notes chunk loaded after hydration, then a re-keyed host replaced the server HTML.
  - **Fix:** the chunk now preloads before hydration and the page hydrates in place; the hub adopts values typed before hydration.
  - **Also fixed:** a small generic fix in `useUrlFilter.ts` keeps early typing on `/learn`, `/questions`, `/practice/python` and `/projects-lab`.
  - **Proof:** e2e tests hold all scripts back 1.5 s while typing. The 3 Visual Notes e2e tests that used to fail now pass.
- **⌘K:** global search now includes concept notes and the library hub (lazy).
- **Contextual links:** `lib/klib/context.ts` is data-driven (note slug 3 > learning topic 2 > tag 1, top 4). A small "Concept notes" slot appears only when a relevant note exists, on:
  - SQL question pages (additive; question content, editor and visualizer untouched);
  - Python exercises;
  - the Data Engineering tracks;
  - every `/visual/*` tool;
  - Daily lesson resources;
  - Visual Note "Related".

## 8. Visual components
- **Sheet** (`components/klib/sheet/*`): notebook paper with a margin rule, handwritten headings, a section index, colour-coded annotations and margin notes, and:
  - a syntax callout with labelled parts;
  - a code walkthrough (line ranges highlighted with explanations);
  - a verified/illustrative output table;
  - mistake cards (wrong / right / why);
  - comparison grids;
  - recall cards (answer hidden until opened; printed Q then A);
  - key terms.
- **Diagrams:** 7 declarative `DiagramSpec` kinds (flow, sequence, lanes, architecture, conceptmap, timeline, state).
  - Rendered as pure SVG in SSR, on screen and in the PDF.
  - Steps drive a step control (no autoplay); the PDF prints them as a numbered legend.
  - Every diagram has `<title>`/`<desc>` and a screen-reader step list, and is validated at build time.
- **Theme Studio:**
  - **Colours:** renderers use colour roles. On screen they map to `--vn-*` CSS variables; PDF and PNG use the fixed print inks.
  - **Dark mode:** a slate sheet, with every ink ≥ 4.5:1 (tested). The learner can pin the paper sheet.
  - **Fonts:** prose and code follow the Theme Studio fonts.
  - **Reduced motion:** respected.
- **Interactive widgets: 17**, each used by at least one note:
  - **Covered:** SQL logical order, join, GROUP BY and window frame; HTTP lifecycle, OAuth/PKCE, retry/backoff and pagination; ETL stages, batch vs stream, Kafka, Airflow DAG and data quality; Python references, call stack, generator and decorator.
  - **Labelling:** all are labelled "Conceptual simulation".
  - **Verification:** the SQL widgets and the pagination/data-quality steps are checked against PGlite, and the Python widgets against CPython (identity groups, settrace frame order, generator state, stdout).
  - **Loading:** each loads on demand as its own 2.7–5.0 KB gzip chunk. The server renders a static text fallback.
  - **Accessibility:** keyboard, aria-live narration, a text list of every step, and 44×44 targets.

## 9. PDF and downloads
- **Single note:** Download PDF on the concept page, with progress, cancel, retry and "Saved file: N pages".
- **Subject pack:** every published concept note of a subject, plus optional groups of its Visual Notes.
- **Study pack:** add notes from concept pages, subject checklists or the hub, then export:
  - a combined PDF (existing `buildStudyBook`), or
  - a ZIP of individual PDFs with `CONTENTS.txt` (existing `buildNotesZip`).
  The dialog previews any note as a real rendered PDF page.
- **No silent skips:** items with no PDF version (e.g. a theory-note page) are listed as excluded with the reason before download, and again on the PDF cover and in `CONTENTS.txt`. Failures are reported per note.
- **PDF content:** vector diagrams, tables, highlighted and line-numbered code, notebook styling and page numbers. Unit tests read the PDFs back with pdf.js and unzip the ZIPs with fflate.

## 10. Accessibility, performance and bundle
- **Accessibility:**
  - axe (wcag2a/aa/21/22aa) is clean on the hub, subject, note (light and dark), search results and export dialog, after fix D-03 (§11).
  - Keyboard paths, focus visibility, heading order (one h1), 44×44 targets and reduced motion are e2e-checked.
  - No horizontal page overflow at 390 / 820 / 1440.
- **Entry bundle** (final build `dist-site-lead`), budgets 285,000 / 47,000 B gzip:

  | | Before (gzip) | After (gzip) | Change |
  |---|---|---|---|
  | JS | 262,265 B | **263,006 B** | +741 B |
  | CSS | 43,291 B | **43,334 B** | +43 B |

- **Lazy assets:**
  - all library CSS ships as `?inline` strings inside lazy chunks;
  - the library page chunk is ≈40 KB gzip;
  - the search index is 70 KB gzip, loaded on the hub after mount (the summaries are a ranked field, so I kept them);
  - `context.json` is 7.8 KB.

## 11. Tests and results
- **Stage 3 (F), 2026-12-11:**
  - `tsc -b` and lint pass.
  - Full vitest: 366 files, 12,578 passed and 2 failed (D-01 and D-02, both fixed below), 75 skipped.
  - Build: 1,622 pages; check-prerender clean.
  - Klib-index and content-registry checks pass; `check_python_blocks.py` passes (96 blocks, 199 tasks).
- **e2e, Chrome desktop 1440 + mobile 390, service workers blocked:**
  - every library page plus `/visual-notes` has 0 console and 0 hydration errors;
  - all 310 internal links in the 52 notes resolve;
  - search, URL filters, recently viewed, keyboard, dark mode, reduced motion, Theme Studio fonts and all 17 widgets pass;
  - contextual links work from a SQL question and from a Python exercise;
  - all four export flows pass, with files parsed in Node;
  - existing regression specs: 159 passed, 1 flaky (an existing study-book timing test), 3 skipped. They cover run query + Visualize, Pyodide, datasets, Theme Studio, Daily, ⌘K and the 25-route list.
  - Firefox/WebKit smoke subset: 8 passed, 1 flaky (a Monaco loader log in Firefox).
- **Lead fixes after QA** (all re-verified):

  | Defect | Fix |
  |---|---|
  | D-01 | registered the 4 `sqlp.klib.*` keys in `localData.ts` (CI blocker) |
  | D-02 | resolves once the files are committed |
  | D-03 | an overflowing diagram stays focusable (axe serious) |
  | D-04 | the "Sample data" toggle shows a chevron and show/hide |
  | D-05 | the sheet text no longer sits on the margin rule |
  | D-06 | no ligatures in widget code |
  | D-08 | singular/plural labels |
  | D-13 | widget controls use `aria-disabled`, so focus is not lost at the last step |

  I also fixed the content review findings: pandas-groupby (transform realigns silently), the window-functions ORDER BY wording, the Kafka log cleaner, 408 in the retry table, the deadlock victim not being guaranteed, the numpy template placeholder, the Docker wording and the OAuth demo's omitted checks. I mapped two topics (lakehouse, distributed computing) to their existing theory notes.
- **Re-verified after these fixes:**
  - `tsc -b` and lint clean;
  - klib + localData + vnotes suites: 35 files, 745 passed;
  - fresh build: 1,622 pages, check-prerender clean, bundle as in §10;
  - library + Visual Notes e2e: 71 passed, 1 skipped (axe included);
  - full vitest re-run: see the release section (§14).
- **Screenshots:**
  - `docs/kl-audit/qa/stage3/`: hub, subject page, concept note light and dark, mobile, search results, widget in use, export dialog/progress/done, contextual link on a question page;
  - `docs/kl-audit/qa/stage2/`: 24 sheet screenshots.

## 12. Implemented vs planned
**Implemented:** everything in §§3–11.

**Planned, not done:**
- An `analytics` library subject.
- Per-subject splitting of the search index.
- PDF fonts matching the screen fonts (PDF still uses DejaVu).
- The slate (dark) sheet on existing Visual Notes pages.
- Visual Notes per-diagram PNG/SVG export for the new diagram kinds.
- More concept notes for topics covered only by existing long-form theory.

## 13. Known limitations
- **Browsers and devices:**
  - Firefox and WebKit were smoke-tested only. Export, widgets and axe ran only in Chrome.
  - No real iOS/Android devices or screen readers were tested; checks were axe, keyboard and roles.
- **Not exercised:** signed-in Supabase states, and a study pack of more than 40 notes completed in the browser (the existing book splits into parts of 40).
- **Layout:** on phones, wide widget SVGs scroll sideways inside their box; the narration and step list carry the same content.
- **Contextual links:** some are loosely related on broad topics (e.g. a JOIN question also lists stored procedures through the broad SQL topic). Tuning the weights is follow-up work.
- **Known existing issues:**
  - The `/learn` hero search button sends an empty query (its own state).
  - Firefox logs a Monaco loader error when you leave a question page early.
  - An existing study-book e2e has a timing flake.
- **Coverage:**
  - Analytics-only content (Excel, Power BI, statistics, 7 `/visual` tools) is not in the library.
  - "API integration projects" has no theory entry.
- **Version-sensitive outputs:** a few printed outputs depend on pandas 2.3.3 formatting and Python ≥ 3.13 behaviour (pdb stop line). CI uses the same versions.

## 14. Release
The owner approved deployment on 2026-12-11 ("once done deploy") after QA.

- **Full vitest before commit:** 366 files, 12,579 passed, 75 skipped, 1 failed. The failure was `siteVisualCoverage`, which rejects uncommitted content. After the commit it passes, together with klibRegistry, localData, nav, and the sync/progress tests from main (8 files, 113 tests).
- **Rebase:** `origin/main` had moved to `f6693f9` (progress sync fix; no overlapping files). I rebased onto it and re-ran `tsc` and the affected tests.
- **Commit:** `64550b0`, pushed to `main`.
- **Deploy run:** 48755302188 passed every CI gate (tsc, lint, vitest, backend, python blocks, content registry, build, prerender, bundle) and the Cloudflare deploy.
- **Live verification** (Chrome, service workers blocked, no account created):
  - 20 routes return 200: the hub, all 6 subject pages, 4 concept notes, `/visual-notes`, `/notes`, `/concepts`, `/learn`, `/questions`, a question page, `/practice/python`, `/daily`, `/login`.
  - An unknown note and an unknown subject return 404.
  - The Learn nav has the Knowledge Library link, and Sign in is present.
  - Text typed immediately after navigation is kept on `/knowledge-library` ("decorators", which finds the note) and on `/visual-notes`, so F3-02 is fixed live.
  - The CTE question links the sql-cte note.
  - The concept note has 1 h1 and the "Verified output · PGlite" label; its widget loads and steps.
  - Download PDF produced a valid 93,883-byte PDF.
  - 0 px horizontal overflow at 390 on the hub and on a note.
  - **0 console errors** across the run.
