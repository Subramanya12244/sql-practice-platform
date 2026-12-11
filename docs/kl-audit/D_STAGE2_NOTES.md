# D — Visual system: stage 2 notes

Owner: Agent D (contract §4). Status: CP2 done (2026-12-11). No commit / push / deploy.

## API for B / F / D2 / C
- **Concept page (B)**: `import { ConceptNoteView } from "components/klib/sheet/ConceptNoteView"` →
  `<ConceptNoteView note={conceptNote} related={[{ id, title, href, kind }]} />`. Renders its own `<style>` (sheet CSS as an
  `?inline` string), section nav, h1 (the note title — the page must not add another h1), sheet toggle. No fetch, no
  React.lazy. Import it from the lazy page chunk only (never routes.tsx).
- **Export (F)**: `toVisualNote(note, { related? })` in `lib/klib/toVisualNote.ts` → `VisualNote` with `kind: "concept"`,
  `id: "concept:<id>"`. Feed it to the existing `buildDocDefinition` / worker / `buildStudyBook` / ZIP unchanged.
  `noteHref("concept:sql-cte")` = `/knowledge-library/sql/sql-cte`. Concept notes are NOT in the vnotes registry
  (`listNotes`, `NOTE_KINDS`, `loadNote("concept", …)` returns null): F loads concept notes itself and converts them.
  Exports: `OUTPUT_LABEL`, `SECTION_IDS`, `SECTION_TITLE`, `SUBJECT_LABEL`, `codeLang`, `LANG_LABEL`.
- **Diagrams (C, anyone)**: `renderDiagramSpec(spec, { width, seed, target, palette? })` and
  `validateDiagramSpec(spec, where)` in `lib/vnotes/diagrams/spec.ts`. Kinds: flow, sequence, lanes, architecture,
  conceptmap, timeline, state (all implemented). Limits: ≤ 40 nodes, labels ≤ 60 chars, unique ids, endpoints / lanes /
  groups / step ids / note targets must exist. Sequence: edges may target lane ids; a node with the same id as its own lane
  describes that actor (sub line, tone). Timeline: events drawn in node order; edges may only restate that order.
- **Palette (everyone)**: `lib/vnotes/diagrams/palette.ts` — roles, `LIGHT`, `SLATE`, `toneInkCss`, `toneWashCss`, `contrast`.
- **Widgets (D2)**: the sheet renders `<WidgetMount id caption />` for each `note.interactive[]` whose id is in
  `WIDGET_LOADERS`; otherwise the caption + "Interactive explanation coming." (no fake).

## Theme / palette approach (as built)
- Renderers ask for colour roles (`ctx.color(role)`, `ctx.ink(tone)`, `ctx.wash(tone)`); the existing renderers' hex
  constants are mapped onto roles at the single emission point (`Ctx.text/path/rect`), so they needed no edits.
- `palette: "fixed"` (default for target pdf): literal print inks, byte-identical to before → PDF, PNG/SVG export.
  `palette: "css"` (default for target web): `style="fill:var(--vn-<role>,#hex)"`. Light sheet unchanged (fallback hex =
  old value, pinned by a test that compares geometry + resolved colours of every fixture diagram).
- Spike (2026-12-10): Chrome (Playwright channel chrome) resolves var() in both presentation attributes and style;
  resvg-js 2.6.2 resolves neither (renders black) → `scripts/vnotes-design-review.mts` passes `palette: "fixed"`; the
  in-app PNG export already renders with target pdf. Safari: var() in a presentation attribute is not guaranteed by spec
  and historically unreliable in WebKit; var() in a style declaration is universally supported → style attribute chosen.
  `stroke-dasharray` stays an attribute (Player CSS selects `[stroke-dasharray]`).
- Slate sheet: `html.dark .kl-sheet:not([data-kl-sheet="paper"])` sets the `--vn-*` role variables from `SLATE`
  (screen only; print stays light). Every slate text ink ≥ 4.5:1 on the sheet and its wash (tested). Learner can pin
  "Light paper sheet" (`sqlp.klib.sheet.v1`, local only).
- vnotes HTML blocks (NoteBlockView, NoteSectionView, marks) now pass tone colours as `var(--vn-ink-*, #hex)` instead
  of hex: identical on vnotes pages, recoloured inside a slate sheet.
- Fonts: inside `.kl-sheet`, `--vn-text`/`--vn-mono` point at Theme Studio `--font-body`/`--font-code`; SVG text keeps
  the measured VN faces. Chrome (nav, focus ring) uses site tokens.

## Files
- New: `lib/vnotes/diagrams/{palette,spec,specLayouts}.ts`, `lib/klib/toVisualNote.ts`,
  `components/klib/sheet/{ConceptNoteView.tsx,SpecFigure.tsx,parts.tsx,sheet.css}`,
  tests `src/test/klibDiagrams.test.ts` (+ toVisualNote/PDF and sheet tests, see below).
- Changed (D-owned, additive): `lib/vnotes/types.ts` (NoteKind "concept", `parseNoteId`, `conceptSubjectOf`, `noteHref`,
  `LibraryBlock` in the NoteBlock union, optional `VisualNote.subjectLabel`), `lib/vnotes/diagrams/{core,index,flow}.ts`
  (palette, optional `wrap` hook in drawFlow), `lib/vnotes/registry.ts` (concept never listed),
  `lib/vnotes/pdf/doc.ts` (diagram/comparison blocks, step legend, concept title label, library branding),
  `components/vnotes/blocks/{NoteBlockView,NoteSectionView,marks}.tsx` (tone colours via role variables),
  `scripts/vnotes-design-review.mts` (palette fixed for resvg).

## Guest edits
- `lib/klib/adapters/vnotes.ts` (B): `concept` entries in two `Record<NoteKind>` maps (tsc after NoteKind gained "concept").
- `pages/VisualNotesPages.tsx`: `concept` entry in `KIND_LABEL` (same reason).

## Tests
- `klibToVisualNote.test.ts` 7/7: concept kind/href/not listed, 20-section order, examples (sample data, walkthrough
  annotations, output labels exactly per run), mistakes/interview/related mapping, every note converts; **PDF read-back**
  of sql-cte through the existing builder (pdf.js): title block, all 16 headings, diagram text + step legend, code,
  "Verified output · PGlite (PostgreSQL 18)" + table cells, Q before A, "Page X of Y" on every page, no overlaps /
  out-of-margin text / blank pages; plus a 3-note collection smoke export.
- `klibSheet.test.tsx` 8/8: SSR of sql-cte (inline CSS, one h1, h2 per section in order, no skipped levels, nav links,
  diagram title/desc + sr-only description, steps, nothing hidden/playing on the server), syntax slots, walkthrough
  buttons, labelled output table, recall answers hidden (aria-expanded/controls), WidgetMount used, unregistered widget
  says "Interactive explanation coming."; client: open answer, step a diagram (later steps dimmed), highlight lines 1–5;
  every concept note server-renders.
- `klibDiagrams.test.ts` 17/17: palette, slate contrast, light pin (all fixture diagrams), pdf never emits var(),
  validation over every concept note + error cases, every kind SSR at 300/760 web + pdf (title/desc, canvas checks),
  determinism, steps → data-kl-step/data-vn-step, every concept-note diagram on its canvas.
- Existing vnotes suites (Diagrams, DiagramsRegistry, Blocks, Pdf, Sketch, Playback, PdfExport) green after the palette change.

- `npx tsc -b`: clean (whole project, 2026-12-11). `npm run lint`: clean.
- Private build `DF_DIST=dist-site-d`: build OK, check-prerender OK, check-bundle-size OK — entry JS 262,957 B gz
  (≤ 265,000), entry CSS 43,328 B gz (≤ 46,000; no D addition). `KnowledgeLibraryPages` chunk (B's pages + sheet +
  renderers + sheet CSS) 39.6 KB gz.
- Screenshots (Playwright channel chrome, `serve-dist.mjs dist-site-d`): `docs/kl-audit/qa/stage2/d-concept-*.png`
  (desktop light, desktop dark = slate sheet, mobile 390: full page, top, and per-section crops). Measured: no page-level
  horizontal overflow at 390 px, no console errors, one h1.

## Size impact
- Entry CSS: no global addition by D (vnotes.css untouched). Entry JS: nothing new in the entry (palette/spec/sheet load
  with the vnotes and library chunks). Sheet CSS ships inside B's lazy `KnowledgeLibraryPages` chunk as an ?inline string.

## Open issues
- Visual Notes PNG/SVG diagram export (`pdf/diagramExport.listNoteDiagrams`) skips DiagramSpec blocks; F can add them with
  `renderDiagramSpec(spec, { target: "pdf" })` if per-diagram downloads are wanted for concept notes.
- The Visual Notes viewer (`NoteBlockView`) renders nothing for `diagram` / `comparison` blocks: concept notes are meant
  for `ConceptNoteView` (and the PDF builder, which handles both). F's preview should use the sheet or the PDF.
- Slate sheet is Knowledge Library only; existing /visual-notes pages keep the light sheet in dark mode (adding it there
  costs entry CSS; the variables are ready: `paletteDecls(SLATE)`).
- PDF body/code faces are still DejaVu (screen: Inter/JetBrains / Theme Studio) — pre-existing gap from the stage 1 audit.
- Safari / Firefox not run in a browser: style-attribute var() choice is by spec reasoning; please include WebKit in F's QA.
- B_STAGE2_NOTES says the shell renders the h1; the shipped shell does not when ConceptNoteView is present (the sheet owns
  the h1, related/deeper reading and practice). Keep it that way.
- Content conventions accepted by validation (C2/C3 already use them): sequence node with the same id as its lane = actor
  details; timeline edges allowed only when they follow node order.
