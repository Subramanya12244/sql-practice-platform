# R4 report: PDF Unicode, fonts, blank pages, printed link, inline marks in PDF

Agent R4, renderer-hardening phase, 2026-12-24. Worktree `sql-practice-platform-dualformat`, branch `feature/dual-format-library`. Nothing was committed or pushed. No screenshots, no rasterising: everything below was checked through pdf.js text extraction and by reading the embedded font programs and ToUnicode CMaps back out of the PDF bytes.

Paths are under `frontend/` unless stated otherwise.

## How the verification works

pdfkit (bundled in pdfmake 0.2.23) encodes a character the font lacks as glyph 0 (`.notdef`, drawn as the missing-glyph box) and writes U+0000 for glyph 0 in its ToUnicode CMap (`node_modules/@foliojs-fork/pdfkit/js/pdfkit.js:2625`, `this.unicode = [[0]]`). So a box shows up as a NUL in the pdf.js text layer. `src/test/rendererPdfFonts.test.ts` checks for that, and goes further. It parses every Type0 font in the PDF, opens the embedded `FontFile2` subset with fontkit, maps glyph ids to Unicode through the ToUnicode CMap, and requires a non-zero glyph id with a non-empty outline for each required character. A control test renders `≪` with the core subset and no fallback, and the detector reports it (no real glyph, 1 NUL box). So the check catches the original defect.

## Issues

### R4-1 (B4, PARKED #12): `≪` prints as a missing-glyph box (a103 p12)

- **Component:** `lib/notes/fonts.ts` (tier logic shared by both PDF pipelines) and `lib/vnotes/pdf/fonts.ts`.
- **Reproduction:** I rendered `day/a103` through the real pipeline (hwToVisualNote, buildDocDefinition, renderToBuffer, pdf.js) before any change.
  - Tier `core`, `outside: ["≪"]`.
  - NUL (`.notdef`) text runs on **p4 and p12**. `≪` was absent from the extracted text.
- **Root cause:** `full-ranges.json` (written by `scripts/subset_pdf_fonts.py`) is the intersection of the cmaps of DejaVuSans **and** DejaVuSansMono. DejaVuSansMono has no ≪/≫, so ≪ was classed as "no font draws it". The full fonts were never selected, and the core subset drew `.notdef`. Full DejaVuSans has ≪ in all 4 variants.
- **Further defects found the same way:**
  - a103 p4: `−` (U+2212) and `√` in hand-font (Kalam) **diagram SVG text**. `handOutside` reported them, but nothing used that report.
  - python-file-handling p5: `�` (U+FFFD) in hand-font SVG text.
  - The full DejaVuSansMono faces lack `≪ ≫ ⋈ ★ ✓ ✗` in at least one variant, so Mono text with those characters fails whenever the full tier is active.
- **Change (no character is ever substituted):**
  - `lib/notes/fonts/family-ranges.json` (new, 5,511 B, 1,877 B gzipped): per-family coverage, the intersection over the 4 variants of each full family, generated from the real TTFs with fontkit. A test guards it against the files.
  - `lib/notes/fonts.ts:40` `tierFor`: the tier is decided per family. A Sans-only glyph selects the full tier. In Mono or hand text, a glyph found only in Sans also selects the full tier, because those families fall back to Sans.
  - `lib/notes/fonts.ts:47` `splitFallback`, `:78` `fallbackWalker`, `:169` `applyFallback`: per-glyph fallback inside the pdfmake definition. pdfmake flattens nested `text` arrays and drops the outer node's properties (`normalizeTextArray`/`flatten` in `pdfmake/build/pdfmake.js`). So an inline run that needs splitting is replaced by copies of itself (same size, colour, background, link); only the missing glyphs get `font: <sans>`. Header and footer functions are wrapped too, so per-page content is covered.
  - `lib/notes/fonts.ts:129` `svgFallback`: the same fallback for SVG `<text>`. svg-to-pdfkit picks one font per element, so missing characters are wrapped in `<tspan font-family="VN Text">`. The tspan has no position attributes: text keeps flowing and `text-anchor` still measures the whole run. Entities stay as they are, and nested tspans keep working.
  - `lib/vnotes/pdf/fonts.ts:118` uses this for the hand face (outside `HAND_SAFE`, which matches the documented contract: "anything else in hand text is drawn with VN Text") and for Mono at the chosen tier. SVG analysis now uses the same scanner as the rewrite, so text after a nested `</tspan>` counts toward the tier (the old regex missed it).
  - `lib/notes/fonts.ts:235`: the printed-notes pipeline gets the same tier rule and Mono-to-Sans fallback.
  - `lib/vnotes/pdf/render.ts:22` and `lib/notes/pdf.worker.ts:106`: pages are now counted around the fallback-wrapped footer. Before, the footer captured before planning would have bypassed the fallback.
- **Risk:**
  - Notes with a Sans-only glyph now use the full DejaVu tier, which is the designed behaviour for any non-core glyph (Greek already did this). In the browser that means downloading the full faces once (cached).
  - Fallback glyphs in code are proportional Sans glyphs, not monospaced. This affects only characters Mono lacks (≪ ≫ ⋈, and ★ ✓ ✗ at the full tier).
  - Hand text that contains ≤ ≥ and similar characters outside `HAND_SAFE` but not routed through `handRuns` is now drawn in VN Text, as documented.
- **Status: Fixed and verified.** a103: 15 pages (unchanged), 0 NUL runs. `≪` is in the p12 text layer and is a real glyph in embedded `DejaVuSans`; `−` and `√` are real DejaVuSans glyphs; `outside: []`.

### R4-2 (B2s #3): blank PDF pages (python-file-handling last page, d021 p3)

- **Reproduction:** I rendered both notes with the QA helpers and used `inspect().blank` / `nearEmpty` (a page with no text outside the header/footer bands).
  - Historical evidence: `docs/dual-format/qa/h1-pdf.json` records python-file-handling at **10 pages, blank [10]**. `h5r-pdf.json` records d021 at 18 pages with no blank page.
- **Current state (before and after R4 changes):**
  - python-file-handling: 9 pages, blank [], nearEmpty [], and the last page carries body text.
  - d021: 18 pages, blank [], nearEmpty [].
- **Root cause:** not reproducible on the current pipeline. The last-page blank most likely went away with the oversized-unbreakable-stack fix in `lib/vnotes/pdf/doc.ts` `code()` (`tailOut`, commit a4593d7 "PDF fix"). I did not bisect, so that attribution is unconfirmed.
- **Status:** python-file-handling **Fixed and verified**: regression test pins 9 pages, no blank, no near-empty page. d021 **Cannot reproduce**: no blank page in h5r or now; pinned at 18 pages with no blank. Change: none.

### R4-3 (B2s #9): PDF "Printed version" link shows the handwritten title

- **Finding:** both app paths pass the printed (library) title.
  - `pages/HandwrittenPages.tsx:30` passes `printedTitle: printed.title` (`src.title`). That comes from `lib/dual/registry.ts:130`, `entry?.title ?? note.title`.
  - `components/dual/export/runDual.ts:92` passes the export entry title.
  - `hwToVisualNote` falls back to "The printed …", never to the handwritten title.
  - The defect reappears only when a QA tool passes the handwritten title itself: all 27 `src/test/dualQaPdf*.test.ts` pass `printedTitle: note.title`. QA PDFs made with them therefore show the handwritten title, which most likely caused the report.
  - One residual path: when `refsFor` has no library entry, `registry.ts:130` falls back to `note.title` (not in R4's files).
- **Test:** for a103, python-file-handling and d021, `handwrittenPageData()` gives a library title. The link equals `[<printed title>](<href>)`. All 3 printed titles differ from their handwritten titles, and the link does not contain the handwritten title.
- **Status: Fixed and verified** for the app paths. **Open (not R4's files):**
  - The QA helpers should pass the library title.
  - The `note.title` fallback in `registry.ts:130` remains.

### R4-4 (item 5): raw inline marks in PDF text

- **Reproduction:** I built the PDF definitions of every handwritten note (no rendering) and collected non-code strings that contain `` ` `` or `**`. Result: **1,614 strings in 307 notes**, mainly:
  - callout labels (`≡ DEFINITION · String (`str`)`)
  - step titles, compare-panel titles, comparison titles, column titles and row labels
- **Root cause:**
  - `lib/vnotes/pdf/doc.ts` printed these fields raw, while the site renders them as `Md` (`components/vnotes/blocks/NoteBlockView.tsx:72,97,124`, `NoteSectionView.tsx:57`, `components/klib/sheet/parts.tsx:182-199`).
  - doc.ts also had its own regex parser: it stripped code from bold, had no nesting, and did not apply the escape or flanking rules.
- **Change:**
  - `doc.ts:97` `inline()` is now built on R1's `inlineTokens` (consumed, not edited) with the same signature and the same run styling: code is VN Mono 8.4 pt on `#eeeee8`, links work as before, unsafe schemes show only the label. A new `codeSize: null` option lets code take the surrounding size.
  - `doc.ts:116` `mdTitle` is applied to callout titles, comparison title, column titles, row labels, row header, compare-panel titles, step titles and section headings.
  - Section headings use `inlinePlain` for the running-header text and width estimate (`doc.ts:450`).
  - `lib/dual/printedPdf.ts` uses the same `inline()`, so it picks up the change with no edit.
- **Also (R1 note):**
  - `doc.ts:343` `normalizeComparison` mirrors R1's rule (`components/klib/sheet/parts.tsx:185`). With no rowHeader and every row one cell short, the first column title becomes the row header.
  - It is copied, not imported, because the PDF worker must not import a React component module. Keep the two in step; moving it to `lib/klib/types.ts` next to `comparisonProblems` would remove the copy (owner: R1 or coordinator).
- **Result:** 1,614 strings in 307 notes went down to 21 strings in 16 notes. All 21 are either:
  - the note summary, which the site also shows as plain text (`HandwrittenSheet.tsx:133`), or
  - strings the shared tokenizer deliberately leaves literal (`*args and **kwargs`, `**COUNT(*) …**`).

  The regression test asserts that every non-code PDF string equals `inlinePlain(string)`, summary excepted.
- **Risk:**
  - Bold runs that contain code now render the code (bold Mono) instead of dropping its backticks.
  - Ad-hoc QA tools that compare raw headings to PDF text will miss the 3 headings with marks (`note/python-functions`, `day/d016`). They should compare `inlinePlain(heading)`. None of these are in the keep-green set.
- **Status: Fixed and verified** for pdfmake text. SVG diagram labels belong to R2.

### R4-5: `⟗` (U+27D7, full outer join) in day/a162 diagram label: Blocked

No font in the repo or `node_modules` with a verifiable free licence has this glyph:

- DejaVu Sans/Mono/Serif and DejaVuMathTeXGyre do not have it.
- KaTeX and Liberation fonts do not have it.
- matplotlib's STIXGeneral (in the git-ignored `.venv-daily`) has it, but no licence file ships with it there, so I did not use it.

A per-glyph fallback face would need **STIX Two Math** or **Noto Sans Math** (both SIL OFL 1.1). The engine above can take a third fallback family once such a file is approved. Until then, `⟗` is reported in `fonts.outside` and still prints as a box. Not downloaded.

Also outside every embedded font: `据 数` in `content/python/save-and-load-lines.md`, inside a `hidden` test field that is not rendered into PDFs. Showing it would need Noto Sans CJK SC (OFL 1.1, large).

### R4-6 (observation, not R4's files): new text overlap on a103 p8

The second `r4-base` TN run reported `p8: "ttest_ind" × "An"` and `p8: "," × "object"`. The first run, before the inline change, reported no overlaps. The text belongs to an SVG **diagram table** (a103 line 246) drawn by `lib/vnotes/diagrams`:

- R4's font pass leaves that SVG byte-identical (1 of 51 SVGs in a103 is rewritten, only for `−`/`√`).
- R4's doc.ts changes do not touch diagram tables with 14 rows or fewer.
- `lib/vnotes/diagrams/core.ts` changed at 14:17, between the two runs.

Handed to R2 and the coordinator.

## Glyph coverage (required set + Greek used in content)

Kalam = the hand face (Latin subset, `HAND_SAFE` declared). Core = the 5 DejaVu core subsets. Sans/Mono = all 4 variants of the full family. "Before" is what printed; "After" is the embedded face verified in the PDF by the tests.

| Characters | Kalam | Core | Full Sans | Full Mono | Before (PDF) | After (PDF) |
|---|---|---|---|---|---|---|
| `≪ ≫` | no | no | yes | **no** | `.notdef` box (classed "no font") | DejaVuSans glyph (full tier; Sans fallback inside Mono/hand) |
| `≤ ≥ ≠ ∞ × ÷` | yes* | yes | yes | yes | OK | OK (unchanged) |
| `≈ ∑ ∈ ∉ ∪ ∩ → ←` | no | yes | yes | yes | OK in body; box if inside hand-font SVG text | OK everywhere (SVG hand text falls back to VN Text) |
| Greek in content `Δ Σ σ χ` (all 56 basic Greek letters are in full Sans; in Mono regular and bold) | no | no | yes | yes | OK (full tier) | OK |
| `− √ �` in hand-font SVG | no | yes | yes | yes | box (a103 p4, python-file-handling p5) | DejaVuSans glyph |
| `⋈` | no | no | yes | no | box when in Mono | DejaVuSans glyph |
| `★ ✓ ✗` in Mono at full tier | n/a | yes | yes | no (some variants) | box possible | DejaVuSans glyph |
| `⟗` | no | no | no | no | box | box, Blocked (R4-5) |

\* Kalam draws ≤ ≥ ≠ ∞, but `HAND_SAFE` excludes them, so hand text has always drawn them with VN Text.

Scan (test `scan: …`, fontkit on the real TTFs): handwritten content has 64 distinct non-ASCII characters. The only one not drawable after fallback is `⟗` (day/a162). The whole `src/site/content` tree has 73 distinct non-ASCII characters; the extra ones not in DejaVuSans are `据 数` (see R4-5).

## Size impact (bytes, same generator settings as the TN QA test)

| PDF | Before | After | Delta |
|---|---|---|---|
| day/a103 | 134,698 | 171,215 | +36,517 (+27.1%): full DejaVu tier (the full faces keep hinting tables, the core subsets do not) + 2 more faces |
| note/python-file-handling | 103,179 | 103,515 | +336 (one VN Text run for `�`, inline-mark runs) |
| day/d021 | 144,210 | 144,770 | +560 (inline-mark runs) |
| Required-set sample (1 page) | n/a | 34,917 | n/a |

Page counts are unchanged: 15 / 9 / 18.

Assets:

- `family-ranges.json`: +5,511 B (1,877 B gzipped), bundled only into the PDF worker chunks (`lib/notes/fonts.ts` is imported by `lib/vnotes/pdf/fonts.ts` and the notes worker).
- No font files were added.
- Browser cost when a note needs the full tier: the 7 full DejaVu faces total 3,666,104 B, against 261,636 B for the 5 core subsets (Kalam 59,108 B either way). The worker loads only the variants a document uses, and the Cache API keeps them.
- Recommended follow-up (needs owner approval: it edits `lib/notes/fonts/*.core.ttf` and `scripts/subset_pdf_fonts.py`, outside R4's files): add ≪ ≫ ⋈ and Greek to the core subset ranges. Notes such as a103 would then stay on the small, unhinted core tier, which shrinks both the PDF and the download.

## Files

- `frontend/src/site/lib/notes/fonts.ts`: per-family tier, fallback engine (pdfmake + SVG), printed-notes `analyse`.
- `frontend/src/site/lib/notes/fonts/family-ranges.json` (new): per-family coverage generated from `node_modules/dejavu-fonts-ttf` 2.37.3.
- `frontend/src/site/lib/notes/pdf.worker.ts`: page count around the wrapped footer.
- `frontend/src/site/lib/vnotes/pdf/fonts.ts`: tier rule, hand/Mono fallback, shared SVG scanner; unused `decode` removed.
- `frontend/src/site/lib/vnotes/pdf/render.ts`: page count around the wrapped footer.
- `frontend/src/site/lib/vnotes/pdf/doc.ts`: `inline()` on the shared tokenizer, `mdTitle` for title-like fields, `normalizeComparison`, plain heading for running header and width.
- `frontend/src/test/rendererPdfFonts.test.ts` (new, 22 tests).
- Not edited: `lib/vnotes/inline.ts`, `components/**`, `lib/vnotes/diagrams/**`, content, CSS. The temporary probe tests were deleted. TN output `r4-base-pdf.json` was deleted, and no tracked `qa/*.json` changed.

## Commands and real results (run in `frontend/`)

- `npx vitest run src/test/rendererPdfFonts.test.ts`: 1 file, **22 passed**.
- `npx vitest run src/test/vnotesPdf.test.ts src/test/vnotesPdfExport.test.tsx src/test/dualPrintedPdf.test.ts src/test/dualExportPlan.test.ts src/test/klibExport.test.ts src/test/siteNotesQuality.test.ts src/test/notesLayout.test.ts src/test/dualRenderFixes.test.ts src/test/rendererPdfFonts.test.ts`: **9 files, 111 passed** (14 + 16 + 7 + 6 + 10 + 15 + 11 + 10 + 22).
- `TN_LABEL=r4-base TN_IDS=day/a103,note/python-file-handling npx vitest run src/test/dualQaPdfTn.test.ts`: **3 passed**. a103: 15 pages; missing [], codeMissing [], blank [], outOfPage []; overlaps were [] on run 1 and 2 SVG-table overlaps on run 2 (R4-6). python-file-handling: 9 pages, all lists empty.
- `npx eslint` on the 6 changed TS files: exit 0, no findings.
- `npx tsc -b`: 0 errors in R4's files. It exits 1 because of errors in files R4 does not own, which other agents are editing concurrently: `src/site/lib/vnotes/diagrams/specLayouts.ts(214)` TS2540 on the last run, and earlier `src/site/pages/KnowledgeLibraryPages.tsx(20)` TS2440.

## Limitations

- **Pixel-level glyph appearance is not verified.** The checks prove that the embedded subset contains a real outline for each character, that the text layer has no `.notdef`, and that extraction returns the authored characters. They do not show how the glyph looks, its baseline alignment next to Kalam or Mono, or the Sans glyph width inside monospaced code. A separately authorized visual review would be needed for that.
- The wrapping and pagination evidence is page counts on 3 real notes plus the existing layout suites (`vnotesPdf`, `notesLayout`, `klibExport`, `dualPrintedPdf`, `dualRenderFixes`). Not every note was re-rendered.
- svg-to-pdfkit layout with inserted tspans is checked structurally (text order, extraction), not visually.
- `⟗` and CJK remain Blocked (R4-5).
