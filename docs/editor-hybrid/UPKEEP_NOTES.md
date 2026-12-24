# Monaco upkeep: A-03, A-05, A-27

Worktree `sql-practice-platform-ed-upkeep`, branch `feature/editor-upkeep`. Nothing is committed, pushed or deployed. Audit items come from `docs/sqlviz-audit/A_AUDIT.md`. Monaco stays the desktop editor. The touch-device CodeMirror 6 engine and the engine choice belong to another agent, and this work does not touch them.

## What changed

| Item | Files | Change |
|---|---|---|
| A-03 versions | `frontend/package.json`, `package-lock.json` | `monaco-editor` (typings only, never imported at runtime) is now an exact devDependency `0.55.1`. Before, npm installed 0.57.0 as an unpinned peer. It now matches the runtime pinned in `MONACO_VS`. The runtime is not upgraded. |
| A-03 SRI | `frontend/src/site/lib/monacoLoad.ts`, `frontend/src/site/lib/monacoSri.ts` (generated), `frontend/scripts/monaco-sri.mjs` | The injected `loader.js` gets `integrity` and `crossorigin="anonymous"`. `installMonacoSri()` wraps `document.head.appendChild` and `insertBefore`, once per page. Each Monaco `<script>` or stylesheet `<link>` under the pinned path gets its sha384 and `crossorigin` before insertion. Monaco's AMD loader and `editor.main.js` insert their elements this way. Other nodes pass through unchanged. The hook stays installed, so language modules loaded later are covered too. If a file's bytes do not match, the browser refuses it. The load then fails like a network error: `EDITOR_CDN_LOAD` diagnostic, the plain editor, and Retry. The 10 s timeout and retry logic are unchanged. |
| A-05 | `frontend/src/site/lib/monacoTheme.ts` | New `bracketColors()` sets `editorBracketHighlight.foreground1..3`, clears 4..6 so Monaco cycles through 3 colours, and sets `unexpectedBracket.foreground`, `editorBracketMatch.background` and `editorBracketMatch.border`. Both forge themes and every Studio theme (`studioThemeData`) use it. |
| A-27 toolbar | `frontend/src/components/SqlEditor.tsx` (class changes plus one `<EditorOverflowMenu>`), new `frontend/src/site/components/EditorOverflowMenu.tsx` | Below `lg` (< 1024 px) the toolbar is one row: Format, Run selection, Run All, Submit, More. Every target is ≥ 44 × 44. Below `sm` (< 640 px), Run All shows "Run". Its accessible name stays "Run All", because " All" is still there as `sr-only` text. While busy, Run All and Submit show only the spinner, and "Running…" / "Submitting…" stay as screen-reader text. The More menu holds the result-tab choice (`menuitemradio`), Toggle comment, Copy SQL, Clear editor, and Reset to the starter query. It follows the APG menu button pattern: Enter, Space or ArrowDown opens it on the first item and ArrowUp on the last. Arrows, Home and End move between items. Escape closes and puts focus back on the button, and Tab closes. It renders in a portal with fixed position, so a resizable panel cannot clip it. It closes on an outside press, scroll or resize. From `lg` up, the classes, sizes and markup are unchanged (the e2e test checks this). |
| A-27 Tools | `frontend/src/site/components/PracticePanel.tsx` | Below 640 px the Tools panel no longer covers the editor (`absolute inset-0` removed). It opens in the page flow below the editor and results and scrolls itself into view. Its height is 70vh, between 320 and 560 px, or 45 % in full-screen mode. From 640 px up it is the same resizable side panel as before. |

## SRI hashes (monaco-editor 0.55.1, `https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs/`)

| File | sha384 |
|---|---|
| `loader.js` | `sha384-jwxunh5pHKFzi60XobDcwOM7qnk4lSGpdBU/hNn9pUGp+ZUpaHJqadNLRF2k+jPu` |
| `editor/editor.main.js` | `sha384-K+Ndn1eokhonH02hdn34aSLwGLoHn5+oza5kG5WB1V9mEj0PioO+MbyFBbBhIZPN` |
| `editor/editor.main.css` | `sha384-2sr0v9G2JNk6m28JIRjNYZ037eTAAt7qzz8S9/1lsVqhqdDGeEzRm/0noPd84a90` |
| `editor.api-CalNCsUg.js` | `sha384-lYZbSfV4deNbPRmcrhFr4iPVUYiaJplUhh9EeeG7KzHtXSFv8Q5TDMp/zkgqbqVU` |
| `workers-DcJshg-q.js` | `sha384-3M1SNAktyNz7GwZ7rDOl7lD6eZQ/NyztWeovKxmBPxcif0nwEFeh5fbe2ZXpemuJ` |
| `nls.messages-loader.js` | `sha384-aSqEqoT5KOgaf1r8mg7AS7IArij884z1P5wrNc3J12A9H+QnojpBihoTcaP4b1ME` |
| `basic-languages/monaco.contribution.js` | `sha384-tyO3Iuu7YLLltd2ETLtHC7LOiC2KqYQWH/52MNDhLVdpe4/MSXKENmIuhSU8Yh26` |
| `monaco.contribution-D2OdxNBt.js` | `sha384-0N6vMmnVNPdwvkXluET8Hpbet4Eluw1UPpf3KH9vRu3hxxQH5iqjbNU+vWc9W+Pk` |
| `monaco.contribution-DO3azKX8.js` | `sha384-yx0FZ/WC21xSZCg6saBdrEXpD81q4aZudFeAe9D0LEYtXuHaXUVX5pbVK4L4GQrF` |
| `monaco.contribution-EcChJV6a.js` | `sha384-K53qtT2lOtO/aPzg709pjhT9jUkux5O+uuxZNm5DflfvYcTNVCcT9Szxn8B03ZAj` |
| `monaco.contribution-qLAYrEOP.js` | `sha384-Dwy4NLuCtYZO9AxcbPpzZ/+1NTEjvz4XVq1kr6l2EXDFx2GJwLq0cXKZoK7QlIBb` |
| `sql-32GpJSV2.js` | `sha384-bUnExocpijg0pb9tR2HNyZB/eQOigmFhyVdaRqCCZG3NaxfaGrTygefCWr143Fai` |
| `python-Cr0UkIbn.js` | `sha384-e0mxJHqcFV3hLviXB5Ur1RmXE9YE3Kf47ERJtPmUMZ2jSNvDM9HzHwx/S3V/XrfS` |

The script found these files by walking the `define([...])` dependency lists from `vs/editor/editor.main`, plus the lazy `sql` and `python` language modules. Real page loads match that list. The SQL question page `/questions/q01-product-revenue` and the Python workspace `/workspace?e=py:cart-line-total` together requested exactly these 13 files, plus `assets/editor.worker-*.js`. Every element had `integrity` and `crossorigin`, and the console showed no errors. `node scripts/monaco-sri.mjs --cdn --check` re-downloaded all 13 files from jsDelivr and they match the npm bytes.

### Recompute when bumping Monaco

Run from `frontend/`:

1. Change the version in `MONACO_VS` (`src/site/lib/monacoLoad.ts`). The CSP in `scripts/build-site.mjs` reads this constant, so it follows automatically.
2. `npm install -D --save-exact monaco-editor@<same version>`
3. `node scripts/monaco-sri.mjs`. This rewrites `src/site/lib/monacoSri.ts` from `node_modules`. It stops if the installed version differs from `MONACO_VS`.
4. `node scripts/monaco-sri.mjs --cdn --check`. This proves jsDelivr serves the same bytes.
5. `TZ=UTC npx vitest run src/test/siteMonacoSri.test.ts`. The test re-hashes `node_modules` and checks package.json, the manifest and `MONACO_VS` agree. If the language set changes, add it to `LANGUAGES` in the script.

### What SRI does not cover, and the CSP

- **Workers.** `assets/editor.worker-*.js` starts through `importScripts()` inside a `blob:` worker, and SRI does not exist there. It is still limited to the pinned path by `script-src`.
- **Fonts.** The codicon font is a `url()` inside `editor.main.css`, and CSS sub-resources cannot carry integrity.
- **Unlisted files.** A Monaco file not in the manifest loads without integrity: a language the site does not use, or `nls.messages.<lang>.js` (never loaded, because no locale is configured). It is still limited to the pinned path.
- **jsdom.** jsdom does not implement the `integrity` IDL property, so the code uses `setAttribute`.
- **CSP.** Not changed, and it cannot be tightened usefully. jsDelivr is already allowed only under `https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/` and the Pyodide path (F-13). Replacing that path with `'sha384-…'` hash sources for external scripts would block the worker `importScripts` and Pyodide. Browser support for hash-matching external scripts also varies. `require-sri-for` is obsolete. The build still generates the CSP from `MONACO_VS`, and `dist-site/_headers` was checked after the build (see Tests).

## Bracket colours (A-05)

Levels 1 to 3 start from the theme's keyword, string and number colours, moved 20 % toward the text colour. `ensureContrast` then raises each to at least 4.5:1 (+0.05 margin for rounding) on both the editor background and the highlighted line. The unexpected bracket uses the site danger token, also at ≥ 4.5:1. The match border is ≥ 3:1 (WCAG 1.4.11). The match background is a translucent keyword wash. Ember and Monaco's default gold, orchid and blue are not used.

| Theme | level 1 | level 2 | level 3 | unexpected | match border | match bg |
|---|---|---|---|---|---|---|
| forge-dark | `#99abb6` | `#e6bd69` | `#89cb9e` | `#f27068` | `#b0a89a` | `#849cac33` |
| forge-light | `#374b58` | `#7a430b` | `#195b34` | `#b02424` | `#524c42` | `#3e586826` |

Studio themes take the same values from their own editor colours. The test checks every preset (original, arctic-light, ocean-dark, forest-technical, minimal-light, midnight, forge-ember), the original paper variant, and two low-contrast custom themes, one dark and one light.

## Screenshots (`docs/editor-hybrid/qa/upkeep/`)

- Before: `before/before-390x844-editor.png` (toolbar on 3 rows, editor 242 px), `before/before-390x844-tools.png` (Tools covering the editor), `before/before-820x1180-editor.png`, `before/before-820x1180-tools.png` (toolbar on 2 rows next to the side panel), `before/before-1440x900-editor.png`.
- After, written by `e2e/editor-upkeep.spec.ts`: `390x844-editor.png` (one row, editor 307 px), `390x844-more-menu.png`, `390x844-toolbar-busy.png` (spinners, still one row), `390x844-tools.png` (Tools below the results), `820x1180-editor.png`, `820x1180-tools.png` (one row with the side panel open), `1440x900-desktop.png` (unchanged).

Measured layout (toolbar height / Monaco height / document width):

| Viewport | Before | After |
|---|---|---|
| 390 × 844 | 126 px (3 rows) / 242 px / 390 | 61 px (1 row) / 307 px / 390 |
| 820 × 1180 | 49 px, 2 rows with Tools open / 319 px / 820 | 61 px, 1 row with or without Tools / 307 px / 820 |
| 1440 × 900 | 49 px / 342 px / 1440 | 49 px / 342 px / 1440 (same buttons, same sizes) |

## Tests

TESTS_PLACEHOLDER

## Gaps and notes

- At 640 to 1023 px (tablets) the compact toolbar also applies, so Copy, Clear, Reset and Comment sit in More even with room to spare. This was chosen because tablets are touch devices that need 44 px targets, and the side panel squeezes the editor to about 535 px at 820. Change the `max-lg:` and `lg:hidden` classes if the owner wants a different breakpoint. Desktop (≥ 1024) is unchanged.
- The breakpoint follows the viewport, not the editor's own width. A desktop learner who drags the editor very narrow still gets the desktop toolbar, which then wraps as before.
- On phones the Tools panel opening below the results scrolls the page down to it, so the editor moves up and off screen; nothing covers it. After an Insert from Schema, the learner scrolls (or taps Editor in the Page sections switcher) to get back to the editor.
- Run selection stays on the phone bar, but selecting text in Monaco by touch is awkward. The CodeMirror touch engine (other agent) is the real fix.
- `src/components/SqlEditor.tsx` is shared with the other agent. My edits are toolbar class strings, two label `<span>`s, one import and the `<EditorOverflowMenu>` element. They should merge cleanly if the engine work keeps the toolbar markup. If that agent moves the toolbar, the e2e test needs `data-testid="sql-editor-toolbar"` kept.
- Firefox and WebKit were not run; this pass used Chromium only.
- SRI was not checked on the production build served by `serve-dist.mjs` with the real CSP header. It was checked on the dev server only (`npx vite --config vite.site.config.ts`).
