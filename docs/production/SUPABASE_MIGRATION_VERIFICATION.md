# Supabase migration verification (013, 014, 015) and sync verification levels

Branch `integrate/sec-reg`, base 2e52b5b. Written 2026-12-25 (agent B1, production-closure task).

| Item | Status |
|---|---|
| V-PROD-4: migrations 013, 014 and 015 are installed in production | **VERIFIED (production read-only catalog check, 2026-12-25 13:34 UTC)**. See "Production output" below. |
| Real account sync against production | **NOT VERIFIED.** Only unit, mock-integration and throwaway-database levels were run. See "Sync verification levels". |

Production was reached only by the main agent, read-only, after the owner authorised it. B1 never connected to production.

## 1. What migrations 014 and 015 install

### 014_xp_catalog_guard.sql (DL-016)

014 stops anyone from minting XP, achievements and leaderboard places by editing `profiles.state`. It depends on:

- 001: `profiles`, `progress`, `mock_sessions`.
- 002: `leaderboard`.
- 006: `award_xp`, `gm_ts`, `gm_day`, `track_topics`, `xp_events`, and the triggers `gm_progress`, `gm_profile`, `gm_mock`.

| Object | What 014 does |
|---|---|
| table `public.xp_catalog (kind text, key text, PK (kind, key))` | Creates it (`if not exists`). It has a check on `kind`, RLS on, and the policy `xp_catalog_read` (SELECT, `using (true)`). The generated block inserts the catalogue with `on conflict do nothing`. At this commit the catalogue holds lesson 1930, note 167, python 170, question 150 and scenario 16 rows. |
| `gm_in_catalog(k text, v text) → boolean` | New. SECURITY DEFINER. Execute is revoked from public, anon and authenticated. |
| `gm_ts_recent(v text) → timestamptz` | New. SECURITY INVOKER. Clamps client dates to at most 2 days in the past. Execute revoked. |
| `gm_sql(uid uuid, q integer) → void` | Replaces the 006 version, which now checks the catalogue. DEFINER. Execute revoked. |
| `gm_state(uid uuid, cur jsonb, prev jsonb) → void` | Replaces the 006 version, which now checks keys, review days and cards against the catalogue. DEFINER. Execute revoked. |
| `gm_on_mock() → trigger` | Replaces the 006 version. Impossible mock results earn nothing, and at most 5 mocks per UTC day are paid. DEFINER. |
| `leaderboard(period text) → TABLE(username text, solved bigint, last_solve timestamptz)` | Replaces the 002 version. It counts catalogue questions only, and no future-dated solves. DEFINER. Execute granted to anon and authenticated. |
| Catch-up `do` block | Runs `gm_state` and `gm_sql` once per profile and per solved row. Idempotent through `award_xp`'s unique key. |

014 can be re-run safely. It drops no table and deletes no ledger row. Re-running 002 or 006 after it reverts `leaderboard`, `gm_sql`, `gm_state` and `gm_on_mock`; after that, 014 must be re-run.

### 015_progress_reset_guard.sql (incident 2026-12-10)

015 enforces the reset marker `profiles.state.resetAt` on the server.

| Object | What 015 does |
|---|---|
| `progress_reset_at(p_user uuid) → timestamptz` | DEFINER. Reads the marker. Execute revoked from public, anon and authenticated. |
| `progress_block_pre_reset() → trigger` + trigger `progress_block_pre_reset` BEFORE INSERT FOR EACH ROW on `public.progress` | Silently skips a NEW row whose `solved_at` is before the marker. Existing rows (upsert updates) still go through. |
| `profiles_keep_reset_at() → trigger` (INVOKER) + trigger `profiles_keep_reset_at` BEFORE UPDATE OF state FOR EACH ROW on `public.profiles` | The marker only moves forward. A write without it (old client), or with an older value, keeps the old marker. |
| drops trigger and function `block_seed_reupload` | Removes the one-off guard that was added by hand during the incident. |

015 can be re-run safely, because it uses `create or replace` and `drop trigger if exists` before `create trigger`. It depends on 001: `profiles.state jsonb` and `progress (user_id, question_number, solved_at)`.

### 013 (context)

013 adds `login_address_for_username(u text)`. That function is DEFINER, executable by anon and authenticated, and returns only `@users.sqlpractice.local` addresses. 013 also neutralises `email_for_username(u text)`: the function becomes INVOKER, returns `null::text`, and has execute revoked. Re-running 001 re-opens the email lookup until 013 runs again.

### Migration history

Migrations are applied by pasting each file into the Supabase SQL editor, as docs/SUPABASE.md describes. The repo has no `supabase/config.toml`, so the CLI was never linked. The SQL editor writes nothing to `supabase_migrations.schema_migrations`.

Production confirms this: `list_migrations` returns `[]`, and the query reports the history table as **absent**. Migration history therefore cannot prove anything here. Only the catalog objects can.

## 2. The verification query

The file is `supabase/verify/migrations_013_015_status.sql`, and that file is authoritative. At this writing its sha256 starts with `892ffa418e28f86a`.

- It is one `SELECT` statement. It writes nothing and creates nothing. It also runs inside `BEGIN TRANSACTION READ ONLY`; this was tested.
- It reads `pg_proc`, `pg_class`, `pg_attribute`, `pg_constraint`, `pg_trigger`, `pg_policies` and `pg_roles`. It calls `has_function_privilege` and `has_table_privilege`.
- The only table rows it reads are the counts per kind in `public.xp_catalog`, which holds the exercise list and no learner data. It also reads the version strings in `supabase_migrations.schema_migrations`, if that table exists.
- It reads no profiles, progress, auth.users, emails or user ids.
- It does not use `information_schema` on purpose. See 2.3.

How to run it: paste the whole file into the SQL editor of the live project and run it. The editor shows the result of the last statement, and this file has only one.

### 2.1 Columns

| Column | Meaning |
|---|---|
| `migration` | `013`, `014` or `015`. Two more rows: `prereq` (the 001/006 objects that 014 and 015 build on) and `history` (information only). |
| `status` | `verified`, `missing`, `partial`, `incompatible` or `permission_unknown`. The `history` row always shows `info`. |
| `checks_ok` / `checks_total` | How many object checks passed. |
| `xp_catalog_rows` | Catalogue rows per kind. Shown on the 014 row only. Reads `not readable` if the role cannot select from the table. |
| `problems` | One line per failing check: `<object>: <reason>`. A reason starting with `INCOMPATIBLE:` or `UNKNOWN:` sets that status. |
| `checked_as`, `checked_at` | The role and time of the check. Keep them in the evidence. |

### 2.2 Status rules (evaluated in this order)

1. **missing**: none of the objects that only this migration creates exists. For 013 that is `login_address_for_username`. For 014 it is `xp_catalog`, `gm_in_catalog` and `gm_ts_recent`. For 015 it is the three functions and two triggers. The migration was never applied. The `problems` list may still show `INCOMPATIBLE` lines for functions an earlier migration created (the 006 versions of `gm_sql` and the others). They only confirm the same thing.
2. **incompatible**: an object exists but differs from the migration's definition. Examples:
   - other argument types (`exists only as …`), or a different result type;
   - SECURITY DEFINER/INVOKER flipped;
   - the body lacks the migration's marker text, which usually means an earlier migration was re-run over it;
   - anon or authenticated can execute something the migration revoked (or the reverse);
   - a trigger is disabled, has other timing or event bits, or calls another function;
   - the `xp_catalog` columns or primary key differ, or RLS is off.
3. **partial**: some objects of the migration are absent, the `xp_catalog_read` policy is absent, the catalogue is empty or lacks a kind, or a legacy `block_seed_reupload` object is still present.
4. **permission_unknown**: all checks that could run passed, but one could not be evaluated. That happens when the role cannot read `xp_catalog` rows, or when the roles `anon`/`authenticated` do not exist.
5. **verified**: every check passed.

### 2.3 Missing vs insufficient permission

`pg_catalog` (`pg_proc` with function bodies, `pg_class`, `pg_trigger`, `pg_policies`, `pg_roles`) is readable by every role that can connect. So a `missing` or `partial` verdict from this query means the object really is absent. It is never hidden by permissions.

That is why the query does not use `information_schema`: its views show only objects the current role has a privilege on, and would turn "no permission" into "missing".

The only checks that depend on privileges are these:

- **The catalogue row counts.** They need SELECT on `xp_catalog`. The query tests this with `has_table_privilege` first and reports `permission_unknown`; it does not raise an error.
- **The anon/authenticated grant checks.** They need those roles to exist; otherwise they report `UNKNOWN`.

If the statement itself fails with "permission denied", the role cannot read the system catalogs at all. Treat that as **not checked**, never as missing.

The query uses `query_to_xml` to read the counts without raising an error when the table is absent. Supabase (PostgreSQL 17.12) runs it. A server built without libxml would raise "unsupported XML feature"; treat that as not checked too.

### 2.4 Expected output on a correctly migrated project

```
migration | status   | checks_ok | checks_total | xp_catalog_rows                                               | problems
013       | verified | 2         | 2            |                                                               |
014       | verified | 7         | 7            | lesson=1930, note=167, python=170, question=150, scenario=16  |
015       | verified | 7         | 7            |                                                               |
history   | info     |           |              |                                                               | supabase_migrations.schema_migrations absent (expected: this project applies migrations in the SQL editor, which records no history)
prereq    | verified | 12        | 12           |                                                               |
```

The catalogue counts change when the exercise catalogue is regenerated. Compare them with the generated block of `014_xp_catalog_guard.sql` at the deployed commit.

### 2.5 What to do when a row is not `verified`

**Do not re-run production migrations automatically, and do not let an agent or a CI job do it.** Production migrations are run only by the owner, by hand, in the SQL editor, after reading the file.

| Status | Likely cause | Owner action |
|---|---|---|
| `missing` | The migration was never applied. | Apply the file (and every later file) in the order docs/SUPABASE.md lists. Then run this query again. |
| `incompatible` with "body is not the migration's version" | An earlier file was re-run over it: 006 or 002 for 014, 001 for 013. | Re-run the migration as described in "Re-running a migration" in docs/SUPABASE.md. |
| `incompatible` for signatures, grants or triggers | A manual change in the SQL editor. | Find out who changed it and why before re-running anything. The migration's `create or replace` cannot fix a changed signature, and a manually changed object may be relied on elsewhere. |
| `partial` | A run stopped half-way, an object was dropped by hand, or the catalogue is empty. | Re-run the file. It is idempotent. Then check again. |
| `permission_unknown` | The role cannot read `xp_catalog`, or it is not a Supabase project. | Run the query again as `postgres` in the SQL editor. |
| `prereq` not verified | 001 or 006 objects are missing or changed. | Stop. 014 and 015 cannot work. Escalate. |

## 3. Validation on a throwaway PostgreSQL 16 cluster

Setup:

- Homebrew PostgreSQL 16.15. `initdb` ran in a temp directory under the session scratchpad. The server listened on a unix socket only (port number 55440, `listen_addresses=''`). The server on port 5432 was not touched.
- The cluster was stopped and deleted after each round.
- Stubs:
  - `pgcrypto`;
  - the `auth` schema, with `auth.users` and `auth.uid()` reading `request.jwt.sub` (as in `supabase/tests/auth_stub.sql`);
  - the roles `anon`, `authenticated` and `service_role`;
  - Supabase-like default privileges on schema `public` (grant all on tables, functions and sequences to the three roles), so that the revokes in 013, 014 and 015 mean something;
  - a minimal `storage` schema (`buckets`, `objects`, `foldername`) for 009.
- Migrations 001 to 015 were applied in the documented order, each with `psql -1 -v ON_ERROR_STOP=1`. All applied without errors.

Real outputs. Columns: migration, status, ok/total, catalogue, problems.

**A. All of 001 to 015** (repeated with the final file text, sha `892ffa418e28f86a`):

```
013 | verified | 2/2
014 | verified | 7/7 | lesson=1930, note=167, python=170, question=150, scenario=16
015 | verified | 7/7
history | info | supabase_migrations.schema_migrations absent (expected: ...)
prereq | verified | 12/12
```

It also ran inside `BEGIN TRANSACTION READ ONLY` without an error.

**B. Missing: 001 to 013 only.**

```
013 | verified | 2/2
014 | missing | 0/7 | none | function gm_in_catalog(k text, v text): absent // function gm_on_mock(): INCOMPATIBLE: body is not the migration's version (marker "between 1 and 60" not found; ...) // function gm_sql(...): INCOMPATIBLE: ... // function gm_state(...): INCOMPATIBLE: ... // function gm_ts_recent(v text): absent // function leaderboard(period text): INCOMPATIBLE: ... // table public.xp_catalog: absent
015 | missing | 2/7 | function profiles_keep_reset_at(): absent // function progress_block_pre_reset(): absent // function progress_reset_at(p_user uuid): absent // trigger profiles_keep_reset_at on public.profiles: absent // trigger progress_block_pre_reset on public.progress: absent
prereq | verified | 12/12
```

**C. Production as it was before 015: 001 to 014, plus a hand-made `block_seed_reupload` trigger.**

```
014 | verified | 7/7
015 | missing | 0/7 | ... // legacy function block_seed_reupload() removed: still present (015 drops it) // legacy trigger block_seed_reupload removed: still present (015 drops it) // ...
```

**D. Partial: all migrations, then `drop function gm_ts_recent(text)`.**

```
014 | partial | 6/7 | lesson=1930, ... | function gm_ts_recent(v text): absent
```

Then `drop trigger profiles_keep_reset_at`:

```
015 | partial | 6/7 | trigger profiles_keep_reset_at on public.profiles: absent
```

**E. Incompatible.**

Re-run 006 over a complete database:

```
014 | incompatible | 4/7 | function gm_on_mock(): INCOMPATIBLE: body is not the migration's version ... // function gm_sql(...): INCOMPATIBLE ... // function gm_state(...): INCOMPATIBLE ...
```

Re-running 014 afterwards gives `014 | verified | 7/7`.

Re-run 001:

```
013 | incompatible | 1/2 | function email_for_username(u text): INCOMPATIBLE: security definer, expected invoker; INCOMPATIBLE: body is not the migration's version ...; INCOMPATIBLE: anon can execute; INCOMPATIBLE: authenticated can execute
```

Re-running 013 afterwards gives `013 | verified | 2/2`.

`progress_reset_at` recreated as `(p_user text)`, and the `profiles_keep_reset_at` trigger disabled:

```
015 | incompatible | 5/7 | function progress_reset_at(p_user uuid): INCOMPATIBLE: exists only as p_user text // trigger profiles_keep_reset_at on public.profiles: INCOMPATIBLE: trigger is disabled
```

**F. permission_unknown: run as a role with no SELECT on `xp_catalog`.**

```
013 | verified | 2/2 | auditor
014 | permission_unknown | 6/7 | not readable | table public.xp_catalog: UNKNOWN: auditor cannot read xp_catalog rows; catalogue size not checked | auditor
015 | verified | 7/7 | auditor
prereq | verified | 12/12 | auditor
```

The other checks still worked under that role, because pg_catalog is readable by everyone.

**G. Idempotency.** Re-running 013, 014 and 015 on the complete database left all rows `verified`.

**H. History table present.** With a `schema_migrations` table holding `001` and `013`, the history row read `versions: 001,013 (a history row is not proof; the catalog checks above are)`.

The PGlite suites `siteSecurityMigrations.test.ts` (001 to 014) and `supabaseProgressResetGuard.test.ts` (015) cover the behaviour of these migrations. This query covers whether they are installed.

## 4. Production output (V-PROD-4)

The main agent ran this with the owner's authorisation, through the Supabase MCP `execute_sql`, read-only.

- Project: "DataForge", ref `yftbrnuaywxqidwegknf`. The live site's JS bundle points at this project.
- Server: PostgreSQL 17.12.
- Query text: the file above, without its leading comment lines 1 to 14.
- Run as `postgres` at 2026-12-25 13:34:37 UTC.
- A second, inactive project (`rakuahgobkbuislaggcv`) exists. The site does not use it, and it was not checked.

```
migration | status   | checks_ok/total | xp_catalog_rows                                               | problems
013       | verified | 2/2             |                                                               | (none)
014       | verified | 7/7             | lesson=1930, note=167, python=170, question=150, scenario=16  | (none)
015       | verified | 7/7             |                                                               | (none)
history   | info     |                 |                                                               | supabase_migrations.schema_migrations absent (expected: this project applies migrations in the SQL editor, which records no history)
prereq    | verified | 12/12           |                                                               | (none)
```

Evidence that matches it (main agent, catalog-only SELECTs, 2026-12-25 13:29 to 13:31 UTC):

- **History.** `list_migrations` returns `[]`. Running the quick query in docs/SUPABASE.md gives `has_013 = has_014 = has_015 = true`.
- **014:**
  - `xp_catalog` has RLS on, and the policy `xp_catalog_read` is SELECT for public with `true`.
  - The counts per kind equal the generated catalogue in the repo's 014 file.
  - `gm_in_catalog`, `gm_sql` and `gm_state` are DEFINER; `gm_ts_recent` is INVOKER. No anon or authenticated execute on any of the four.
  - `gm_state` references `gm_in_catalog`.
  - `gm_on_mock` is DEFINER and executable by anon and authenticated. It is a trigger function, so a direct call fails; the query does not check its grants.
  - `leaderboard` is DEFINER, executable by anon and authenticated as intended, and references `xp_catalog`.
- **015:**
  - `progress_reset_at` is DEFINER, and no anon or authenticated can execute it.
  - `progress_block_pre_reset` is DEFINER and references `progress_reset_at`. Its trigger is BEFORE and enabled (`O`).
  - `profiles_keep_reset_at` is INVOKER and references `resetAt`. Its trigger is BEFORE and enabled (`O`).
  - The `block_seed_reupload` trigger and function are absent.

The evidence contains no user ids, emails or row data.

### Owner-triage findings from the security advisor (same time; not fixed in production)

The advisor reported no ERROR-level findings. Each item below needs an owner decision. None blocks V-PROD-4.

| Level | Finding | Count / note |
|---|---|---|
| WARN | `anon_security_definer_function_executable` | 28 functions. Review which ones need anon at all. `login_address_for_username` and `leaderboard` are intended; trigger functions cannot be called directly. |
| WARN | `authenticated_security_definer_function_executable` | 38 functions. Same review. |
| WARN | `function_search_path_mutable` | 4 functions, for example `public.reportable`. Add `set search_path`. |
| WARN | `extension_in_public` | 1 |
| WARN | `auth_leaked_password_protection` | Disabled. It is an Auth dashboard setting. |
| INFO | `rls_enabled_no_policy` on `public.assessment_items` | Intended. The table holds answers and is reached only through SECURITY DEFINER functions (011). |

## 5. V-PROD-4 evidence capture and sanitisation (for future re-checks)

1. **Get authorisation.** The owner authorises a read-only check. Nobody requests or stores a service-role key. Use the SQL editor, or an MCP session the owner signed in.
2. **Confirm the project.** Check that the project ref equals the one in the live site's bundle (`VITE_SUPABASE_URL`).
3. **Run the file.** Paste the whole of `supabase/verify/migrations_013_015_status.sql` and run it once. Do not edit it in the editor; if it fails, record the error message.
4. **Record the context.** Note the file's sha256 at the deployed commit, the project ref, the server version, and `checked_as`/`checked_at` from the output.
5. **Copy only the output rows.** The query returns no learner data, so no redaction should be needed. Before pasting anywhere, still check that no email address, user UUID, username or token appears. Remove any that do, and say so in the record.
6. **Do not screenshot dashboard pages.** They show user lists.
7. **On any status other than `verified`,** follow 2.5. Do not re-run production migrations automatically.

## 6. Account sync audit (B2)

### 6.1 Architecture

- `lib/progressSync.ts` is the sync engine.
- `lib/account.ts` holds `mergeProgress`, `progressToRows` and `progressToState`.
- `lib/syncQueue.ts` is the retry queue. It is shared by all accounts in the app.
- `lib/auth.tsx` starts the engine on a session change and calls `finalFlush` and `stop` on sign-out.
- Server rules: RLS from 001 (`progress_own`, `profiles_update_self`) and the reset guard from 015.

### 6.2 Conflict policy (as implemented)

The account is never overwritten with one browser's view. Every whole-state write reads the account first and writes the merge. The merge works field by field. It is not "last write wins".

| Data | Rule |
|---|---|
| Question `attempts` | Maximum of both sides. |
| Question `solvedAt` | The **earliest** solve wins, whichever side is newer. A newer local timestamp never replaces an older account solve, and an older local solve replaces a newer account one. |
| `revealed` | OR of both sides. |
| Review schedule (`reviewBox`/`reviewDue`) | The higher box wins. On an equal box this browser's schedule is kept. |
| `cards` | The higher box wins. On an equal box the account's card is kept. |
| `activeDays`, `bookmarks`, `revisionMarks` | Union. `activeDays` keeps the last 400. |
| `lessons`, `read` | Union of keys. On the same key this browser's value wins. |
| `dailyGoal`, `plan`, `portfolio` | This browser's value if set, otherwise the account's. |
| `answers` | More attempts wins. On equal attempts the later `at` wins. On identical values the account's is kept. |
| `dayCounts` | Maximum per day. |
| `events`, `sessions`, `mistakes`, `daily`, `pyStats` | Merge laws pinned in `siteSupabaseSyncMerge.test.ts` and `siteSyncPyStats.test.ts`: union by id, or the larger or longer value. |
| Mocks | Deduplicated by minute, solved, total and usedSec. |
| Items removed on this device | Kept out of the merge against the last synced baseline. Removals do not reach other devices, because there are no tombstones. |
| **Reset marker** `state.resetAt` (015) | Overrides everything above. A browser copy owned by another account, or one that has not seen the current marker, is **dropped** (with a backup), not merged. The server skips pre-marker inserts, and the marker only moves forward. |
| Ownership | `Progress.owner.userId`. Signed-out work (no owner) joins the first account that signs in, if that account has never been reset. |
| Failures | Any failed read means no write. Failed writes stay queued with backoff (2/5/15/30/60 s), are retried on `online`, and show as "Not syncing". Sign-out refuses to erase anything while writes are unsynced, unless the learner chooses "sign out anyway". A unique violation (23505) or a missing table (42P01, PGRST205) counts as done. |

Known gap, already documented in progressSync.ts: the read-merge-write is not a compare-and-swap, because `profiles` has no version column. Two devices writing within milliseconds can overwrite each other once. The loss is repaired at the next write, focus, or sign-out.

### 6.3 Scenario coverage

Existing tests (E) are named by file. The new tests (N) are in `frontend/src/test/siteSyncScenarios.test.ts` (17 tests).

| # | Scenario | Coverage |
|---|---|---|
| 1 | Local progress before auth | E: siteProgressOwnership ("work done signed out still joins…"), siteSupabaseSyncMerge ("signing in on a device that already has local progress") |
| 2 | First sync | E: siteSyncSafetyEngine, siteSyncSafetyAccount, siteSupabaseSyncApp |
| 3 | Repeated sync | E: siteSyncSafetyEngine ("is idempotent") |
| 4 | Duplicate sync request | N: two `start()` calls plus concurrent reconciles store each row and mock once. E: the queue replaces a task with the same key. |
| 5 | Two-device updates | E: siteSyncSafetyEngine, siteSyncSafetyAccount, siteSupabaseSyncApp |
| 6 | Offline, then reconnect | E: siteSyncSafetyEngine ("offline, then online"), siteSupabaseSyncMerge |
| 7 | Interruption during upload | N: rows arrived but the state write failed; retried until both are stored |
| 8 | Interruption during download | N: one of the three reads fails, so nothing is written and local is untouched. E: "read keeps failing". |
| 9 | Expired session | N: `JWT expired` (PGRST301). The write stays queued, finalFlush reports unsynced, and the write succeeds after the token refresh. |
| 10 | Account switching | E: siteProgressOwnership ("A is not merged into B"). N: A's late read cannot leak into B. |
| 11 | Logout, then login | E: siteSyncSafetyAccount (sign-out clears the browser). N: signing in again restores the account. |
| 12 | Remote deletion (reset marker) | E: siteProgressOwnership (incident replay, wipe sticks), supabaseProgressResetGuard (server) |
| 13 | Local storage reset | E: siteSyncSafetyEngine and siteSyncSafetyAccount (DL-013) |
| 14 | Partial server failure | N: `mock_sessions` refused, other writes land, the mock is retried once with no doubles |
| 15 | Invalid response | N: malformed `profiles.state` (bug 2 below). E: malformed events and pyStats are sanitised. |
| 16 | Permission denied | N: 42501 on the state write is a failure, not a silent success. E: refused question write retried. |
| 17 | Schema mismatch | N: missing column (PGRST204) stays queued; missing table (PGRST205) counts as done. E: siteSyncSafetyEngine (data writes), siteSyncSafetyStorage (DL-011 record version). |
| 18 | Older local | N: the earliest solve wins on both sides, and attempts take the maximum |
| 19 | Newer local | N: the account's earlier solve is kept; review box rules |
| 20 | Identical timestamps | N: stable, no duplicate mock, no extra writes on re-sync |
| 21 | Retry after failure | E: siteSyncSafetyEngine ("failed single writes are retried", backoff) |
| 22 | Stale request completing late | N: three tests (bug 1 below) |

### 6.4 Bugs found and fixed (narrow fixes, each with a test)

1. **A late read after sign-out or an account switch wrote account data into the browser.** Fixed in `lib/progressSync.ts`.
   - Cause: `reconcile()` (focus, visibility, online) is not part of the queue, so `finalFlush` does not wait for it. A pull still in flight when `stop()` ran was merged into the browser anyway.
   - Effect after sign-out: the cleared, shared browser got the account's progress back.
   - Effect after an account switch: the next account's browser copy held the previous account's questions. That account's next question write would upload the merged attempts to the wrong account. RLS stops cross-user rows, but not that write, because it goes to the signed-in user's own row.
   - The same applied to `fullSync` and `pushState` reads that returned after `stop()`.
   - Fix: after each awaited read, `if (stopped) return;`. The 3 new tests failed before the fix and pass after it.
2. **A string list field in the account's state was spread into characters.** Fixed in `lib/account.ts`.
   - Example: `activeDays: "not-a-list"` became the days "n", "o", "t", … in the browser, and was written back to the account.
   - Fix: `activeDays`, `bookmarks` and `revisionMarks` from the account now count only when they are arrays of strings.

### 6.5 Sync verification levels

| Level | What it proves | Status |
|---|---|---|
| Unit | Merge laws, queue behaviour, staleness rules (siteSupabaseSyncMerge, siteSyncPyStats, the queue tests in siteSyncSafetyEngine) | Run 2026-12-25: passes |
| Mock-integration | The engine and auth.tsx against the in-memory fake Supabase client, including faults, ordering and late responses. It does not cover real PostgREST, auth, RLS or latency. Files: siteSyncSafety*, siteProgressOwnership, siteSupabaseSyncApp, siteSyncScenarios. | Run 2026-12-25: passes |
| Throwaway environment | Real PostgreSQL behaviour of the migrations and RLS: PGlite (supabaseRls, siteSecurityMigrations, supabaseProgressResetGuard) plus the PG16 cluster for the installation query in §3 | Run 2026-12-25: passes |
| Staging Supabase | A real client against a real project (siteSupabaseSyncLive) | Skipped: no staging project is configured |
| Production | Real account sync on the live project | **Not verified.** Only the catalog installation check (V-PROD-4) was run in production. |
