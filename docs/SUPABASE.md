# Supabase: setup, review workflow and end-to-end testing

Accounts are optional. Without the two `VITE_SUPABASE_*` variables the site runs anonymously and
keeps everything in browser storage. This page covers what changes when Supabase is configured.

## Environment variables

| Variable | Where | Secret? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Cloudflare build env, GitHub repo secret, `frontend/.env.local` | No |
| `VITE_SUPABASE_ANON_KEY` | same as above | No: public by design, RLS protects the data |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | your own shell only, for `scripts/seed-accounts.mjs` | **Yes** |

Never put the service-role key in a `VITE_` variable, in `.env.local` of a build, or in CI that
builds the site. The service role bypasses RLS. No frontend code reads it.

## Applying migrations

Run each file in the Supabase SQL editor, in this order. Every file is safe to re-run and adds
objects only; none drops tables or deletes rows.

1. `supabase/migrations/001_accounts.sql`: profiles, progress, mock sessions, audit log, admin RPCs.
2. `supabase/migrations/002_community.sql`: solutions, likes, comments, challenges, leaderboard.
3. `supabase/migrations/003_dataforge.sql`: visualization sessions, project progress and
   submissions, data quality rules and runs.
4. `supabase/migrations/004_submission_review.sql`: admin review of project submissions.
5. `supabase/migrations/005_public_portfolio.sql`: public profiles also list reviewer-approved projects and the portfolio name and headline. It replaces one function and changes no tables.
6. `supabase/migrations/006_gamification.sql`: XP ledger, achievements, missions, streak bonus and the XP leaderboard (see "Gamification" below).

7. `supabase/migrations/013_username_login_privacy.sql`: username sign-in no longer exposes email addresses (see "Username sign-in and email privacy" below). Apply after 012.
8. `supabase/migrations/014_xp_catalog_guard.sql`: XP, achievements and leaderboards only count real exercises (see "Gamification" below). Apply after 013.

(007 to 012 are applied in order between 006 and 013; this list is not yet complete for them.)

Re-running 002 after 004 resets the audit-action list to 002's list. If you do, run 004 again.
Re-running 001 re-creates `email_for_username` and grants it to `anon` again: run 013 again afterwards.
Re-running 002 or 006 restores the old `leaderboard`, `gm_state`, `gm_sql` and `gm_on_mock`: run 014 again afterwards.

Migration 004 was needed because 003 had no column for reviewer comments, no review history, and
no "Rejected" status. It:
- adds `Rejected` to the allowed submission statuses (existing values stay valid)
- adds `project_submissions.review_comment`
- adds the `submission_reviews` history table (read: the submitter and admins; nobody inserts directly)
- adds a trigger on `project_submissions`:
  - a learner's insert always starts as `Submitted`, with no reviewer fields
  - only admins can update, and only `status` and `review_comment`
  - `reviewed_by` and `reviewed_at` are set by the database
  - every review appends a `submission_reviews` row and a `submission_review` audit entry
- adds a `NOT VALID` check so `checklist:` rows in `project_progress` can never have `passed = true`.
  Existing rows are not rewritten.

## Roles

- **user**: the default for every signup. Reads and writes only their own rows.
- **admin**: set `profiles.role = 'admin'`, either from `/admin` by another admin, or once in the SQL
  editor (`update profiles set role = 'admin' where username = '…'`). The seed script creates
  `admin` with a forced password change.

Admin checks happen in the database (`public.is_admin()` in RLS policies and triggers). The `/admin`
route also hides itself from non-admins, but that is only presentation.

## How project data is stored

- Automated task results are `project_progress` rows, keyed `(user_id, project_slug, task_id)`.
- Checklist ticks are `project_progress` rows with `task_id = 'checklist:<task id>'`, `passed = false`
  and the ticks as a JSON array in `code`. They upsert on the same key, so they never duplicate.
  The client never turns them into tasks, so they don't count towards passed tasks or completion.
- Submissions are `project_submissions` rows. Each submit adds one row; the newest one is current.
  The browser matches its own submission to the account copy by timestamp, so syncing doesn't
  insert it twice.
- A project with manual steps only becomes **Completed** when an admin approves it. Nothing in the
  app approves automatically.

## Reviewing submissions

In `/admin`, under **Project submissions**:
- search by user, project, notes or link, and filter by user, project, status and date range
- open a submission to see the repository link, notes, checklist completion and review history
- add a comment, then choose **Approve** (`Completed`), **Request changes**, **Reject** or
  **Mark under evaluation**
- Request changes and Reject need a comment

The learner sees the status and the reviewer's comment on the project page after their next sign-in
or page load.

## Automated tests

`frontend/src/test/supabaseRls.test.ts` applies 001–004 in order on PGlite (real PostgreSQL) with
`supabase/tests/auth_stub.sql`, then checks, as two learners, an admin and anon:
- re-applying 003 and 004 is safe
- checklist rows upsert in place and can't be marked passed
- one learner can't read, update, delete, or insert rows for another; anon sees nothing
- a learner can't self-approve or review
- admin reviews are stamped by the database, kept in history and audited
- admins can't change the learner's submitted content, and nobody writes history directly

`frontend/src/test/siteDataSync.test.ts` covers the client side:
- merging and pushing on sign-in
- skipping sync when tables are missing
- review status on the project page
- dedupe across timestamp formats
- the admin search helpers

`frontend/src/test/siteSecurityMigrations.test.ts` applies 001 to 014 on PGlite and proves migrations 013 and 014: `anon` cannot execute `email_for_username`, `login_address_for_username` never returns a real email (including renamed usernames and unknown names), invented keys in `profiles.state` earn no XP, real exercises still pay the same amounts, back-dated dates cannot fake a streak, mocks and the leaderboard are guarded, and both migrations are re-runnable. `siteSecurityMigrationsStatic.test.ts` checks the SQL text (grants, no drops or ledger deletes), `siteSecurityXpCatalog.test.ts` keeps the XP catalogue equal to the content, and `siteSecurityLogin.test.tsx` covers the client sign-in against a fake Supabase client. `SECURITY_SKIP_FIX=1` runs the PGlite test without 013 and 014 (it must fail).

Run with `cd frontend && npx vitest run`.

These tests stub Supabase Auth and PostgREST. They don't replace the live check below.

## Two-browser test (live project)

Use two separate browser profiles (or one normal and one private window) so sessions don't mix.

1. Apply 001–004. Sign up as **learner A** in browser 1 and **learner B** in browser 2.
2. **Sessions:** in each browser, refresh. You stay signed in, as the right user.
3. **Isolation:** as A, open a project, pass a SQL task, tick a checklist item, run a data quality
   check, and visualize a query. As B, open the same pages: none of A's work shows.
4. **Cross-device sync:** sign in as A in browser 2 (after B signs out). A's task, checklist ticks,
   visualization session and quality run all appear. Tick another checklist item and refresh in
   browser 1: it appears there too.
5. **Submission:** as A, submit the project with a GitHub link. The status is *Under evaluation* (if
   all automated tasks pass) or *Submitted*.
6. **Admin only:** as B, open `/admin`: it shows 403. In the browser console as B, run an update on
   `project_submissions`: it changes 0 rows.
7. **Review:** sign in as an admin, open `/admin` → Project submissions, find A's submission, add a
   comment and choose **Request changes**. History shows the change, with the admin's name and time.
8. As A, reload the project: status *Changes requested* with the comment. Resubmit. As admin,
   **Approve**. As A, reload: *Completed*.
9. **Logout/login:** as A, sign out. The project's local data is cleared from that browser. Sign
   back in: everything returns from the account.

## Known limitations

- Task passes are recorded by the browser after the in-browser check runs. RLS ensures a user can
  only write their own rows, but the database can't re-run the check. Treat `passed` as
  self-reported evidence; the admin review is the trusted signal.
- Sync happens at sign-in and on each save. Two browsers open at the same time don't push changes to
  each other live; reload to pick up the other's changes.
- Data quality rules sync as a whole set per dataset, and the most recent save wins.
- The admin list loads the newest 200 submissions matching the filters.
- Learners see review results on their next page load, with no notification.
- Uploaded files aren't supported; submissions carry a repository link and notes.

## Gamification (migration 006)

Tables:
- `xp_events`: one row per reward, `unique (user_id, source_key)`. Keys look like `sql:25`, `py:<slug>`, `note:<slug>`, `card:<key>:<day>`, `task:<project>:<task>`, `project:<slug>`, `mock:<id>`, `track:<id>`, `day:<date>`, `achievement:<id>`, `mission:<id>:<period start>`.
- `user_achievements`: unlock time per achievement.
- `achievement_definitions`, `mission_definitions`: the rules, the same numbers as `frontend/src/site/lib/gamification.ts`.
- `track_topics`, `project_auto_tasks`, `project_catalog`: reference data generated from the content files, so the database can recognise finished tracks and projects.

How awards happen:
- Triggers on `progress`, `profiles.state`, `mock_sessions`, `project_progress` and `project_submissions` call `award_xp`, which ignores duplicates. Each new base award also grants the once-a-day bonus and re-checks achievements and missions.
- SQL XP needs both a solved progress row and the practised flag in profile state. Solves imported from the GitHub history have no such flag, so they earn nothing.
- Client timestamps are clamped to now. Flashcard XP is capped at 20 reviews per day.
- On apply, a backfill replays existing records. Re-applying awards nothing new.

Security:
- `xp_events` and `user_achievements` have SELECT policies only (own rows; admins all). Clients can't insert, edit or delete XP.
- `award_xp` and the `gm_*` helpers are revoked from `public`, `anon` and `authenticated`.
- `xp_leaderboard(period)` returns usernames and XP of public profiles only. `my_xp()` returns the caller's totals and, if public, their weekly rank.
- Limit: grading runs in the browser, so the source rows are learner-written; XP can't be written directly, but a determined user could claim a real exercise as done without doing it. Admin-approved projects are the trustworthy signal.

### What migration 014 guards (DL-016)

Before 014 a learner could write any JSON into `profiles.state` (the account copy of their progress) and `gm_state` paid XP for every new key in it: any `py:*`, `scenario:*` or `...#...` lesson key (15, 15, 10 XP), any note slug (5), any flashcard day and card ids (2 each, 20 a day), and any question number with a `practiced` flag plus a `progress` row (20). Mocks could be inserted without limit (10 or 30 XP). Achievements, missions and streaks are computed from the ledger, so they followed, and back-dated dates could fake a 7 or 30 day streak. `leaderboard()` counted `progress` rows with any question number.

014 adds, without dropping or rewriting anything:
- `xp_catalog(kind, key)`: the exercises that can earn XP, generated from the content (question numbers, Python slugs, scenario slugs, course and daily exercise keys, note slugs). Clients can read it and nothing else.
- `gm_state` and `gm_sql` ignore keys that are not in the catalogue, malformed keys, review days in the future or more than 35 days old, and card ids that are not a catalogue question or `n:<note slug>#<index>`.
- Client dates count at most 2 days before the moment the server receives them (progress syncs on every save, so honest learners are unaffected; a streak needs real days to pass).
- Mocks with impossible results (`solved > total`, `total` outside 1 to 60) earn nothing, and at most 5 mocks per UTC day are paid.
- `leaderboard()` counts only catalogue questions and ignores future-dated solves.
- A catch-up pass at the end awards catalogue keys the ledger does not have yet. It is idempotent.

What is still self-reported: a learner can mark a real exercise as done without doing it, once per exercise. XP can no longer exceed what finishing every real exercise earns. Closing that needs server-side grading or admin review.

Existing ledger rows are never changed. XP already paid for keys outside the catalogue stays until the owner removes it: the query in the header comment of `014_xp_catalog_guard.sql` lists those rows (run it in the SQL editor, check the list, then delete the ones you decide are forged with the service role; achievements already unlocked are not recomputed).

### Regenerating the catalogue

After adding or removing a SQL question, Python problem, scenario, lesson exercise, daily exercise or note:

```
cd frontend && XP_CATALOG_WRITE=1 npx vitest run src/test/siteSecurityXpCatalog.test.ts
```

This rewrites the generated block of `014_xp_catalog_guard.sql`. Without `XP_CATALOG_WRITE`, the same test fails when the migration and the content disagree. Then run the updated 014 in the SQL editor (it is safe to re-run). Until you do, a new exercise earns no server XP; the catch-up pass at the end of 014 pays people who finished it in the meantime.

## Username sign-in and email privacy (migration 013)

How accounts sign in:
- Sign-up without an email creates a synthetic Auth address `<username>@users.sqlpractice.local` (it cannot receive mail). The learner signs in with their username.
- Sign-up with an email uses that real address. The learner signs in with that email. Password reset needs this too.

Before 013, `email_for_username(u)` returned the real email behind any username to anyone (it was granted to `anon`), which broke the promise "Never shown to others". 013:
- adds `login_address_for_username(u)`, which returns only a `@users.sqlpractice.local` address: the stored one for a synthetic account (including an account renamed on a username collision, `bob` to `bob1`), otherwise the address derived from the text typed, whether or not the username exists. It never returns a real email, and the answer has the same shape for real-email accounts and unknown names, so it is not an email oracle.
- makes `email_for_username` return `null` and revokes it from `public`, `anon` and `authenticated`.

Behaviour change: an account created with a real email no longer signs in by username (it did before, through the leak). It signs in with the email. The sign-in and sign-up forms say so, and a failed username sign-in suggests it. Username-only accounts, including the seeded owner and admin accounts, are unaffected. Password reset (`resetPasswordForEmail`) never used the function and is unchanged.

Rate limiting: not added. The new function returns nothing that is not already derivable from the username. Password guessing is limited by Supabase Auth (per-IP sign-in limits); turn on the dashboard CAPTCHA if you see abuse.

The client (`lib/auth.tsx`, `signIn`) calls only `login_address_for_username` and uses its answer only when it ends with `@users.sqlpractice.local`; any other answer, or an error, falls back to the derived address. A project where 013 has not been applied therefore still works for username-only accounts.

Staging check (needs a real Supabase project): see `docs/roadmap/PHASE1_SECURITY_STAGING_CHECKLIST.md`.

Anonymous visitors get the same rules computed in the browser from local progress.

## Study notes (migration 009)

`009_study_notes.sql` stores Visual Learning Notes PDFs for signed-in learners. It adds:

- `study_notes`: one metadata row per PDF (title, kind, topics, problem refs, options, pages, size). Learners can insert, read and delete their own rows only. There is no update policy, so a "new version" is a new note. Admins have no access: the notes are the learner's own documents. A trigger caps each learner at 100 notes.
- The private Storage bucket `study-notes` (PDF only, 20 MB per file). Files live at `<user id>/<note id>.pdf`, and the policies allow a learner to read, upload and delete only inside their own folder. Uploads must match that exact path shape.

Notes made without an account stay in the browser (IndexedDB). After signing in they are still listed, marked "this browser", and can be copied to the account. Nothing local is deleted except by the learner.

### Applying it safely

1. Apply 007 and 008 first (009 doesn't depend on them, but keep the order).
2. In the Supabase dashboard, open SQL Editor, paste the whole of `009_study_notes.sql` and run it. It only creates objects (`create … if not exists`, `drop policy if exists` + `create policy`, and an upsert of the bucket row), so running it twice is safe and changes no existing data.
3. Check it:
   ```sql
   select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'study-notes';
   select policyname from pg_policies where tablename in ('study_notes', 'objects') and policyname like 'study_notes%';
   ```
   Expect one private bucket and six policies (three on `study_notes`, three on `storage.objects`).
4. In the app, sign in, generate a note, press **Save to My Study Notes**, and confirm it appears under My Study Notes as an account note; download and delete it. With a second account, confirm the first account's note isn't listed.

To remove the feature's data: delete the notes from the app (which removes both the row and the file), then drop the bucket from the Storage UI. Deleting `study_notes` rows with SQL alone leaves the files in Storage.

## GitHub export (optional)

`/portfolio/export` always offers a ZIP download. To also let learners create a repository on their own GitHub account:

1. On GitHub: Settings → Developer settings → OAuth Apps → New OAuth App. Homepage: the site URL. Authorization callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase: Authentication → Providers → GitHub → enable it and paste the Client ID and Client Secret.
3. In Supabase: Authentication → Settings → enable **Manual linking** (learners link GitHub to their existing account; it is not a sign-in option on the login page).
4. Add `https://<site>/portfolio/export` to Authentication → URL Configuration → Redirect URLs.

The app requests the `repo` scope only when a learner presses "Connect GitHub". The GitHub token stays in that browser session (Supabase returns it after the redirect) and is used only when the learner confirms "Create repository"; DataForge doesn't store it. Repositories are private unless the learner unticks the box.
