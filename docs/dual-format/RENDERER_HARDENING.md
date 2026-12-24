# Dual-format renderer hardening: issue inventory (2026-12-24)

Scope: the brief in `RENDERER_BRIEF.md` (phases A to J). This file is the inventory (Phase A) and re-audit (Phase B1) with the evidence for every status. Agent reports with exact lines and command output: `qa/renderer/R1_REPORT.md` (inline markdown, React titles), `R2_REPORT.md` (SVG diagrams), `R3_REPORT.md` (code fidelity, CSS, clipboard), `R4_REPORT.md` (PDF fonts). Source correction plan: `PRINTED_SOURCE_CORRECTION_PLAN.md`. Claim register: `TECHNICAL_CLAIM_VERIFICATION.md`.

Rules this phase followed: no screenshots or image capture of any kind (DOM, geometry, font-table and PDF-text checks only); no printed lesson edited; no production Supabase access; "Fixed and verified" is used only where a test or measurement was run and passed. Browser checks marked "Playwright" ran Chromium (system Chrome), Firefox 1466 or WebKit 2104 engines, not Safari.app.

Status words: Confirmed open, Partially fixed, Fixed and verified, Fixed (not browser-verified), Cannot reproduce, Blocked, Superseded, Open (owner decision).

## Summary

| ID | Issue | Status |
|---|---|---|
| RH-01 | PARKED 1: contrast below 4.5:1 | Fixed and verified (earlier commit a4593d7; computed, regression test added) |
| RH-02 | PARKED 2: SVG edge labels on nodes or stacked | Confirmed open (33 at HEAD, 34 now; ratchet test) |
| RH-03 | PARKED 3: blank PDF pages | python-file-handling Fixed and verified; d021 Cannot reproduce |
| RH-04 | PARKED 4: conceptmap ignores groups | Fixed and verified (earlier fix; tests added) |
| RH-05 | PARKED 5: comparison grid header and cell/column check | Partially fixed (renderer fixed both; content fix of sql-logical-order is plan-only) |
| RH-06 | PARKED 6: transform ops flattened | Fixed and verified (earlier fix; test added) |
| RH-07 | PARKED 7: phone widths split words mid-token | Partially fixed (119 to 22; 1,402 to 890; ratchet tests) |
| RH-08 | PARKED 8: python-modules-packages arrowheads and group title | Fixed and verified (geometry: 69 to 0, 80 to 0) |
| RH-09 | PARKED 9: PDF "Printed version" link title | Partially fixed (app fixed; QA tests and a registry fallback open) |
| RH-10 | PARKED 10 / B2: raw backticks and `**` in SVG text | Fixed and verified (2,865 diagrams, 0 raw marks) |
| RH-11 | PARKED 11 / B3: `>=` `<>` drawn as ligatures | Fixed (stylesheet and attribute level; glyph drawing not browser-verified) |
| RH-12 | PARKED 12 / B4: PDF `≪` prints a box (a103) | Fixed and verified (PDF font tables read back) |
| RH-13 | B4: more PDF boxes (`−` `√` `�` `⋈` `★` `✓` `✗`) | Fixed and verified |
| RH-14 | B4: `⟗` (a162) has no glyph in any bundled font | Blocked (needs an OFL math font download, not authorized) |
| RH-15 | B2: markdown in callout, step, glossary, compare titles, comparison labels, section headings, example titles | Fixed and verified (jsdom/SSR tests) |
| RH-16 | B2: tokenizer turned code-like asterisks into italics | Fixed and verified (73 of 280,927 strings change, all fixes) |
| RH-17 | B2: raw marks in PDF text | Fixed and verified (1,614 strings to 21, residue documented) |
| RH-18 | B3: copied code contained U+200B on empty lines | Fixed and verified |
| RH-19 | B3: mono SVG text used U+00A0 for spaces | Fixed and verified |
| RH-20 | B3: "SQL"/"Python" labels copied with a code selection | Fixed (CSS `user-select: none`) |
| RH-21 | d052: comparison row labels overflow the sheet (121 px at 1280) | Fixed and verified (integrated DOM scan: 0 overflow, 3 engines) |
| RH-22 | a103 PDF p8 overlap introduced during this phase | Fixed and verified |
| RH-23 | Example-output table cells parsed as markdown in SVG | Open (latent: 0 cells affected; proposal below) |
| RH-24 | Full PDF fonts make some notes download 3.67 MB | Open (owner decision) |
| RH-25 | PARKED 13: edges routed through other nodes | Not re-audited this phase (unchanged) |
| RH-26 | PARKED 14: PDF overlap false positive e094 p1 | Not re-audited this phase (unchanged) |
| RH-27 | PARKED 15: agents share `frontend/test-results/` | Not re-audited (process issue; scans use `--output` per label) |

## Entries

### RH-01 Contrast (PARKED 1)
- Component: `.vn-ic` code chip, output-note icon, `.hw-gutter`.
- Reproduction: compute WCAG ratios from declared colours in light and dark themes.
- Root cause: #b4500e on #f0eee7 (4.41:1), fixed earlier in commit a4593d7.
- Correction: none needed this phase. R3 recomputed: lowest light ratio 4.71 (orange), dark slate chip 5.89.
- Tests: regression test in `rendererCodeFidelity.test.tsx`.
- Status: Fixed and verified (computed from declarations; no rendered-pixel check).

### RH-02 SVG edge labels (PARKED 2)
- Component: `lib/vnotes/diagrams/*` edge label placement.
- Reproduction: R2's geometry scan of every rendered diagram at 300 to 1280 px.
- Root cause: label placement does not avoid nodes and other labels.
- Affected: 33 cases at HEAD. One new case from R2's line breaking: d053 at 300 px, "LAST_VALUE = own" breaks as "LAST_" / "VALUE" and the label lands on a node.
- Correction: none this phase. A ratchet test caps the count at 34 so it cannot grow.
- Risk: readability on narrow phones in the listed notes.
- Status: Confirmed open.

### RH-03 Blank PDF pages (PARKED 3)
- python-file-handling: old QA run had 10 pages with p10 blank; now 9 pages, none blank (R4). Fixed and verified, pinned by a test.
- d021: 18 pages, no blank page then or now. Cannot reproduce, pinned by a test.

### RH-04 Conceptmap groups (PARKED 4)
- Fixed by earlier work. R2 added tests on a fixture and on 8 real grouped conceptmaps. Fixed and verified.

### RH-05 Comparison grid (PARKED 5)
- Component: `components/klib/sheet/parts.tsx` (`ComparisonGrid`), PDF `lib/vnotes/pdf/doc.ts`.
- Header for the label column: already fixed in H5r, now covered by a test.
- Cell/column check: klib concept grids were not gated. Published `content/klib/sql/sql-logical-order.ts:43` has 4 column titles but 3 cells per row, so every cell sat under the wrong header.
- Correction: `normalizeComparison` (`parts.tsx:185`) reads the first column title as the row header in exactly that case; the PDF copies the rule at `doc.ts:343` (the worker cannot import a React file: keep the two in step).
- Open: the content fix (move "Clause" into `rowHeader`) is in the correction plan, not applied (no content edits this phase).
- Status: Partially fixed (renderer side fixed and tested).

### RH-06 Transform ops (PARKED 6)
- Fixed by earlier work (H5r). R2 added a geometry test. Fixed and verified.

### RH-07 Phone widths (PARKED 7)
- Component: sequence and lanes diagrams, SVG tables.
- Correction: labels shrink before breaking; `breakAt` (`diagrams/core.ts:66`) splits long words at punctuation or camel case.
- Measured: arbitrary mid-word splits in sequence and lanes at 300/342 px (138 renders) 119 to 22; table cells at 300 px (7,829 cells) 1,402 to 890.
- Tests: ratchet tests stop the counts growing.
- Status: Partially fixed.

### RH-08 python-modules-packages mobile architecture (PARKED 8)
- Correction: `spreadEntries` (`specLayouts.ts:194`) gives edges into the same box side separate entry points; group titles are drawn above edges on a paper patch (`specLayouts.ts:521`).
- Measured across all architecture renders: arrowhead collisions 69 to 0; group titles struck through 80 to 0.
- Status: Fixed and verified (geometry; no pixel check).

### RH-09 PDF "Printed version" link title (PARKED 9)
- Fixed: both app PDF paths now pass the printed library title (R4).
- Open: the 27 `dualQaPdf*` QA tests pass the handwritten title themselves (likely where the report came from); `lib/dual/registry.ts:130` falls back to the handwritten title when the library has no entry.
- Status: Partially fixed.

### RH-10 Raw marks in SVG text (PARKED 10, B2)
- Root cause: diagram text was drawn as plain strings.
- Correction: labels go through `md()` (`diagrams/core.ts:191`) and draw one `<tspan>` per styled run; code runs use the mono face with ligatures off and class `vn-svg-code`; bold runs use `font-weight="bold"`. Text stays escaped; layout measures visible characters only. Code and data fields (transform ops, trace code, ER names, DataFrame cells) never go through `md()`. `<title>`, `aria-label`, `<desc>` use `inlinePlain`.
- Affected before: 2,378 drawn strings in 208 of 505 notes.
- Tests: `rendererSvgScan.test.ts`: 2,865 diagrams on web and PDF, 0 raw marks.
- Status: Fixed and verified.

### RH-11 Ligatures in code (PARKED 11, B3)
- Root cause: JetBrains Mono's `calt` feature (138 lookups, checked with fontTools) draws `>=`, `<>`, `<=`, `!=`, `->` as single glyphs. Copied text was always correct.
- Correction: global rule `src/index.css:91-110` (`code, kbd, samp, pre, .font-mono, svg text[font-family*="mono" i], .vn-svg-code`) plus scoped rules (`vnotes.css:278`, `sheet.css:118`, `library.css:39`, `ledger.css:96-97`); SVG mono runs carry the same style. Prose keeps its font features.
- Editors and PDF: site Monaco has `fontLigatures: false`; the PDF code font (DejaVu Sans Mono) has no ligature features.
- Tests: `rendererCodeFidelity.test.tsx` (declarations), `rendererSvg.test.ts` (attributes).
- Status: Fixed (jsdom applies no font features, so glyph drawing in a real browser is not proven).

### RH-12 PDF `≪` box (PARKED 12, B4)
- Root cause: `full-ranges.json` kept only characters both DejaVuSans and DejaVuSansMono cover; Mono lacks `≪`, so the full fonts never loaded and the core subset drew a box.
- Correction: tier chosen per font family (`lib/notes/fonts/family-ranges.json`, generated from the real TTFs and checked by a test); characters the handwriting or mono face lacks are drawn in DejaVu Sans (`lib/notes/fonts.ts`, `lib/vnotes/pdf/fonts.ts:118`). No character is substituted.
- Verification: embedded font subsets and ToUnicode maps read back from the generated PDF: every required glyph is a real outline, extracted text matches. A control test shows the check catches the old bug. Set tested: ≪ ≫ ≤ ≥ ≠ ≈ ∞ ∑ ∈ ∉ ∪ ∩ → ← × ÷ and Greek.
- Status: Fixed and verified.

### RH-13 Other PDF boxes
- `−` and `√` in handwriting-font diagram text (a103 p4), `�` (python-file-handling p5), `⋈ ★ ✓ ✗` in code when full fonts load. Same correction as RH-12. Fixed and verified.

### RH-14 `⟗` (a162)
- No bundled font with a verifiable free licence has it. Needs STIX Two Math or Noto Sans Math (OFL 1.1). Nothing downloaded. Blocked: owner decision.

### RH-15 Markdown in React titles and labels (B2)
- Correction (R1): comparison title, row header, column titles, row labels, verdict rows (`parts.tsx:197-214`, `td[data-col]` via `inlinePlain`); callout titles (`NoteBlockView.tsx:72`, aria-label `:70`), step titles, glossary term and tag, compare titles, section headings (`NoteSectionView.tsx:57`), MistakeCard, RecallCard. Lead applied R1's proposals in files R1 did not own: `HandwrittenSheet.tsx` (section heading, example title; TOC `inlinePlain`), `ConceptNoteView.tsx` (how-it-works heading, example title), `VisualNotesPages.tsx` (TOC), `KnowledgeLibraryPages.tsx` (how-it-works heading).
- Affected: 28 callout titles in 23 notes; 408 of 1,238 handwritten comparison grids (240 notes) and 5 klib grids; example titles in note:correlated-subqueries and note:self-join; python-context-managers heading.
- Output-table headers and syntax templates inside `<pre>` stay literal on purpose.
- Tests: `rendererInline.test.tsx` 40/40; klibSheet, klibEarlyTyping, vnotesPages 31/31.
- Status: Fixed and verified (SSR/jsdom).

### RH-16 Tokenizer rules (B2)
- Component: `lib/vnotes/inline.ts` (shared by React, SVG, PDF).
- Root cause: the original regex italicised code-like asterisks (`COUNT(*) > 1 and COUNT(*)`, `b1*x1`, `*args/**kwargs`) and broke bold that contained a code span.
- Correction: simplified CommonMark flanking rules, atomic code spans inside emphasis, one nesting level, double-backtick spans, escapes for \` \* \[ \] outside code only. No HTML is ever produced.
- Verification: old and new tokenizers run on all 280,927 content strings: 73 differ, every one a fix. Intraword bold (`**A**tomicity`) and literal `'\\s+'` unchanged.
- Status: Fixed and verified.

### RH-17 Raw marks in PDF text
- `doc.ts:97` `inline()` uses `inlineTokens`; titles, headings and comparison cells go through it. Raw-mark strings 1,614 (307 notes) to 21; the rest are summaries (plain text on the site too) or text the tokenizer keeps literal on purpose. Fixed and verified.

### RH-18 U+200B in copied code
- `NoteBlockView.tsx` (CodeView) and `parts.tsx:20` wrote U+200B into empty lines; removed. CSS `:empty::before { content: "\200b" }` (`vnotes.css:248`, `sheet.css:112`) keeps the height without a DOM character. Test checks DOM text equals source. Fixed and verified (line height not browser-checked).

### RH-19 U+00A0 in mono SVG text
- Text without tspans uses `xml:space="preserve"` plus `white-space: pre` (`core.ts:226, 356`). Text with tspans does not, because svg-to-pdfkit misplaces tspans under `xml:space="preserve"` (cause of RH-22). Test un-failed. Fixed and verified.

### RH-20 Language labels copied
- `vnotes.css:242`, `sheet.css:104`: `user-select: none`. Fixed (CSS).

### RH-21 d052 comparison overflow
- Reproduction: DOM scan at 1280 px, light and dark: horizontal overflow 99 px (dl-fix scans), 121 px after splitting labels into short code spans.
- Root cause: `sheet.css:193` `.kl-cmp tbody th { white-space: nowrap }` plus raw label text (literal backticks).
- Correction: `sheet.css:199` lets row labels wrap (`min-width: 6.5rem`), `:201` breaks code at spaces first (R3); labels render through `Md` (R1).
- Verification: integrated preview DOM scan (below): d052 0 problems at 1280 and 390 px, light and dark, in Chromium, Firefox and WebKit. d052 then published (505 of 505).
- Status: Fixed and verified.

### RH-22 a103 p8 overlap (introduced and fixed in this phase)
- "ttest_ind" × "An" in an SVG diagram table, caused by tspans under `xml:space="preserve"`. Fixed (RH-19). `dualQaPdfTn` day/a103: `overlaps: []`. Fixed and verified.

### RH-23 Example-output table cells as markdown
- SVG output tables now parse string cells, so a real query value like `*a*` would show in italics. 0 such cells today. Proposal: a `literal` flag on `TableBlock` set by `toVisualNote.ts:64`. Open.

### RH-24 PDF font download size
- A note that needs the full DejaVu fonts downloads 3.67 MB instead of 262 KB (cached afterwards); a103's PDF grows 134,698 to 171,215 B. Optional fix: add ≪ ≫ ⋈ and Greek to the core subsets (changes `lib/notes/fonts/*.core.ttf` and `scripts/subset_pdf_fonts.py`). Open: owner decision.

## Integrated verification

One preview build of the integrated working tree (`DF_DIST=dist-site-tn VITE_DF_DUAL_PREVIEW=1`, 2,633 pages prerendered), served locally, scanned with `e2e/dual-qa-tn.spec.ts` (DOM-only: overflow, clipping, overlap, contrast, console errors; `screenshot: "off"`). Pages: day/d052, d053, a095, a103, a162, d084, e151; note/self-join, correlated-subqueries, recursive-cte, python-modules-packages, python-file-handling; pattern/anti-join. Each page in light and dark (26 renders per project).

| Project (Playwright) | Viewport | Problems |
|---|---|---|
| Chromium (system Chrome) desktop | 1280 | 0 |
| Chromium mobile | 390 | 0 |
| Firefox 1466 desktop | 1280 | 0 |
| Firefox mobile | 390 | 0 |
| WebKit 2104 desktop | 1280 | 0 |
| WebKit mobile (iPhone 13) | 390 | 0 |

PNG files written by any scan: 0. Safari.app was not tested (safaridriver needs a system setting not enabled): WebKit results are not Safari results.

Baseline before integration (xb-base, 6 pages, Firefox and WebKit): 0 problems in all 4 projects.

Checks: `npx tsc -b` exit 0; eslint on every changed source and test file exit 0; renderer test files (rendererInline, rendererCodeFidelity, rendererSvg, rendererSvgScan, rendererPdfFonts) pass; full suite: see the final report.

Scroll fix (Phase E), measured on the same build at 4x CPU throttle, script time over one full scroll pass (`scratchpad/perf/script.mjs`):

| Page | Live (main) | Local (scroll fix) |
|---|---|---|
| note/self-join | 155 ms | 29 ms |
| note/dwh-dimension-tables | 251 ms | 50 ms |
| pattern/anti-join | 134 ms | 33 ms |

Machine load average was 100 to 200 during the run, so absolute numbers are noisy; the ratio (about 80% less script time) matches the earlier measurement.

## Separability

- Scroll fix alone: `qa/renderer/patches/scroll-fix-tracked.patch` plus `SheetToc.tsx.scroll-fix` (saved before renderer edits touched the same files).
- Renderer title changes in the two shared files alone: `qa/renderer/patches/renderer-titles-on-HEAD.patch` (applies to HEAD d62da6d).
