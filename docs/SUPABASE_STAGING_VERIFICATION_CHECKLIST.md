# Supabase staging verification checklist (release gate)

**Status: not run.** Real Supabase sync has **not** been verified. No result below comes from a real Supabase project. The automated results at the end are from simulated tests against an in-memory fake client (`frontend/src/test/siteSyncFake.ts`). They show the app's logic, not Supabase's behaviour: auth, row-level security, real PostgREST responses, latency and concurrent writes.

Earlier, narrower checklist: [roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md](roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md). Test plan and roles: [SUPABASE_TEST_PLAN.md](SUPABASE_TEST_PLAN.md), [SUPABASE.md](SUPABASE.md).

## Setup (once)

1. Create a **staging** Supabase project. Never use production. Apply `supabase/migrations/001` to the latest migration, in order.
2. Build the site with the staging values:
   ```
   VITE_SUPABASE_URL=<staging url> VITE_SUPABASE_ANON_KEY=<staging anon key> npm run build:site
   ```
   Without them, sign-in is hidden. Serve it with `node scripts/serve-dist.mjs dist-site`.
3. Create two test accounts on staging, L1 and L2. Use two browsers or profiles, A and B. Open DevTools > Application > Local Storage on both.
4. Check the request log in Supabase (Logs > API) during each step.

Fill in "Result (staging)" with pass or fail, the date, the build commit and a note.

## 1. Authentication

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 1.1 | Signed out, browser A | Sign up as L1 with a username and password | Account created; header shows the username; `profiles` row exists with `role = user` | |
| 1.2 | L1 exists | Sign out, then sign in with the username | Signed in; `sb-<ref>-auth-token` present in localStorage | |
| 1.3 | Signed in | Wrong password on a second browser | "Wrong username or password." and no session | |
| 1.4 | Signed in | Reload the page | Still signed in, no flash of signed-out UI after hydration | |
| 1.5 | L1 and L2 | As L1, query `progress` for L2's user id in the SQL editor (RLS) | Zero rows (RLS blocks other learners) | |

## 2. SQL progress sync

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 2.1 | L1 on A, empty account | Solve Q1 (Submit passes) | Within a few seconds a `progress` row for question 1 appears for L1 | |
| 2.2 | 2.1 done | Sign in as L1 on B | Q1 shows Solved on B | |
| 2.3 | L1 on A and B | Fail Q2 on B (wrong Submit) | A shows Q2 attempted after a reload; attempts are not double counted | |

## 3. Python solved-state sync

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 3.1 | L1 on A | Pass a Python problem (Check Tests) | `profiles.state.pyStats.<slug>` appears with `passes >= 1` and `firstSolvedAt` | |
| 3.2 | 3.1 done | Sign in as L1 on B and open /practice/python | The problem shows Solved on B | |
| 3.3 | B has its own local `sqlp.py.stats` from before sign-in | Sign in on B | Both devices' solves are kept (union); counts are the higher of the two, never added twice | |

## 4. Conflict resolution

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 4.1 | L1 on A and B at the same time | Solve Q3 on A and Q4 on B within a few seconds | After reloads both devices show Q3 and Q4 solved; neither overwrites the other | |
| 4.2 | Same | Change the daily goal on A, then a different goal on B | The later change wins on both devices after a reload | |
| 4.3 | Same | Pass the same Python problem on both | One entry; `passes` is the higher count, `firstSolvedAt` the earlier date | |

## 5. Reload and cross-session persistence

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 5.1 | L1 with progress | Close the browser, reopen, open /dashboard | Progress unchanged | |
| 5.2 | L1 with progress | Sign out, clear site data, sign in again | Progress comes back from the account | |
| 5.3 | L1 with progress | Sign in on a new browser profile | Same progress as A | |

## 6. Sign-out during pending sync

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 6.1 | L1 on A, online | Solve a question and sign out immediately | The final push delivers it (check `progress`), then sign-out completes | |
| 6.2 | L1 on A, DevTools offline | Solve a question, then sign out | Sign-out is refused, with the "not synced" notice and a backup offer; nothing is erased | |
| 6.3 | 6.2 | "Sign out anyway" while offline | Completes within about 5 s per network step; the session key is removed | |
| 6.4 | Online, browser-only work present (Python history, resume edits) | Sign out with "Also remove this account's data from this browser" ticked | That work is removed; theme and motion settings stay. Unticked, the work stays | |

## 7. Network failure and retry

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 7.1 | L1 on A | Go offline, solve two questions, go online | Both reach `progress` without a reload (retry with backoff) | |
| 7.2 | L1 on A | Throttle to "Slow 3G", solve, reload during the push | Nothing lost after the reload; the push completes | |
| 7.3 | Staging returns errors (temporarily revoke the update policy on `profiles`) | Solve a question | The app shows the sync problem notice; local progress stays; after restoring the policy it syncs | |

## 8. Data integrity and duplicate records

| # | Setup | Action | Expected result | Result (staging) |
| --- | --- | --- | --- | --- |
| 8.1 | After sections 2 to 7 | `select user_id, question_number, count(*) from progress group by 1, 2 having count(*) > 1` | No rows (one row per learner and question) | |
| 8.2 | Same | Inspect `profiles.state` for L1 | Valid JSON; `pyStats` keys are problem slugs; no duplicate study sessions in `daily` | |
| 8.3 | Same | Compare dashboard counts on A and B with the database | Equal | |

## Results so far

### Real staging results

None yet.

### Simulated results (in-memory fake client, not Supabase)

Recorded in [audit-master/F_QA_NOTES.md](audit-master/F_QA_NOTES.md), section "Sync and sign-out (simulated)": `siteSignOutSafety`, `siteSyncPyStats`, `siteSyncSafety*`, `siteSupabaseSync*`, `siteDataSync`. The live tests in `siteSupabaseSyncLive.test.ts` are skipped without staging credentials.
