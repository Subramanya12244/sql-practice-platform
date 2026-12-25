# F1: recovery from missing assets

Baseline: `main` at `2e52b5b`. The site is served by Cloudflare Workers static assets, without a Worker script.

## The failure

`public/_headers` gave `/assets/*` the header `Cache-Control: public, max-age=31536000, immutable`. `_headers` rules match on the URL
only, so Cloudflare also sent it with the 404 for a file that was not there. While a deploy spreads (up to a few seconds), new HTML can
reach a location that still serves the old files. The browser then received a 404 it was allowed to keep for a year.

Reproduce: serve a page that imports `/assets/x.js`, answer the import with a 404 carrying the old header, then make the file available
and reload. Chrome keeps failing without asking the server again. Playwright's Firefox and WebKit asked again in this test, so the
permanent failure is confirmed in Chrome only.

How many learners were affected is unknown: the site collects no error reports.

## Two caches

| Cache | Filled by | Could it hold the bad 404? |
|---|---|---|
| Browser HTTP cache | the browser, following `Cache-Control` | Yes. This is where the fault was. |
| Cache Storage | `sw.js` | No. It stored only `ok` responses. The test for a bad entry there has to plant one. |

The service worker's own `fetch()` goes through the HTTP cache, so the old worker received the stored 404 as well.

## The fix

| File | Change |
|---|---|
| `frontend/public/_headers` | The `/assets/*` rule is removed. Cloudflare's default applies: `public, max-age=0, must-revalidate` with an ETag, for 200s and 404s. |
| `frontend/public/sw.js` | One retry with `cache: "reload"` after a 404 or 5xx. Only real files are cached or served from the cache. Offline, a copy still in the HTTP cache is used. The cached home page is a fallback for page navigations only. |
| `frontend/src/site/lib/chunkRecovery.ts`, `entry-client.tsx` | Same reload guard (one per minute). The outcome is recorded as `CHUNK_LOAD_RELOAD` or `CHUNK_LOAD_FAILED`. |
| `frontend/scripts/serve-dist.mjs` | Sends Cloudflare's default headers and applies `_headers` rules to 404s too. It used to drop `Cache-Control` from 404s, which hid this fault from every browser test. |

**The header change and the worker retry must be released together.** Under the old header, a retry that still gets a 404 would store
another one-year 404.

### What the worker does with a request under `/assets/`

1. A valid copy in Cache Storage is returned with no network request.
2. Otherwise one normal request is made.
3. A 404 or 5xx is retried once, bypassing and replacing the HTTP cache entry. A second failure is returned with its real status.
4. A network error is not retried. The worker looks in the HTTP cache only (`only-if-cached`), then lets the error through.

Other origins (Supabase, jsDelivr), other methods and other paths are never retried.

### Why a reload is still sometimes needed

`chunkRecovery.ts` reloads once when a lazy chunk still fails after the retry, because only new HTML can name the replacement for a
deleted chunk. It does nothing if it already reloaded in the last minute or cannot record that it did. The error screen then offers a
manual reload.

## Trade-offs

- **Revalidation:** without a worker, or on the first load after a deploy (the asset cache is per build), each asset costs one conditional
  request. An unchanged file is answered with an empty 304. The effect on page load time has not been measured.
- **Offline:** the old rule also let the HTTP cache answer offline. With `max-age=0` it does not, so step 4 asks for that copy
  explicitly. Pages without a worker lose this, but they could not load their HTML offline either.
- **Cloudflare suggests** the long `immutable` rule for hashed files. Leaving it out is deliberate.

## Rejected alternatives

| Alternative | Reason |
|---|---|
| A status condition in `_headers` | Not supported. |
| A short `max-age` | Leaves a shorter broken period. |
| `stale-while-revalidate` | Serves the stored 404 once more by design. |
| `no-store` | Downloads every asset in full each time. |
| Patterns per file type | They match missing files as well. |
| A Worker script for 404s | Outside the approved scope; it would use the free request quota. |

## What is solved, and what is not

| Case | Result |
|---|---|
| New visitor meets a missing file | Solved: the next load asks again. |
| Browser already holds a one-year 404, page controlled by the new worker | Repaired by the retry. |
| Browser already holds a one-year 404, no worker | Not repaired under the same URL. Next page loads repair it once the worker is installed. If the entry script itself is the bad file, the worker is never registered; this release changes the entry script's name, which avoids old copies of it. |
| New HTML, file missing for several seconds | The immediate retry can still fail. One reload follows for lazy chunks; a later load works. |
| Old tab or old HTML asks for a deleted chunk | Not solved by F1. One reload fetches the new HTML. |
| Rollback | The same, in the other direction. |
| Old worker still in control just after the release | It has no retry. The new worker takes over after its update check, so repair can take one more load. |

Complete old-tab reliability needs the previous release's assets to be included in each deploy, as
[Cloudflare describes](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/). That is separate work.

## Tests

- `frontend/src/test/siteServiceWorkerAssets.test.ts`: the real `sw.js` against a scripted network.
- `frontend/src/test/siteServeDistHeaders.test.ts`: the real `_headers` on 200s and 404s, and the old rule reproducing the fault.
- `frontend/src/test/siteChunkRecovery.test.ts`: the reload guard and its reporting.
- `frontend/e2e/regression-p0-assets.spec.ts`: Chromium, Firefox and WebKit, desktop and mobile. Part 2 needs a build:

```bash
cd frontend
E2E_BASE_URL=http://127.0.0.1:1 E2E_DIST=dist-site npx playwright test e2e/regression-p0-assets.spec.ts
# add E2E_ENGINES=firefox --project=firefox-desktop --project=firefox-mobile (same for webkit)
```

The browser spec is not in the CI gate yet.

Limits of the browser tests:
- Playwright's WebKit is not Safari. It does not serve a worker from its HTTP cache offline, even under the old rule, so that test is
  skipped there.
- The repair of a stuck 404 is proven in Chromium only, because only Chromium got stuck.
- Playwright's Firefox stops responding after `reload()` on a page controlled by a worker, so the spec opens the URL again instead.

The headers were also checked with `wrangler dev` 4.157.0 (Cloudflare's asset server, run locally). They have not been checked on a
deployed preview.

## Python start failures seen while testing

`regression-p1-python.spec.ts` ("Run prints output...") sometimes failed during this work with "Python could not start. Its runtime could
not be loaded from its content delivery network." F1 does not cause it: the same failure happened on a build without F1.

The app stops a Python start after 60 seconds (`START_LIMIT_MS` in `pyodide.worker.ts`). The test clicks Run once and then waits up to
180 seconds for output, so a start that fails after one minute shows up as a three-minute timeout.

Comparison on 2026-12-25, one run at a time, new browser profile each time, desktop Chrome, both builds served locally.
A = `d3570d7` with F1, B = `d3570d7` without F1. Times in seconds.

| Run | Pyodide download | Start and first run after download | Whole test | Result |
|---|---|---|---|---|
| A1 | 4.8 | 2.1 | 8.9 | pass |
| B1 | 24.0 | 1.9 | 30.9 | pass |
| A2 | 4.4 | 1.5 | 7.8 | pass |
| B2 | 4.2 | 1.7 | 7.8 | pass |
| A3 | 5.0 | 1.9 | 11.9 | pass |
| A3, same profile again | 0.1 | 1.7 | 2.7 | pass |
| B3 | 4.3 | 1.5 | 7.7 | pass |
| B3, same profile again | 0.1 | 1.7 | 2.7 | pass |
| A4 | 7.1 | 2.9 | 15.1 | pass |
| B4 | did not finish | not reached | 68.9 | failed with the message above |

- In B4, `python_stdlib.zip` and `pyodide.asm.wasm` (about 5 MB together) had not finished when the limit was reached. No request
  reported an error. Another test suite was running on the same machine (load average 33 on 10 cores). Whether the processor or the
  network was the bottleneck was not measured.
- The worker cannot affect these downloads: the first line of its fetch handler returns for any request that is not a GET to our own
  origin, and Pyodide comes from `cdn.jsdelivr.net`. In every run the Pyodide files bypassed the worker, none were in Cache Storage, and
  the runtime was started once.

The phone test "Pyodide CDN failure ... Retry works once the CDN is back" failed three times in five runs with F1 and passed three times in
three runs without it. To see whether that difference was real, an instrumented copy was run in turn on both builds:

| Batch | With F1 | Without F1 |
|---|---|---|
| 1, 12 runs each | 11 passed, 1 not valid | 10 passed, 2 not valid |
| 2, 15 runs each | 14 passed, 1 failed | 14 passed, 1 failed |

- The three runs that are not valid overlap a time when the laptop was asleep (macOS power log).
- In batch 2, `pyodide.asm.wasm` did not arrive in either failure: `ERR_CONNECTION_RESET` without F1, still unfinished at the limit
  with F1. The next runs on both builds needed 15 to 34 seconds for the same downloads instead of about 6.

So the cause is a slow or broken connection to the content delivery network, combined with the fixed 60-second limit. These samples are
too small to measure a small difference in failure rates.

A learner on a slow connection can meet the same limit. Changing it is separate work
(the practice database got such a change in `8d277f0`).

## Follow-ups

- `/data/*` has the same fault with a one-hour limit (`max-age=3600` is sent with 404s).
- F2: cache names change with every build, so each deploy still empties the offline cache.
- Include the previous release's assets in each deploy.
- Add the browser spec to the deploy gate.
- Python start: the 60-second limit covers the download, so a slow connection ends it (see above).

## References

- [Static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/)
- [Version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/)
- [RFC 9111, HTTP caching](https://www.rfc-editor.org/rfc/rfc9111)
- [Fetch: request cache mode](https://fetch.spec.whatwg.org/#concept-request-cache-mode)
