# R3 report: code fidelity, code fonts in CSS, clipboard (renderer hardening B3)

Agent R3, 2026-12-24. Worktree `sql-practice-platform-dualformat`, current branch. Nothing committed, pushed or stashed. No screenshots. Paths are under `frontend/src/` unless they start with `docs/`.

Invariant: programming source text stays identical, character for character, through rendering, highlighting, selection, copying and export. Code contexts turn font ligatures off. Prose typography stays as it is.

## 1. Audit findings

### Fonts and ligatures (checked with fontTools 4.60.1 on the shipped files)

| Font (file) | Used for | GSUB features | Operator rules found |
|---|---|---|---|
| JetBrains Mono (`site/fonts/jetbrains-mono-latin-var.woff2`), aliased as `VN Mono` | All site code (`--font-mono`, `--font-code`, `--vn-mono`, Tailwind `font-mono`), SVG mono text | calt, ccmp, frac, locl | `calt` holds 138 chain-context lookups. Rules start with these pairs: `>=` 3, `<>` 1, `<=` 7, `!=` 3, `->` 6, `==` 8. This is the root cause of ≥ and the diamond. |
| Cascadia Code (Theme Studio "Alternative code", `site/lib/theme/fonts.ts:51`, a system font) | `--font-code` when a learner picks it | calt ligatures on by default (not inspected: system font) | The same CSS fix covers it. |
| Inter (`inter-latin-var.woff2`), `VN Text` | Prose | calt and others | Has contextual rules on `>=`, `<>`, `<=` and `->`. This is prose only, so it is not touched. |
| Kalam (`vn-kalam-latin-*.woff2`), `VN Hand` | Handwritten headings and labels | liga (fi, fl only) | None. |
| DejaVu Sans Mono core (`site/lib/notes/fonts/DejaVuSansMono.core.ttf`), PDF mono | PDF code (pdfmake) | locl only | None, so PDF code cannot form ligatures. R4 owns the PDF. |

There was only one existing ligature rule, in `site/components/klib/widgets/widgets.css:146` (`.klw-mono, .klw-pre, .klw-kv dd, .klw code`). I reused that pattern.

### Code CSS contexts

- Code in elements: `.prose-site code/pre` (site.css), `.dfb__sc pre/code` (both.css), `.pm-got code`, and Tailwind `pre.font-mono` blocks (Shortcuts, Help, Reference panels).
- Code in non-code elements: `.vn-code` (div), `.vn-term`, `.kl-table` and `.kl-out table` (HTML tables), `.kl-code ol`.
- `.ledger-mono` sets result data in mono.
- `components/dual/sheet/hw.css` has no code rules. The handwritten sheet renders code through the klib sheet classes (`sheet.css`) and vnotes classes.
- SVG: `lib/vnotes/diagrams/core.ts:40,166` writes `font-family="'VN Mono', 'JetBrains Mono', …"` on mono `<text>`. This is how the a095 criteria table is drawn: a `table` block becomes the SVG grid.

### Editors (report only, nothing changed)

- Site Monaco sets `fontLigatures: false` at `site/lib/monacoTheme.ts:116`.
- App `components/SqlEditor.tsx` does not set it. Monaco's default is `false`.
- There is no CodeMirror in this worktree.

### Highlighters

- `components/vnotes/blocks/code.ts` `tokenize` is lossless: it slices the line, and the tokens join back to the input. No change was needed.
- `components/Markdown.tsx` `highlightSql` is lossless after HTML decoding.
- No smart-quote or arrow substitution runs on code. marked 18.1.1 runs without smartypants. `handSafe` (`core.ts:95`) changes arrows only in hand-font PDF text, never in code. `lib/anim/splitText` is used only for headings.

### Copy handlers

| Location | What it copies |
|---|---|
| `site/components/Markdown.tsx:90` (printed code blocks) | `code.textContent` |
| `pages/ShortcutsPages.tsx:25` | `it.example` |
| `help/HelpPanel.tsx:69` | `ex.code` |
| `components/ReferencePanel.tsx:46` | `i.example` |
| `components/WorkspaceSide.tsx:65,94` | `r.sql`, `s.code` |
| `components/PythonWorkspace.tsx:471` | the file text |
| Editors, results, share and debug: `components/SqlEditor.tsx:206`, `ResultsPanel.tsx:89,117`, `DocumentDocsModal.tsx`, `ShareButton`, `CareerPages`, `DebugCenterPage`, `ResumeProjects` | their own strings |

- All handlers write the stored string, with no trim, replace or normalize.
- There is no copy button on vnotes or handwritten sheets. There, learners copy by selection.

## 2. Issues

### R3-1: `>=` drawn as ≥ and `<>` as a diamond in code (PARKED P2b item 11; brief B3)

| Field | Detail |
|---|---|
| Component | Every code context in CSS, plus SVG mono text. |
| Reproduction | a095 "How criteria are written": the SVG table cell `"<>North"`. Also any code block with `>=`, `<>`, `<=`, `!=` or `->`. |
| Root cause | JetBrains Mono `calt` contextual alternates (counts in §1), which are on by default in browsers. Copied text was always correct: the glyph is a drawing, not a character. The risk is a learner retyping what they see. |
| Affected resources | Every printed and handwritten note, the library, Daily and the playground that show these operators in code. |
| Change | One global rule in `index.css:91-110`, loaded by both the app and the site entry: `code, kbd, samp, pre, .font-mono, svg text[font-family*="mono" i], .vn-svg-code { font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0; }`.<br>Scoped rules for code in non-code elements:<br>- `site/styles/vnotes.css:278` (`.vn-ic, .vn-code, .vn-term`)<br>- `site/components/klib/sheet/sheet.css:118` (`.kl-syn pre, .kl-code ol, .kl-table, .kl-out pre, .kl-side pre`)<br>- `site/components/klib/library/library.css:39` (`.kl-code, .kl-out table`)<br>- `site/styles/ledger.css:96-97` (`.ledger-mono`; keeps `"zero" 1`) |
| Font loading | The change does not touch font loading: no `@font-face`, `src` or `unicode-range` changed, and font-feature properties do not affect loading. Tailwind CLI compiles `index.css` and keeps the selector (`svg text[font-family*="mono" i]`). esbuild minifies all 5 edited files. |
| Risk | Low. `font-feature-settings` replaces the inherited body `"cv02","cv03","cv04","cv11"` (Inter variants) on code elements. JetBrains Mono has no cv features, so nothing visible changes. JetBrains Mono's `0x` and `x` multiplication contextual forms also turn off inside `font-mono`, which matches the source more closely. |
| Not changed | Prose: authored ≤ ≥ → ≠ are real characters, and no prose selector carries the rule (tested). |
| Tests | `test/rendererCodeFidelity.test.tsx`: 6 per-file declaration tests, "no stylesheet turns ligatures back on", "rules stay scoped". |
| Status | Fixed in CSS; declarations verified. |
| Verification | Stylesheet parsing only. jsdom does not apply font features, and no pixels were captured, so glyph shaping in a real browser is **not proven**. |

SVG that leaves the page (download, `standaloneSvg`) does not get page CSS. It depends on R2's inline style on `vn-svg-code` runs.

### R3-2: SVG mono text replaces spaces with U+00A0 (new finding; owner R2)

| Field | Detail |
|---|---|
| Component | `lib/vnotes/diagrams/core.ts:163-164` (`Ctx.text`: `String(s).replace(/ /g, "\u00a0")` for `font: "mono"`). |
| Reproduction | `renderDiagram({type:"table", rows:[["WHERE quantity >= 10"]]})`: the `<text>` content is `WHERE\u00a0quantity\u00a0>=\u00a010`. |
| Root cause | Done to stop SVG collapsing indentation spaces. |
| Impact | The DOM text is not the source. A selection copy may carry U+00A0, depending on the browser (unverified), and Python and SQL engines reject it. Operators themselves are intact. |
| Proposed change (R2) | Keep ordinary spaces. Set `white-space: pre` (CSS, SVG 2) and/or `xml:space="preserve"` on mono `<text>`. Check that PDF text measurement is unchanged. |
| Tests | `it.fails("SVG mono text keeps ordinary spaces (needs the R2 change)")`. I confirmed it fails for that reason: received `'WHERE quantity >= 10'` with U+00A0s. Remove `.fails` once fixed. |
| Status | Confirmed open. Not in R3's files. |

### R3-3: Empty code lines contain U+200B (new finding; owner R1, also klib parts.tsx)

| Field | Detail |
|---|---|
| Component | `components/vnotes/blocks/NoteBlockView.tsx:173` and `components/klib/sheet/parts.tsx:20` render `{l === "" ? "\u200b" : null}` so an empty line keeps its height. |
| Impact | Selecting and copying a code block with a blank line inserts U+200B. Python reports `invalid non-printable character U+200B`. |
| Change made (R3, CSS) | `.vn-lc:empty::before { content: "\200b"; }` (`vnotes.css:248`) and `.kl-ln code:empty::before { … }` (`sheet.css:112`). Generated content is not selected or copied. These rules are inert until the literal character is removed: a text node with data makes the element non-empty. |
| Change needed (R1, both files) | Delete `{l === "" ? "\u200b" : null}`. Do not edit parts.tsx while R1 changes ComparisonGrid there; coordinate. |
| Tests | `it.fails("an empty code line carries no zero-width space in the DOM (needs the R1 change)")`. I confirmed it fails for that reason: received `\u200b` on line 2. |
| Status | Confirmed open. CSS side ready. |

### R3-4: Code-block chrome in selections

- `.vn-ln` and `.kl-ln > span:first-child` (line numbers) already had `user-select: none`.
- The language labels `.vn-code-lang` and `.kl-code-lang` (for example "SQL") did not, and would land in a copied selection. I added `user-select: none` at `vnotes.css:242` and `sheet.css:104`.
- Tested by declaration. Status: fixed.
- Selection copy is still a browser serialization: block `div`/`li` line boundaries become newlines, and annotations in `.vn-annos` are selectable. Not verified in a browser.

### R3-5: Printed Markdown copy button (`components/Markdown.tsx:86-98`)

- It copies `textContent` of the highlighted `<code>`. The highlighter is lossless and DOMPurify does not alter text, so the copy equals the fenced source. Tested: SQL samples, multi-line with `''` quotes, trailing spaces and comments, and Python with tabs and 4-space indentation.
- CRLF policy: copies use LF. marked normalizes `\r\n` to `\n` before rendering (tested).
- The fence's final newline is not included. That is marked's token text.
- No smart quotes or zero-width characters (tested against a forbidden-character set).
- Status: verified, no change needed.

### R3-6: Every other copy handler

- A static scan in the test lists every `clipboard.writeText(...)` call site under `src/` (content excluded). It found ≥10 and asserts none applies trim, replace or normalize.
- Status: verified by scan. These handlers were not exercised in a browser.

### R3-7: PARKED B2s item 1, contrast below 4.5:1

| Field | Detail |
|---|---|
| Component | `.vn-ic` inline-code chip. The H1/H2 axe "icon glyph", output-note icon and `.hw-gutter` hits are all `.vn-ic` chips inside warning-toned annotations or margin notes (selectors in `docs/dual-format/qa/h1-visual-desktop.json`, `h2-visual-desktop.json`). |
| Previous state | #b4500e on #f0eee7 = 4.42 (axe: 4.41). |
| Current CSS | `vnotes.css:105` `background: #f7f5f0`, already changed in commit a4593d7 after those scans. |
| Light chip #f7f5f0 (computed) | graphite 13.12, muted 6.79, blue 5.95, green 4.87, orange 4.71, purple 7.02. |
| Dark slate chip (`sheet.css:214`, #2b3138) with SLATE inks | graphite 10.53, muted 5.89, definition 6.61, result 7.21, warning 6.62, advanced 6.47. |
| Code background | #f6f4ee: graphite 13.0, comment muted 6.73. Slate #272c32: graphite 11.28, muted 6.31. |
| Change | None needed. |
| Tests | 3 tests compute the ratios from the declared CSS values and the ink and palette constants. They also confirm the old value was below 4.5. |
| Status | Fixed and verified by computation (pre-existing fix). No axe re-run in a browser this phase. |
| Note | Tone inks on other tones' washes or on the yellow highlight are below 4.5 (for example orange on #fbea9f is 4.24). No current markup puts tone text there, so this is outside item 1. |

### R3-8: Comparison-grid row labels overflow (coordinator request; d052)

| Field | Detail |
|---|---|
| Component | `sheet.css:193` (was) `.kl-cmp tbody th { white-space: nowrap }`. |
| Reproduction | /handwritten/day/d052 at 1280 px overflows by 121 px (coordinator's DOM probe). |
| Change | `sheet.css:199` `white-space: normal; overflow-wrap: break-word; min-width: 6.5rem`. `sheet.css:201` `.kl-cmp tbody th .vn-ic { overflow-wrap: break-word; }` overrides the chip's `anywhere`, so code breaks at spaces first and mid-token only when a single token is wider than the column. |
| Short labels | A label that fits keeps one line: auto table layout gives a column its max-content width when the table has room, and `min-width` stops word-by-word breaking in a squeezed table. |
| Mobile | The ≤ phone-width rule already used `white-space: normal`. |
| Tests | Declaration test. |
| Status | Changed. Layout **not measured in a browser** (no Playwright run, see §5). Needs a DOM-width probe of d052 and of comparison tables with short labels. |

## 3. Files changed (all by R3)

- `frontend/src/index.css`: global code ligature rule (+20 lines).
- `frontend/src/site/styles/vnotes.css`: ligatures off; `.vn-code-lang` set unselectable; `.vn-lc:empty` placeholder.
- `frontend/src/site/components/klib/sheet/sheet.css`: ligatures off; `.kl-code-lang` set unselectable; `.kl-ln code:empty` placeholder; `.kl-cmp` label wrap.
- `frontend/src/site/components/klib/library/library.css`: ligatures off.
- `frontend/src/site/styles/ledger.css`: ligatures off on `.ledger-mono`.
- `frontend/src/test/rendererCodeFidelity.test.tsx`: new, 26 tests, 2 of them `it.fails` known gaps.

Not changed: `components/vnotes/blocks/code.ts` (already lossless), `components/Markdown.tsx` (already exact), R1/R2/R4 files, scroll-fix files and content. I checked `git diff` of each CSS file before editing: none had prior changes.

## 4. Commands and real results (frontend/)

- `npx vitest run src/test/rendererCodeFidelity.test.tsx`: 1 file, **26 passed**.
  - The first run had 1 failure: ENOENT on another agent's temp file during the directory walk. I fixed the walker (`withFileTypes`) and re-ran.
- Known-gap check: a temporary copy with `.fails` removed, `-t "needs the"`, gave 2 failed (U+200B and U+00A0 diffs as described). The copy was deleted.
- `npx vitest run` on vnotesBlocks, klibSheet, klibWidgetsRender, vnotesPages, dualRenderFixes, siteDesignTokens, siteClassicArchitecture and rendererCodeFidelity: **8 files, 150 passed**.
- `npx tsc -b`: exit 0, no output.
- `npx eslint src/test/rendererCodeFidelity.test.tsx`: exit 0.
- `npx esbuild <each edited css> --minify`: all 5 ok.
- `npx tailwindcss -i src/index.css -o <scratch>`: "Done", selector present.
- Full suite not run (machine load ~50; targeted only, as instructed).

## 5. Limitations

- Glyph shaping cannot be proven without pixels. Tests assert stylesheet declarations, and fontTools shows the calt rules exist. I did not run Playwright (optional; skipped because of machine load), so a computed `font-variant-ligatures` in Chromium is not recorded.
- Selection-copy behaviour (U+00A0 from SVG, block newlines, annotation text) was not exercised in any browser. Firefox, WebKit and Safari: not run.
- Standalone and downloaded SVG and PNG depend on R2's inline style. PDF code uses DejaVu Sans Mono, which has no ligature features. R4 owns the PDF.
- R3-2 (R2) and R3-3 (R1, plus parts.tsx) stay open until those owners apply the described changes. The `it.fails` tests will flag the moment they land.
