# Hybrid code editor: CodeMirror 6 on touch, Monaco on desktop

Owner decision 2026-12-15. Branch `feature/editor-hybrid`, uncommitted. Paths are relative to `frontend/`.

## Design

**Engine choice** (`src/site/lib/editor/engine.ts`). Checked in this order, first match wins:

1. URL `?editor=codemirror|cm|monaco`. The choice is remembered for the rest of the visit, so client-side navigation keeps it.
2. localStorage `sqlp.editor.engine` = `monaco` | `codemirror`. `auto`, or any other value, means automatic.
3. Automatic: `matchMedia("(pointer: coarse)")` gives CodeMirror; anything else gives Monaco.

Each editor fixes its engine at mount (`useEditorEngine`). Helpers `getEnginePreference` / `setEnginePreference` exist for a future settings toggle. No UI uses them yet.

**Loading and fallback** (`src/site/lib/editor/useHybridEditor.ts`, `cmLoad.ts`, `monacoLoad.ts`):

- A Monaco device never downloads CodeMirror.
- A touch device never downloads Monaco. `useMonacoLoad(enabled)` stays `idle`. The e2e test checks for zero `monaco-editor@…/min/vs` requests.
- Desktop, Monaco CDN fails: CodeMirror (a same-origin lazy chunk) takes over without an alert.
- Both engines fail: the existing textarea (`EditorFallback`) appears, with a Retry that tries the preferred engine again.
- The wrapper div carries `data-editor-engine="monaco|codemirror"`.

**Same public props.** `SqlEditor` and `CodeEditor` keep all their props, so callers do not change. Both gain optional props:

- `readOnly`
- `diagnostics` (owner → list)
- `onEditorApi(api | null)`

**CodeMirror adapter** (lazy chunk `src/site/lib/editor/cm/`):

- `CmEditor.tsx`: the React component.
  - Controlled `value`/`onChange`. An external value replaces the text without echoing `onChange`, so the caller still owns the draft.
  - Read-only through a compartment.
  - `aria-label` set; autocapitalize, autocorrect and spellcheck off.
  - At least 16 px font on a coarse pointer, so iOS does not zoom on focus.
  - Line wrapping, history, bracket matching, close brackets.
- `sql.ts`: wraps the same pure modules Monaco uses.
  - The completion source wraps `completion.ts` and is schema-, alias-, CTE- and scope-aware. It uses Monaco's trigger rules: a word, `.`, or a space after FROM/JOIN/ON/…, via the shared `spaceTriggers`. Monaco's `sortText` group becomes CodeMirror's `boost`.
  - Hover wraps `hover.ts`.
  - Engine error diagnostics come from `markers.ts` `engineMarker`.
  - The debounced parser watcher (500 ms) comes from `parserMarkers` and the shared analyzer.
- `python.ts`: the same completion list as CodeEditor's Monaco provider (keywords, builtins, `module.` members, local names).
- `keymap.ts`, at `Prec.highest`:
  - Ctrl/⌘+Enter runs all.
  - Ctrl/⌘+Shift+Enter runs the selection.
  - Shift+Alt+F and Ctrl/⌘+Shift+F format. A DOM handler using `shortcutFor` also catches macOS "Ï".
  - Ctrl/⌘+/ toggles comments.
  - Ctrl+M toggles Tab focus mode.
  - Ctrl+Space opens suggestions.
  - These are editor bindings, so decision S15 holds.
- `bridge.ts`: editorBridge registration (highlight/stage/reference decorations, reveal, focus, insert, cursor report debounced to 150 ms), and `connectSqlviz` on first focus or edit.
- `theme.ts`: one static theme that reads `--cm-*` CSS variables. `cmThemeVars` fills them from the same source as Monaco: `FORGE_PALETTE` while nothing is customised, `studioThemeData` for Studio themes. The code font, weight and size come from `useEditorAppearance`.
- `diagnostics.ts`: the owner-keyed diagnostics field. Positions follow edits. `df-engine` clears on the next edit, as in Monaco. Wavy underlines, with the message on hover.

**Shared state refactor.** `src/site/lib/sqlEditor/service.ts` now holds the scope provider, the analyzer, `scopeFor` and `spaceTriggers`, with no engine import. `languageService.ts` re-exports them, so existing imports still work. `sqlvizLink.ts` sets the providers there. The CodeMirror chunk therefore never imports the Monaco glue.

## Engine-agnostic API (`src/site/lib/editor/api.ts`)

Both adapters implement `EditorApi`:

- `getValue`, `setValue` (one undoable edit), `getSelection`, `setSelection`, `getSelectedText`
- `focus`, `toggleComment`, `triggerCompletion`
- `setDiagnostics(owner, list)`, `getDiagnostics()`
- `completionLabels()`, and `hoverText()` in CodeMirror SQL

Monaco's implementation is `monacoApi.ts` (`setModelMarkers(model, owner, …)`).

```ts
interface EditorDiagnostic { from: number; to: number; severity: "error" | "warning" | "info"; message: string; source?: string }
api.setDiagnostics("sql-prepare", list); // replaces only this owner's marks
api.setDiagnostics("sql-prepare", []);   // clears this owner
```

- Offsets are 0-based UTF-16 with `to` exclusive. A zero-width range is widened to one character.
- Owners the editors use themselves: `df-engine`, `df-parse` and `run` (CodeEditor's `errorLine`).
- Ways in:
  - the `diagnostics` prop, declarative (owner → list; an owner that disappears is cleared);
  - `onEditorApi` for imperative use;
  - `window.__dfEditors` (tests).

### How the other teams' markers plug in

- **SQL PREPARE checks** (ed-sqlcheck, `lib/sqlEditor/sqlCheck` + `lib/prepareCheck`). `CheckDiagnostic {from,to,severity,message,code?,raw?}` is already an `EditorDiagnostic`; the extra fields are ignored.
  - In the CodeMirror glue: on each doc change, debounce 800 ms, then call `checkSql(text, prepareExecutor(dataset), { parser, parserActive, hint, signal })`.
  - `null` means do not call. A list means `api.setDiagnostics("sql-prepare", list)`.
  - Drop diagnostics that overlap the `df-engine` entry from `api.getDiagnostics()`.
  - Call `dedupeAgainstParser` when `df-parse` changes.
  - Clear on dispose.
  - For CodeMirror this belongs next to `parserWatcher` in `cm/sql.ts`. For Monaco it stays in their `languageService.ts` `watchPrepareChecks`.
- **Python markers** (ed-pymark, `lib/pyMarkers`, `lib/pySyntaxWatch`). `PyDiagnostic {from,to,severity,message}` is already an `EditorDiagnostic`.
  - Run error: `api.setDiagnostics("py-run", d ? [d] : [])`, with `d = locationToDiagnostic(source, r.errorLocation, msg)`.
  - Syntax while typing: `createPySyntaxWatcher({ check: checkPythonSyntax, onMarks: (m) => api.setDiagnostics("py-syntax", m.map((x) => x.diagnostic)) })`. Call `update` on every change; it can be passed through `CodeEditor`'s `diagnostics` prop.
- A unit test feeds both shapes, extra fields included, through `setDiagnostics` (`editorCodeMirror.test.tsx`).
- This branch does not import or wire either module: they live in other worktrees. Wiring them is the integration step after merge.

## Files changed

- New:
  - `src/site/lib/editor/{engine,api,monacoApi,cmLoad,useHybridEditor}.ts`
  - `src/site/lib/editor/cm/{CmEditor.tsx,sql,python,keymap,bridge,diagnostics,theme}.ts`
  - `src/site/lib/sqlEditor/service.ts`
  - `e2e/editor-helpers.ts`, `e2e/editor-hybrid.spec.ts`
  - `src/test/editorEngine.test.ts`, `src/test/editorCodeMirror.test.tsx`
- Changed:
  - `src/components/SqlEditor.tsx`, `src/site/components/CodeEditor.tsx`: the engine switch; the API replaces direct Monaco calls in format, comment and selection.
  - `src/site/lib/monacoLoad.ts`: `useMonacoLoad(enabled)`, `idle` status.
  - `src/site/lib/sqlEditor/{languageService,sqlvizLink}.ts`
  - `e2e/sqlviz-helpers.ts`: engine-agnostic `openQuestion`/`setSql`/`getSql`/`focusEditorEnd`.
  - `e2e/sql-editor-ide.spec.ts`, `e2e/sqlviz-editor.spec.ts`: phone tests expect CodeMirror.
  - `src/test/siteRuntimeResilience.test.tsx`: the textarea cases now make CodeMirror fail too, plus 3 new hybrid cases.
  - `src/test/sqlEditorShortcutFocus.test.tsx`: a CodeMirror focus-rule case.
  - `package.json`/lock: exact pins `@codemirror/{state 6.7.6, view 6.44.3, commands 6.11.2, language 6.13.1, autocomplete 6.20.4, lint 6.9.8, lang-sql 6.10.0, lang-python 6.2.1}`, `@lezer/highlight 1.2.5`. `@codemirror/lint` is installed but not used: diagnostics are drawn by `cm/diagnostics.ts`. It can be removed.
- Untouched: SQL problems, notes and visualizer pipeline content.

## Sizes (gzip level 6, `DF_DIST=dist-site-hybrid npm run build:site`)

| | gzip | budget |
|---|---|---|
| Entry JS `site-*.js` | 263,400 B | 265,000 ok |
| Entry CSS | 43,334 B | 46,000 ok |
| CodeMirror chunk `CmEditor-*.js` (lazy; core, lang-sql, lang-python, adapter) | 147,663 B (436,167 raw) | not in entry |
| Monaco glue chunks: `monacoApi-*.js` (shared editor API, hooks) / `attach-*.js` / `CodeEditor-*.js` | 8,715 / 3,104 / 1,869 B | lazy |
| Monaco itself | about 0.9 MB on first open (brief's figure; AMD from jsDelivr, not re-measured file by file) | CDN |

The entry contains no CodeMirror code and no engine module (checked by grepping the built entry). The dist was deleted after measuring.

## Tests run (2026-12-15)

- `npx tsc -b`: exit 0.
- `npm run lint`: exit 0.
- Vitest (TZ=UTC), 23 editor-related files (new tests, `sqlEditor*`, `siteMonacoTheme`, every test using CodeEditor, SqlEditor or PracticePanel): 23 files, 288 tests passed.
  - New tests: `editorEngine` 9, `editorCodeMirror` 26.
  - `siteRuntimeResilience` 13 (3 new); `sqlEditorShortcutFocus` 3 (1 new).
- Full vitest suite: 370 files, 12,712 tests: 12,643 passed, 49 skipped, 20 failed in 2 files (`siteDaily.test.ts`, `siteLocalData.test.ts`). All 20 fail with `python: command not found`: these are content tests that shell out to a local Python, the known local environment gap. Neither file imports editor code.
- Bundle check (`BUNDLE_BUDGET_JS=265000 BUNDLE_BUDGET_CSS=46000`): ok, see the sizes above.
- Playwright, dev server on :5191, `sql-editor-ide.spec.ts`, `sqlviz-editor.spec.ts` and `editor-hybrid.spec.ts`, `--project=desktop --project=mobile`: **20 passed, 18 skipped, 0 failed, 0 flaky**.
  - The skips are the specs' own viewport gating.
  - Mobile now runs on CodeMirror. The new phone test taps the editor, types with the keyboard, taps the `products` completion, types more, presses Run All, sees 3 rows ("Alice Mutton"), checks for zero Monaco requests, and checks that the draft survives a reload.
  - Desktop `?editor=codemirror` passes the same completion expectations as the Monaco spec, plus hover tooltip, engine marker 7–10, Shift+Alt+F with one undo, and the Ctrl/⌘+Enter focus rule.

## Known gaps / not done

- **Other e2e specs on the `mobile` project** still drive Monaco directly (`window.monaco`, `.monaco-editor`). On phones those editors are now CodeMirror, so their mobile cases that touch the editor will fail until they switch to `e2e/editor-helpers.ts` (or pin `?editor=monaco`). Not run here.
  - Files: a11y-axe, a11y-basics, daily-workspace, help, klib-qa, master-loop-python, projects-lab, phase5-flows, phase6-lab, phase6-integration, sql-practice-release-matrix, smoke, sql-practice-original-visualizer, sql-practice-stale, sql-practice-visualizer-qa, sqlviz-a11y, story-numpy/pandas/python, sqlviz-visualizer, theme-studio, visual-workspace, visual-engines, sqlviz-runtime, workspace.
  - The sqlviz-* specs already go through the updated `sqlviz-helpers.ts`.
- Help tour targets name `#editor .monaco-editor` first; on CodeMirror the tour falls back to `#editor`. The help content was not edited.
- The hover tooltip needs real mouse movement inside the text. Touch has no hover; long-press hover is not implemented.
- `@codemirror/lint` is unused and can be dropped. Lazy-loading lang-python separately would trim the SQL path, which carries the Python grammar today.
- There is no UI toggle for the engine preference (API only).
- Not tested in Firefox or WebKit (opt-in projects).
- The PREPARE-check and Python-marker modules are not wired (see "How the other teams' markers plug in").
- Observation, not changed: PracticePanel saves the draft 600 ms after the last edit, so a reload inside that window loses the last keystrokes. This happens with either engine.
