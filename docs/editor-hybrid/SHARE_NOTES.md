# Share links: notes

Branch `feature/editor-share`. Uncommitted, not deployed.

## What it does

A learner presses **Share** in the SQL question editor, the SQL Playground, or the Python workspace. The page builds a link that carries the code inside the URL hash and copies it to the clipboard. Anyone who opens the link gets the code in the same editor. Nothing runs until they press Run. Their own draft is never replaced without asking.

There is no server, storage or external request. The hash is not sent to the server, so the code reaches only the people the learner sends the link to.

## Format (`frontend/src/site/lib/shareLink.ts`)

```
<page URL with path and query>#share=v1.<base64url(deflate-raw(JSON))>
JSON = { "l": "sql" | "python", "c": code, "x"?: page context, "f"?: file name }
```

- **Versioned prefix.** `v1.` is the only version this reader accepts. Any other `vN.` gets "made by a newer version of DataForge". A future format adds a new prefix and keeps a reader for `v1`.
- **Compression.** `CompressionStream("deflate-raw")` and `DecompressionStream`, fed through a `ReadableStream`. No library.
- **Context.** `x` names where the code was written: `q:<question slug>`, `pg:<dataset id>` or `py:<exercise slug>`. It is informational. A link from another page always asks before opening and says it came from a different page. `f` is the Python file name.
- **Cap.** At most 8,000 characters of code (`SHARE_MAX_CODE`), the same cap the account sync applies to `lastSql`. Above the cap, Share shows "This code is N characters long. A share link holds up to 8,000: shorten it, or download the file and send that instead." The cap is also checked on decode.
- **Robust decode.** `decodeShare` never throws. It returns `{ ok: false, error }` for every failure:
  - empty input
  - a token over 100,000 characters
  - a missing or unknown version
  - characters outside base64url, or bad padding
  - corrupt or truncated deflate data
  - decompressed output over 64 KiB (it stops reading early, so a deflate bomb cannot fill memory)
  - invalid UTF-8 (fatal `TextDecoder`) or invalid JSON
  - a payload that is not an object, has a language other than `sql`/`python`, has non-string code, or has code over the cap
- **Field filtering.** Unknown fields are dropped. `x` must match `^[\w:.-]+$` (≤200 characters) and `f` must match `^[\w./-]+$` (≤100 characters), or they are dropped.
- **Clearing the hash.** `clearShareHash()` uses `history.replaceState(history.state, …)`, which keeps the path, the query and React Router's state. It removes only a `share=` fragment.

## UI (`frontend/src/site/components/ShareCode.tsx`)

- **`ShareButton`**
  - Its accessible name is "Share code as a link". The visible "Share" text hides on narrow toolbars.
  - Results go to one `aria-live="polite"` `role="status"` region, which is also shown on screen as a small popover with a close button: "Share link copied. Anyone with it can open this code.", the over-cap message, or an unsupported-browser message.
  - If `navigator.clipboard.writeText` is missing or rejects, it shows a read-only text field holding the link, already selected.
- **`useShareIntake(lang)`**
  - It reads `location.hash` only in an effect, so it is safe on prerendered pages, and it listens for `hashchange` (a link pasted into the address bar on the same page).
  - A link for the other language gives a message ("This link holds Python code…"), not an open.
- **`SharedCodeBanner`**
  - Shows **Open shared code** and **Keep mine**, plus a collapsible preview of the first 12 lines.
  - The preview is a React text node in `<pre>`, never HTML.
  - A damaged link shows a `role="alert"` message with **Dismiss**.
- **`SharedCodeNotice`**
  - A one-line status after a link opened directly: "Opened the shared query. Nothing has run; press Run when you are ready."

## Where it is wired

| Place | File | Behaviour |
|---|---|---|
| SQL question page | `pages/QuestionPage.tsx` passes `shareContext={"q:"+slug}`; logic in `components/PracticePanel.tsx` | Share button in the panel toolbar, next to Download. On open: no saved draft (or the draft equals the starter) and an empty or starter editor, from the same question → opens directly with the notice. Any other case → banner. Open saves the shared code as the draft (the learner chose it). Keep mine leaves the draft untouched. Both remove the hash. Code that is already identical → the hash is removed and a short notice shown. |
| SQL Playground | `pages/PlaygroundPage.tsx` (intake); `PracticePanel` gets `shareContext={"pg:"+id}` (button only) | The Playground stores no draft, so a link opens directly with the notice. The link always carries `?db=<dataset>`. The intake waits until the editor holds the seed for the link's database (`seedFor === id`), so the later `?db=` dataset switch cannot overwrite it. If the dataset is not in this browser (someone else's custom dataset), the query opens on the current database and the notice says so. |
| Python practice | `pages/PythonPracticePages.tsx` passes `shareContext={"py:"+slug}`; logic in `components/PythonWorkspace.tsx` | Shares the active file, with its name. On open, the code goes into that file. It falls back to `solution.py` when the name is not `.py`, fails `validateVirtualPath`, or would go over `VFS_LIMITS.MAX_FILES`. It opens directly when the target file is missing, empty or still the starter, and from the same exercise. Otherwise the banner names the file. Nothing runs. |

Other `PracticePanel` and `PythonWorkspace` users (mock interviews, assessments, review sessions, lessons, scenarios, tutor, custom questions, projects) do not pass `shareContext`. They show no Share button and ignore links, because sharing into a timed or graded session would be odd. A component test covers this.

No edits to `src/components/SqlEditor.tsx` or `src/site/components/CodeEditor.tsx`. The parallel CodeMirror and toolbar work is not touched.

## Security

- Shared text goes only into the editor value or a React text node. Nothing uses `dangerouslySetInnerHTML`, `innerHTML` or `eval`.
- Nothing runs automatically: no Run, Submit or Check is triggered. The tests assert that `runQuery`, `submitQuery` and `runPython` are not called, and the e2e checks that no execution history is written.
- Only string fields survive. Oversize input is refused before and after decompression.
- No network requests.

## Tests (exact counts, all passing)

- **`frontend/src/test/siteShareLink.test.ts`: 21 unit tests.**
  - Round trip of SQL with context, and of Python with a file name.
  - Unicode: accents, CJK, emoji with ZWJ, RTL text, quotes, backslashes.
  - Compression ratio.
  - `buildShareUrl` keeps the path and query.
  - Cap exactly 8,000 accepted, 8,001 refused with the message.
  - Empty code refused.
  - A hand-made link over the cap refused on decode.
  - Deflate bomb stopped.
  - Unknown version `v2.` refused.
  - 7 corrupt inputs: empty, no version, `<script>`, not base64, one stray character, valid base64 that is not deflate, token too long.
  - A truncated link refused.
  - Seven wrong JSON shapes refused.
  - Unsafe `x`/`f` dropped.
  - `readShareHash` matching.
  - `clearShareHash` keeps the path and query, and leaves other hashes alone.
- **`frontend/src/test/siteShareCodeUi.test.tsx`: 15 component tests.**
  - Banner: both choices, the preview is text not HTML (an `<img onerror>` payload renders no `img`), the error alert with Dismiss.
  - ShareButton: the copied link decodes back to the code and is announced in a polite live region; the clipboard-refused fallback field; the over-cap message with no copy.
  - PracticePanel: direct open with no draft (no run, hash cleared); with a draft, banner + Keep mine keeps the draft; banner + Open replaces and saves it, with no run; a link from another question always asks; a damaged link alerts and leaves the editor; a Python link is refused in SQL; no `shareContext` means no button and the link is ignored.
  - PythonWorkspace: an untouched `solution.py` opens directly with no run; an edited one asks and Keep mine keeps it; an unusable file name falls back to `solution.py`.
- **`frontend/e2e/share-link.spec.ts`: 3 desktop e2e tests, against the dev server on :5194.**
  1. On `/questions/q01-product-revenue`: Share copies a `#share=v1.` link (real clipboard). A second browser context opens it: the code is in Monaco, the notice shows, the hash is gone and no `sqlp.exec.*` history is written. Then the sharer's own context, with a different draft, opens the link: the banner shows, Keep mine keeps the draft, and the hash is gone. Opening the link again and choosing Open shared code replaces the draft, with no run.
  2. Playground `?db=hr`: the link keeps `?db=hr`. In a new context the query is still in the editor 1.5 s after opening, so the dataset switch did not overwrite it.
  3. A damaged link shows the alert and leaves the editor alone.
- **Related existing tests still pass:** 63 tests across `siteRuntimeResilience`, `siteRuntimeResiliencePython`, `siteWorkspaceVisualPythonWorkspace`, `siteMasterCoach`, `sitePracticeMotionUi` and `siteReviewSessionPage`.
- **Checks:** `npx tsc -b` and `npm run lint` ("No issues found") are clean.
- **Bundle:**
  - `BUNDLE_BUDGET_JS=265000 BUNDLE_BUDGET_CSS=46000 node scripts/check-bundle-size.mjs` passes. Entry JS is 263,408 B gzip and entry CSS is 43,386 B gzip.
  - The share code is a separate lazy chunk, `ShareCode-*.js` (8,862 B raw, 3,445 B gzip), loaded only with the editor pages. `deflate-raw` appears only in that chunk, not in the entry.
  - The full prerender of 1,622 pages hit my 900 s timeout at 43% because the machine was busy with parallel agents. The client build and `dist-site/index.html` (entry tags) had finished, and the bundle check read those.

## Gaps

- **One file per link.** A Python link carries one file. A multi-file workspace (for example a `main.py` that imports `solution.py`) loses the other files.
- **Browser support.** `CompressionStream("deflate-raw")` needs Chrome/Edge 103+, Firefox 113+ or Safari 16.4+. Older browsers get a clear "cannot make/open share links" message. There is no uncompressed fallback format.
- **Long URLs.** Incompressible code near the 8,000-character cap can produce a URL around 20–30 KB. Browsers accept that, but some chat apps truncate long URLs. A truncated link then shows the "damaged" message.
- **Draft protection uses the saved draft.** On the question page, "learner's own draft" means the saved draft (`progress.questions[n].lastSql`) or text in the editor that is not the starter. A link opened in the first few milliseconds, while the learner is typing in a new tab, is a theoretical race. In practice the decode finishes before interaction.
- **Scratch tabs.** Scratch query tabs (Query 2…) are not shared; Share takes the active tab's text. An opened link always lands in Query 1.
- **Python Share label.** Python Share hides its visible label below `lg`, and the SQL one below `md`. Both always keep their accessible name. Not checked on the mobile e2e project; phone layout is out of scope.
- **Engines.** Firefox and WebKit e2e were not run.
- **CodeMirror.** If the parallel CodeMirror adapter replaces Monaco on the question page, the e2e helpers that read `window.monaco` need updating. The feature code itself does not touch the editor implementation.
