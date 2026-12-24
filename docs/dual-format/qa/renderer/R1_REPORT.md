# R1 report: markdown and callout renderer (renderer hardening, 2026-12-24)

Agent R1. Worktree `sql-practice-platform-dualformat`, current branch, no commit, push, branch or stash. Brief: `docs/dual-format/RENDERER_BRIEF.md` (B2 for React text, inline edge cases, PARKED B2s item 5). No screenshots: DOM and text assertions only. Paths below are under `frontend/src/site/` unless they start with `frontend/` or `docs/`.

## Evidence base

I loaded every content object with `vite-node` and walked every string with its field path:

| Corpus | Source | Objects | Strings (excluding code, setup, output text, ids, review notes) |
|---|---|---|---|
| Handwritten notes | `content/handwritten/**` | 505 notes | part of 280,927 |
| Knowledge Library concept notes | `content/klib/*/*.ts` | 52 notes | part of 280,927 |
| Visual Notes | `lib/vnotes/registry` `listNotes()` + `loadNoteById()`, with `fetch` served from `frontend/public` | 338 notes | part of 280,927 |

The scan scripts are in the session scratchpad. They are not part of the repo, and the tests below repeat the key checks.

## Issues

### R1-1: plain-string titles and labels print raw markdown in React (B2, callout titles and more)

- **Components:** `components/vnotes/blocks/NoteBlockView.tsx`, `NoteSectionView.tsx` and `components/klib/sheet/parts.tsx` (ComparisonGrid, MistakeCard, RecallCard).
- **Reproduction:** render a callout with `title: "`NULL` is not a value"`. Before the fix, `.vn-callout-title` text was `` `NULL` is not a value ``, with literal backticks, and the aside's aria-label also carried the backticks. The lead saw the same thing live on `/handwritten/day/d052`: the comparison table text contained `` `SUM(x) OVER (ORDER BY t)` ``.
- **Root cause:** `types.ts` declares these fields as `string`, not `Md`, so the components wrote them into the page directly (`{block.title}`). Authors still write inline marks in them, and the marks are intended: every marked string I reviewed is code or bold emphasis.
- **Affected strings** (marked = the plain text differs once marks are removed, so marks are present):

| Field | Handwritten | Klib | Visual Notes |
|---|---|---|---|
| callout `title` | **28 strings / 23 notes** (of 1,484) | 0 / 62 | 0 / 989 |
| comparison row `label` | 1,237 / 232 notes | 16 / 5 | n/a |
| comparison column `title` | 37 / 23 | 0 | n/a |
| comparison `title` | 17 / 15 | 0 | n/a |
| comparison `rowHeader` | 0 / 250 | n/a | n/a |
| compare side `title` | 90 / 46 | 0 | 0 |
| steps item `title` | 184 / 87 | 11 / 3 | 0 |
| glossary `term` | 46 / 20 | 0 | 9 / 9 |
| glossary `tag` | 0 | n/a | 9 / 9 |
| mistake `title` | n/a | 1 / 1 (python-memory-management) | n/a |
| interview `q` (RecallCard) | n/a | 2 / 2 (python-memory-management, python-type-hints) | n/a |
| section `heading` | 0 / 5,864 | 1 / 171 (howItWorks, ConceptNoteView) | 0 / 3,875 |
| example `title` | 2 / 1,531 (note:correlated-subqueries, note:self-join) | 0 | n/a |
| note `title` | 0 / 505 | 0 / 52 | 0 / 338 |

  Comparison blocks: 408 of 1,238 handwritten grids (240 notes, 239 of them published) and 5 of 40 klib grids carried raw marks in the title, header or labels.
- **Change made:** these fields now render through the shared `Md` component: callout title, steps title, glossary term and tag, compare side titles, section heading, comparison title, rowHeader, column titles and row labels (verdict rows included), mistake title and recall question. Accessible names and attributes use `inlinePlain`: the callout aria-label, the compare `section` aria-label, the comparison `td[data-col]` (CSS prints it as `content: attr(data-col)` on narrow sheets, so backticks showed there too), the SpecFigure step status and its aria-labels, the Player status heading, and the diagram download menu labels and aria-labels.
- **Kept literal, on purpose:**
  - Output-table headers (`OutputView` `th`): these are real result column names, which can legitimately be `count(*)`.
  - The `SyntaxCallout` slot labels inside `<pre>`: a code template. No content string has marks there (0 / 178).
  - Code blocks.
- **Intentionally literal examples:** none of the target fields teaches markdown syntax. Asterisks in titles are code-like: `SELECT *`, `COUNT(*)`, `*args`, `x = x * 2`, `0 0 13 * 5`, `f(**options)`. Tokenizer change R1-2 keeps them literal (42 such title and heading strings were checked). The content that mentions backticks (day:d072 `` `` `unit price` > 3 ``, day:e165 "quoted with **backticks**") renders as intended.
- **Regression risk:** low. `Md` emits React text nodes plus `code`, `strong`, `em` and `a` only. Heading ids still come from `section.id`, not from the text. The section's accessible name comes from the `h2` text content, which has no backticks.
- **Tests:** `frontend/src/test/rendererInline.test.tsx`, groups "React renderers" and "real content renders through the tokenizer". The second group renders every comparison, callout, steps, glossary and compare block of day:d052, d060, d072, d016, guide:find-duplicates and note:self-join, and asserts that no balanced code span or bold pair is left as raw characters.
- **Status:** Fixed and verified (jsdom DOM assertions) for the files I own. **Still open** in files I may not edit (exact changes in "Changes for other owners").
- **Verification method:** vitest + Testing Library DOM/text assertions, plus a content scan. No browser run.

### R1-2: tokenizer turns code-like asterisks into italics and breaks bold that contains code (B2 edge cases)

- **Component:** `lib/vnotes/inline.ts`, which I own. It is shared by React `Md`, the SVG diagrams (`lib/vnotes/diagrams/core.ts` uses `inlineRuns` and `inlinePlain`) and the PDF.
- **Reproduction:** with the lead's original regex, which was identical to the old `Md.tsx`:
  - `HAVING COUNT(*) > 1 and COUNT(*) OVER` gave the italic `) > 1 and COUNT(`.
  - `b1*x1 + b2*x2` gave the italic `x1 + b2`.
  - `**Every aggregate except `COUNT(*)` ignores NULL values.**` gave a stray `*`, then an italic, then a literal `**`.
  - `**How would … *before* discounts?**` showed literal `**` (nesting was not supported).
  - `` `` `unit price` > 3 `` `` gave a broken code span.
- **Root cause:** emphasis had no flanking rules, so any `*…*` on a line became italic. Strong and italic bodies excluded `*`, so a code span holding `*` inside bold broke the bold. Double-backtick code spans were not supported.
- **Change made** (`inline.ts:39-56`, with the rules documented in the file header):
  1. Code spans are atomic, also inside emphasis.
  2. Emphasis follows simplified CommonMark flanking rules. An opener may not follow a letter, digit or `*`, and may not be followed by whitespace; an `*` opener also may not be followed by `*`, `)`, `]` or `}`. A closer may not follow whitespace, `(`, `[` or `{`. An `*` closer may not be followed by a letter, digit or `*`. A `**` closer may not be followed by `*`, but it may be followed by a letter, so `**A**tomicity` and `**w**ith` stay bold.
  3. One level of nesting each way: `**a *b* c**` and `*a **b** c*`.
  4. CommonMark double-backtick code spans, with one space of padding dropped.
  5. Backslash escapes for `` \` ``, `\*`, `\[` and `\]` outside code only. Inside code, backslashes stay literal (`\d+`, `"\n"`).
  6. Unclosed marks stay literal.
  7. Adjacent text tokens are merged.
- **Evidence for each decision:**
  - I ran the old and new tokenizers on all 280,927 strings. **73 strings changed, and every one is a fix:**
    - about 35 `COUNT(*)` false italics or broken bold (dataset:lab-customer, sql:q179, guide:find-duplicates, guide:left-join, guide:right-join, map:sql-roadmap, map:aggregation and others);
    - 13 Visual Notes questions with a nested italic in bold (sql:q01, q04, q08 to q23, q172);
    - 7 Visual Notes `od.unit_price*od.quantity*…` strings;
    - day:a102 (regression formula), day:d016 and note:python-functions (`*args/**kwargs`), python:ip-range-geo-index (`(a*256 + b)*256`);
    - bold containing `COUNT(*)` or `SELECT *` code (day:d036, guide:exists-vs-in, note:cloud-gcp-overview, note:moving-averages, pattern:missing-records, sql:q40, q46, q55);
    - day:d072 (double backtick).
  - My first draft also changed intraword bold (day:d060 `**A**tomicity`, note:string-functions `**w**ith`, `**Ber**glunds`) and the Visual Notes sql:q195 `'\\s+'` (a doubled backslash in prose). I removed both changes: `**` may now be followed by a letter, and `\\` is not an escape.
  - Escapes outside code: 0 uses in any corpus, so supporting them changes nothing that renders today.
  - Speed: the full corpus takes about 2.5 s, and the slowest single string 10 ms. A pathological unclosed string (60 code spans after `**`) stays under 500 ms in the test, because every alternative can match only one way.
- **Behaviour change for the lead, R2 and R4:**
  - `inlineTokens`, `inlinePlain`, `inlineRuns`, `tokensPlain` and `linkKind` keep their signatures and token shapes.
  - Output differs only in the 73 strings above, and now `*`, `` ` `` or `[` preceded by `\` render without the backslash.
  - `InlineRun` and `InlineToken` are unchanged. R2's diagram tests still pass (see the commands table).
- **Security:** no HTML is ever produced. A test renders `<b>`, `<script>`, `<i>` and `<u>` inside text, code and bold and finds no such elements. Unsafe schemes (`javascript:`, `data:`, `vbscript:`, `mailto:`, protocol-relative `//`) are flagged `unsafe`, and `Md` renders only their label.
- **Tests:** `rendererInline.test.tsx`, groups "inline tokenizer: brief cases" and "inline tokenizer: edge cases". They cover the brief's three samples, mixed bold and code, nesting, intraword bold, 15 literal-asterisk strings taken from content, code with operators, asterisks and backslashes, double backticks, escapes, malformed marks, newlines, long strings, backtracking, Unicode with `&` and `<>`, empty, null and number input, and links. Group "React Md: never injects HTML" covers the security cases.
- **Status:** Fixed and verified (unit tests plus the full-corpus diff).

### R1-3: PARKED B2s item 5, comparison grid (no label-column header; no check that cells match columns)

- **Component:** `components/klib/sheet/parts.tsx` `ComparisonGrid`. Handwritten notes use it through `KlibBlockView`, and concept notes use it too. The PDF comparison table belongs to R4 and was not audited here.
- **Re-audit:**
  - **Label-column header: already fixed before this phase (QA H5r).** `thead` always has a first `th scope="col"`, either the author's `rowHeader` or a visually hidden "Compared". A new test confirms it.
  - **Cell check: partly fixed.** `comparisonProblems()` exists. The handwritten gate (`handwrittenNotes.test.ts:105`) enforces it, so the 1,238 handwritten grids have 0 mismatches. `ComparisonGrid` only logs a DEV `console.warn`. **Klib concept notes were not gated, and one published grid is misaligned:** `content/klib/sql/sql-logical-order.ts:43` has 4 column titles ("Clause", "Logical step", "Can use SELECT aliases?", "Can use aggregates?") but 3 cells per row. On the page, each cell sat one column left of its header ("1" under "Clause") and the last column was empty. Reproduced by the content scan and in jsdom.
- **Root cause:** the author put the label column's header into `columns[0]` instead of `rowHeader`.
- **Change made:**
  - New `normalizeComparison()` (`parts.tsx:185`). When there is no `rowHeader` and every row has exactly `columns.length - 1` cells, it reads the first column title as the row header. Any other mismatch is left alone: missing cells render empty, extra cells are dropped, and `comparisonProblems` reports it.
  - `ComparisonGrid` renders the normalised block (`parts.tsx:194`).
  - Content is untouched. The cleaner source fix is in "Changes for other owners".
- **Regression risk:** low. The rule fires only on that exact shape, which no handwritten grid has (the gate requires equal counts). Today it fires on 1 of 40 klib grids.
- **Tests:**
  - Unit test of `normalizeComparison`: it applies, it does not apply when `rowHeader` is set, and it does not apply when only some rows are short.
  - Render test of the shifted grid: headers line up and `data-col` matches each cell.
  - Mismatch rendering: a short row gets an empty cell and an extra cell is not shown.
  - A scan of every klib comparison grid: no problems after normalisation.
- **Status:**
  - Label-column header: Fixed and verified.
  - Cell/column match: Fixed and verified for the React sheet.
  - The PDF table (R4) and the source-level content fix: open.
- **Verification method:** jsdom DOM assertions and a content scan. Not checked in a browser.

### R1-4: copied code contains a zero-width space (U+200B), reported by R3

- **Components:** `components/vnotes/blocks/NoteBlockView.tsx` (CodeView, around line 174) and `components/klib/sheet/parts.tsx` (CodeLine, line 20).
- **Reproduction:** render a code block whose source has an empty line (`x = 1\n\nif x >= 1:\n    pass`). Before the fix, the empty line's `<code>` contained the literal character U+200B. Selecting and copying the block put that character into the learner's code, and Python rejects it ("invalid non-printable character U+200B"). This is the known-gap test in `frontend/src/test/rendererCodeFidelity.test.tsx`, which R3 had marked `it.fails`.
- **Root cause:** both components wrote `{l === "" ? "\u200b" : null}` as a literal JSX character, only so the empty line keeps its height.
- **Affected:** every code block with an empty line, in Visual Notes, handwritten notes and Knowledge Library code boxes.
- **Change made:** I removed the character from both components. R3's CSS rules `.vn-lc:empty::before { content: "\200b" }` (`styles/vnotes.css:248`) and `.kl-ln code:empty::before` (`components/klib/sheet/sheet.css:112`) now keep the line height. They add no character to the page, so nothing extra is copied. No component file under `components/**` still contains U+200B.
- **Test:** I removed `.fails` from the known-gap test and extended it. The test now checks that the DOM text equals the source exactly and that the empty line is `:empty`, so the CSS rule applies. It does this for both `NoteBlockView` and `CodeBox`.
- **Regression risk:** low. In jsdom the line is `:empty`. I have not checked the line height in a real browser.
- **Status:** Fixed and verified (jsdom; `rendererCodeFidelity` 26/26).

## Changes for other owners (files R1 may not edit)

| File | Line | Change |
|---|---|---|
| `components/dual/sheet/HandwrittenSheet.tsx` | 45 (`Head`) | `<span>{heading}</span>` to `<span><Md md={heading} /></span>`. No handwritten heading has marks today (0 / 5,864), so this is for consistency. |
| same | 70 | `<h3 className="kl-h3">{b.example.title}</h3>` to `<h3 className="kl-h3"><Md md={b.example.title} /></h3>`. Fixes note:correlated-subqueries ("Unqualified columns: `category_id = category_id`") and note:self-join ("Why `<` and not `<>`"). |
| same | 114 | TOC: `title: s.heading` to `title: inlinePlain(s.heading)` (import from `lib/vnotes/inline`). |
| same | 132 | `{note.title}` is safe today (0 / 505 marked). Optionally use `<Md md={note.title} />` and `inlinePlain` for `document.title`, if the title is used there. |
| `components/klib/sheet/ConceptNoteView.tsx` | 147 | `{h.heading}` to `<Md md={h.heading} />`. Fixes python-context-managers "What `with` expands to". |
| same | 166 | `{ex.title}` to `<Md md={ex.title} />` (0 marked today). |
| same | 118 | `{note.title}`: same as HandwrittenSheet:132. |
| `components/klib/sheet/SheetToc.tsx` | wherever it renders `title` | Callers should pass plain text (above), or render `inlinePlain(title)` here. |
| `pages/VisualNotesPages.tsx` | 513 | TOC `{s.heading}` to `{inlinePlain(s.heading)}` (0 marked today, latent). |
| `pages/KnowledgeLibraryPages.tsx` | 459 | howItWorks `h.heading` (python-context-managers, 1 string). Use `<Md>`, and `inlinePlain` for the `key`. |
| `content/klib/sql/sql-logical-order.ts` | 44 | Move "Clause" to `rowHeader: "Clause"` and drop it from `columns`. The renderer guard then no longer fires. |
| `lib/vnotes/pdf/**` (R4) | comparison table | Apply the same `normalizeComparison` (move it to `lib/klib/types.ts` next to `comparisonProblems` if R4 needs it outside React), and print labels and titles through `inlineRuns`. HL2 item 16 lists 53 PDF row labels and column titles with backticks. |
| `components/klib/sheet/sheet.css` (R3) | 193 | `.kl-cmp tbody th { white-space: nowrap; }` stops long code labels from wrapping (lead finding, already passed to R3). |

## Files changed by R1

| File | New or pre-existing change | Change |
|---|---|---|
| `lib/vnotes/inline.ts` | new file from the lead (untracked); R1 edited it | Tokenizer hardening (R1-2) |
| `components/vnotes/blocks/NoteBlockView.tsx` | was clean | Callout, steps, glossary and compare titles through `Md`; aria-labels through `inlinePlain`; U+200B removed from empty code lines (R1-4) |
| `components/vnotes/blocks/NoteSectionView.tsx` | was clean | Heading through `Md` |
| `components/klib/sheet/parts.tsx` | was clean | ComparisonGrid labels and titles through `Md`, `data-col` through `inlinePlain`, `normalizeComparison`; MistakeCard title and RecallCard question through `Md` |
| `components/klib/sheet/SpecFigure.tsx` | was clean | Status and aria-labels through `inlinePlain` |
| `components/vnotes/Player.tsx` | was clean | `statusText` heading through `inlinePlain` |
| `components/vnotes/export/index.tsx` | was clean | Diagram menu labels through `inlinePlain` |
| `frontend/src/test/rendererInline.test.tsx` | new | 40 tests |
| `frontend/src/test/rendererCodeFidelity.test.tsx` | R3's new file; R1 edited it at the lead's request | Known-gap test for U+200B: `.fails` removed, CodeBox and `:empty` checks added (R1-4) |
| `docs/dual-format/qa/renderer/R1_REPORT.md` | new | This report |

`components/vnotes/blocks/Md.tsx` was not edited by R1; its uncommitted change is the lead's. No CSS, content, diagram, PDF, clipboard, scroll-fix or font file was touched.

## Commands run (in `frontend/`), with real results

| Command | Result |
|---|---|
| `npx vitest run src/test/rendererInline.test.tsx` | 1 file, **40 passed / 40** (final run). Earlier runs had 2 failures, both test mistakes that were then fixed: the d016 literal `f(**options)` matched my raw-mark regex, and a role query for the button name was wrong. |
| `npx vitest run src/test/vnotesBlocks.test.tsx src/test/vnotesPages.test.tsx src/test/klibSheet.test.tsx src/test/dualRenderFixes.test.ts src/test/vnotesIntegration.test.tsx src/test/dualSwitcher.test.tsx` | 6 files, **57 passed / 57** |
| `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d084\|day:a095\|note:recursive-cte\|day:d052\|day:d072"` | **57 passed**, 5,888 skipped (5,945) |
| `npx vitest run src/test/rendererCodeFidelity.test.tsx` (R3's file; it touches Md) | **26 passed / 26** |
| `npx vitest run src/test/vnotesDiagrams.test.ts src/test/klibDiagrams.test.ts src/test/rendererSvgScan.test.ts` (R2's `inlineRuns` consumers) | 3 files, **39 passed / 39** |
| `npx vitest run src/test/rendererInline.test.tsx src/test/klibSheet.test.tsx src/test/vnotesBlocks.test.tsx src/test/dualRenderFixes.test.ts` (after the last edit) | 4 files, **70 passed / 70** |
| `npx vitest run src/test/rendererCodeFidelity.test.tsx src/test/vnotesBlocks.test.tsx src/test/klibSheet.test.tsx src/test/rendererInline.test.tsx` (after R1-4) | 4 files, **86 passed / 86** |
| `npx vitest run src/test/vnotesPages.test.tsx src/test/dualRenderFixes.test.ts src/test/vnotesIntegration.test.tsx` (after R1-4) | 3 files, **34 passed / 34** |
| `npx tsc -b` | exit 0 ("TypeScript: No errors found"), run before and again after the last `parts.tsx` edit, and once more after R1-4 |
| `npx eslint` on the 8 changed source files and the test | exit 0, no findings |

## Limitations

- jsdom only. I did not check layout, wrapping or clipping in a browser. Long code labels in comparison row headers still cannot wrap until R3 changes `sheet.css:193`.
- The PDF comparison tables and the SVG tables or labels belong to R4 and R2. I checked that R2's tests still pass with the new tokenizer, but I did not audit their output.
- The titles in HandwrittenSheet and ConceptNoteView, and the page TOCs, remain plain until their owners apply the changes above.
- Emphasis rules are a documented subset of CommonMark, not full CommonMark. Examples: triple `***` is not supported, and an intraword italic such as `un*frigging*believable` stays literal. Neither occurs in content.
- Content counts are for the working tree on 2026-12-24, including notes still in review.
