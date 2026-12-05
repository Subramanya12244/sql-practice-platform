# Visual Notes — stage 0 contract

Owner brief: "DataForge — Visual Study Notes & Animated Sketchnote System" (2026-12-05).
Worktree: `sql-practice-platform-visual-notes`, branch `feature/visual-notes`, base `origin/main` 7985e75.
**Do not commit, push, merge or deploy.** The owner approves each of those explicitly.
Do not touch any other worktree (Phase 5 `…-phase5` and Phase 6 `…-phase6` have unfinished work).

The owner mentioned an "uploaded reference image"; none was attached. Use the written description only:
white notebook paper, handwritten headings and margin notes, hand-drawn technical illustrations, colour-coded
annotations, mind maps, arrows, flowcharts, small sketches, carefully organised pages. Original DataForge identity.

## 1. What already exists (reuse, do not duplicate)

- `/study-notes` (StudyNotesPage) + `src/site/lib/notes/*`: "Visual Learning Notes" PDF generator. pdfmake 0.2.23 in a
  module worker (`notes/pdf.worker.ts`), DejaVu core/full font subsets (`notes/fonts.ts`, `notes/fonts/`), layout helpers
  (`notes/layout.ts`), SVG diagrams embedded as vectors (`notes/svg.ts`), PDF layout test helper `src/test/pdfLayout.ts`.
  It stays as is. Visual Notes is a new, separate experience that may import these helpers (fonts, sanitize, pdfLayout).
- `lib/queryGraph.ts` `buildGraphs(sql)`: AST-based logical query flow (FlowGraph) and join graph (RelGraph).
- `lib/notes/pyOutline.ts`: outline of Python code (runs in Pyodide).
- `public/data/schema.json`: Northwind schema (SchemaTable[] with pk/fk). Other built-in datasets: `public/data/datasets/<id>.sql`
  (DDL with `REFERENCES`, then INSERTs) and `index.json` (id, title, description, tables, rows).
- SQL questions: `public/data/index.json` (150, all Northwind) and `public/data/q/<slug>.json` with authored, verified fields:
  problem, objective, tables, expectedOutput, approach, solution, referenceQuery, why, pitfalls, followups, takeaway, concepts, watchOutFor.
- Python exercises: `src/site/content/python/*.md` (170; 16 Pandas/NumPy by slug prefix `pandas-` / `numpy-`). Sections: Scenario,
  Problem, Objective, Input format, Output format, Constraints, Examples, Hints, Why it matters; the task (starter, solution, tests,
  hidden, explanation) via `lib/pyExercises.ts` `loadExerciseTask(slug)` (client side).
- Motion Studio: `lib/motion-studio` `useMotionConfig()` → `{ reduced, speedScale, dur() }`. OS reduced motion always wins.
- Progress bookmarks (`lib/progress.ts` toggle; synced with the account when signed in) — favourites use `vn:<NoteId>`.
- UI kit `components/ui.tsx`, page shell `usePage()` / `Seo`, routes in `routes.tsx` (prerendered via `paths`).

## 2. Shared code written in stage 0 (frozen; additive changes only, tell the coordinator)

| File | What |
|---|---|
| `src/site/lib/vnotes/types.ts` | Note schema: NoteKind/NoteId, Tone, blocks, NoteSection, VisualNote, NoteMeta, NoteProvider, prefs + storage keys |
| `src/site/lib/vnotes/ink.ts` | Colour meaning, grayscale cues, paper colours, logical font names |
| `src/site/lib/vnotes/diagrams/index.ts` | `renderDiagram(block, opts) → { svg, width, height, steps }` signature (A implements) |
| `src/site/lib/vnotes/registry.ts` | `listNotes()`, `loadNote(kind,key)`, `loadNoteById(id)` over lazy providers |
| `src/site/lib/vnotes/providers/*.ts` | Stubs; B and C replace the bodies, keep export names |

Routes (D adds them): `/visual-notes` (hub) and `/visual-notes/:kind/:key` with kind ∈ dataset | sql | python | subject.
Keys: dataset id (`northwind`, `hr`, `sales`, `ecommerce`, `banking`, `inventory`), SQL question slug (`q01-product-revenue`),
Python exercise slug (Pandas/NumPy included; `subject` says which), subject id (`sql`, `python`, `pandas`, `numpy`, `data-engineering`).

## 3. Rules every agent follows

1. **Real content only.** Tables, columns, keys and relationships come from schema.json / dataset DDL. SQL must run on the real
   data (tests prove it). Problem notes derive from the authored question/exercise fields and the reference solution; never invent
   facts, numbers or result rows. Anything authored by an agent (dataset narrative, Pandas/NumPy visual specs) is checked by a test
   against the data or the reference code. If something cannot be verified, mark the note `needs-review` and list it in `missing`.
2. **No placeholders presented as done.** Validation status is honest (`complete` only when required sections + diagrams exist
   and checks passed). Unsupported formats are absent from the UI, not greyed "coming soon".
3. **Spoilers.** SQL reference solutions: `spoiler: true` (viewer shows "Reveal", or open when the learner solved it — same as the
   question page). Python reference solution / explanation: never in prerendered HTML (PY-015); providers build the solution
   sections only when given the full task in the browser (see C's input contract below).
4. **Pure builders.** Note builders: no DOM, no fetch inside the builder; I/O happens in the provider (`load`) and is injected.
5. **Performance.** Nothing new in the entry chunk beyond route stubs (target ≤ +3 KB gzip entry). Note pages, diagrams, the Player
   and the PDF code are lazy chunks. No WebGL, no new animation library (CSS + small JS only). Fonts: one handwriting family,
   Latin subset, `font-display: swap`.
6. **Accessibility.** Every SVG has `role="img"` + `<title>`/aria-label summarising it; reveal animations never hide content from
   screen readers (use visual-only hiding); controls keyboard reachable; contrast ≥ 4.5:1 for text.
7. **Ownership.** Edit only your files (below). Need a change elsewhere → write it in your notes file and tell the coordinator.
   Existing app files are edited only by F in stage 2 (except `routes.tsx` and `site.css` single import lines, see D and A).
8. **Tests.** Vitest files `src/test/vnotes*.test.ts(x)`. Run only your tests + `npx tsc -b` + `npx eslint <your files>`.
   Do not run the full suite (≈20 min); F does. Playwright specs go in `e2e/visual-notes*.spec.ts` (F owns the main one).
9. Notes file per agent: `docs/roadmap/VISUAL_NOTES_<LETTER>_NOTES.md` — decisions, what you verified (commands + results),
   open issues. Keep it factual.

## 4. Ownership and interfaces

### A — Design system (`lib/vnotes/sketch/*`, `lib/vnotes/diagrams/*`, `components/vnotes/blocks/*`, `components/vnotes/Paper.tsx`, `styles/vnotes.css`, `src/site/fonts/vn-*`, `lib/vnotes/fonts/*`)
- Handwriting font: one OFL family (default choice **Kalam**, Regular + Bold, Latin subset), self-hosted: woff2 for the web,
  TTF for the PDF in `lib/vnotes/fonts/` (+ OFL licence text). Text font = site Inter, code = JetBrains Mono on web; in the PDF
  E maps `VN Text`→DejaVuSans and `VN Mono`→DejaVuSansMono.
- `sketch/`: deterministic seeded rough primitives (line, curve, arrow, box, ellipse, underline, highlight stroke, bracket,
  check/cross, number badge) returning SVG path strings. Subtle wobble; roughness 0 gives straight geometry.
- `diagrams/`: `renderDiagram` for every DiagramBlock type (flow, mindmap, er, table, dataframe, array, transform, trace, doodle),
  keeping the animation attribute contract (§5). Escape all text. Wrap long labels; never clip.
- `components/vnotes/blocks/`: `<NoteBlockView block noteId sectionId index />` rendering every block type (HTML for text-like
  blocks with the same `data-vn-anim` attributes; diagrams via renderDiagram inline). `<NoteSectionView>` renders heading
  (hand font, kicker badge, hand underline) + blocks + margin notes. `<Paper style>`: plain (default), ruled, dotted, grid —
  responsive, mobile-first, print CSS.
- `styles/vnotes.css` imported once from `site.css` (A adds that one line) or from the components — A decides and records it.
- A demo/fixture note `lib/vnotes/fixtures.ts` exercising every block type (used by D, E, F tests).

### B — Dataset + subject notes (`lib/vnotes/datasets/*`, `content/vnotes/datasets/*`, `providers/datasets.ts`, `providers/subjects.ts`, `lib/vnotes/subjects/*`)
- Schema extraction for every built-in dataset (Northwind from schema.json, others by parsing the DDL in `<id>.sql`) → ErTable/ErRelation.
- Authored per-dataset content (6 datasets): introduction, business context, purpose, per-table descriptions, column glossary
  (important columns + types), PK/FK, relationships (ER), representative sample records (real rows), SQL concepts it practises,
  common analytical questions, business use cases, example queries with explanations (JOIN, aggregation, subquery, window
  function where the data supports it), observations/takeaways. Example queries and sample rows verified by tests in PGlite.
- Northwind note covers the owner's list (customers, orders, order_details, products, categories, employees, suppliers, shippers,
  relationships, keys, JOIN/aggregation/subquery/window examples) and links to the real practice questions using each table.
- Subject notes (sql, python, pandas, numpy, data-engineering): one overview sketch each (mind map of topics → links to the problem
  notes and existing concept pages), built from the real catalogue (topics, counts), not invented.
- Future datasets: adding `<id>.sql` + an entry in `index.json` must give at least an auto-generated schema/relationships note
  (status `partial`) without code changes; authored content upgrades it.

### C — Problem notes (`lib/vnotes/problems/*`, `providers/sql.ts`, `providers/python.ts`, `content/vnotes/problems/*`)
- SQL (150): template from the question JSON: title, statement summary, objective, concepts, relevant tables (ER of the tables used,
  from schema.json), approach, step-by-step logic, relevant syntax, reference SQL (spoiler) with line annotations, code explanation
  (`why`), expected output (column table from expectedOutput + real first rows precomputed by running referenceQuery, stored in
  a generated JSON with a test that re-runs and compares), common mistakes (pitfalls/watchOutFor), alternatives (followups where
  relevant), takeaways. Execution-logic flow diagram from `buildGraphs` (logical order, not the planner). The owner's example
  ("customers above average revenue": Orders → customer revenue → average → compare → return) must read like that.
- Python (170): template from the exercise markdown + subject-specific visuals: Python = control flow / functions / data structures
  / execution trace; Pandas = DataFrame before→after transforms; NumPy = array shapes, indexing, broadcasting. Pandas/NumPy
  visual specs are authored per exercise in `content/vnotes/problems/` and verified (run the reference solution on the shown
  input in CPython with pandas/numpy, e.g. a scratch venv; record the command).
- Input contract: `buildPythonNote(exercise, task | null)` — the provider `load()` passes `null` (no solution, prerender-safe);
  the viewer calls the same builder in the browser with `loadExerciseTask(slug)` to add solution sections.
- Mark weak notes honestly (`partial` / `needs-review`), list missing parts.

### D — Animation, viewer pages, routes (`components/vnotes/Player*.tsx`, `lib/vnotes/playback.ts`, `styles/vnotes-motion.css`, `pages/VisualNotesPages.tsx`, route lines in `routes.tsx`, `lib/vnotes/prefs.ts`, `lib/vnotes/recent.ts`)
- Pages: hub `/visual-notes` (sections Dataset / Subject / Problem notes; search, subject + topic + dataset + difficulty filters,
  recently viewed, favourites, downloaded indicator) and note page (paper, section nav/TOC, related problems/datasets, Player,
  download menu slot for E: `<NoteDownloadMenu note />` imported lazily from `components/vnotes/export/`).
- Player: Play, Pause, Replay, Previous section, Next section, Speed (0.5×/1×/1.5×/2× × Motion Studio speedScale),
  Show everything. Autoplay preference. Reduced motion (OS or Motion Studio "reduced") ⇒ complete notes immediately, play disabled
  with a short reason + link to `/settings/motion`. SSR / no-JS ⇒ complete notes.
- Animation is content-driven (§5): headings write in, strokes draw, arrows draw, mind-map branches grow, highlights sweep,
  callouts pop in sequence, steps reveal one by one. No generic page fade as a substitute.
- Routes: add the two routes with `paths` for prerender (all notes from `listNotes()`), loads via dynamic import of the registry.

### E — PDF and export (`lib/vnotes/pdf/*`, `components/vnotes/export/*`)
- `renderNotePdf(notes: VisualNote[], opts) → Blob` in a module worker (pattern of `notes/pdf.worker.ts`, reuse its font loading
  and `sanitize`). A4 portrait, margins, header with title, footer "page X of Y", section headings in hand font, readable code
  (wrapped, never clipped), diagrams as vector SVG (renderDiagram target "pdf"), print-friendly (no page fill), grayscale-safe.
  Proper document (text is text), not a screenshot.
- Downloads: single note; dataset collection (all sections + optional related problem notes); topic collection (problem notes of
  one topic); diagram as SVG and as PNG. Record successful downloads (`VN_KEYS.downloads`). GIF: only if cheap — otherwise
  state it is not offered.
- Python notes in PDF: include solution sections only when the learner revealed/solved (pass the full note built client side).
- Tests: multipage layout, no clipped code, page numbers, fonts embedded, every block type (use A's fixture), Northwind collection.

### F — Integration + QA (stage 2, after A–E report)
- Entry points in existing pages: QuestionPage ("Visual notes" beside explanation/solution actions), Python exercise page,
  Playground dataset picker + Schema page (dataset notes), lesson completion / Learn topic (related notes), Mistake notebook
  (concept notes for the mistake's question), nav entry in `navigation.ts`.
- Coverage report `docs/VISUAL_NOTES_COVERAGE.md` generated by a test/script from the real registry (totals, complete, partial,
  missing, needs-review). Accuracy spot checks, downloads, responsive (390/768/1440), reduced motion, perf (entry chunk, note page
  load, animation frame time), full vitest + relevant Playwright regression.

## 5. Animation attribute contract (A emits, D animates)

- `data-vn-anim` on every element that should appear progressively: `stroke` (path/line, has `pathLength="1"`), `text`
  (heading or label "written" left→right), `fade`, `pop` (box/callout scale-in), `mark` (highlighter sweep).
- Order: document order, then within one SVG ascending `data-vn-step`. Section root: `[data-vn-section="<id>"]`.
- Hidden states exist only under an ancestor with `data-vn-playing`; the Player sets `data-vn-on` on elements as it reaches them.
  Without `data-vn-playing` everything is visible (SSR, no JS, reduced motion, "Show everything", PDF/SVG export).
- Durations come from the Player (`--vn-dur` per element); A never hardcodes animation timing.

## 6. Status log

| Agent | Task ID | Stage | Status |
|---|---|---|---|
| A design system | ab940eb7eadc3745c | 1 | done 2026-12-05: Kalam fonts, sketch, 9 diagram types, blocks, Paper; E defects fixed; registry-wide diagram check; 43 tests |
| B dataset + subject notes | a13eb547eec65d356 | 1 | done 2026-12-05: 6 dataset + 5 subject notes complete, 51 tests; light meta list done: hub no longer pulls ~178 KB dataset content + ~677 KB exercise markdown; 53 tests |
| C problem notes | a58e8c5408be0288d | 1 | done 2026-12-05 ~12:1x IST: 150 SQL + 170 Python notes complete, 29 tests pass; notes VISUAL_NOTES_C_NOTES.md |
| D animation, viewer, routes | adc17a3be9e17d268 | 1 | done 2026-12-05: routes, hub, note page, Player; 28 tests pass; entry +1,018 B gzip; notes VISUAL_NOTES_D_NOTES.md |
| E PDF + export | a555fb0a7a919e984 | 1 | done 2026-12-05: worker PDF, collections (cap 40), SVG/PNG export, GIF not offered; 23 tests; no real-browser run yet |
| F integration + QA | aaf6f1f1036267967 | 2 | done 2026-12-06: entry points, coverage 331/331, browser matrix, perf, regression (no new failures); notes VISUAL_NOTES_F_NOTES.md |
