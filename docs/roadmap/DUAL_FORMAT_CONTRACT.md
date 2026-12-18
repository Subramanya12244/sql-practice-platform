# Dual-format library: implementation contract

Owner brief: "DATAFORGE — COMPLETE DUAL-FORMAT VISUAL KNOWLEDGE LIBRARY" (2026-12-11).
Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-dualformat`, branch `feature/dual-format-library`, base `e514079` (main `64550b0` plus the library report commit).

## 0. Release restrictions
- Implement and test locally only. **No commit, push, merge, deploy, production config change or destructive migration.** The lead stops with a review report.
- Do not delete, rename or rewrite any printed source (content/notes, concepts, lessons, patterns, daily/days, mindmaps, shortcuts, cheatsheet.md). Do not break routes, bookmarks, progress keys or existing PDF downloads.
- Do not change SQL Problems. Do not rewrite the SQL editor or visualizer. No paid APIs. No new npm dependency without lead approval.
- Never present illustrative output as executed. Never invent output or performance numbers. Never count a heading as a converted note.

## 1. Model (decided)
- **Canonical topic id = the printed source's existing LibraryEntry id**: `note:<slug>`, `guide:<slug>`, `lesson:<slug>`, `pattern:<slug>`, `day:<id>`, `map:<slug>`, `shortcut:<category|slug>`, `cheatsheet:main`. No new topic identity is introduced: the handwritten note is **format B of that entry**. Search shows one result per entry with format badges.
- **Format A, printed**: the existing page and file. Untouched.
- **Format B, handwritten**: `HandwrittenNote` (`src/site/lib/dual/types.ts`), one typed file per source at `src/site/content/handwritten/<type>/<ref>.ts`, `export default defineHandwrittenNote({...})`. Exemplar: `content/handwritten/guide/cte.ts`.
- **In-scope inventory**: `src/test/dualSources.ts` `listPrintedSources()` = **505** sources (167 note, 33 guide, 18 lesson, 22 pattern, 232 day, 17 map, 15 shortcut (13 categories + 2 pages), 1 cheatsheet). Daily: lessons plus common-core checkpoints (same rule as the library adapter); the 38 project / capstone / path-checkpoint days are exercises, not theory (listed as out of scope with reasons in the inventory).
- **Status**: derived from files, never stored elsewhere: no file = `pending`; `draft`; `review` (converter finished, waiting for QA); `published` (QA passed content and visual review). Only `published` notes are linked, listed as available, searchable as handwritten or exported.
- **Plan**: `docs/dual-format/batches.json` (52 batches). Progress: `npm run dual:status` (Agent A).

## 2. Routes and integration (B and G)
- `/handwritten/:type/:ref` renders the handwritten sheet (prerendered for every **published** note; unknown or unpublished: 404 page). Top bar: format switcher **Printed theory** (the source href) | **Handwritten notes** (this page) | **Study both**.
- `/handwritten/:type/:ref/both`: Study both. Desktop: split view, printed text on the left, sheet on the right, independent scroll. Mobile: a tab switcher. The printed side renders the same source with the site's existing markdown renderer, not a copy.
- Every printed page with a published counterpart shows the same switcher (one shared component, G).
- Shortcut categories' printed href is `/shortcuts#sc-<category>`; Daily's is the day's existing route (adapter `hrefOf`).
- Loading: `import.meta.glob("../../content/handwritten/*/*.ts")` lazily, never in the entry chunk. Entry budgets unchanged (CI 285,000 B JS / 47,000 B CSS gzip; keep entry JS ≤ 268,000, CSS ≤ 45,000). CSS beyond the shared base goes through `?inline` strings in `<style dangerouslySetInnerHTML>` (a text child breaks hydration, React #418). No React.lazy/Suspense on prerendered pages.
- Rendering reuses the Visual Notes sheet blocks and diagram renderers (`components/vnotes`, `components/klib/sheet`). `hwToVisualNote(n)` (pure, B) maps a note to `VisualNote` (`kind` "handwritten"), so the existing pdfmake worker, study book and ZIP produce handwritten PDFs. `example` blocks render exactly like concept-note examples (OUTPUT_LABEL provenance).
- Printed PDFs (G): a new pure builder turns a printed source (markdown, mind map JSON, shortcut JSON) into a pdfmake document in the existing worker: cover, headings, paragraphs, lists, tables, code, page numbers. No new PDF library.

## 3. Ownership (exclusive write)
| Owner | Files |
|---|---|
| Lead | `lib/dual/types.ts`, `src/test/dualSources.ts`, `src/test/exampleRunners.ts`, `src/test/handwrittenNotes.test.ts`, this contract, `docs/dual-format/batches.json` (`assigned` field), final report, `content/handwritten/guide/cte.ts` |
| A inventory | `scripts/dual-*.ts`, `package.json` script `dual:status` (only that line), `docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md`, `docs/dual-format/inventory.json` |
| B engine | `lib/dual/{registry,toVisualNote,hrefs}.ts`, `components/dual/sheet/*`, `pages/HandwrittenPages.tsx`, routes for `/handwritten/*`, `lib/klib/adapters/*` + `scripts/build-klib-index.ts` + `content/klib/generated/**` (adds `formats` to entries), `site/types.ts` PageData additions, sitemap, B's tests |
| G integration/export | `components/dual/{switcher,both,select,export}/*`, `lib/dual/{selection,printedPdf,exportPlan}.ts`, edits to `pages/KnowledgeLibraryPages.tsx`, `components/klib/{library,search,export}/*`, `lib/klib/export.ts`, printed-page switcher mounts (NotesPages, ConceptPages, lesson, pattern, mind map, shortcuts, cheatsheet, Daily day page: one-line mounts only), G's tests and e2e |
| C*, D*, E*, F* converters | only the `content/handwritten/<type>/<ref>.ts` files of their assigned batch |
| H QA | `review` and `status` fields of notes under review (no other content edits; send defects back via the lead), `docs/dual-format/qa/*`, QA tests/e2e |

Shared files outside your row: message the lead.

## 4. Converter rules (every C/D/E/F agent)
1. **Read the whole source first.** Extract what it actually teaches; the sheet must teach the same thing, accurately, at the same technical depth. The printed page stays the long-form reference; the sheet re-teaches it visually. Do not invent facts the source does not support; you may add a clarifying diagram, analogy or verified example.
2. **Not markdown in a notebook.** Each sheet is rebuilt as visual teaching: definition callouts, drawn diagrams, step sequences, comparison grids, wrong/right compares, annotated code, margin notes, input/output tables, a revision card (`takeaways`). Paragraph prose is the exception, kept short.
3. **Structure** (use what fits; never pad): title · what you will learn · definition · why it exists · analogy · how it works internally · visual explanation · syntax/structure · practical example · step-by-step · expected output · common mistakes · comparison with related concepts · when to use · interview questions · quick revision · related topics. A command reference needs commands + workflow diagrams; a mind map needs the complete hierarchy; a shortcut sheet needs grouped commands with what each does. Long sources get more sections (multi-page sheet), not compressed ones.
4. **Coverage (tested)**: every `##`/`###` heading of the source (mind maps: first-level branches; shortcut JSON: each item's `operation`) appears in some section's `covers` or in `omitted` with a real reason. Mind maps: every node label must appear in the sheet. Do not "cover" a heading you did not teach.
5. **Visuals (tested)**: at least one drawn diagram (`diagram` DiagramSpec, `flow`, `mindmap`, `er`, `transform`, `trace`, `array`, `dataframe`) and at least `max(2, min(8, ceil(words/700)))` visual blocks (those plus `comparison`/`compare`). DiagramSpec must be consistent (edge/step/note ids exist). Diagrams must be specific to the topic and correct; mark `provenance: "conceptual"` unless it shows real executed data.
   - SQL: table relationships (`er`), join matching, logical processing order, CTE dependency chains, subquery relationships, window partitions/frames (`dataframe`/`transform`), index structures, transaction lifecycles (`state`/`sequence`).
   - Python: name→object references, memory and stack frames (`trace`), loops and iteration, recursion, generator lifecycle (`state`), class relationships, decorator wrapping.
   - APIs: client-server `sequence`, request/response anatomy, auth and OAuth flows, pagination, retry/timeout timelines, webhooks.
   - Git/DevTools: working tree → staging → repository, branch histories (`timeline`), merge vs rebase, reset vs revert, remotes, PR workflow.
   - Data engineering: ETL/ELT `architecture`, batch vs streaming `lanes`, pipeline stages, warehouse layers, star/snowflake (`er`), Kafka producer/consumer, Airflow DAGs (`flow`), Spark stages, data quality and lineage.
   - Pandas/NumPy: `dataframe` before/after `transform`, indexing, groupby split-apply-combine, merges, `array` shapes and broadcasting.
6. **Code (tested)**: copy the source's fenced code blocks into `code` blocks **verbatim** (whitespace may differ): at least half of them, all of them when there are 4 or fewer. Prefer keeping every example that teaches something; leave out only repetition, and document deliberate leave-outs in `omittedCode` (0-based index, reason). Add line `annotations` instead of rewriting code. Any multi-line or >80-character code that is **not** from the source must be an `example` block: `run: "pglite"` (self-contained `setup`, SQL) or `run: "cpython"` (stdlib, pandas, numpy; no network or files outside cwd), with the real output pasted from a run, or `run: "none"` with `outputNote` (illustrative). Never present illustrative output as executed. A source table marked "illustrative" stays labelled illustrative.
7. **Expected output**: only real output (from the source as printed, labelled as such, or from your executed `example`).
8. **Identity**: `sourceId` exactly as in `listPrintedSources()`, path `content/handwritten/<type>/<ref>.ts`, `sourceHash` = `shasum -a 1 <file> | cut -c1-12` of the source **as it is now**. `author` = your task label (e.g. "C1"). When done set `status: "review"` with `review: { content: "pending", visual: "pending" }`. **Never set `published` or `passed` yourself.**
9. **Links** in markdown: only existing site routes (`/notes/<slug>`, `/concepts/<slug>`, `/learn/<slug>`, `/patterns/<slug>`, `/mindmaps/<slug>`, `/questions/<slug>`, `/daily/...`, `/handwritten/<type>/<ref>`).
10. **Verify before reporting**: `cd frontend && npx vitest run src/test/handwrittenNotes.test.ts` (all green for your files) and `npx tsc -b`. Report: files written, per-file visual/code counts, anything you could not convert and why.
11. **Stay in your batch.** Write nothing outside your batch's files. Parallel builds (if any): `DF_DIST=dist-site-<you>`.

## 5. QA rules (H)
- For each note in `review`: read source and note side by side. Content: every claim matches the source (or is a correct, verified addition); nothing important lost; code verbatim; outputs real; headings genuinely taught. Visual: render `/handwritten/<type>/<ref>` (light, dark, 390 px and 1280 px, reduced motion), diagrams legible and correct, no overflow, contrast OK, PDF renders.
- Pass: set `review.content`/`review.visual` to `passed`, `reviewer: "H<n>"`, `status: "published"`. Fail: `changes-requested` with concrete `notes`; status stays `review`; lead re-assigns the fix.
