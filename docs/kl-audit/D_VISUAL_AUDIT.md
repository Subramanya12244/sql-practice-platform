# D — Visual design audit (Knowledge Library, stage 1)

Read-only audit of worktree `feature/knowledge-library` (base main 2df7715). All paths are relative to `frontend/src/site/` unless they start with `frontend/` or `docs/`.
Bundle sizes come from the newest sibling build (`../sql-practice-platform-sqlnext/frontend/dist-site/assets`, release-2 code). They are approximate: raw bytes / gzip bytes.

## 0. Headline

- The Visual Notes stack is already the right engine for Concept Notes. It has a structured block schema (`lib/vnotes/types.ts:47-127`), pure seeded hand-drawn SVG primitives, diagram renderers that output one SVG string for web, PDF and PNG, a Player, and a pdfmake worker with book and ZIP export through lazy `fflate`.
- Gap 1: vnotes ignores Theme Studio by design. Every colour is a fixed hex on an always-light sheet (`styles/vnotes.css:5-8`, `:48-62`). No vnotes file references `--color-*`, `data-df-theme-id` or `useTheme`.
- Gap 2: there is no lane, sequence, architecture or labelled-edge concept-map renderer. API lifecycle, Kafka and batch-vs-stream need these.
- Gap 3: screen and PDF use different body and code faces (Inter/JetBrains on screen, DejaVu in the PDF).
- Gap 4: `/study-notes` is a second, separate PDF system. It uses a generic slate/teal palette. Do not extend it.

## 1. Inventory of reusable visual building blocks

| Piece | Path | API shape | SSR-safe | Weight | Reads theme tokens |
|---|---|---|---|---|---|
| Sketch pen | `lib/vnotes/sketch/index.ts:28-296` (+ `rng.ts`) | `new Pen(seed, {roughness})` returns path `d` strings: `line, polyline, curve, bezier, head, arrow({bend,head}), arrowBezier, box, boxFill, roundedBox, ellipse, diamond, cylinder, underline, wavy, highlight, bracket, hbracket, check, cross, badge, star` (lines 42-284) | Yes. Pure and deterministic (`:2-8`) | 313 LOC, inside the VisualNotesPages chunk | No. Geometry only, so the caller picks the colour |
| Diagram renderers | `lib/vnotes/diagrams/index.ts:60-84`; `flow.ts`, `mindmap.ts`, `er.ts`, `grid.ts` (table/dataframe), `array.ts`, `transform.ts`, `trace.ts`, `doodle.ts` | `renderDiagram(block, {width, seed, target:"web"\|"pdf", roughness?, background?})` returns `{svg, width, height, steps}` (`:24-36`). `diagramTitle(block)` gives an accessible summary (`:46-58`) | Yes. String output, no DOM | ~1.8k LOC. VisualNotesPages chunk 113 KB / 40 KB gz in total | No. Fixed `INK` hex as presentation attributes (`core.ts:5-6,17-24`) |
| Drawing context | `lib/vnotes/diagrams/core.ts:105-188` | `Ctx` measures text with real font metrics per target (`textWidth`, `wrap`, `:44-80`). It stamps `data-vn-anim`/`data-vn-step` and `pathLength=1`. `svgRoot` writes `<title>` and `aria-label` (`:183-188`) | Yes | — | No |
| Flow layout | `lib/vnotes/diagrams/flow.ts:1-8` | Layered layout, `direction right\|down`, wraps into bands. Shapes: box, pill, diamond, db, note. Edges: label, dashed, tone | Yes | 372 LOC | No |
| Ink palette | `lib/vnotes/ink.ts:11-26` | `INK[tone] = {ink, wash, label, glyph, dash}`, plus `TIP`, `PAPER`, `VN_FONTS`. Each colour also has a grayscale cue (label, glyph or dash) | Yes | tiny | No (fixed) |
| HTML blocks | `components/vnotes/blocks/NoteBlockView.tsx` (prose, bullets, callout `:69`, margin `:78`, code + annotations `:166`, steps, glossary, compare `:122`, diagrams `:199-245`), `NoteSectionView.tsx`, `marks.tsx` (HandUnderline, Badge, BulletMark, ToneGlyph, MarginArrow) | `<NoteBlockView block noteId sectionId index width? revealSpoilers?>`. Tone is passed as `--vn-i`/`--vn-w` inline vars (`:26-29`) | Yes. Diagrams render at a width hint, then re-render at the measured width (`:210-231`) | in chunk | No |
| Paper | `components/vnotes/Paper.tsx:12-19`, `styles/vnotes.css:48-96` | `<Paper style="plain\|ruled\|dotted\|grid">`. Container queries for the gutter and margin notes (`vnotes.css:138-147`) | Yes. The CSS is in the entry stylesheet | vnotes.css 344 LOC | No. Sheet stays `#fffefb` in dark mode (`Paper.tsx:2`) |
| Player + timeline | `components/vnotes/Player.tsx`, `lib/vnotes/playback.ts:1-40`, `styles/vnotes-motion.css` | Reads `[data-vn-anim]` in DOM order and the SVG `data-vn-step`. TIMING table (`playback.ts:17-28`). Kinds: stroke, text, pop, mark, fade | Yes. Server render sees the reduced config, so nothing is hidden (`Player.tsx:91-93`) | lazy | Uses `useMotionConfig` (speedScale, reduced) |
| Export: SVG/PNG | `lib/vnotes/pdf/diagramExport.ts:1-5` | Standalone SVG, or PNG via canvas at 2x with Kalam as a data URI | Browser only (PNG) | lazy | No |
| /visual playback kit | `components/visual/Playback.tsx:6-64`, `lib/visual/playback.ts` | `usePlayback(n)`, `<PlaybackBar pb labels>` (Space, arrows, Home, End; range scrubber with `aria-valuetext`), `<VisualShell left right bottom>`, `<ProvenanceBadge p="executed\|parsed\|plan\|estimated\|conceptual\|simulated">` (`playback.ts:5,52-59`) | Yes | small | Yes. Tailwind tokens (`text-ink`, `bg-surface-soft`, `accent-[rgb(var(--color-accent))]`) |
| Simulators (pure) | `lib/visual/apiSim.ts` (frames: request, auth, response, parse, retry, wait, page), `lib/visual/etlSim.ts` (STAGES `:19-20`, `applyScd2 :172`, `applyCdc :190`, `runDag :205`), `lib/lab/dag.ts` | Deterministic frame lists on a virtual clock | Yes | 220 / 218 LOC | n/a (data) |
| SQL row flow | `lib/visual/rowFlow.ts` (FrameKind `:112`: scan, join, filter, group, aggregate, …), `components/visual/RowFlow.tsx`, `classic/*` (windows, aggregate, explain/logical) | Board, cards and tone lanes from real query results | client (needs PGlite) | rowFlow chunk 21 KB raw | Yes (tokens) |
| Python trace | `lib/visual/pyTrace.ts` (events include `yield` `:136`; generator state `:402`), `components/visual/PyScene.tsx`, `PythonTimeMachine.tsx` (`MemoryDiagram :93-122`) | Real Pyodide trace | client | PythonTimeMachine 81 KB / 24.5 KB gz | Yes (tokens) |
| Mermaid | `lib/mermaid.ts:1-40`, used by `components/Markdown.tsx`; `mermaid` blocks in ~120 content `.md` files | Lazy browser render. Theme is `dark` or `neutral` only (`:9-12`) | No. Client-only; the SVG is missing from prerendered HTML and from PDFs | mermaid.core 618 KB / 145 KB gz | No (only the dark class) |
| Code highlight | `components/vnotes/blocks/code.ts` (keywords bold, comments italic; colour stays reserved for meaning, `:1-4`); `lib/notes/highlight.ts` (PDF token runs: kw, fn, str, num, com) | `tokenize(lang, code)` / `highlight()` | Yes | tiny | No |
| Study-notes SVG | `lib/notes/svg.ts` (schema, flow, outline, pipeline) | Strings with `THEMES.light/dark` (`:14-17`) | Yes | — | No. Tailwind slate/teal hex |
| xyflow | `components/lab/DagWorkspace.tsx:1-3`, `SchemaFlow.tsx` | React Flow canvas | No (client) | heavy | Partly (Tailwind classes) |

## 2. Theme Studio, dark mode, motion

**Colours.** `lib/theme/apply.ts` is the only writer (`:9`). It sets `html.dark`/`html.light`, `color-scheme`, `data-theme="dark|light"` and `data-df-theme-id`. It writes one `<style id="df-theme-vars">` with `html:root:root{…}` (`:27-45`, `:64-91`). Colour values are `R G B` triples, used as `rgb(var(--x) / a)` (`styles/tokens.css:8`).
- Variables (default values: `site.css:19-64` light, `:70-112` dark; derived: `lib/theme/derive.ts:253-300`):
  - surfaces: `--color-surface`, `-raised`, `-overlay`, `-soft`
  - borders: `--color-border`, `-border-strong` (hex/rgba)
  - accent and brand: `--color-accent`, `-accent-muted`, `--color-secondary`, `--color-steel`, `--color-hot`, `--color-brand`, `--color-mark`, `--color-on-accent`
  - status: `--color-success`, `warn`, `danger`, `info`
  - text: `--color-ink`, `ink-muted`, `ink-faint`
  - Studio additions: `--color-cta`, `--color-on-cta`, `--color-focus`, `--color-selected`, `--color-code-{bg,fg,keyword,string,number,comment}` (`tokens.css:13-41`)
  - other: `--bg`, `--shadow-*`, `--chart-*`
- Built-in presets (`lib/theme/types.ts:49`): original (light and dark), arctic-light, ocean-dark, forest-technical, minimal-light, midnight, forge-ember. Storage keys: `sqlp.themeStudio.v1` (prefs) and `sqlp.themeStudio.css` (pre-paint cache) (`types.ts:4-8`).

**Fonts.** `--font-heading`, `--font-body`, `--font-code`, `--font-scale`, `--code-size`, `--font-weight-{heading,body,code}` (`tokens.css:43-58`, `derive.ts:230-242`). Choices come from `FONT_CATALOG` (`lib/theme/fonts.ts:34-51`): only self-hosted or system stacks, and no handwriting face. Prefs live inside `ThemePrefs.fonts` (`types.ts:68`). `whenFontReady()` is in `fontLoader.ts:9`.

**vnotes today.**
- Fully fixed: sheet, inks and fonts (`--vn-*` in `vnotes.css:48-62`). `VN Text` and `VN Mono` are aliases of the Inter and JetBrains files (`:29-45`), so a Theme Studio font change does not reach note body or code.
- The only dark-mode adjustment is the sheet shadow (`vnotes.css:75`). The sheet against `#11100f` is 18.9:1, which reads as a glaring white slab on dark presets.
- Print: plain white, no pattern (`vnotes.css:336-344`).

**Motion.**
- `lib/motion-studio` mirrors config on `<html>`: `data-df-motion="reduce|full"`, `data-df-profile`, `data-df-speed`, `data-df-fx-*`, `--motion-scale` (`types.ts:54-60`, `rootSync.ts:17-27`).
- Effective reduced = OS `prefers-reduced-motion` OR profile "reduced" OR low-end device (`types.ts:9`, `env.ts:8-30`, `lib/anim/motionGate.ts:1-9`).
- vnotes is double-guarded:
  - every hidden or animated state sits under `@media (prefers-reduced-motion: no-preference)` with `html:not([data-df-motion="reduce"]) [data-vn-playing]` (`vnotes-motion.css:20-55`);
  - the Player builds no timeline when reduced (`playback.ts:12`, `Player.tsx:93,124`).
- Hiding is visual only (clip-path, opacity), so content stays in the accessibility tree (`vnotes-motion.css:8`).
- `/visual/*` playback never auto-plays by itself (`Playback.tsx:5`). Frame changes are state swaps, not animation.

## 3. Owner's concepts mapped to existing visuals

| Concept | Existing | Route | Status |
|---|---|---|---|
| SQL joins (inner/left/right/full) | `rowFlow.ts:214,290` (matched/unmatched lanes), `classic/explain/logical.ts:10` (JOIN_MEANING) | `/query-visualizer` | Partial. Works only on the learner's query; no standalone concept explainer with two tiny tables |
| GROUP BY / aggregates | `rowFlow.ts:307-349` (buckets collapse), `classic/aggregate.ts` | `/query-visualizer` | Good, but query-driven |
| Window functions | `classic/windows.ts:1-5` (real PG values on a board). The new RowFlow only shows text (`rowFlow.ts:531`) | `/query-visualizer` (classic mode) | Partial. No partition, frame or `ROWS BETWEEN` picture |
| Logical processing order | `classic/explain/logical.ts:1-5`, ClassicPipelineView; `lib/notes` query flow | `/query-visualizer`, `/study-notes` | Present, query-driven. Missing: a static, canonical FROM→…→LIMIT strip for notes |
| Set ops | `components/visual/SetOpView.tsx` | `/query-visualizer` | Good |
| Python references / aliasing | `PythonTimeMachine.tsx:93-122` MemoryDiagram, preset "List aliasing" (`pages/VisualPages.tsx:72`) | `/visual/python` | Partial. Text lists with "→" glyphs and no box-and-pointer drawing |
| Python stack frames / recursion | `PyScene.tsx:156` (call-stack chips), preset "Recursion" | `/visual/python` | Partial (chips, not stacked frames) |
| Generators | trace `yield` events + generator state (`pyTrace.ts:136,402`), preset (`VisualPages.tsx:75`) | `/visual/python` | Partial. No suspended-frame or `next()` handoff picture |
| API lifecycle, auth (401/403), pagination (offset/cursor), retries/backoff/429/timeout | `lib/visual/apiSim.ts:25`, `components/visual/ApiStudio.tsx` | `/visual/api` | Behaviour complete. Visually it is text cards (no client↔server sequence diagram) |
| ETL stages, watermark, dedupe, quarantine, retries, DLQ | `etlSim.ts`, `EtlPlayback.tsx:18-88` | `/visual/etl` | Good behaviour; the stage strip is chips |
| SCD2, CDC | `etlSim.ts:172,190` | `/visual/etl` | Present (before/after tables) |
| Airflow-style DAG | `EtlPlayback.tsx:104-111` (text list), `components/lab/DagWorkspace.tsx` + `lib/lab/dag.ts` (xyflow, schedule, retries) | `/visual/etl`, `/lab/pipeline` | Present. The `/visual` view is not a graph |
| Data quality | etl validate/quarantine; `lib/dataQuality.ts`, `lib/lab/dqContent.ts` | `/visual/etl`, `/lab` | Partial (rules exist; no "checks gate" diagram) |
| Batch vs stream | — (only batch upsert text in `lib/lab/deContent.ts:9-14`) | — | **Missing** |
| Kafka (topics, partitions, offsets, consumer groups) | — | — | **Missing** |

## 4. PDF pipelines

| | Visual Notes (`lib/vnotes/pdf/*`) | Study notes (`lib/notes/*`) |
|---|---|---|
| Engine | pdfmake in a module worker (`pdf.worker.ts`, `index.ts:24-60`). Vector SVG through pdfmake `svg` nodes, using the same `renderDiagram(target:"pdf")` (`doc.ts:14-15,241-267`) | pdfmake in a worker (`lib/notes/pdf.worker.ts`). SVG from `lib/notes/svg.ts` |
| Layout | A4, margins 48/64/56 (`doc.ts:27-36`). A heading never ends a page. Diagrams: fit, move whole, own page if scale ≥ 0.6, else split into bands or landscape (`doc.ts:5-16`). Code wraps with ↪ (uses `notes/layout.chunkCode`) | A4, margins 40/52/46 (`layout.ts:20-24`). Same pagination ideas, separate code |
| Fonts | `VN Text`→DejaVuSans, `VN Mono`→DejaVuSansMono (core subsets ~42-64 KB, full set only when a glyph needs it), `VN Hand`→Kalam TTF (29 KB) (`pdf/fonts.ts:4-9`). Fetched and kept in Cache API (`pdf.worker.ts:28-50`) | DejaVu core/full tiers (`lib/notes/fonts.ts`) |
| Page numbers | Always: running header with the note and section on that page, footer "Page X of Y" (`doc.ts:539-551`). Collections get a cover and contents | Optional `x / y`, date, branding, cover and TOC (`layout.ts:262-280`). Optional dark page fill |
| Combined / ZIP | `buildStudyBook` splits into parts of ≤40 notes (`index.ts:216`, `MAX_NOTES_PER_PDF doc.ts:33`). `buildNotesZip` streams stored entries through lazy `import("fflate")` (`index.ts:248-296`) | single PDF |
| Weight | pdfmake 1.36 MB / 582 KB gz, worker-only; `fflate` 0.8.2 is already a dependency (`frontend/package.json`) | same pdfmake |

**Consistency gaps.**
1. The body face differs between screen and PDF: Inter vs DejaVu, JetBrains vs DejaVu Mono. pdfkit cannot embed woff2, so the fix is to add OFL TTF subsets of Inter and JetBrains Mono to `lib/notes/fonts/` and map `VN Text`/`VN Mono` to them. Keep DejaVu for the full-glyph tier.
2. `lib/vnotes/pdf/sketch.ts:1-20` duplicates its own RNG instead of using `sketch/`, so badge and underline wobble can drift from the web.
3. Mermaid diagrams cannot reach any PDF. Concept notes must not depend on mermaid.

**Recommendation.**
- Add `NoteKind "concept"` (or a sibling schema that reuses `NoteBlock`) so concept notes go through `buildDocDefinition` unchanged.
- Add each new block type to `doc.ts` once; screen and PDF then share the SVG renderers.
- Combined PDF and ZIP come free from `buildStudyBook`/`buildNotesZip`. They need only a concept provider in `registry.ts`.
- No new dependencies are needed. Do not use print CSS, `html-to-image`, canvas raster, jsPDF or pdf-lib.

## 5. Accessibility in vnotes

**Already good.**
- Every diagram SVG has `role="img"`, `aria-label` and `<title>` from `diagramTitle()` (`core.ts:183-188`, `diagrams/index.ts:45-58`).
- Marks are `aria-hidden`, and their meaning always repeats in text (`marks.tsx:1-4`).
- Callouts are `<aside aria-label="definition: …">` (`NoteBlockView.tsx:69`). Code blocks are `role="group"` with a line and annotation count; line numbers are `aria-hidden` (`:166-172`).
- The unmeasured diagram wrapper is focusable until it fits (`:218-241`).
- Player: `role="group"` plus a label that explains the keys; Space, ←, → work (`Player.tsx:250-267`); there is an `aria-live` status (`:308`), every button has a label, and the reduced state is announced (`:68`).
- Grayscale cues: label, glyph or dash per tone (`ink.ts:2-5`).

**Gaps.**
- (a) No `<desc>` and no data alternative. A flow or ER diagram exposes only its one-paragraph title. Concept diagrams need a `<desc>` or a visually hidden ordered list of steps and edges.
- (b) Text drawn inside the SVG has no reading order beyond the title.
- (c) `/visual` tabs use `role="tab"` without `tabpanel`, `aria-controls` or arrow-key roving (`ApiStudio.tsx:54-58`, `EtlPlayback.tsx:118`).
- (d) `MemoryDiagram` puts `aria-label` on a role-less `div` (`PythonTimeMachine.tsx:97`), so assistive tech ignores the label.

**Contrast** (computed on sheet `#fffefb`; text inks are also checked on their own wash):

| Ink | On sheet | On wash |
|---|---|---|
| graphite | 14.2 | 12.6 |
| definition `#1d5fa6` | 6.4 | 5.6 |
| result `#237a4b` | 5.3 | 4.7 |
| warning `#b4500e` | 5.1 | 4.6 |
| advanced `#6a3d9a` | 7.6 | 6.5 |
| MUTED `#55555b` | 7.3 | — |
| graphite on highlighter | 11.3 | — |

All text inks pass AA. `FAINT #b9bcc4` is 1.9:1, so it must stay rule/stroke-only, as `core.ts:20` says. Ruled lines are 1.3:1 (decorative, fine).
- The study-notes light theme draws `faint #94a3b8` text (2.6:1) at 6–7 pt (`lib/notes/svg.ts:97,163,188,269`). That fails AA; do not copy it.
- vnotes has no dark sheet at all. If one is added, each ink needs a dark twin at ≥ 4.5:1.

## 6. Proposed Concept Notes component set

**Principles.**
- Data in, SVG/HTML out.
- Every visual component is a pure `render*(spec, {width, seed, target, palette})` → `{svg, width, height, steps}`, plus a thin React wrapper.
- No component reads the DOM to draw.
- Everything uses the `Pen` and `Ctx` from `lib/vnotes`.

**Palette layer (new, small).** Replace the hard-coded hex in `Ctx` with `ctx.color(role)`.
- Roles: sheet, rule, graphite, muted, faint, definition, result, warning, advanced, highlight, codeBg.
- `target:"pdf"` resolves roles to the `ink.ts` hex (print stays fixed and light).
- `target:"web"` emits `style="stroke:var(--kl-<role>,#hex)"` (with a hex fallback), so CSS can swap the set. Before choosing this over attribute `fill="var()"`, run a spike on resvg PNG export and Safari.
- CSS defines `--kl-*` on `.vn-paper`. A `[data-kl-sheet="dark"]` variant ("slate sheet") is used when `html.dark` and the learner opts in.
- The sheet chrome (border, focus ring, links, selection) uses site tokens: `--color-border-strong`, `--color-focus`, `--color-accent`.
- Semantic tone colours do **not** follow a theme's primary: meaning must stay constant (`types.ts:29-35`).
- Fonts: HTML prose uses `var(--font-body)` and code uses `var(--font-code)`, so Theme Studio applies. SVG text keeps the measured `VN *` faces, because `Ctx.textWidth` depends on known metrics (`core.ts:43-56`). The hand font stays Kalam.

| # | Component | Data shape (sketch) | Reuses | Tokens |
|---|---|---|---|---|
| 1 | `NotebookSheet` | `{paper, title, subject, level, readMins, sections[]}` | `Paper`, `NoteSectionView`, Player | `--kl-sheet/rule`, `--color-border-strong`, `--font-body` |
| 2 | `SketchHeading` | `{text, kicker?, tone?, level:1\|2\|3}` | `HandUnderline`, `Badge` (`marks.tsx`) | `--kl-graphite`, tone ink, VN Hand |
| 3 | `Callout` / `MarginNote` | existing `CalloutBlock`/`MarginBlock` (+ `tone:"tip"`) | `vn-callout`, `vn-margin` | tone ink/wash |
| 4 | `KeyTerm` + `Glossary` | inline `==term==` in Md, plus `GlossaryBlock` | `vn-hl`, `vn-term` | `--kl-highlight`, definition ink |
| 5 | `Connector` (Arrow) | `{from:{id,side}, to:{id,side}, label?, style, tone, bend?}` | `Pen.arrow/arrowBezier/head` | tone ink |
| 6 | `FlowChart` | `DiagramSpec kind:"flow"` (superset of `FlowBlock`) | `diagrams/flow.ts` | tone inks |
| 7 | `LaneDiagram` / `LifecycleDiagram` | `DiagramSpec kind:"sequence"\|"lanes"` (actors, messages, returns, async, notes) for API request, auth, retries, Kafka produce/consume | **new** renderer on `Pen.line/arrow/box`, `Ctx.wrap` | tone inks |
| 8 | `ArchitectureDiagram` | `DiagramSpec kind:"architecture"` (groups/zones, nodes with shapes db/queue/service/doc, edges) for batch vs stream and the Kafka cluster | flow layout + new group frames (`Pen.roundedBox`, dashed) | tone inks |
| 9 | `ConceptMap` | `DiagramSpec kind:"conceptmap"` (nodes plus **labelled** edges between any nodes) | `mindmap.ts` for radial; flow layout for general graphs | tone inks |
| 10 | `ComparisonTable` | `{columns:[{title,tone}], rows:[{label, cells: Md[], verdict?: "good"\|"bad"\|"neutral"}], note?}` | grid layout (`grid.ts`) or HTML table with check/cross marks | result/warning ink |
| 11 | `SyntaxCallout` | `{template:"SELECT {cols} FROM {table} [WHERE {cond}]", parts:[{key, label, tone, optional?}]}` | `vn-code` + `Pen.hbracket` labels | definition/advanced ink, `--font-code` (HTML) |
| 12 | `CodeWalkthrough` | `{lang, code, steps:[{lines:[from,to], note: Md, vars?: Record<string,string>, output?: string}]}` | `CodeBlock.annotations` + `TraceBlock` stepping; Player steps | `--kl-highlight`, code tokens |
| 13 | `OutputTable` | existing `TableBlock` (+ `highlightCells`, `diff:"added"\|"removed"`) | `grid.ts` | result/warning ink |
| 14 | `MistakeCard` | `{title, wrong:{code\|md}, why: Md, right:{code\|md}, rule?: Md}` | `CompareBlock` styling, warning dash, check/cross | warning + result ink |
| 15 | `RevisionCard` | `{prompt: Md, answer: Md, tags[], hint?}` (recall; answer hidden until opened; printed as Q then A) | spoiler gate (`vn-spoiler`, `vn-reveal`) | graphite, highlight |

**Declarative diagram spec.** One format, several layouts. `kind:"flow"` must accept today's `FlowBlock` unchanged.

```ts
type Tone = "graphite" | "definition" | "result" | "warning" | "advanced";
interface DiagramSpec {
  kind: "flow" | "sequence" | "lanes" | "architecture" | "conceptmap" | "timeline" | "state";
  title: string;                       // required: <title> and aria-label
  desc?: string;                       // long description; rendered as <desc> and as an sr-only list
  provenance?: "conceptual" | "simulated" | "real";   // shown as a ProvenanceBadge-style tag
  direction?: "right" | "down";
  lanes?: { id: string; label: string }[];            // actors (sequence) or swimlanes
  groups?: { id: string; label: string; tone?: Tone; style?: "solid" | "dashed" }[];
  nodes: { id: string; label: string; sub?: string; tone?: Tone; lane?: string; group?: string;
           shape?: "box" | "pill" | "diamond" | "db" | "note" | "queue" | "service" | "doc" | "actor" }[];
  edges: { id?: string; from: string; to: string; label?: string; tone?: Tone;
           style?: "solid" | "dashed" | "dotted"; kind?: "flow" | "message" | "return" | "async" | "relates" }[];
  steps?: { label: string; md?: string; show: string[] }[];  // node/edge ids revealed per step; drives data-vn-step + the PDF step list
  notes?: { target: string; md: string; tone?: Tone; side?: "left" | "right" | "top" | "bottom" }[];
}
```

**Validation and output rules.**
- Validate at build time: ids are unique, every edge endpoint exists, every lane and group exists, there are at most 40 nodes, and labels stay under 60 characters. Reject anything else.
- `steps` map onto the existing Player (`data-vn-step`). In the PDF they print as a numbered legend under the figure.

## 7. Design-quality issues seen (avoid in Concept Notes)

1. **Text cards labelled as diagrams.**
   - Problem: `/visual/api` shows the whole lifecycle as stacked bordered cards of key: value text (`ApiStudio.tsx:14-41`). The ETL stage row is chips with "→" glyphs (`EtlPlayback.tsx:28-35`). The DAG tab is a coloured `<ol>` (`:104-111`). MemoryDiagram is two lists with "→" text (`PythonTimeMachine.tsx:93-122`).
   - Fix: draw real connectors and spatial layout. Keep the cards for the detail.
2. **Generic dashboard look.**
   - Problem: Studio and `/visual` pages are a settings `<fieldset>` grid of 6+ small selects at `text-xs`/`text-[10px]` uppercase micro-labels beside a bordered panel (`ApiStudio.tsx:63-76`, `Playback.tsx:19`). It reads as an admin form, not a lesson.
   - Fix: give concept visuals one or two meaningful controls (a scenario plus a step), use larger type, and keep the lesson text next to the picture.
3. **Off-brand palette in PDFs.**
   - Problem: `/study-notes` uses Tailwind slate and teal (`lib/notes/svg.ts:14-17`, accent `#0f766e`). That is neither the Forged Ledger nor the notebook inks, and its faint text fails contrast.
   - Fix: one palette source (`ink.ts` via `ctx.color`).
4. **Bright sheet on dark themes.**
   - Problem: the fixed `#fffefb` sheet at 18.9:1 against the dark desk, with nothing else adapting.
   - Fix: offer the dark sheet variant, or at least dim the paper in dark mode (e.g. `#f3efe6`). Keep print white.
5. **Meaning carried by colour alone in /visual.**
   - Problem: success, warn and danger fills on ETL and DAG rows (`EtlPlayback.tsx:6,108`) depend on colour, with only state text at the end.
   - Fix: vnotes already pairs each tone with a glyph and label. Reuse that.
6. **Decorative motion.**
   - Problem: vnotes animates headings, underlines and badges (`marks.tsx`, `data-vn-anim="stroke"`) and pops callouts at 1.15 overshoot (`vnotes-motion.css:39`). That is charming once and noise on revisits.
   - Fix: for concept notes, animate only teaching steps (`steps[]`). Show static ornaments drawn. Default autoplay off for theory pages (`DEFAULT_VN_PREFS.autoplay` is true, `types.ts:211`).
7. **Mermaid for theory diagrams.**
   - Problem: client-only, 145 KB gz, an off-brand neutral theme, the label "Diagram" only (`lib/mermaid.ts:30`), and absent from prerender and PDF.
   - Fix: keep it for legacy markdown; never use it for Concept Notes.
8. **Wobble at high density.**
   - Problem: big ER and flow diagrams with roughness 1 get busy.
   - Fix: use roughness 0.6 for diagrams with more than 12 nodes and 1 for ornaments. The PDF "clean" option (`roughness 0`) already exists (`doc.ts:49`).

## Risks

- **Palette refactor of `Ctx`.** It touches every renderer and the PDF and PNG paths. The web `var()` route needs a resvg/Safari spike. A string post-process (hex to var, web only) is the fallback.
- **SVG text metrics.** Letting SVG labels follow Theme Studio fonts would break the measured layout. Keep the SVG on the VN faces.
- **New lane, sequence and architecture layouts.** Layout code is the largest piece of new work: a ~400-line flow-class renderer each. Keep v1 to sequence plus grouped-flow.
- **PDF font parity.** Inter and JetBrains TTF subsets add ~100–150 KB of lazily cached fonts. The licences are OFL (fine), but the files must be subsetted like the DejaVu core.
- **Chunk growth.** Adding new renderers to the VisualNotesPages chunk (40 KB gz today) should stay lazy and must stay off the entry budget (`frontend/scripts/check-bundle-size.mjs:15-17`, 285 KB JS / 47 KB CSS gz).
