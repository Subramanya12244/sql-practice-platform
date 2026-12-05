# Visual Notes — Agent E notes (PDF and export)

Branch `feature/visual-notes`, worktree `sql-practice-platform-visual-notes`. Nothing committed, pushed or deployed.
`lib/notes/*` (the existing /study-notes PDF) is untouched; E imports `sanitize`, `inCore`/`inFull`, `chunkCode`, `highlight`
and the DejaVu font files from it.

## Files

| File | What |
|---|---|
| `frontend/src/site/lib/vnotes/pdf/doc.ts` | Pure `buildDocDefinition(notes, opts, deps?) → { def, report }`: page frame, title blocks, sections, every block type, diagram placement, keep rules |
| `frontend/src/site/lib/vnotes/pdf/fonts.ts` | Pure font plan: logical families → files, core/full DejaVu tier, hand-font coverage, `pickHandFiles` |
| `frontend/src/site/lib/vnotes/pdf/render.ts` | `renderToBuffer(def, handFiles, load)` → `{ bytes, pages, fonts }` (pdfmake; used by the worker and Node tests) |
| `frontend/src/site/lib/vnotes/pdf/sketch.ts` | Deterministic hand underline + number badge SVG, `escapeXml`, `svgViewBox`, `svgBand` (vertical split of a tall SVG) |
| `frontend/src/site/lib/vnotes/pdf/pdf.worker.ts` | Module worker: build definition (incl. `renderDiagram`), load fonts (Cache API + memory), render, post bytes |
| `frontend/src/site/lib/vnotes/pdf/index.ts` | Browser API: `renderNotePdf`, `downloadNote`, `downloadDatasetCollection`, `downloadTopicCollection`, `collectDataset`, `collectTopic`, `recordDownloads`, `readDownloads`, `saveBlob`, `fileSlug`, `MAX_NOTES_PER_PDF` |
| `frontend/src/site/lib/vnotes/pdf/diagramExport.ts` | `listNoteDiagrams`, `standaloneSvg`, `exportDiagramSvg`, `handFontCss`, `svgToPng`, `diagramBlob` |
| `frontend/src/site/components/vnotes/export/index.tsx` | `NoteDownloadMenu` (default export, props `{ note, fullNote? }` unchanged) |
| `frontend/src/test/vnotesPdf.test.ts` | 14 PDF tests (Node, pdfmake + pdf.js) |
| `frontend/src/test/vnotesPdfExport.test.tsx` | 9 tests: SVG export, diagram list, downloads record, collections, menu a11y (jsdom) |
| `frontend/src/test/vnotesPdfSupport.ts` | Node helper: render exactly like the worker with fonts from disk, then `pdfLayout.inspect` |

## Architecture

Menu (lazy chunk, 4.8 KB gzip) → on click, dynamic `import("lib/vnotes/pdf")` → collections load notes through
`lib/vnotes/registry` (`listNotes`, `loadNoteById`; injectable `RegistryDeps` for tests) with a progress callback →
`renderNotePdf(notes, opts)` posts `{ id, notes, options }` to the module worker (same pattern as `notes/generate.ts`) →
the worker runs `buildDocDefinition` (renderDiagram runs there, off the main thread), `renderToBuffer`, and transfers the
ArrayBuffer back → `saveBlob` + `recordDownloads`. pdfmake is a separate chunk inside the worker build
(`vite build` check: worker 90 KB + `pdfmake-*.js`). The worker restarts after an `error` event.

`buildDocDefinition` takes `deps.renderDiagram` so tests inject renderers (labelled, tall, wide); the worker uses A's.

## Font registration

pdfmake `fonts` registers the logical names from `ink.ts VN_FONTS`, so pdfmake text and SVG text (svg-to-pdfkit resolves
`font-family` through pdfmake's `fontCallback`, first registered family in the list wins) embed the same files:

- `VN Text` → DejaVuSans (core subset; full DejaVu when any text, including SVG text, needs a glyph only the full font has).
- `VN Mono` → DejaVuSansMono (same tier rule).
- `VN Hand` → `lib/vnotes/fonts/Kalam-Regular.latin.ttf` / `Kalam-Bold.latin.ttf` (A's files; found with
  `import.meta.glob("../fonts/*.ttf")` in the worker and `fs.readdirSync` in tests; `pickHandFiles` matches any name with
  Bold/700 vs Regular/400). Missing files → DejaVuSans fallback (`fonts.hand === "fallback"`), so nothing breaks.
- Aliases `Kalam`, `DejaVuSans`, `DejaVuSansMono`. Unused variants point at the family's normal face (never loaded);
  unused families point at VN Text normal so a stray SVG reference can't throw.
- Hand text is split by `handRuns`: characters outside the Kalam Latin set (`inHand`: U+0020–007E, U+00A0–00FF, – — ‘ ’ “ ” • …)
  are drawn with VN Text (e.g. `≠`, `→`, `↑`). A test checks the set against the real TTF with fontkit (passes).
- `analyse` reports `outside` (no glyph anywhere) and `handOutside` (VN Hand SVG text the hand font lacks); both empty for
  the fixture and q06.
- Text is sanitised with `notes/fonts.ts sanitize` (emoji → DejaVu glyphs) in place, including SVG strings.

## Page layout rules

- A4 portrait, margins 48 pt left/right, 64 pt top, 56 pt bottom. No page fill. Paper "ruled": very light rules
  (`PAPER.rule`, 0.35 pt, every 18 pt) + a light margin line; plain = white.
- Running header: `DataForge Visual Notes · <document title>` left; right = the first section that starts on the page,
  else the section continuing from the previous page (collections: `note — section`; none on a collection cover).
  Implemented from node positions after each layout pass (heading leaves carry an `id` so pdfmake fixes their page number
  inside unbreakable blocks).
- Footer: `dataforge · visual notes` left, `Page X of Y` right, every page.
- Title block per note: kind kicker (SQL PROBLEM NOTE, PANDAS PROBLEM NOTE, DATASET NOTE…), title in VN Hand bold 24 with a
  hand underline, meta line (Subject, Difficulty, Topic, Dataset, Generated date), summary, honest status line when not
  `complete` (with `missing`), Python "solution not included" line when redacted.
- Collections: cover (kicker, hand title, subtitle `<kind> collection · N notes · generated <date>`, cap notice,
  "Reference solutions are not included" when off) + pdfmake TOC; every note starts a new page.
- Section heading: hand-drawn kicker badge (`kicker` or index), VN Hand bold 16 in the section tone, hand underline.
  A heading never ends a page: grouped with its first block when that block is small or unbreakable (callout, hidden line,
  code chunk, figure); before tables / lists / long text a 1 pt spacer leaf carries `headlineLevel` and `keepRules` breaks
  when fewer than two nodes follow on the page or less than 48 pt remains (pdfmake only evaluates leaves; positions of a table
  header moved by `keepWithHeaderRows` are stale, hence the room check). A sweep test proves it fails without the rule.
- Blocks: prose (inline md: bold, italic, `code` in VN Mono with a light background, relative links made absolute with
  `siteUrl`); bullets (dot/number as pdfmake lists, check/cross/arrow with ✓ ✗ → glyphs); callouts (tone label + glyph,
  left rule in tone ink, dashed for warning/advanced, light wash: grayscale-safe); margin notes inline, indented, VN Hand,
  dashed rule; glossary (two-column table, term in mono, tag unless it repeats the term); steps (hand badges);
  compare (two boxed columns when both sides are small, else stacked; verdict line); native table for TableBlocks with
  > 14 rows or > 7 columns (header repeats, rows never split, highlighted rows bold + yellow wash).
- Code: VN Mono 8 pt in a light box with line numbers; pre-wrapped at the computed column count, continuation lines start
  with `↪` and keep the indentation, any token longer than a line is hard-wrapped; split into page-sized chunks at logical
  boundaries (`chunkCode`) with "continued" marks. Annotated lines get a tone wash and coloured number; annotations follow as
  hand notes `↑ line N: …` (in the last chunk when ≤ 6, else as a block after it).
- Spoilers: `section.spoiler`, `CodeBlock.spoiler`, `TraceBlock.spoiler` appear only with `includeSpoilers`; otherwise the
  dashed one-liner "Solution hidden — reveal it in DataForge to include it." Included solution code is labelled
  REFERENCE SOLUTION. Python notes use `fullNote` only when the page passes it.

## Diagram placement and splitting

`renderDiagram(block, { width: content width, seed: noteId#sectionId#blockIndex, target: "pdf", roughness })`, embedded as
vector SVG (text stays selectable). Captions are drawn below as text (A does not draw them).

1. Natural size, never upscaled; scaled down to the width if wider.
2. If the width scale would drop below `MIN_DIAGRAM_SCALE` (0.6), re-render at landscape width and put it on its own
   landscape page when that gives a larger drawing; the next block returns to portrait on a new page.
3. Fits the space left (page body − heading room 66 pt − estimated caption) → one unbreakable figure, moved whole if needed.
4. Taller than a page: own page, scaled to fit, if the scale stays ≥ 0.6 (report `scaled`).
5. Otherwise split into bands that each fill a page at ≥ 0.6 scale, 24 pt overlap, labelled "Diagram, part i of n
   (continues on the next page)". Each band is a nested `<svg>` viewport (shapes clipped) and `svgBand` removes `<text>`
   that is not wholly inside the band (positions followed through `translate` transforms; text under other transforms is
   kept), so the text layer has no hidden duplicates and nothing pokes past the clip.
Nested diagrams (inside compare columns) never go landscape/split; they scale.

## Collections and cap

- `downloadNote(note, opts)`.
- `downloadDatasetCollection(datasetId, { withProblems })`: dataset note + problem notes linked from its `related`
  (ids `sql:`/`python:`), else every problem note with that `datasetId`.
- `downloadTopicCollection({ kind, subject, topic })`: all notes of that kind + subject + topic.
- Cap `MAX_NOTES_PER_PDF = 40` (generation time and size on phones). Over the cap the first 40 are included and the cover +
  menu status say e.g. "This PDF includes the first 40 of 52 notes in "Joins" (limit 40 notes per PDF)…".
- Python notes from the registry are redacted; collections mark them so each title block says the solution is not included.
- Progress callback per loaded note, then "Building the PDF".
- Success records `{ [noteId]: isoDate }` for every note under `VN_KEYS.downloads` (bad JSON / non-objects reset; never throws).

## Diagram export (SVG / PNG) and the GIF decision

- SVG: renderer output with target "pdf" (self-contained, literal font names), then `standaloneSvg`: XML prolog, xmlns,
  `role="img"`, escaped `<title>` + `aria-label`, font-family fallback stacks (`'VN Hand', Kalam, 'Segoe Print',
  'Bradley Hand', 'Comic Sans MS', cursive`; text → Inter/DejaVu Sans/Arial/sans-serif; mono → JetBrains Mono/DejaVu Sans
  Mono/Menlo/Consolas/monospace), `data-vn-*` animation attributes, scripts and `on*` handlers removed. Default width 960.
- PNG: the same SVG with A's `src/site/fonts/vn-*.woff2` (Kalam 400/700, ~14 KB each) embedded as data-URI `@font-face`
  (skipped above 160 KB), drawn on a white canvas at 2× (reduced to stay ≤ 16 Mpx for Safari), `canvas.toBlob`.
  Plain canvas + `<img>` instead of html-to-image: the input is already an SVG string, so no DOM cloning is needed.
- **GIF: not offered.** It would need per-step frame rendering of the animation (the Player animates DOM/CSS, so frames
  would have to be re-created step by step), a GIF encoder (none in the dependencies; quantisation + LZW adds code and CPU),
  and the 256-colour palette bands anti-aliased hand strokes while files run to megabytes. Too costly for the value; the menu
  shows no GIF option (contract rule: unsupported formats are absent, not greyed).

## NoteDownloadMenu

Button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls`) + `role="menu"`: Download PDF; Download dataset collection
(dataset notes, with related problems); Download topic collection: <topic> (SQL/Python notes with a topic);
`menuitemcheckbox` Include reference solutions (problem notes; default off; for Python without `fullNote` a hint explains the
solution is added only after reveal/solve) and Ruled paper (default from `VN_KEYS.prefs` paper); group "Diagrams" with one row
per diagram and SVG / PNG items (doodles skipped, spoiler diagrams only when solutions are included). Keyboard: ArrowDown/Up
on the button opens at first/last item, arrows wrap, Home/End, Escape closes and returns focus, Tab closes, click outside
closes. Status line `role="status"` (`role="alert"` for errors) shows progress, success (notes, pages, cap message, Python
"not included") and errors.

## Verification (2026-12-05)

```
cd frontend
npx tsc -b                                   # exit 0 (whole project)
npx eslint src/site/lib/vnotes/pdf src/site/components/vnotes/export src/test/vnotesPdf.test.ts src/test/vnotesPdfExport.test.tsx src/test/vnotesPdfSupport.ts   # exit 0
npx vitest run src/test/vnotesPdf            # 2 files, 23 tests passed
VN_PDF_SAMPLES=1 npx vitest run src/test/vnotesPdf   # also writes the samples + page PNGs below
npx vite build --config vite.site.config.ts --outDir <scratch>   # built; worker, pdfmake chunk, Kalam TTFs, woff2 loaders emitted
```

PDF tests (real pdfmake output read back with pdf.js, `src/test/pdfLayout.ts` checks): fixture renders with every block type
in the text layer (labelled renderer proves all 9 diagram types are embedded); fixture with A's real renderer; spoilers
excluded (solution SQL absent, hidden line present, spoiler section replaced); long note > 2 pages, long lines and a
300-character token wrap with `↪`, never outside margins, `Page X of Y` on every page; running header names the right section;
collection cover + contents + new page per note; fonts embedded (`+DejaVuSans`, `+DejaVuSansMono`, `+Kalam` BaseFonts; full tier
for Greek/math); Kalam covers the hand set; tall diagrams scaled or split without duplicate text; band pruning unit test;
landscape page then back to portrait; ruled paper + Python redacted line; a heading never ends a page (sweep, proven to fail
without the rule); real notes from C's providers (q06 with solution, `pandas-clean-dataframe` redacted).
Export tests: standalone SVG well-formed (DOMParser), escaped title/aria-label, fallbacks, no `data-vn-`/script/onclick;
all 8 fixture diagrams export with A's renderer; spoiler diagrams hidden; downloads record + bad JSON; dataset and topic
collections incl. the 40 cap message and progress; menu roles, focus, arrows/Home/Escape, per-kind items.

Not verified in a real browser: the worker round trip, file save, PNG rasterising and font embedding in the canvas
(no Playwright run by E). F should click every menu item on a note page in Chromium, Firefox and WebKit.

## Samples

- `docs/visual-notes/samples/e-fixture-note.pdf` (fixture, solutions included, 5 pages)
- `docs/visual-notes/samples/e-fixture-note-no-spoilers-ruled.pdf`
- `docs/visual-notes/samples/e-collection.pdf` (fixture + long synthetic note, cover + contents)
- `docs/visual-notes/samples/e-q06-customers-above-average-revenue.pdf` (real SQL note from C, solutions included, 10 pages)
- `docs/visual-notes/samples/e-pandas-clean-dataframe-redacted.pdf` (real Pandas note, redacted, 4 pages)
- `docs/visual-notes/screenshots/e-fixture-page1.png`, `e-fixture-page2.png` (pdf.js + @napi-rs/canvas at 1.5×)

## Open issues

1. **Agent A (reported, allow-listed narrowly in tests):** transform diagram — the output DataFrame label "2 rows × 1 …" is
   drawn past the SVG's own width (x 479.5 in a 487-wide box) and appears truncated ("3 rows ×"). q06 approach flow — the
   "each customer" edge label is drawn under the "Calculate average revenue" node. Mind map centre has a small stray mark
   left of the bubble. Remove the allow-lists in `vnotesPdf.test.ts` once fixed.
2. **Agent C data:** glossary items whose `tag` equals the term (E now hides the duplicate). No action required.
3. Header/footer link text and in-app links need `siteUrl`; the menu passes `SITE_URL` from `lib/seo`.
4. The local hand underline/badge (`pdf/sketch.ts`) duplicates A's sketch style; F may switch to `lib/vnotes/sketch` later.
5. Browser verification of downloads (see above) and a Playwright check of the menu belong to F.
6. Split diagrams: text under non-translate transforms (rotate/scale) is kept in every band (clipped visually), so it could
   repeat in the text layer; A's current renderers only use `translate`.

## What F must verify once everything lands

- Re-run `VN_PDF_SAMPLES=1 npx vitest run src/test/vnotesPdf` and regenerate samples with real dataset notes (Northwind
  collection with problems: expect the 40-note cap message) and a topic collection; open the PDFs and read them.
- In the browser: Download PDF, dataset/topic collection progress + cap message, SVG/PNG of each diagram (PNG shows Kalam),
  `sqlp.vnotes.downloads.v1` written, hub "downloaded" indicator; Python note before/after reveal (fullNote).
- Remove the A allow-lists after A's fixes; keep `fonts.handOutside` empty for all notes (a coverage loop over the registry
  rendering every note would catch font gaps and layout regressions; ~150+170 notes, budget the time).
