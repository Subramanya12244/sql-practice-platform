# Visual Notes: Agent A notes (design system)

Branch `feature/visual-notes`, worktree `sql-practice-platform-visual-notes`. Nothing committed, pushed or deployed.
Status: complete. Every deliverable is built and tested. Open issues are listed at the end.

## What Agent A owns

| Area | Files (under `frontend/`) |
|---|---|
| Handwriting font (web) | `src/site/fonts/vn-kalam-latin-400.woff2`, `vn-kalam-latin-700.woff2`, `VN-KALAM-OFL.txt` |
| Handwriting font (PDF) | `src/site/lib/vnotes/fonts/Kalam-Regular.latin.ttf`, `Kalam-Bold.latin.ttf`, `OFL.txt` |
| Sketch primitives | `src/site/lib/vnotes/sketch/rng.ts`, `sketch/index.ts` |
| Diagram renderers | `src/site/lib/vnotes/diagrams/{index,core,metrics,grid,array,flow,mindmap,er,transform,trace,doodle}.ts` |
| Block components | `src/site/components/vnotes/blocks/{index.tsx,NoteBlockView.tsx,NoteSectionView.tsx,Md.tsx,marks.tsx,code.ts}`, `src/site/components/vnotes/Paper.tsx` |
| Styles | `src/site/styles/vnotes.css`, plus one `@import` line in `src/site/site.css` |
| Fixtures | `src/site/lib/vnotes/fixtures.ts` (`FIXTURE_NOTE` unchanged; `FIXTURE_STRESS_NOTE` appended) |
| Tests | `src/test/vnotesSketch.test.ts` (8), `vnotesDiagrams.test.ts` (21), `vnotesBlocks.test.tsx` (12), `vnotesDiagramsRegistry.test.ts` (2), helper `vnotesSvgCheck.ts` |
| Design review | `scripts/vnotes-design-review.mts` (dev only) and `docs/visual-notes/screenshots/a-*.png` (45 PNGs) |

Agent A also edited E's `src/test/vnotesPdf.test.ts`, on the coordinator's instruction, once E's three defects were fixed:
- The `KNOWN_A` allow-list is removed; `outsideMargins` is now checked directly.
- The "each customer" overlap filter is removed (`expect(sql.r.overlaps).toEqual([])`).

## Public API (names are stable; D and E build against them)

```ts
// lib/vnotes/diagrams
export interface DiagramOptions { width: number; seed: string; target: "web" | "pdf"; roughness?: number; background?: string }
export interface DiagramResult { svg: string; width: number; height: number; steps: number }
export const isDiagram: (b: NoteBlock) => b is DiagramBlock;
export function diagramTitle(block: DiagramBlock): string;
export function renderDiagram(block: DiagramBlock, opts: DiagramOptions): DiagramResult;
export const MIN_DIAGRAM_WIDTH = 280;

// lib/vnotes/sketch
export { Pen, Rng, hashSeed, mulberry32, f1, catmull, ellipseExact, type Pt };

// components/vnotes/blocks
export { NoteSectionView, groupRows, type NoteSectionViewProps,
         NoteBlockView, DiagramFigure, DiagramView, SpoilerGate, type NoteBlockViewProps,
         Md, mdNodes, linkKind, Badge, HandUnderline, BulletMark, ToneGlyph, Paper, PAPER_STYLES };
```

Additive changes (the coordinator must be told; the contract is otherwise untouched):
1. `DiagramOptions.background?: string` (optional). It paints a full-canvas rect for raster or PDF export. Without it the SVG stays transparent.
2. `NoteSectionViewProps.diagramWidth?: number` (optional). It overrides the per-layout width hint used before measurement (single 640, wide 880, two-col 420). The review script uses it for the phone-width page shots. A page could pass it when prerendering for a known narrow viewport.

## Fonts: source, licence, subset

- Source: `https://github.com/google/fonts/raw/main/ofl/kalam/`
  - `Kalam-Regular.ttf`: 427,360 B, sha256 `57cecb63d4608019371954274ae1d8c397764debd5b19d4a33c1efa4dc923c0b`
  - `Kalam-Bold.ttf`: 460,896 B, sha256 `2f6576601db015d4f6c08678120277fc8510b98c06e932ce7a6a9cbff4cbdded`
  - `OFL.txt`, `METADATA.pb` from the same folder
- Upstream: googlefonts/kalam at commit `03a4d8a33849b1ad9afdee95006bc66d2d4aed94`.
- Copyright 2014 Indian Type Foundry. Licence: SIL OFL 1.1, no Reserved Font Name, so a subset may keep the name.
- Subset: `pyftsubset` (fonttools + brotli, run in a scratch venv; no project dependency).
  - Unicodes: `U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2013-2014,U+2018-201E,U+2022,U+2026,U+2030,U+2039-203A,U+20AC,U+2122,U+2212,U+221E,U+2260,U+2264-2265`
  - woff2: `--flavor=woff2 --layout-features='kern,liga,calt' --no-hinting --desubroutinize`. Output: `vn-kalam-latin-400.woff2` 14,468 B, `vn-kalam-latin-700.woff2` 13,536 B.
  - TTF (PDF): `--layout-features='kern' --no-hinting --drop-tables+=DSIG`. Output: `Kalam-Regular.latin.ttf` 29,492 B, `Kalam-Bold.latin.ttf` 29,616 B. Internal family name is "Kalam".
- Kalam has no glyphs for `→ ← ↑ ↓ ↔ ✓ ✗ ★ ≡ ⋮`:
  - The web falls back per glyph.
  - For the PDF target, `handSafe()` maps them to ASCII (`->`, `<-`, `^`, `v`, `<->`, `v`, `x`, `*`, `=`, `:`).
  - The Inter subset also lacks `→`, so the web uses the system fallback there.
- Text measurement: `diagrams/metrics.ts` holds advance-width tables generated from the real font files. The tables cover Kalam 400/700, Inter at wght 400/700 (fontTools instancer) and DejaVu Sans / Bold for the PDF; they were produced by a scratch generator script with fontTools.
  - Mono width is 0.6 em on the web and 0.602 em in the PDF (DejaVu Sans Mono).
  - To regenerate the tables, re-run the same measurement with fontTools on those files.

## Rendering rules (contract details D and E rely on)

**Animation attributes**
- Every drawn element carries `data-vn-anim` (`stroke | text | fade | pop | mark`) and `data-vn-step` (0-based, in drawing order). `steps` in the result is the step count.
- Stroke paths carry `pathLength="1"`. Dashed strokes use `fade`, not `stroke`, because the dash array is the dash pattern.
- No element with `data-vn-anim` has its own `transform` (D's request). Translates sit on outer `<g>` wrappers without animation attributes. The diagrams test asserts this.

**Targets**
- `target: "pdf"` emits only the font names `VN Hand`, `VN Text` and `VN Mono`, with bold via `font-weight="bold"`.
- The PDF target uses presentation attributes only: no `class`, `style`, `filter`, `clipPath`, `foreignObject`, `pattern`, `marker` or `mask`. This is tested.
- `target: "web"` emits family stacks ending in a generic family.
- resvg cannot resolve those stacks, so rasterising web SVG with resvg needs a family rewrite. `forResvg()` in the review script shows how.

**Determinism and sizing**
- Output is deterministic per seed. `roughness: 0` gives exact geometry.
- Captions are never inside the SVG; `DiagramFigure` renders them in a `<figcaption>`.
- The returned `width` is never more than the requested width (doodles excepted: fixed 120×96). The registry test checks this for every real note.

## Block components

- `NoteSectionView` sets no `id`. D's page wraps the section in `#vn-<id>`. The section has `data-vn-section`, `data-layout` and `aria-labelledby="vnh-<id>"`.
- The heading text is a `data-vn-anim="text"` span. The underline is a stroke path.
- Margin notes attach to the block before them (`groupRows`). They sit in a gutter at a container width of 900 px or more, and inline below that.
- Spoilers: `SpoilerGate` shows a "Reveal solution" button and calls `onRevealSpoilers`. The button is disabled when no handler is given. Section spoilers hide the whole body.
- `DiagramView`:
  - SSR and the first client render use the width hint.
  - After mount it re-renders at the measured container width, in 20 px buckets (280..1080), and again only when the bucket changes.
  - Before measurement, a diagram keeps `min-width: min(width, 520px)` and the wrapper scrolls sideways.
  - A re-render inside `[data-vn-playing]` marks the new elements `data-vn-on` and dispatches a bubbling `vn:diagram-change` event, so D's Player can resync.
- Markdown subset (`Md`): bold, italic (not around spaced `*`), code and links.
  - Internal links use `<Link>`. External `http(s)` links get `target="_blank" rel="noopener noreferrer"`. Other schemes are dropped; raw HTML stays text.

## CSS inclusion decision (measured)

- The note pages are lazy-loaded but prerendered. The prerender template links only the entry stylesheet.
- With `import "vnotes.css"` in a component, the CSS goes to the lazy `VisualNotesPages-*.css` chunk (16,000 B / 4,023 B gzip, including D's motion CSS). Prerendered and no-JS note pages would then flash unstyled, or never be styled.
- Decision: one `@import "./styles/vnotes.css"` in `site.css`.
  - Entry CSS went from 202,314 B (35,583 B gzip) to 215,740 B (38,389 B gzip): +13.4 KB raw, +2.8 KB gzip.
  - The lazy chunk CSS is now only D's motion CSS (2,574 B / 580 B gzip).
- The font files download only on pages that use them. `VN Text` and `VN Mono` alias the site's existing Inter and JetBrains files, so nothing new downloads for them.
- Alternative, if the 2.8 KB gzip matters: have `build-site` inject the chunk CSS `<link>` into `/visual-notes/*` pages. That belongs to F or the coordinator.
- Verified with `DF_DIST=dist-site-vn-a npm run build:site`:
  - Exit 0, 1,493 pages prerendered.
  - `visual-notes/sql/q06-customers-above-average-revenue/index.html` links the entry CSS, which contains `.vn-paper` and the Kalam woff2 URLs.
  - That page has 84 inline `<svg>` and the `data-vn-section` hooks.
  - The output folder was deleted afterwards.

## Verification (2026-12-05, from `frontend/`)

- `npx tsc -b`: exit 0.
- `npx eslint` on every Agent A file: 0 errors. The script is in an ignored path.
- `npx vitest run src/test/vnotes`: 14 files, 175 passed, 1 skipped. The skipped test is C's CPython trace check, which needs python3 ≥ 3.10.
  - Agent A tests: vnotesSketch 8, vnotesDiagrams 21, vnotesBlocks 12, vnotesDiagramsRegistry 2.
  - E's vnotesPdf: 14 passed with the allow-list removed.
- `vnotesDiagramsRegistry` renders every diagram of every registry note (more than 300 notes, more than 300 diagrams, asserted) at web 360, 640 and 900 and at pdf 515. It checks three things:
  - no `<text>` leaves the canvas (real advance widths, translate offsets included);
  - no flow edge label patch overlaps a node shape;
  - the width is respected.

### E's three defects

1. **Transform output shape label drew past the width.** `drawGrid` now includes the title and footer widths in its returned width. The array meta label moves to a second line when it does not fit.
2. **q06 "each customer" label hidden under a node.** Edge labels now search candidate spots clear of every node and re-wrap narrower (134, 96, 64 px). Down layouts get label-aware gaps; skip and back edges loop on the nearer side.
3. **Stray mark left of the mindmap centre.** The sketch ellipse used per-point random radii, so its closing overlap missed the start point. Radii are now fixed per point and the loop closes on its start.

## Screenshots (`docs/visual-notes/screenshots/`)

Regenerate from `frontend/`:

```
npx vite-node --config vite.site.config.ts scripts/vnotes-design-review.mts -- --fonts <dir with Inter-400/700.ttf, JetBrainsMono-400/700.ttf>
```

- `a-doodles.png`: all 20 doodles.
- `a-fixture-flow-pdf-clean.png`: the PDF target at roughness 0.
- `a-{fixture|stress}-{section}-{i}-{type}-{760|360}.png`: every fixture and stress diagram at desk and phone width, rasterised with resvg.
- Whole pages in Playwright Firefox:
  - `a-page-fixture-1440.png`, `a-page-fixture-revealed-ruled-1440.png`, `a-page-stress-dark-grid-1440.png`
  - `a-page-fixture-390.png`, `a-page-stress-dotted-390.png`. The phone pages use `diagramWidth: 300`, the measured state; no-JS phones see the scroll fallback instead.

## Open issues (honest list)

- **Flow connectors on complex graphs.** Lines can pass close to nodes, or cross each other or an edge label, on complex graphs at phone width (e.g. `hr` employee directory at 360; q96 at 640, where the two side loops cross and one edge crosses the middle "feeds" label). Labels never sit on nodes (tested), but connector-to-node and connector-to-label crossings are not tested.
- **ER connectors on dense schemas.** They can still run behind cards; the cards are opaque, so the line is hidden, not crossed.
- **No-JS phones.** Without JS, a phone shows diagrams at the hint width in a horizontal scroller. The scroller has no `tabindex`, so axe's `scrollable-region-focusable` may flag it on no-JS pages. With JS this never happens.
- **Browser coverage.** Screenshots were taken in Firefox only. WebKit and Chromium page rendering is not checked by Agent A.
- **Script output.** `vnotes-design-review.mts` logs a harmless `useLayoutEffect` SSR warning from `MemoryRouter`.

## For D (pages and motion)

- Read the attributes as above. Pop elements never carry `transform`. Dashed strokes are `fade`.
- Listen for `vn:diagram-change` (bubbles from `.vn-svg-wrap`) to resync the Player after a resize re-render.
- Sections carry no `id`; the heading id is `vnh-<section id>`.

## For E (PDF)

- Register `Kalam-Regular.latin.ttf` and `Kalam-Bold.latin.ttf` from `src/site/lib/vnotes/fonts/` as "VN Hand" (bold = `font-weight="bold"`).
- Render with `target: "pdf"`. The SVG uses only "VN Hand", "VN Text" and "VN Mono", and `handSafe` has already mapped the glyphs Kalam lacks.
- Captions are outside the SVG.
- Pass `background` when a filled canvas is needed.

## For F (release)

- `site.css` gains one `@import` line.
- The three new font files are in `src/site/fonts/` and need no build config.
- `scripts/vnotes-design-review.mts` and the screenshot PNGs are dev artifacts. Decide whether to ship the PNGs in the repo (45 `a-*.png` files, 7.5 MB; the whole screenshots folder, shared with D and E, is 9.6 MB).
