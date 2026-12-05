# Phase 6 stage 1: datasets UI notes

Date 2026-12-05. Branch `phase6/data-engineering-lab`. Agent: datasets UI (port 5704). Nothing was committed.

## Done

- `/datasets` lists every dataset that `datasetSlugs()` finds. For each one it shows the title (linked), a short description, the number of tables, total rows, number of outcomes, and the row count of each table. The list ends with `(N datasets)`. No slug is hardcoded, so all 7 datasets on disk at build time were listed.
- `/datasets/:slug` has these parts:
  - Breadcrumb, title, description, and a line of figures (tables, rows, documented outcomes).
  - Context ("The situation"), objectives, and a table list with row counts that links to each table's section.
  - Licence and provenance (kind, text, optional source, generator, seed).
  - The ER diagram, using the existing theme-aware `src/components/ErDiagram.tsx` fed by `erDiagramSource` from `lib/data.ts`. The foreign keys are also listed as text next to it.
  - Per table: the data dictionary (column, SQL type, nullable, key or reference, description), a preview of the first 10 real rows (ordered by primary key, NULL shown with the `Null` glyph), and a Download CSV button. The CSV is built in the browser with `toCsv`, named with `datasetCsvName`, and offered through a Blob and an object URL. No server is involved.
  - Documented outcomes: the question, the reference SQL as code, and the answer as a table.
- Unknown slug: the route loader returns null, so the site's real 404 page renders, with status 404 from the static host. The page component also has its own not-found state (`ERROR: dataset "x" does not exist`, a link back, `(0 rows)`) for any render that bypasses the loader.
- Ledger identity:
  - Sections open with the 3 px rule and rows are separated by hairlines. There are no cards inside cards; the ER figure is the one chamfered panel.
  - No pills, no gradients, no shadows. Mono is used for every count, type and key, the serif for the h1, and the ink-and-underline style for links.
  - No ember is used: nothing on these pages is an earned or changed state.
  - Errors use a danger colour together with an `ERROR:` text cue.
- Accessibility:
  - Every table has a `<caption>` and `<th scope="col">` headers.
  - Each wide table sits in a focusable, labelled `role="region"` that scrolls on its own, so it can be reached and scrolled by keyboard.
  - The CSV buttons have names such as "Download orders as CSV (800 rows)", and a `role="status"` line confirms each download.
  - Focus uses the global focus ring; the e2e checks `:focus-visible` with a non-none outline after keyboard focus.

## Files

Owned (new):
- `frontend/src/site/pages/DatasetsPage.tsx`: the index page (lazy chunk).
- `frontend/src/site/pages/DatasetDetailPage.tsx`: the detail page (lazy chunk): head, after-mount load, body.
- `frontend/src/site/components/lab6/datasets/`:
  - `DatasetRoutes.tsx`: the only entry-chunk code. Two thin route elements, the chunk preload, and the route loaders.
  - `routeData.ts`: index and detail page data, plus the prerender paths (own chunk).
  - `meta.ts`: metadata derived from a `DatasetDoc` (index entry, detail meta). It contains no rows.
  - `DatasetHead.tsx`: the prerendered head and the not-found state.
  - `DatasetTableSection.tsx`: dictionary, preview and CSV button for one table.
  - `DatasetSchema.tsx`: ER diagram (reused component) and the relationships list.
  - `DatasetOutcomes.tsx`: outcomes, and `answerColumns` (answer headers taken from the reference SQL's `AS` aliases or plain columns, otherwise `column N`).
  - `LedgerTable.tsx`: the ruled table inside a scroll region.
  - `csvDownload.ts`: `csvFile` and `downloadCsv` (Blob and object URL).
- `frontend/src/test/siteLabDatasetsUi.test.tsx` (18 tests).
- `frontend/e2e/phase6-datasets.spec.ts` (6 tests × desktop/mobile).

Minimal hook in a file I do not own (rule 11; the file was re-read right before each edit):
- `frontend/src/site/routes.tsx`: one comment line, one import line from `components/lab6/datasets/DatasetRoutes`, and two route entries (`/datasets`, `/datasets/:slug`) next to `/data-profiler`. `navigation.ts` was not touched; the coordinator adds nav.

Not touched: the loader, the contract, dataset content and generators, `types.ts`, the build scripts.

## Decisions

1. **Lazy pages that still prerender, without a build-script change.**
   - The route loader (`datasetsIndexLoad` / `datasetDetailLoad`) preloads the page chunk. The prerender, client navigation and the dev server all `await route.load` before rendering, so the page module is present and renders synchronously with its metadata.
   - On the first load of a prerendered page, the chunk has not arrived when the app hydrates. The route element then keeps the server HTML verbatim (`dangerouslySetInnerHTML` with the existing DOM's `innerHTML`, so the markup is identical and there is nothing to patch). It swaps in the real page when the chunk arrives.
   - First attempt, rejected: suspending inside a Suspense boundary (selective hydration). It failed in the browser with **React error #421**: the app's providers update context right after hydration, and an update that reaches a still-dehydrated boundary makes React drop the server HTML and client-render the fallback. The unit test "first load ..." now hydrates server HTML with a fresh, non-preloaded module and asserts there are zero console errors, that the server h1 stays, and that the body appears afterwards.
2. **What prerenders.**
   - Index: every dataset's title, description and table/row/outcome counts.
   - Detail: the head (title, description, context, objectives, table names with row counts, licence and provenance).
   - Everything else loads after mount: dictionary, ER diagram, preview rows, outcomes (whose answers are values from the data) and CSV.
   - Tests and the e2e check that the prerendered HTML holds no row values (for example `>Kemi Ember<`) and no preview table.
3. **Page data without editing `types.ts`.** The two optional fields (`labDatasets`, `labDataset`) ride on `PageData` through `WithDatasets = PageData & DatasetsPageData` in `meta.ts`. One optional field on `PageData` would remove the cast; this is left to the integration owner.
4. **Index on client navigation.** Embedding the summaries in client-side route data would fetch every dataset JSON before the navigation could switch pages. So the index embeds them only when prerendering (`import.meta.env.SSR`), and after a client navigation the page loads them after mount. The detail route always embeds its one dataset's meta. That JSON is needed for the preview anyway, and the module cache dedups the fetch.
5. **Outcome answer headers.** Answers are stored as bare cells. Headers come from the reference SQL only when the outer select list has the same width and the item is `AS alias` or a plain column. Otherwise the header is `column N`, never a guess.
6. **Preview size:** `PREVIEW_ROWS = 10` per table. The full table is in the CSV.

## How to test

From `frontend/`:

```
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/pages/DatasetsPage.tsx src/site/pages/DatasetDetailPage.tsx src/site/components/lab6/datasets src/site/routes.tsx src/test/siteLabDatasetsUi.test.tsx
TZ=UTC npx vitest run src/test/siteLabDatasetsUi.test.tsx --poolOptions.threads.maxThreads=2
DF_DIST=dist-site-p6d node scripts/build-site.mjs && node scripts/check-prerender.mjs dist-site-p6d
node scripts/serve-dist.mjs dist-site-p6d --port 5704      # background
E2E_BASE_URL=http://127.0.0.1:5704 E2E_SHOTS=1 npx playwright test e2e/phase6-datasets.spec.ts --project=desktop --project=mobile --retries=0 --output=<private dir>
```

`E2E_SHOTS=1` turns on the dark and paper screenshots; without it that one test is skipped. The spec sets `serviceWorkers: "block"`. The projects use `channel: "chrome"` from `playwright.config.ts`.

## Verification evidence (what I ran and saw)

- `npx tsc --noEmit -p tsconfig.json`: no errors in my files. The final run printed one error in another agent's in-progress file: `src/test/siteLabCases.test.ts(16,74): error TS6133: 'CaseTask' is declared but its value is never read.` I did not fix it.
- `npx eslint` on all owned files and `routes.tsx`: clean. The e2e folder is in the eslint ignore list.
- `TZ=UTC npx vitest run src/test/siteLabDatasetsUi.test.tsx --poolOptions.threads.maxThreads=2`: **18 passed**. The tests cover:
  - route data: prerender vs navigation, unknown slug is null, paths from `datasetSlugs()`;
  - index: from page data, after mount, and SSR (stable, no row data, no `<!--$!-->`);
  - detail: SSR head only (stable, no row data, no dictionary or preview, no outcome answer); hydration without mismatch; first-load hydration with the chunk not yet loaded (zero console errors); dictionary, ER source, preview rows and outcomes after mount; client navigation without meta;
  - not-found slug;
  - CSV: text equals `toCsv` under name `sales_orders.csv`, 801 lines; `downloadCsv` passes a `text/csv` Blob to a temporary link and revokes the URL; the UI button produces `region_id,name\n1,North\n2,South\n3,East\n4,West\n`;
  - `answerColumns`, `schemaTables`, `relationships`.
- Private build `DF_DIST=dist-site-p6d node scripts/build-site.mjs`: `Prerendered 1170 pages (1143 in sitemap)`. `check-prerender`: no failed Suspense boundaries. 8 dataset pages were prerendered (the index plus 7 details). `/datasets/sales/index.html` contains no `Kemi Ember`.
- E2E against that build (port 5704), desktop 1440 and mobile 390: **12 passed (29.6 s)**. The spec covers:
  - prerendered metadata and no row data;
  - the index lists all datasets with counts, then a client navigation to a detail page and back to the index;
  - detail: dictionary, mermaid SVG, 10 preview rows, outcomes, keyboard focus ring on the CSV button, a real browser download of `sales_orders.csv` with 801 lines;
  - every listed dataset opens with no console errors and no horizontal overflow;
  - an unknown slug returns 404;
  - screenshots.
- Two bugs this run found and I fixed, so it was not green on the first try:
  1. React #421 on hydration (decision 1).
  2. Horizontal overflow, 162 px on `/datasets/hr` at 1440 and up to 940 px at 390. It had two causes: grid items had `min-width: auto` (fixed with `grid-cols-1`), and `sr-only` text in wide table cells escaped the scroll region because the region was not a containing block (fixed by making the region `relative`).
- **Entry chunk** (`site-*.js` loaded by `index.html`), gzip -9. The baseline is a client build of the same tree before my route lines existed.

  | Build | Raw | Gzip -9 |
  | --- | --- | --- |
  | Baseline | 3,803,687 B | 1,139,918 B |
  | Final private build | 3,805,322 B | 1,140,533 B |
  | Change | **+1,635 B** | **+615 B** |

  Of the 10 KB phase budget, 0.6 KB is used. The pages and their data are separate chunks: `DatasetDetailPage` 5,146 B gz, `DatasetsPage` 1,649 B gz, `loader` 1,732 B gz, `routeData` 322 B gz, plus one chunk per `dataset.json`. Mermaid stays in its existing lazy chunk.

  Prerendered HTML sizes: `/datasets/index.html` 74,786 B and `/datasets/sales/index.html` 60,881 B raw. Most of each is the shared shell and the embedded page JSON, which now holds the dataset summaries or meta.
- Screenshots (Playwright, `--output` dir, scratchpad): `/private/tmp/claude-501/s/043377805808/scratchpad/p6d/e2e-out/phase6-datasets-screenshots-dark-and-paper-{desktop,mobile}/datasets-{index,detail}-{dark,light}-{desktop,mobile}.png`. I looked at:
  - index dark 1440 and index paper 390: the ruled list, mono counts, no overflow;
  - detail paper 1440: head, the ER diagram on paper colours, dictionaries, previews, outcomes;
  - detail dark 390: tables scroll inside their regions.

  The scratchpad can be cleared by the system; copy the screenshots out if they are needed for review.
- Cleanup: the server on 5704 was stopped and `dist-site-p6d` was deleted.

## Open issues / not verified

- **Index after client navigation** fetches every dataset JSON after mount (7 chunks, each at most 150 KB gzip by budget). The fix is a small build-time manifest (slug, title, counts). That needs a generated file or a build step, which is outside my files.
- **ER diagram on phones**: mermaid scales the whole diagram to the column width, so at 390 px the boxes are small; the text list of foreign keys is next to it. Mermaid (about 1 MB) is fetched on every detail visit, the same as on `/schema` and the project pages. I did not gate it behind an in-view check.
- **The frozen server HTML on first load** is not interactive until the page chunk arrives (about 5 KB gz). Its links are plain anchors in that window, so a click is a full page load. The CSV buttons are not affected: they only exist after the dataset loads, which is after the swap.
- `PageData` cast: see decision 3.
- `related` refs on datasets are not shown: they are empty for sales, and case studies (stage 2) do not exist yet.
- Not run: Firefox and WebKit, a mid-range phone CPU profile, a screen reader, CLS measurement, the full test suite.
