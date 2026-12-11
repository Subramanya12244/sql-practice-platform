# C2 stage 2 notes: APIs and HTTP concept notes

Owner: Agent C2. Files written: `frontend/src/site/content/klib/apis/*.ts` (17 files) and this file. No guest edits to other owners' files.

## Status (2026-12-11): all 17 notes published
| id | kind | executed (cpython) / illustrative | widget |
|---|---|---|---|
| api-client-server | gap | 1 / 0 | api-request-lifecycle |
| api-http-fundamentals | gap | 1 / 1 | api-request-lifecycle |
| api-request-response-lifecycle | gap | 1 / 1 | api-request-lifecycle |
| api-headers | gap | 1 / 1 | api-request-lifecycle |
| api-url-path-query-params | gap | 2 / 0 | - |
| api-request-bodies | gap | 1 / 1 | - |
| api-oauth2 | gap | 2 / 1 | api-auth-flow |
| api-idempotency | gap | 1 / 1 | api-retry-backoff |
| api-filtering-sorting | gap | 1 / 1 | api-pagination |
| api-webhooks | gap | 1 / 1 | - |
| api-versioning | gap | 2 / 1 | - |
| api-openapi | gap | 1 / 1 | - |
| api-rest-architecture | visual entry (e101, e102) | 1 / 1 | api-request-lifecycle |
| api-status-codes | visual entry (e102, e107, e108) | 1 / 1 | - |
| api-authentication | visual entry (e105, a163) | 2 / 1 | api-auth-flow |
| api-pagination | visual entry (e106, a163) | 2 / 1 | api-pagination |
| api-retries-rate-limits | visual entry (e107, e103, e108) | 2 / 1 | api-retry-backoff |
| **total** | | **23 / 15** | |

Visual entry notes link their Daily lessons in `deeperReading` and do not copy text. Executed examples use a real local `http.server` (127.0.0.1, port 0, daemon thread) or pure stdlib computation (urllib.parse, hmac/hashlib, PKCE with the RFC 7636 Appendix B vector, seeded jitter). Illustrative examples are raw HTTP, curl, YAML and `requests` snippets, all `run:"none"` with an `outputNote`.

## Conventions used
- Python examples: `code: String.raw\`...\`` so `\r\n` and `\d` stay literal; stdlib only; `Date`/`Server` headers, ports, dates and timings are never printed; waits use injected fake sleeps; randomness is seeded.
- Sequence diagrams (`DiagramSpec kind:"sequence"`): `lanes` = actors; one node per actor (node id = lane id, `lane` set); edges in chronological order, each with an `id` and `kind` message/return/async; `steps.show` lists node and edge ids. **D: please render edges in array order as time order.**
- Daily links: `day:eNNN` -> `/daily/engineer/day/NNN`, `day:aNNN` -> `/daily/analyst/day/NNN` (lib/daily.ts `dayHref`).
- Outputs are real stdout from `.venv-daily/bin/python -I` (Python 3.14), pasted by a scratch filler script, then checked by `klibExamples.test.ts`.

## Tests
- `npx vitest run src/test/klibExamples.test.ts`: 251 passed, 1 skipped (all 17 API notes, every cpython example matches).
- Scratch link validator (prerequisites, related, deeperReading entry ids and hrefs, practice refs and hrefs, KLIB topic ids, widget ids): all 17 ok.
- `npx tsc -b`: exit 0, no errors (2026-12-11).
- `npx vitest run src/test/klibRegistry.test.ts`: 22 passed, 2 failed. Both failures are "generated index is current" / "search entries are every published entry": B's committed index under `content/klib/generated/` predates the new API notes. Fix: `cd frontend && npm run klib:index` (B-owned output, not run by C2). All id/href/resolution checks pass.

## Open issues
- Reason phrases come from the interpreter: Python 3.13+ prints "Unprocessable Content" for 422 (RFC 9110 name); Python 3.12 prints "Unprocessable Entity". The harness venv is 3.14, so the stored outputs match it; a 3.12 interpreter would fail that example.
- No `learningTopics` in `covers`: lib/learning/topics.ts has no API topic (API exercises sit under `python:etl`, which would over-match). Contextual links use exercise concept strings and the note slug `python-api-integration` instead.
- No dev-fastapi links (no such content yet); api-openapi mentions code-first frameworks generically.
