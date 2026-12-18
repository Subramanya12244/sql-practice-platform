# Dual-format library: integration, selection and export (Agent G)

Contract: `docs/roadmap/DUAL_FORMAT_CONTRACT.md`. Engine API: `docs/dual-format/B_ENGINE_NOTES.md`. Paths are under `frontend/src/site/` unless they start with `frontend/` or `docs/`. Nothing was committed, pushed or deployed.

## Files

New (G row):
- `components/dual/switcher/FormatSwitcher.tsx` + `switcher.css`: "Printed theory | Handwritten notes | Study both".
- `components/dual/both/StudyBoth.tsx` + `both.css`: Study both (split view / tabs).
- `components/dual/select/DualSelectPanel.tsx` + `select.css`: export selection panel (hub and subject pages).
- `components/dual/select/FormatBadges.tsx`: format badges, the Format filter predicate (`matchesFormat`), `availabilityOf`.
- `components/dual/export/DualExportBody.tsx`: dual-format mode of the existing export dialog.
- `components/dual/export/runDual.ts`: the builder (worker client for `dual` requests, run loop, retry, ZIP from blobs).
- `components/klib/export/parts.tsx`: dialog shell, item list and progress bar, extracted from F's ExportDialog so both modes share them.
- `lib/dual/selection.ts`, `lib/dual/exportPlan.ts`, `lib/dual/printedPdf.ts`, `lib/dual/printedSource.ts` (`loadPrinted`, agreed with B: B's `/both` route load() calls it).
- Tests: `frontend/src/test/dualSelection.test.ts`, `dualExportPlan.test.ts`, `dualPrintedPdf.test.ts`, `dualSwitcher.test.tsx`; e2e `frontend/e2e/dual-integration.spec.ts`.

Edited:
- `components/klib/export/ExportDialog.tsx`: default export now dispatches: `dual` prop → `DualExportBody`, else the unchanged pack dialog (`PackExportDialog`). `ItemList`/`Bar` moved to `parts.tsx`.
- `components/klib/search/LibrarySearch.tsx` + `search.css`: Format select (`?format=`), format badges on results. Early typing (F3-02) untouched: still a real `<form method="get">`, DOM values adopted on mount (the new `format` field too), no remount.
- `components/klib/library/parts.tsx` + `library.css`: format badges on every entry row.
- `pages/KnowledgeLibraryPages.tsx`: hub browse gets Module (`?mod=`) and Format (`?fmt=`) filters, "Subject" is labelled "Course"; the selection panel is mounted on the hub and on subject pages.
- `lib/klib/export.ts`: pack subjects derived from `SUBJECT_IDS` (the lead added `analytics`).
- `lib/localData.ts` (lead-approved): `sqlp.dual.selection.v1` registered as learner data; `src/test/siteLocalData.test.ts` asserts it.
- `lib/vnotes/pdf/pdf.worker.ts` (lead-approved): one optional `dual` request; the `notes` request is byte-compatible and unchanged.
- Printed-page mounts (import + one JSX line each): `NotesPages` (note), `GuidePage` (guide), `LearnPages` LessonPage (lesson), `PatternsPages` (pattern), `MindMapPages` (map), `ShortcutsPages` (each category section and the two doc pages), `CheatsheetPage`, `DailyPages` day header.

## UX

- **Switcher.** A labelled `<nav aria-label="Study format">` of three links. The current one has `aria-current="page"`, a ✓ glyph, bold text and an underline (never colour alone). Arrow keys, Home and End move focus inside it; Tab leaves. Each target is at least 44 × 44 px; on phones the three options share the full width. It renders nothing unless `hasPublished(sourceId)`, so an unavailable format is never advertised. A preview build also shows draft and review notes, with a "Preview build: … not published" line under the control. The decision is synchronous (B's dual.json), so prerender and hydration agree.
- **Study both** (`/handwritten/:type/:ref/both`, B mounts it).
  - Printed pane: the same source through the site's own renderers. Markdown uses `components/Markdown`; a mind map shows its outline, with the interactive `MindMapCanvas` loaded by `import()` on click (no React.lazy); a shortcut category shows its items with `highlightSql`. Handwritten pane: B's `HandwrittenSheet`.
  - Desktop (1024 px and up): two panes that scroll independently, and a divider with `role="separator"` (drag it, or use ←/→, Shift for 10 %, Home/End, Enter to reset).
  - Smaller screens: a `tablist`. Both panes stay in the DOM and CSS hides one, so the server render matches hydration.
- **Library.**
  - Badges: "✓ Printed" on every printed source; "✓ Handwritten" only when a note exists in this build (from `formatsOf`, plus draft and review notes in preview builds, labelled "(preview)"). Other entries (Visual Notes, concept notes, datasets, tools) have no badge.
  - Format filter ("Has handwritten notes" / "Printed only") in search (`?format=`) and in the browse list (`?fmt=`). In search, the format narrows the entry set before indexing, so totals, facets and paging stay exact.
  - Module filter in the browse list. Course (subject) and difficulty filters already existed. Each entry still gives one result.
- **Selection panel** ("Choose topics to export").
  - Filters: search, course, module, difficulty, format. A checkbox per topic. "Select all N shown", "Select N Beginner/Intermediate/Advanced" (from the shown topics), and a course → module tree with "Select" per course and per module.
  - Every bulk action adds only from the visible, filtered list, and reports what it did: "Added 12 topics from the results shown (3 already selected, …)".
  - Only printed sources can be selected (by id prefix). The selection is keyed by entry id, kept in `sqlp.dual.selection.v1`, and survives filter changes and reloads.
  - Tray: count, courses and modules, a preview grouped by course and module, remove-one, Clear, and "Export N topics…".
- **Export dialog** (the existing klib dialog, dual mode).
  - Options: format (Printed only / Handwritten only / Both), order for Both (per topic, or grouped by format), and output (one merged PDF / ZIP / both).
  - Live preview before anything is built: courses, modules, topics, printed and handwritten sections, total PDFs, ZIP entries, output mode, the exact file list, and every unavailable topic and format with its reason. Pages are counted when built (honestly "not estimated").
  - Progress: an overall bar, the current topic, format and step, the counts built and failed, and Cancel (terminates the worker).
  - Results: each merged part (pages, size, Save) and the ZIP (Save). Failures are listed with reasons, with "Retry failed (n)".

## Export rules (tested)

- **Plan** (`exportPlan.ts`, pure). Topics are grouped by course, then module (first-seen order). Both formats per topic come printed then handwritten, or all printed then all handwritten.
  - A topic without a servable handwritten note goes to `unavailable` for that format, with its reason. It is never a blank page and is never skipped silently: it appears on the cover, in the dialog and in INDEX.md.
  - Merged output is split into parts of at most 40 sections.
- **ZIP layout.** `Course/Module/Topic_Printed.pdf` and `Topic_Handwritten.pdf`, plus `INDEX.md` (a Course | Module | Topic | Format | File | Pages table, then the unavailable items and the build failures).
  - Names are ASCII, with no separators or reserved characters, at most 60 characters per segment, and unique case-insensitively within a folder (`Joins`, `Joins-2`). Both formats of a topic share the base name.
- **Printed PDF** (`printedPdf.ts`, pure, runs in the worker). It uses the same geometry, fonts and keep-with-next rule as the Visual Notes PDFs.
  - Markdown: headings, paragraphs, nested lists, tables, code (wrapped with syntax colour and continuation markers), quotes, rules. Inline HTML (`<details>`) is printed as text.
  - Mind maps print as a branch outline. Shortcut categories print each item's operation, syntax, explanation, example and result.
- **Merged PDF.** A cover with title, subtitle, date, course names, counts and the unavailable/failed notice. Then a contents page, a course heading whenever the course changes, and each section on a new page with its format band, course, module and source link.
  - Handwritten sections are the note's own `buildDocDefinition` content (hand font, sketch diagrams, provenance labels), and their pages get notebook rules.
  - Header: topic and format. Footer: "Page X of Y".
- **Builder** (`runDual.ts`).
  - Handwritten-only files use the unchanged `renderNotePdf`; printed and merged files use the worker's `dual` request.
  - Sources are loaded per merged part (≤ 40) or per file, then released. Finished PDFs are kept as Blobs, and the ZIP is streamed from them only on Save, so Retry can still add files.
  - The loop yields between items. `hwToVisualNote` gets the entry's subject (lead note 1).

## Tests and verification

Unit (vitest; `npx tsc -b` and `npm run lint` clean):
- `dualSelection.test.ts` (7): one, many, remove one, toggle; select-all over the visible set with counts; course, module, multiple courses and difficulty; hidden entries never added; parse hardening; store persistence; key registered.
- `dualExportPlan.test.ts` (6): counts, order (per topic and grouped), unavailable handling (handwritten-only, nothing available), exact ZIP paths with a collision (`Joins-2`), part split at 40, sanitising, the INDEX.md content.
- `dualPrintedPdf.test.ts` (7): `loadPrinted` for every source type plus unknown ids; the markdown subset; a guide printed PDF parsed with pdf.js (every `##` heading, code, source URL, "Page p of n" on each page); mind map and shortcut JSON; a merged printed + handwritten PDF (cover, course, counts, notice, contents, both bands, the note's section headings, hand font embedded).
  - Then a full run (merged + ZIP) unzipped with fflate: the exact entry list `SQL/Concept-guides/SQL-CTE_Printed.pdf`, `SQL/Concept-guides/SQL-CTE_Handwritten.pdf`, `SQL/Shortcuts/Joins-shortcuts_Printed.pdf`, `INDEX.md`; every PDF parsed; INDEX rows and the unavailable line.
  - Failure, retry and cancel: the failure is named on the cover and in INDEX.md, Retry rebuilds it, and Cancel raises AbortError.
- `dualSwitcher.test.tsx` (3): without the preview flag, a draft note gets no switcher, no handwritten badge, and does not match "has handwritten"; non-sources get no badge.
- Also passing: `siteLocalData.test.ts`, and the klib and vnotes PDF suites (except the drift checks listed below).

E2E (`e2e/dual-integration.spec.ts`, preview build `dist-site-g`): switcher (marks, keyboard, 44 px, absent without a note, mounted across page types); Study both (desktop split, independent scroll, separator keys; mobile tabs; mind map canvas on request); search badges and Format filter; F3-02 typing before hydration, rapid input, filter change, keyboard navigation, clearing; selection persistence; and the end-to-end merged PDF + ZIP.
- In that end-to-end test, the merged PDF and the ZIP are downloaded and parsed in Node: the cover text, both format bands, the per-topic order, "Page X of Y", the exact four ZIP entries and the INDEX.md rows.

Budgets (`node scripts/check-bundle-size.mjs dist-site-g`, preview build): entry JS 264,316 B gzip (≤ 268,000), entry CSS 43,419 B gzip (≤ 45,000). All new CSS is `?inline`. `check-prerender.mjs dist-site-g`: no failed Suspense boundaries.

## Open issues

- **Mermaid diagrams** (104 fences in printed sources) cannot be drawn in the worker without a DOM. Printed PDFs print their source, labelled "DIAGRAM (Mermaid source; the drawing is on the page)", with the page URL in the band. Rendering them would need main-thread SVG rendering with mermaid; pdfmake's SVG support also rejects `foreignObject` labels.
- **Page estimates are not shown** before the build: printed sources are not loaded for the preview, and the preview says so honestly.
- **Lesson exercises** print the prompt only. The solution stays behind the lesson page's reveal, as on the page.
- **Library coverage**: 165 Daily days are library entries, while the inventory lists 232 day sources (the lead's analytics subject now files 67 more). Only sources with a library entry can be selected in the panel.
- **The selection panel is separate from the study-pack tray** (`sqlp.klib.pack.v1`, concept notes and Visual Notes). Merging the two trays is an owner decision.
- **Drift checks.** `dual.json` drifts as converters add notes. `klibRegistry` "generated index is current" and `dualEngine` "dual.json matches the note files" fail until `npm run klib:index` runs. G did not run it (generated files belong to B/lead).
- **Flaky under load.** `vnotesPdf` "a section heading never ends a page" timed out once in a parallel run and passes alone.
- **Firefox/WebKit** were not run.
