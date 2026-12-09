# A stage 2 notes: editor and IDE layout

Status: CP5 reported (2026-12-08). The private build, temp scripts and server are removed. Owner: agent A. The coordinator can resume me from this file.

## Plan

1. `lib/sqlEditor/*` language service: completion, hover, markers, format, shortcuts. Done.
2. `components/sql-ide/{IdeLayout,SchemaExplorer,OnboardingSlot}.tsx`. Done.
3. QuestionPage layout and the onboarding strip (S12). Done.
4. Editor sync contract with D. Done (section below).
5. Tests, private build, typing measurement. Done; numbers below.

## What changed (frontend/)

New, `src/site/lib/sqlEditor/`:
- `lexer.ts`: tokens, comment and string detection, identifier folding and quoting.
- `scopeLite.ts`: lexical scope at the cursor; CTEs, derived tables, aliases, LATERAL, column-alias lists, correlation levels.
- `catalog.ts`, `useCatalog.ts`: `EditorCatalog` from the live dataset (`describeDataset`, with PK/FK), the static warm start (Northwind `schema.json`) or the legacy `TableSchema[]`.
- `keywords.ts`: PostgreSQL keywords, types and functions, contextual by clause.
- `completion.ts`: S13 completion. It only offers names from the active catalog or from the query's own CTEs, aliases and output names.
- `hover.ts`: column type and owning table; table columns.
- `markers.ts`: engine marker at PostgreSQL's error position; parser diagnostics.
- `editorBridge.ts`: the D sync contract.
- `languageService.ts`, `attach.ts`: Monaco language `dfsql`, providers registered once per Monaco instance, per-model catalog.
- `sqlvizLink.ts`: links B's `scopeAt`/`analyzeSql` lazily through `import.meta.glob`.
- `shortcuts.ts`: the shortcut table.

New, `src/site/components/sql-ide/`:
- `IdeLayout.tsx`: resizable and collapsible panes, sizes saved per page kind, keyboard splitter (`role="separator"`, arrow keys, Enter), phone section switcher.
- `SchemaExplorer.tsx`: catalog tree, insert at the cursor through the bridge.
- `OnboardingSlot.tsx`: in-flow slot for the welcome strip.

Changed:
- `src/components/SqlEditor.tsx`:
  - the window-level keydown listener is gone (S15), as are the global completion provider and the `aliasMap` keyword list;
  - Monaco commands: Cmd/Ctrl+Enter runs, Cmd/Ctrl+Shift+Enter runs the selection, Shift+Alt+F and Cmd/Ctrl+Shift+F format;
  - the language service and formatter are loaded lazily;
  - Format is one undo step.
- `src/site/components/CodeEditor.tsx`: SQL mode attaches the same service (`catalog` prop).
- `src/site/components/EditorFallback.tsx`: same shortcuts; run selection.
- `src/site/components/PracticePanel.tsx`:
  - catalog wiring (live, else fallback, else static);
  - resizable tools side panel (20 to 60 %), an overlay on phones;
  - collapsible results (`#pp-results`, toggle button, `scroll-mt-28`).
- `src/site/components/WorkspaceSide.tsx`: the Schema tab is SchemaExplorer. I treated PracticePanel and WorkspaceSide as mine (editor surroundings); tell me if not.
- `src/site/workspace/panels/EditorPanel.tsx`: `dataset` prop and static catalog.
- `src/site/pages/QuestionPage.tsx`: IdeLayout (Problem / Editor, plus a phone "Results" target), OnboardingSlot. D's `Panel id="visualize"` block is untouched.
- `src/utils/formatSql.ts`: sql-formatter `formatDialect` with the `postgresql` dialect only (S16), plus a depth-aware river layout. Loaded only on the first Format.

Guest edits (one contiguous block each):
- `src/site/help/Onboarding.tsx`: the compact "New here?" strip portals into `#df-onboarding-slot` when the page has one (question page); otherwise it stays fixed bottom-left as before (S12).
- `src/site/workspace/ExerciseWorkspace.tsx`: passes `dataset` to EditorPanel (SQL exercises only).
- `vite.site.config.ts`: an inline plugin `libpg-query-no-eager-wasm` removes libpg-query's import-time `instantiate()` call.
  - Without it, importing the package fetched `libpg-query.wasm` relative to the page, because emscripten's `scriptDirectory` is "" for module scripts. The result was `/questions/libpg-query.wasm` 404 plus 3 console errors, and `phase5-flows` failed its console-clean checks.
  - B's `backend.ts` already passes the hashed asset's bytes to `loadModule({ wasm })`, so nothing else changes.
  - Node is unaffected: `loadModule()` without bytes still instantiates on demand.
  - Dev server: libpg-query is pre-bundled there, so the transform may not apply in `vite dev`. That is cosmetic only.
  - **For B:** please own or replace this block if you prefer another fix.

## Decisions and interpretations

- S10 "phones get tabs": the question page uses a sticky "Page sections" switcher (Problem / Editor / Results), not hidden tabs.
  - Hidden panes would break D/F's mobile helpers: `sql-practice-visualizer-qa`, `sql-practice-release-matrix` and `sqlviz-helpers.openQuestion` tap "Visualize ↗" in the editor pane, then wait for a visible `.monaco-editor`; `backToEditor` scrolls to Monaco.
  - Hiding would also break the existing "Jump to the editor" flows.
  - Nothing is hidden: the visualizer stays the "Visualize query" tab of the problem pane.
  - **Open conflict:** F's `sqlviz-editor.spec.ts` "phone: editor, results and visualizer are tabs" expects `role="tab"` items matching /result/i. The coordinator decides: either F accepts the switcher links, or real tabs land together with changes to those helpers.
- S14: Monaco stays on phones; nothing switches to the textarea by width.
- S15: shortcuts are Monaco commands bound to the editor, so they fire only while the editor has focus. The fallback textarea has its own handler.
- Completion scope: B's parser scope is used when it answers `parsed`, `repaired` or `last-good`; if it answers `lexical` or throws, `scopeLite` answers instead.
  - PostgreSQL's `?column?` (an unnamed expression) is never offered.
  - Cost in node over a 684-character CTE query (86 cursor positions): B `scopeAt` p50 1.2 ms, p95 9.4 ms, max 24 ms; `scopeLite` p50 0.1 ms, p95 0.5 ms, max 3 ms.
- B's parser loads only after the learner's first focus or edit in the editor (`attach.ts` → `connectSqlviz`), then on idle. A page view never downloads the 326 KB-gzip wasm. Verified on the private build: no wasm request on a page view; one `200 /assets/libpg-query-*.wasm` after an edit.
- A parse error at the end of input marks the last token, not an empty range.
- Parse markers: 500 ms after the last edit (owner `df-parse`). Engine marker: PostgreSQL `error_position` from C (owner `df-engine`), cleared on the next edit.
- The collapse toggle for the problem pane sits on the splitter, outside the panels (they clip their overflow), placed from the pane size.

## Tests (all run by me, from frontend/)

- `TZ=UTC npx vitest run src/test/sqlEditor*.test.ts src/test/sqlEditor*.test.tsx`: 5 files, 47 tests passed (final run).
- `TZ=UTC npx vitest run src/test/sqlEditorCompletion.test.ts`, which uses B's parser scope: 29 passed. `SQL_SCOPE=lite …`, which uses the lexical scope only: 29 passed.
- `TZ=UTC npx vitest run src/test/formatSql.test.ts src/test/siteFormatSql.test.ts`: 5 passed.
- Private build: `DF_DIST=dist-site-sa node scripts/build-site.mjs` exited 0 and prerendered 1563 pages.
- `node scripts/check-bundle-size.mjs dist-site-sa` (final build): entry JS 261,766 B gzip (budget 285,000), entry CSS 43,273 B (budget 47,000). Both ok.
- `E2E_BASE_URL=http://localhost:5871 npx playwright test e2e/sql-editor-ide.spec.ts e2e/smoke.spec.ts e2e/help.spec.ts e2e/phase5-flows.spec.ts e2e/a11y-axe.spec.ts e2e/sqlviz-editor.spec.ts e2e/sql-practice-stale.spec.ts --project=desktop --project=mobile` (final build): 155 passed, 17 skipped, 0 failed.
  - The skips are project-specific tests, plus F's `sqlviz-editor`, which is gated because `READY` is empty.
- `sql-practice-visualizer-qa.spec.ts`, run with `--retries=0` and `-g "invalid SQL|editor and grading are unaffected|nothing scrolls sideways|never renders any Cinema"`, was capped at 900 s.
  - 5 passed: invalid SQL and DROP TABLE on desktop and mobile; no Cinema on desktop.
  - 5 failed, all at `openVisualizer` line 105, waiting for `rowflow-identity`. That test id is no longer rendered by any `src/` component (D's RowFlowClassic). `classic-viz` was visible first, and on mobile the "Visualize ↗" + Monaco open passed. Not a layout failure.
  - 2 did not finish before the cap.
- `sql-practice-release-matrix.spec.ts`: the first case failed with "all regions on step 4" (`rowflow: null`; RowFlowClassic returns null without a board). The run then stalled for about 24 h with the machine and was killed.
- Both visualizer findings are written to D_STAGE2_NOTES.md "Open questions" (from A).
- Earlier, siteHelpCore "opens the platform guide" failed once in a 26-file vitest batch, then passed alone (17/17). It is flaky under load and not related to this work.

Typing latency (`.tmp-sA-typing.mjs`, the same shape as F's §2.3 script: keydown to next frame, 603 keys, delay 25 ms):
- The machine was shared with other agents (load average 3 to 27). Absolute numbers are well above F's quiet-machine baseline, even for production.
- So I measured A/B against the live production build, alternating, under the same load.
- Local p99 was 126 / 133 / 98 ms; production p99 was 533 / 162 / 130 ms. p50 was about 20 ms for both. There were 0 long tasks in every run.
- Plain text with suggest and hover turned off was no faster (p99 167 ms), so the language service is not the cost.
- **Stage 3 should repeat this on a quiet machine** against the 22 ms baseline.

## Sync contract with D (editor ⇄ visualizer)

Module: `frontend/src/site/lib/sqlEditor/editorBridge.ts` (pure, no Monaco import; safe to import from D's lazy chunk).

Visualizer → editor (structure-tree click, stage selection):

```ts
import { highlightRanges, clearHighlights } from "../../lib/sqlEditor/editorBridge";
// sql: the exact text B analysed (QueryAnalysis.sql). ranges: B SourceRanges into that text (0-based UTF-16, [start,end)).
const r = highlightRanges(analysis.sql, [block.range], "block");   // kind: "block" | "stage" | "reference"
// r === "ok" | "stale" (editor text changed since: nothing highlighted) | "no-editor"
clearHighlights("block");
```

- `sql` may also be a unique exact substring of the editor text (a run selection): ranges are shifted by its position.
- One decoration set per kind; a new call replaces that kind's previous ranges. Classes: `viz-clause-highlight` (block/stage), `sql-ref-highlight` (reference).
- Reveals the first range unless `{ reveal: false }`.
- `highlightInEditor` in `lib/vizHistory.ts` keeps working for the existing caller; D may switch to `highlightRanges` (multi-range, stale-checked).

Editor → visualizer (cursor in editor → highlight block in tree):

```ts
import { onEditorCursor } from "../../lib/sqlEditor/editorBridge";
const off = onEditorCursor(({ sql, offset, selection, editorId }) => {
  if (sql !== analysis.sql) return;           // stale: the tree describes other text
  // innermost block whose range contains offset → select it in the tree
});
```

- Debounced 150 ms in the editor; emitted on cursor/selection change of any DataForge SQL editor (SqlEditor and CodeEditor SQL mode).
- `selection` is null when empty.

Other editor facts for D/F:
- Model language id is `dfsql` once the language service has attached (lazy chunk); before that `sql`.
- Parse-time markers run 500 ms after the last edit (owner `df-parse`), only when B's `analyzeSql` exists (loaded through `import.meta.glob("../sqlviz/analyze.ts")`, so no build break while it is absent). Engine error marker owner: `df-engine`, cleared on the next edit.
- Nothing parses on a plain keystroke. Completion requests (word start, `.`, space) use B's parser scope once `lib/sqlviz` has loaded on idle, else `scopeLite.ts`. Costs are in "Decisions" above.
