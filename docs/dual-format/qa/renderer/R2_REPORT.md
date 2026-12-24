# R2 report: SVG and diagram renderer (renderer hardening, 2026-12-24)

Agent R2. Worktree `sql-practice-platform-dualformat`, current branch, nothing committed. Scope: `frontend/src/site/lib/vnotes/diagrams/**` and the new tests `frontend/src/test/rendererSvg*.test.ts`. Every assertion is structural: DOMParser geometry, text content and attributes. No screenshots were taken. Paths below are relative to `frontend/src/` unless stated otherwise.

## Summary

| Item | Area | Before | Now | Evidence |
|---|---|---|---|---|
| 10 (B2) | Raw backticks and `**` in diagram text | Confirmed open: 2,378 drawn strings in 208 of 505 notes held marks | **Fixed and verified** (SVG) | `rendererSvgScan.test.ts`: 2,865 diagrams × 2 targets, 0 raw marks, 0 marker leaks |
| 11 (SVG side) | `>=` and `<>` ligated in mono SVG text | Confirmed open | **Fixed and verified** (attribute level) | `rendererSvg.test.ts` "operators in code…", "mono base text…" |
| R3 gap | Mono SVG text used U+00A0 for spaces | Confirmed open | **Fixed and verified** | R3 test un-failed: `rendererCodeFidelity.test.tsx:129` passes |
| R4 a103 | "ttest_ind" × "An" overlap on PDF p8 (introduced during this work) | Regression from R2 | **Fixed and verified** | `dualQaPdfTn` for day/a103: `overlaps: []` |
| tsc | `specLayouts.ts(214)` readonly `Pt` (introduced during this work) | Red | **Fixed** | `npx tsc -b` exit 0 |
| 2 | Edge labels on nodes or stacked | Confirmed open (33 problems at HEAD) | **Confirmed open** (34; see below) | ratchet test |
| 4 | Conceptmap ignores groups | (listed open) | **Fixed and verified** (earlier fix) | tests on a fixture and on 8 real grouped conceptmaps |
| 6 | Transform ops flattened, Python indentation lost | (listed open) | **Fixed and verified** (earlier fix, H5r) | geometry test |
| 7 | Phone widths split words mid-token | Confirmed open: 119 arbitrary splits (sequence/lanes), 1,402 (tables) | **Partially fixed**: 22 and 890 | ratchet tests |
| 8 | python-modules-packages mobile: arrowheads meet, an edge crosses a group label | Confirmed open: 69 arrowhead collisions, 80 group titles struck through | **Fixed and verified**: 0 and 0 | `rendererSvg.test.ts` item 8 |

## Design: B2 in SVG (items 10, 11)

- **Opt-in encoding** (`site/lib/vnotes/diagrams/core.ts:191` `md()`). Only text that is Md goes through `md()`: node labels and sub-labels, edge labels, group, lane and actor titles, mind-map text, ER relation labels, sequence notes, trace step notes, and `table` headers and cells. If a label has no marks, `md()` returns it unchanged, so every unmarked label gives byte-identical SVG. If a label has marks, `md()` turns it into styled runs from R1's `inlineRuns()` (I did not edit it). Each run is encoded with a private-use marker in U+E100–E107 (bits: 1 = code, 2 = strong, 4 = em). `md()` is idempotent. `joinStyled()` (`core.ts:199`) joins drawable strings without one part's style leaking into the next.
- **Code stays literal by default.** Nothing parses markdown except `md()`. Code and data never pass through it: transform ops, trace code and variables, arrays, ER table and column names, dtypes and DataFrame cells. The opt-in matters because the op `COUNT(*), COUNT(*) FILTER (…)` in lesson:aggregates would otherwise become italic.
- **Measure, wrap and draw decode runs**:
  - `Ctx.measure` measures each run in its own face: code is mono at 0.9× in hand or text labels and 1× in mono, and strong is bold.
  - `Ctx.wrap` → `wrapRuns()` (`core.ts:123`) wraps on visible characters. A word can span several runs (`` `COUNT(*)`, ``), a space between words keeps the style both sides share, and every line keeps the styling of its runs.
  - `Ctx.longestWord` (`core.ts:298`) replaces the per-word measure on raw labels.
  - `Ctx.text` → `runSpans()` (`core.ts:322`) emits one `<tspan>` per run. Every tspan names its `font-family`, because `pdf/fonts.ts` analyses each `text`/`tspan` on its own. A code run gets `class="vn-svg-code"`, the mono family, `style="font-variant-ligatures:none;font-feature-settings:'liga' 0,'calt' 0"` and a font size when it is scaled. A strong run gets `font-weight="bold"` and an em run gets `font-style="italic"`. Text is escaped with the existing `esc()`. No markup string is injected.
- **Accessible text stays plain.** `plain()` is now `inlinePlain()` (`core.ts:162`). The old regex turned `2 ** 3 ** 2` into `2 3 2`. `<title>`, `aria-label` and `<desc>` use it: `flowTitle`, `mindmapTitle`, the table title (`index.ts:57`) and `specDescription`. `renderDiagramSpec` builds `title`, `desc` and `stepList` from the source spec and draws from `drawableSpec()` (`spec.ts:173`).
- **Literal content stays literal.** I scanned every string that a handwritten diagram draws. Only one string contained an em mark, and it was a code op that is now never parsed. These all stay literal under R1's tokenizer and have tests: `**` (d003 node), `2 ** 3 ** 2`, `wrapper(*args, **kwargs)` (d027, python-functions), `password: ***`, `**********23`, `log: de****ey`, `1.0 * 2 ** n`, `sleep base * 2**attempt`, `COUNT(*)` and `SELECT *`.
- **Mono base text** (tables, code lines) gets the no-ligature style as well. In the CSS palette it is merged into the single existing `style` attribute (tested).
- **Mono spaces (R3 gap).** Spaces in mono text stay U+0020; U+00A0 is no longer used. Tspan-free mono `<text>` elements (code lines, table cells) keep runs of spaces with `xml:space="preserve"` plus `white-space:pre` (`MONO_STYLE`, `core.ts:226`). Text that contains tspans gets the no-ligature style only and no `xml:space` (`core.ts:356`). Reason: in svg-to-pdfkit, a preserved `<text>` that contains tspans misplaced its runs. That caused R4's a103 p8 overlap: "ttest_ind" was drawn over the next column. I reproduced the overlap with R4's test and showed that removing `xml:space` from styled text clears it. Wrapped styled lines only ever hold single spaces, so nothing is lost.
- **Hard breaks (item 7).** `breakAt()` (`core.ts:66`) breaks a word that is wider than the line after punctuation `_ / . , ( [ { = & ? : ; -` or at a lower→upper case change, when that point is in the second half of the fit. Otherwise it falls back to a character break. `Ctx.fit()` (`core.ts:306`) shrinks a label in 0.5 px steps, down to a floor, until its widest word fits.

### Content counts (pre-change scan of drawn fields in the 505 handwritten note files)
Of the 505 note files, 208 had 2,378 drawn strings containing a backtick or `**`. By field:

| Field | Strings |
|---|---|
| table cells | 2,276 |
| trace step notes (already stripped by the old `plain()`) | 72 |
| table headers | 8 |
| flow node sub-labels | 8 |
| flow node labels | 7 |
| transform operand cells | 2 |
| timeline sub-labels | 2 |
| transform op (stays literal) | 1 |
| edge label | 1 |
| architecture sub-label | 1 |

After the change, at web 360 px: 323 diagrams draw styled runs, with 3,889 code tspans and 90 bold tspans.

## Re-audit of PARKED items

### Item 2: SVG edge labels (Confirmed open)
- **Reproduction:** `rendererSvg.test.ts` "R2 item 2". It covers every flow-like diagram in the handwritten notes (flow, conceptmap and state specs, and flow blocks) at web 300, web 760 and PDF 515: 3,627 renders. Each render runs the existing `flowLabelProblems` check (label patch on a node, or off the canvas) plus a new check for two label patches stacked on each other.
- **Result:** 34 problems.
  - Most are a label overlapping a node: d002 "re-stick", python-functions "3rd call", a114, a129, d074, map:window-functions and others.
  - 5 are stacked pairs: a114 ×2, a129, date-functions-postgresql ×2. A sixth stacked pair, python-oop "Order(...) → instance" over "Order(...)", is one of the 34.
  - The pre-R2 engine (HEAD files, run through the same test from a temporary copy that I have deleted) gives the same list of 33. The one extra is d053 at web 300: "LAST_VALUE = own" now breaks as "LAST_" / "VALUE" (`breakAt`), and its narrower patch lands on a node.
- **Root cause:** label placement in `flow.ts` (around line 317) searches a fixed set of spots near the curve's middle. On narrow sheets no clear spot exists.
- **python-api-integration:** did not appear in this check at these widths.
- **Status:** Confirmed open. The test is a ratchet (≤ 34). Edges routed through other nodes is item 13, which I did not re-audit.

### Item 4: conceptmap groups (Fixed and verified, by an earlier fix)
- **Implementation:** `spec.ts:187` sends a conceptmap whose nodes declare groups to `drawArchitecture`, which draws zone frames.
- **Tests:** a fixture conceptmap at 300 and 760 draws both group wrappers (frame and title). All 8 grouped conceptmaps in the handwritten notes draw every group they use.

### Item 6: transform ops (Fixed and verified, by an earlier fix)
- **Implementation:** `transform.ts` `opLayout()` (QA H5r day:d011) keeps line breaks and leading indentation.
- **Test:** a two-line Python op at 300 and 900 renders the body as its own `<text>`, more than 20 px right of the header line and below it. The one multi-line op in the content renders one line per source line.
- **d011:** it has no multi-line op today (its ops are single calls such as `enumerate(names, 1)`).

### Item 7: phone widths (Partially fixed)
- **Metric:** a drawn fragment that cuts a source word between two letters or digits of the same token. Cuts after punctuation or at a camel-case boundary are not counted.

| | HEAD | Now |
|---|---|---|
| Sequence and lanes at 300/342 px (138 renders) | 119 | 22 |
| Tables at 300 px (7,829 cells) | 1,402 | 890 |

- **Changes:**
  - Actor, lane and sequence-message labels shrink to fit before breaking: headers down to 10.5 px, messages down to 10 px (`specLayouts.ts:272, 388, 406`).
  - Node labels in sequence, lanes and architecture shrink to 12 px, and sub-labels to 9.5 px (`measureNode`, `specLayouts.ts:33`; `Box` carries the sizes).
  - `breakAt()` for the remaining hard breaks.
- **What remains:** tokens wider than a column even at the floor size, for example `/orders?page=3&page_size=50`, `up_for_reschedule` and `customers` in a 4-lane note:airflow-dependencies at 300 px.
- **Tables:** hard breaks in tables are by design (columns shrink to 4 characters, and nothing is clipped).
- **Tests:** ratchets ≤ 22 and ≤ 890.

### Item 8: python-modules-packages, mobile architecture (Fixed and verified)
- **Arrowheads:**
  - Root cause: `straight()` ends every top-entering edge at the exact top-centre of its target, so cli→extract and dag→extract shared one tip (distance 0 px at 300, 342 and 760).
  - Fix: `spreadEntries()` (`specLayouts.ts:194`) spreads edges that enter the same side of the same box evenly along that side, in source order. The last control point moves with the end point, so the curve keeps its shape.
  - Result: python-modules-packages tips are ≥ 10 px apart at every width, and collisions across every architecture diagram went from 69 to 0.
- **Group label:**
  - Root cause: zone titles were drawn under the edges.
  - Fix: the title is drawn after the edges, on a paper patch (`rect rx="2"`, in a second `<g data-kl-id="<group>">`, `specLayouts.ts:521`). An edge entering the zone now passes under the title instead of striking through it.
  - Result: edges drawn over a title went from 3/2 (python-modules-packages at 300/342) and 80 (all grouped architecture renders) to 0. 87 crossings now pass under a patched title.
- **Limitation:** the edge still physically crosses the title area.

## Files changed (all mine; `git diff --stat`: 10 files, +353 −79)
- `site/lib/vnotes/diagrams/core.ts`: run encoding, `md`, `plain`, `wrapRuns`, `runWords`, `breakAt`, `fit`, `longestWord`, tspans, mono style.
- `flow.ts`, `spec.ts`, `specLayouts.ts`, `mindmap.ts`, `er.ts`, `grid.ts` (the `md` flag on `GridSpec`), `transform.ts` (`tableSpec` sets `md: true`), `trace.ts`, `index.ts`.
- New tests: `test/rendererSvg.test.ts` (37 tests) and `test/rendererSvgScan.test.ts` (1 test, whole content).
- At the coordinator's request, in R3's file: `test/rendererCodeFidelity.test.tsx:129`, `.fails` removed from "SVG mono text keeps ordinary spaces".
- The temporary baseline copy (`lib/vnotes/r2base_tmp/`, `test/rendererSvgBaseTmp.test.ts`) and the generated `qa/tn/r2-check-static.json` and `qa/tn/r2-a103-pdf.json` were deleted.

## Output contract changes (for R4 / `pdf/diagramExport.ts`)
- A `<text>` whose label has marks now contains `<tspan>` children. Each tspan carries `font-family`, and optionally `font-size`, `font-weight="bold"`, `font-style="italic"`, `class="vn-svg-code"` and `style`. `standaloneSvg` already rewrites every `font-family` attribute, and `fonts.ts` analyse already reads tspans.
- Mono `<text>` elements carry `style` (MONO_STYLE or NO_LIGATURES) and, when they have no tspans, `xml:space="preserve"`.
- Architecture group titles are a second wrapper with the same `data-kl-id`, drawn after the edges.
- `class="vn-svg-code"` has no CSS. The header of `core.ts` says appearance uses presentation attributes only; the class is a hook.

## Requests for other owners
- **Lead / R1 (`lib/dual/toVisualNote.ts:64`, `lib/vnotes/types.ts`):** example-output tables become `TableBlock`, so their string cells are now parsed as Md. The scan found 0 such cells with a backtick or asterisk today. A real query value like `*a*` would still render italic. Suggested change: an optional `literal?: true` on `TableBlock`, set by `toVisualNote` for outputs, with `tableSpec` passing `md: !b.literal`.
- **R4 (PDF fonts):** PDFKit's `font.encode()` applies fontkit's default features, including `liga` and `calt`. If the PDF mono face ever ligates `>=`, the SVG style will not stop it in the PDF. With a DejaVu Sans Mono–type face this is moot.

## Commands and real results (machine heavily loaded; targeted files only)
- `npx vitest run src/test/rendererSvg.test.ts src/test/rendererSvgScan.test.ts src/test/rendererCodeFidelity.test.tsx src/test/vnotesDiagrams.test.ts src/test/klibDiagrams.test.ts src/test/dualRenderFixes.test.ts src/test/vnotesSketch.test.ts src/test/vnotesPdf.test.ts`: 8 files, **134 passed**.
- `npx vitest run src/test/vnotesDiagramsRegistry.test.ts`: **2 passed**.
- `TN_LABEL=r2-check TN_IDS=day/a095,day/e147,note/recursive-cte npx vitest run src/test/dualQaStaticTn.test.ts`: **4 passed**. 0 broken ids, 0 crowded. The longLines warnings are content warnings (a095 `=SUMIFS(…)` label, 74 characters; e147 `information_schema.columns`). The JSON was deleted.
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a095|day:e151|day:d084"`: **30 passed**, 5,915 skipped.
- `TN_LABEL=r2-a103 TN_IDS=day/a103 npx vitest run src/test/dualQaPdfTn.test.ts`: **2 passed**, `overlaps: []` (it was `["p8: \"ttest_ind\" × \"An\"", "p8: \",\" × \"object\""]` before the fix). The JSON was deleted.
- `npx tsc -b`: exit 0, no output.
- `npx eslint src/site/lib/vnotes/diagrams/ src/test/rendererSvg.test.ts src/test/rendererSvgScan.test.ts src/test/rendererCodeFidelity.test.tsx`: exit 0.

## Limitations
- Pixel appearance is not verified: no screenshots were allowed. That covers tspan baseline alignment of the 0.9× mono code runs inside hand labels, label weight in Kalam, the look of the paper patch under group titles, and the readability of shrunk lane headers. A separately authorized manual review is recommended.
- Ligature suppression is verified only at the attribute level (`font-variant-ligatures:none` present, DOM text `>=`). How a real browser shapes the glyphs is not verified.
- Multiple consecutive spaces inside a code run within a styled label collapse to one (styled text has no `xml:space`). Plain mono text keeps them.
- Items 2 and 7 stay open; they are covered by ratchet tests. Item 13 (edges routed through other nodes) was not re-audited.
- Only handwritten-note content was scanned for marks. Printed Visual Notes and Knowledge Library diagrams use the same engine and pass `vnotesDiagramsRegistry` and `klibDiagrams`.
