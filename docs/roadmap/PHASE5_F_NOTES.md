# Phase 5, agent F: data integrity, performance, QA of the data layer

## What was done

`Progress.events?: AttemptEvent[]` (additive, `version` stays 1) with one writer, dedupe, caps, union merge, validation, sync, export/import, plus integrity fixes, compat tests and a perf script.

### Files

| File | Change |
| --- | --- |
| `lib/learning/events.ts` (new) | `appendEvent`, `nextEvents` (pure core), `eventsFor`, `mergeEvents`, `pruneEvents`, `validateEvents`, `sanitizeEvents`, `eventId`, `normalisePayload`, `resetEventDedupe`, `DEDUPE_WINDOW_MS` |
| `lib/progress.ts` | `events` field; `appendEventToProgress`; events written inside the same `write()` by `recordAttempt`, `recordHint`, `markRevealed`; `recordAttempt` now returns `boolean`; `recordHint(num, level, stage?)`; `sessionFactsFor`; `replaceProgress`/`resetProgress` clear dedupe memory |
| `lib/account.ts` | `RemoteState.events`, `RemoteState.mockTopics`; `progressToState`, `mergeProgress` (union, sanitised remote events; mock topics restored) |
| `lib/progressValidate.ts` | optional `events` check with a plain message |
| `lib/pyPractice.ts` | event hook in `recordPyAttempt(slug, ok, at?, code?)`; `sqlp.py.stats` unchanged |
| `lib/dailyExercise.ts` | one-line hook in `recordDailyCheck` (check event, dedupes a double fire) |
| `components/PracticePanel.tsx` | uses `recordAttempt`'s boolean so a double click does not add a second mistake or session attempt (3 lines) |
| `pages/PythonPracticePages.tsx` | passes the submitted code to `recordPyAttempt` (1 line) |
| tests | `siteLearningEvents.test.ts`, `siteLearningEventsSync.test.ts`, `siteProgressCompat.test.ts`; `siteWorkspaceDailyParity.test.tsx` edited (see below) |
| `frontend/scripts/qa/phase5-perf.ts` | perf script (`npx vite-node scripts/qa/phase5-perf.ts`) |

`types.ts` does not exist in this repo; the event types live in `lib/learning/contract.ts` (frozen), re-exported from `events.ts`.

## Rules

- **Cap**: 1000 newest events, 120 days, pruned on every append and every merge. Ordered by time; ties keep insertion order locally, tie-break by id in merges (so merge is commutative).
- **Dedupe window**: `DEDUPE_WINDOW_MS = 2000`. Fingerprint = `ref, t, ok, kind, lvl, n, sid` (+ optional `payload`). Same fingerprint inside 2 s = one action (`appendEvent` returns `null`). A real retry at 2 s or later is a new event. `payload` (SQL: whitespace and case normalised query; Daily: the code; Python: the code when the caller passes it) is compared in an in-memory table and never stored, so a different query inside the window is a new attempt. Without a payload the persisted log is compared. The in-memory table does not survive a reload (a double click never spans one).
- **Ids** are deterministic: `<time base36>.<hash of fingerprint+payload>`; an explicit `id` is idempotent.
- **`recordAttempt`**: a deduped call does nothing at all (no counter, no revision step, no mistake, no session attempt) and returns `false`. Real retries count.
- **Event content**: `attempt` has `ok`, `kind` (the error category, on failure), `lvl` (hint level in effect), `sid` and `sec` when a solve session is open. `sec` is the active seconds since the previous event of the same session, so the `sec` values of one session add up to its active time. `hint`: `lvl = stage ?? level` (B: pass the stage as the third argument of `recordHint`; until then `lvl` is the 1 to 5 ladder level). `reveal` is logged once, the first time the solution is revealed (level 5 logs `hint` then `reveal`). Python and Daily checks log `attempt` and `check`; they sync, unlike `sqlp.py.stats`.
- **Not logged**: `recordMock` (the entry has only per-topic aggregates, no per-item data), project tasks, assessment items (agent D calls `appendEvent` with `t: "assess"`).
- Two writes, not one: Python (`appendEvent` then `schedulePython`) and Daily (`appendEvent` then `updateDay`). SQL is one write.

## Sync and the stale-bundle case

Events travel in `profiles.state.events`. Merge is a union by id, never an overwrite; remote events are filtered one by one (`sanitizeEvents`) so a bad remote record cannot make the local record unreadable.

Stale old bundle (a tab loaded before deploy): its `progressToState` does not know `events`, so its push replaces the whole `profiles.state` and the account copy of the events is dropped. The tab's own localStorage still keeps them (the old bundle spreads the whole record when it writes). Mitigation, tested in `siteLearningEventsSync.test.ts`: any later state write from a current device re-uploads its local events (union with what is there), and a new device then gets them. What can be lost: events that exist only on the account because the device that wrote them was cleared, between the stale push and the next current push. There is no version column or compare-and-swap on `profiles.state` (known gap in `progressSync.ts`); a real fix is a server table `attempt_events` (migration, not done in this phase).

Two tabs in the same browser: the `storage` event reloads the other tab, but a write inside the delivery delay is last-writer-wins for the whole record (existing behaviour for every counter, not new).

## Integrity findings

Fixed:
1. Double click or double fire on SQL submit counted twice (audit defect 1): fixed by the dedupe rule above.
2. Python pass counted twice in `sqlp.py.stats`: `PythonPracticePages` calls `recordPyAttempt` from both `onCheckResult` and `onSolved` on a pass. The dedupe collapses them (attempts and passes are now +1, not +2).
3. `markRevealed` did not push state to the account; it does now when it logs a reveal.
4. `mocks[].topics` was lost by sync (the `mock_sessions` table has no column): now carried in `profiles.state.mockTopics` keyed by date to the minute (last 20 mocks), restored in `mergeProgress`. No migration.

Interrupted sessions (verified by tests, no code change needed): reload resumes the same session id, counts only up to the last heartbeat, never the gap; a sleep counts at most the 30 s grace; a stale session is closed once as `abandoned` by `sweepStale`, and `recordSession` is idempotent by id so a replay cannot duplicate it. Attempt events keep the same `sid` across a reload. Limitation: `sweepStale` runs only when a `SolveTimer` mounts, and an abandoned session is only closed after 7 days.

Documented, not fixed:
- Counters merge by max (`attempts`): two devices' attempts are not summed. Where events exist use `events` for attempt totals (agent A: signals should count events of type `attempt` and fall back to `questions[n].attempts` only for refs with no events). Events cover only the last 1000 and 120 days, so for older history the counter is the only source.
- Python assessment history (`sqlp.pyassess.history`) and `sqlp.py.stats` stay device-local; `py.stats` attempts now also exist as events, but passes and first-solved still live only in `Progress.lessons`.
- `reviewQuestion` did not push `revision` (audit); agent C rewrote it.
- `learning_events` (activity log) 7 day reportable window and 14-type CHECK are unrelated to this log and untouched.
- ISO timestamps are compared as strings; events always come from `toISOString()` (fixed width). An imported file with other formats still validates (`Date.parse`) but could order slightly off within a second.

## Existing tests changed (intended change)

- `siteWorkspaceDailyParity.test.tsx`: `stable()` also blanks event ids (they are time derived); one test calls `resetEventDedupe()` between two identical failed checks because identical checks inside 2 s are now one attempt.
- Failing tests not caused by this work: `siteRevision` (2) and `siteMistakes` (1) fail on agent C's in-progress changes to `reviewRef` and the notebook retry link; they passed on my first run before C's edits.

## Performance (`phase5-perf.ts`, Node, medians of 30)

Worst case: 1000 events, 300 sessions, 2000 mistakes, 2000 revision items (20 history entries each), 2000 daily days, 150 questions.

| Measure | Worst case | Heavy learner (300 mistakes, 400 revision, 120 days) |
| --- | --- | --- |
| Record size | 4893 KB = 96 % of the 5 MB (5,242,880 chars) localStorage quota | 1044 KB = 20 % (900 KB without events) |
| Events share | 144 KB (3 %) | 144 KB (14 %) |
| `JSON.stringify` (inside every write) | 20 ms | 4 ms |
| read parts (parse + validate + migrate) | 37 ms | not measured |
| `validateProgress` | 2.3 ms (events: 0.4 ms) | |
| `mergeProgress` | 43 ms | 19 ms (14 ms without events) |
| state upload | 4869 KB | 1020 KB (876 KB without events) |
| `recordAttempt` full path | 25 ms | |
| `topicRows` | 5 ms | |
| 50,000 events pruned to the cap | 70 ms (kept 1000) | |

Reading: events cost +144 KB per record and per state push (+16 % for a heavy learner) and add roughly 5 ms to `mergeProgress`; negligible next to the existing maps. The real risk is not events: `revision` (2.9 MB at 2000 items), `daily` and `mistakes` have no cap and, at the extreme, take the record to 96 % of the quota with the profile row being replaced whole on each state push. Proposed mitigation (not applied): cap `revision` history to 10 entries for items older than 60 days and drop `daily.days[*].drafts` older than 30 days on write; or move `daily` and `revision` pushes to deltas. `setItem` at the quota fails with `noteStorageFailure` (existing handling; in-memory state continues). Phones are slower (multiply by 4 to 6): the heavy case stays under 25 ms per write.

## How to test

```
cd frontend
TZ=UTC npx vitest run src/test/siteLearningEvents src/test/siteProgressCompat --poolOptions.threads.maxThreads=2
npx vite-node scripts/qa/phase5-perf.ts
```

## Not verified

No real Supabase (fake account only), no browser run, no multi-tab test in a real browser, no Safari or Firefox storage quota behaviour.

## Fix round (agent FC, see PHASE5_FC_NOTES.md)

- H-08: `nextEvents` stores only valid events (bad optional fields dropped, unusable events not stored). `read()` drops malformed events one by one (raw text backed up first); an imported file with damaged events is still rejected whole. M-12: `recordPyAttempt` and `recordDailyCheck` still update the session when the record is protected (`isWriteBlocked`); a failed Python check without code dedupes a double fire through the stored log.
