# Editor + Debug Studio: performance report

All numbers are measured on this machine (macOS, system Chrome via Playwright) against production builds served by `scripts/serve-dist.mjs`. Nothing here is estimated.

## Method

- Bundle: `npm run build:site` then `npm run check:bundle` (gzip level 6 of the entry JS/CSS that `index.html` loads; lazy chunks are listed separately).
- Typing latency: `e2e/perf-editor-typing.spec.ts` (new, opt-in with `PERF_TYPING=1`). Per keystroke: keydown → the first animation frame after the editor DOM changed. Typing pace 80 ms per character (171 characters of SQL) on `/playground`, then 1.5 s idle to catch debounced diagnostics. Long tasks via `PerformanceObserver("longtask")`. Projects: desktop 1440×900, mobile 390×844 (Chrome mobile emulation, touch).

## Baseline: origin/main e8654c9 (before this work)

Bundle: entry JS **279,282 B** gzip (budget 285,000), entry CSS **44,021 B** (budget 47,000).

Typing (ms):

| Engine | Project | p50 | p95 | p99 | max | long tasks |
|---|---|---|---|---|---|---|
| Monaco | desktop | 17.2 | 31.3 | 37.5 | 38.0 | 0 |
| CodeMirror | desktop | 8.8 | 16.8 | 18.9 | 19.6 | 1 (63 ms) |
| Monaco | mobile | 15.7 | 28.7 | 33.0 | 60.1 | 0 |
| CodeMirror | mobile | 9.9 | 16.8 | 18.3 | 18.3 | 0 |

Monaco's keydown-to-frame p99 already exceeds the brief's proposed 25 ms target on main. This metric includes one frame of rendering (≈ 16.7 ms at 60 Hz), so a p99 under 25 ms means "painted in the next frame or the one after". The target is not met by Monaco before any change.

## After this work

Rebased onto origin/main `2e52b5b` (so the after-figures also include main's own commits since `e8654c9`).

Bundle: entry JS **280,196 B** gzip (+914 B, budget 285,000), entry CSS **44,947 B** (+926 B, budget 47,000). `check:bundle` exit 0.

Lazy chunks added by this work (raw / gzip bytes, from `dist-site/assets`), loaded only when the feature is opened:

| Chunk | Raw | Gzip |
|---|---|---|
| DebugStudio | 160,127 | 48,616 |
| EditorWorkbench | 35,009 | 12,333 |
| pyAdapter | 15,962 | 6,359 |
| HistoryTool | 14,362 | 5,241 |
| AccessoryBar | 12,496 | 4,985 |
| SchemaTool | 13,921 | 4,850 |
| TestsTool | 12,336 | 4,345 |

CmEditor (53,190 B gzip) existed before and still loads only on touch devices or with `?editor=codemirror`. Monaco is still fetched from its CDN only when Monaco is the chosen engine, so mobile downloads no Monaco.

Other measurements (agents' benchmarks during development):
- SQL completion p95: 6.9–12.4 ms on a 200-line query (target ≤150 ms).
- Python tracing: 700k events, 39 ms untraced vs 1,466 ms traced. Normal debug runs stop at the 5,000-event budget.
- SQL diagnostics debounce: 500 ms in both engines. Monaco's `watchDiagnostics` already used 500 ms on main; the new CodeMirror lint watcher matches it for parity. The brief's proposed 700–900 ms was not adopted, to keep the existing feedback timing; this target is **not met**, by choice.

Typing latency after this work: **not measured.** During the release window the machine ran other sessions' Playwright/WebKit suites (load average 20–57), so a keydown-to-frame benchmark would measure the load, not the editor. Run `PERF_TYPING=1 npx playwright test e2e/perf-editor-typing.spec.ts --project=desktop --project=mobile` on a quiet machine against a production build to fill this in. The proposed targets "typing p99 ≤25 ms" and "no long tasks from diagnostics" are therefore unverified for this release; Monaco missed the 25 ms p99 on main before any change (table above).
