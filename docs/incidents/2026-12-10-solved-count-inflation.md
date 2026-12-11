# RCA: learner shows 91 solved questions, solved 14 (2026-12-10)

## Summary

The account `abhivip_929` showed **91/150** SQL questions solved, in the app and in Admin. The learner had solved **14**.
Of the 91, 88 had been written into the account by a seeding script from the GitHub practice repo. After 77 of them were
deleted on the server, they came back on the next sign-in, several times. Both causes are fixed. Three guards make the problem
unable to recur: the seeding script refuses by default, the server refuses re-uploads, and the client drops stale copies.

## Timeline (UTC)

| When | What |
|---|---|
| 2026-11-04 18:20:11 | `frontend/scripts/seed-accounts.mjs` run with `SEED_USER_NAME=abhivip_929`. It upserted 88 rows into `progress` (every non-🆕 question in `northwind-sql-practice`), all with the same `solved_at`. `audit_log` records `progress_import {"solved":88,"source":"northwind-sql-practice"}` for this account. |
| 2026-11-26 → 12-05 | The learner solves 14 questions on the site. 11 of them were among the 88: the merge keeps the earliest `solved_at`, so they keep the seed date. 3 are new rows. Total 91. |
| 2026-12-10 | The owner reports the 91. The 77 seeded rows with no solve evidence are deleted (evidence: `audit_log` `solve` and passed `learning_events`). |
| 2026-12-10 10:20:43 | All 91 rows are rewritten in one request: a signed-in browser's sign-in sync re-uploaded its copy. A manual trigger to block it failed at first, because its `profiles` lookup ran under the learner's RLS. A `security definer` version held. |

## Root causes

1. **Fabricated solves from an operator script.** `seed-accounts.mjs` marks 88 repo questions solved for whichever account
   `SEED_USER_NAME` names, with no practice on the site. Nothing stopped it from running against a learner's account, and
   nothing marks those rows as imported on the server. Admin's "SQL solved" counts every row with `solved_at`.
2. **The sync could not forget.** Each browser keeps a full copy of progress in `localStorage` (`sqlp.public.progress`). On
   every sign-in, `fullSync` uploaded *browser copy ∪ account*. The copy recorded neither whose it was nor whether the account
   had been reset. So:
   - any server-side deletion (an admin cleanup, or the app's own "delete my account progress" on another device) was undone
     by the next device that synced;
   - progress left in a browser by one account (a session that ended without the Sign out button) merged into the next account
     that signed in there.

## Fix

| Layer | Change |
|---|---|
| Client, `lib/progressSync.ts` | The browser copy carries `owner: { userId, resetAt }`. It is **dropped, not merged** when it belongs to another account, or when the account has a reset marker (`profiles.state.resetAt`) the copy has not seen. A backup slot keeps the dropped copy. The rule runs on sign-in, on focus, and before every state write. Work done while signed out still merges on first sign-in when the account was never reset. |
| Client, `wipeAccount` | Writes the reset marker before deleting, so "delete my account progress" now sticks on every device. |
| Client, `lib/progress.ts` | The owner record is never exported or imported. An in-app reset keeps it; sign-out clears it. |
| Server, `015_progress_reset_guard.sql` | A new row whose `solved_at` is older than the account's `resetAt` is silently skipped, which covers browsers still running old code. Existing rows keep updating. `resetAt` can only move forward. The migration drops the one-off `block_seed_reupload` trigger. |
| Script, `seed-accounts.mjs` | The solved-question import is off unless `SEED_IMPORT_SOLVES=<that username>` is set. It refuses any account that already has progress. |

Tests:
- `siteProgressOwnership.test.ts` has 13 tests, including an incident replay. 10 of them fail on the old engine.
- `supabaseProgressResetGuard.test.ts` runs migration 015 on PGlite through RLS (5 tests).
- Two existing wipe tests were updated: after a wipe, the state holds only `resetAt`.

## Runbook: removing data from a learner's account

Set the marker **first**, then delete:

```sql
update profiles set state = state || jsonb_build_object('resetAt',
  to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
where username = '<name>';
-- then: delete from progress where user_id = (select id from profiles where username = '<name>') and ...;
```

Every device then drops its old copy at its next sync, and the server refuses re-uploads of solves dated before the marker.
Use a single statement in the Supabase SQL editor: a `begin;` without a `commit;` in the same run rolls back.

## Rollout order

1. Apply `supabase/migrations/015_progress_reset_guard.sql`. It also drops the temporary trigger.
2. Set `resetAt` for `abhivip_929` (runbook above; the 77 rows are already deleted).
3. Deploy the client. Browsers holding the old copy drop it at their next sync and show 14.
