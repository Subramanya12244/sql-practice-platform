# D2 — Interactive visual explanations (stage 2 notes)

Status: all 17 `WidgetId`s delivered and registered (updated 2026-12-11). No commit, push or deploy.

## Delivered widget ids (`components/klib/widgets/registry.ts`)
| Id | Simulator (`lib/klib/widgets/`) | View (`components/klib/widgets/`) | Scenarios | Checked against | Chunk gzip |
|---|---|---|---|---|---|
| sql-logical-order | `sqlLogicalOrder.ts` | `SqlLogicalOrderWidget.tsx` | aggregate / CTE+DISTINCT / window | PGlite (every row-set step) | 4.2 KB |
| sql-join | `sqlJoin.ts` | `SqlJoinWidget.tsx` | INNER / LEFT / RIGHT / FULL / anti-join | PGlite (each join's result) | 3.0 KB |
| sql-group-by | `sqlGroupBy.ts` | `SqlGroupByWidget.tsx` | GROUP BY (NULL group) / + HAVING / WHERE first | PGlite (running aggregates after every row + result) | 2.7 KB |
| sql-window-frame | `sqlWindowFrame.ts` | `SqlWindowFrameWidget.tsx` | ROWS / RANGE running, ROWS 2 PRECEDING, RANGE 1 PRECEDING | PGlite (every per-row frame sum + result) | 2.8 KB |
| api-request-lifecycle | `apiRequestLifecycle.ts` | `ApiRequestLifecycleWidget.tsx` | cold / keep-alive reuse / 304 | unit (Content-Length, doc names/IPs, no timings) | 4.3 KB |
| api-auth-flow | `apiAuthFlow.ts` | `ApiAuthFlowWidget.tsx` | success / state mismatch / expired token + refresh / missing scope 403 | unit (PKCE S256 recomputed) | 5.0 KB |
| api-retry-backoff | `apiRetryBackoff.ts` | `ApiRetryBackoffWidget.tsx` | none / fixed / exponential / full jitter / 400 / server down | unit (jitter bounds, Retry-After, 400 never retried) | 3.7 KB |
| api-pagination | `apiPagination.ts` | `ApiPaginationWidget.tsx` | insert / delete / no change | PGlite (every offset and cursor page) | 3.3 KB |
| de-etl-stages | `deEtlStages.ts` | `DeEtlStagesWidget.tsx` | quarantine / fail fast / re-run (idempotent upsert) | unit | 4.9 KB |
| de-batch-vs-stream | `deBatchVsStream.ts` | `DeBatchVsStreamWidget.tsx` | on time / late events (lateness, drop, backfill) | unit | 3.8 KB |
| de-kafka-flow | `deKafkaFlow.ts` | `DeKafkaFlowWidget.tsx` | steady / consumer joins (rebalance) / crash before commit | unit | 4.8 KB |
| de-airflow-dag | `deAirflowDag.ts` (reuses `lib/lab/dag.ts` `executeRun`) | `DeAirflowDagWidget.tsx` | all succeed / flaky retry / permanent failure | unit | 3.2 KB |
| de-data-quality | `deDataQuality.ts` | `DeDataQualityWidget.tsx` | block / quarantine / warn only | PGlite (failing rows per check) | 3.9 KB |
| py-references | `pyReferences.ts` | `PyReferencesWidget.tsx` (+ `pyParts.tsx`) | aliasing / rebinding vs mutation / mutable default | CPython (reprs + identity groups after every line) | 3.0 KB |
| py-call-stack | `pyCallStack.ts` | `PyCallStackWidget.tsx` | fact(3) / fib(3) / exception unwinding | CPython (sys.settrace push/pop/unwind + stdout) | 3.4 KB |
| py-generator | `pyGenerator.ts` | `PyGeneratorWidget.tsx` | next()+StopIteration / send() / for loop | CPython (getgeneratorstate/locals at each checkpoint) | 3.9 KB |
| py-decorator | `pyDecorator.ts` | `PyDecoratorWidget.tsx` | one decorator (functools.wraps) / stacked | CPython (call order, `__name__`, `__wrapped__`) | 3.9 KB |

Shared lazy chunks: `WidgetShell` 5.6 KB gzip (shell + `widgets.css` string + parts), `pyParts` 1.5 KB. Nothing in the entry: private build `dist-site-d2` entry JS 262,984 B / CSS 43,328 B gzip (budgets 265,000 / 46,000), prerender check clean.

## API
- Mount: `<WidgetMount id={WidgetId} caption={string} />` from `components/klib/widgets/WidgetMount.tsx` (D's `ConceptNoteView` uses it with `WIDGET_LOADERS`).
  SSR and first client render: static `<figure>` with title, "Conceptual simulation" label, caption (inline `code`), a text summary (`lib/klib/widgets/meta.ts`) and a "Start interactive explanation" button. The module is imported in `useEffect` only: on click (focus then moves to the widget title) or within 300px of the viewport (IntersectionObserver). No React.lazy/Suspense. Unregistered id: says the interactive version is not available. Import failure: alert + retry.
- Inline CSS is rendered with `<style dangerouslySetInnerHTML>` (static constant strings only), so server and client markup match (React escapes `>` in text children, which caused #418 on note pages; fixed 2026-12-11, covered by a hydration test).
- Registry: `WIDGET_LOADERS`, `registeredWidgetIds()`, `isWidgetRegistered(id)`.
- Widget module: default export `(props: { caption?: string; autoFocus?: boolean })` on `WidgetShell` (title, badge, scenario radio group, stage, aria-live narration, Reset / Back / Play-Pause / Next 44×44 buttons + step range, keys Left/Right/Home/End/Space outside form fields, "All N steps as text" list, verification note, reduced-motion note). `WidgetShell` is generic over the scenario type.
- Simulators: pure, DOM-free `Scenario<Step>[]`; every step has `title` + `text` (narration and text alternative). SQL/DQ/pagination steps carry `verify: { sql, rows }`.
- CSS: `widgets.css` (`?inline`) with `klw-*` classes only (no new Tailwind utilities, so entry CSS is unchanged). Colours from site/Theme Studio tokens; states as colour + glyph + word. Colour transitions only under `prefers-reduced-motion: no-preference` and `html:not([data-df-motion="reduce"])`. No autoplay; Play is a user action and swaps state without movement.
- Provenance: every widget says "Conceptual simulation"; checked ones add "checked against PostgreSQL 18 (PGlite) / CPython in DataForge's test suite" (never "executed").

## Tests
- `src/test/klibWidgetsSql.test.ts` (PGlite, 4 SQL widgets), `klibWidgetsApi.test.ts` (unit + PGlite pagination), `klibWidgetsDe.test.ts` (unit + PGlite data quality), `klibWidgetsPy.test.ts` (CPython via KLIB_PYTHON / .venv-daily / python3), `klibWidgetsRender.test.tsx` (SSR fallback for all 17 ids, raw CSS in `<style>`, hydration without mismatch; client: load on click, focus, Next/Back/keys/End/Reset, narration, text list, every scenario to its last step).
- 2026-12-11: `TZ=UTC npx vitest run src/test/klibWidgets` → 5 files, 121 passed, 1 skipped (the "no interpreter" guard; CPython present). eslint clean; `tsc -b` has no errors in widget files.
- e2e `e2e/klib-widgets.spec.ts` (desktop + mobile, against `serve-dist` of `dist-site-d2`): prerendered fallback without widget code, 10 notes (one per referenced widget) load + step + keys + 44 px targets + no horizontal overflow, no hydration errors, focus on Start, reduced motion (no autoplay, Play still steps), scroll-into-view auto-load. Result: see "e2e" below.

## e2e
2026-12-11, rebuilt `dist-site-d2` after the `<style>` fix (entry JS 262,964 B / CSS 43,328 B gzip, prerender clean): `E2E_BASE_URL=http://127.0.0.1:4196 npx playwright test e2e/klib-widgets.spec.ts --project=desktop --project=mobile` → 28 passed. Screenshots (join, Kafka, window frame on a 390 px phone) checked by eye: no clipping beyond the intended horizontal scroll of wide tables/SVGs inside the widget.

## Guest edits
None.

## Open issues
- sql-group-by, de-airflow-dag, de-data-quality, py-* are not yet referenced by any concept note, so the e2e covers them only through the render tests.
- Widget SVGs (sequence, DAG, Kafka logs, heap) have `min-width: 520px` and scroll horizontally inside the widget on phones; the text narration and step list carry the same content.
- Not checked in Firefox/WebKit (Chrome only).
