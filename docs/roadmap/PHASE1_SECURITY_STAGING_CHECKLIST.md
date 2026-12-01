# Phase 1 security: what a human must verify against a real Supabase project

Covers migrations `013_username_login_privacy.sql` (ARC-001) and `014_xp_catalog_guard.sql` (DL-016). The automated tests run the SQL on PGlite with a stand-in for Supabase Auth (`auth.users`, `auth.uid()`, the roles `anon` and `authenticated`). They prove the SQL logic, grants, triggers and the client code against a fake client. They do not prove anything that is Supabase's own layer. Use a staging project (not production) with the public publishable key only.

Order: back up (Supabase dashboard, Database, Backups), apply 001 to 012 as before, then 013, then 014. Both are safe to re-run. After re-running 001, run 013 again; after re-running 002 or 006, run 014 again.

## ARC-001 (013)

1. Create three accounts in the staging app: A signs up with a username only; B signs up with a username and a real email (a mailbox you control); C signs up with a username that already exists as B's username (expect it to be renamed with a number).
2. With the browser dev tools or `curl` and only the public key, call `POST {url}/rest/v1/rpc/email_for_username` with `{"u":"<B's username>"}`. Expected: an error (permission denied, HTTP 401 or 403), never B's email. Repeat while signed in as A (authenticated role): same.
3. Call `POST {url}/rest/v1/rpc/login_address_for_username` for A's, B's, C's and an unknown username. Expected: always a `...@users.sqlpractice.local` string, never an address with a real domain.
4. Sign in on `/login`: A by username (works), B by email (works), B by username (fails with the message that suggests the email), C by username (works).
5. Password reset: use "Forgot password?" with B's email. Expected: the email arrives and the link works (this path never used the function).
6. Check the PostgREST schema cache picked up the new function (a 404 for `login_address_for_username` means "Reload schema" is needed in the dashboard, API settings).
7. In the SQL editor: `select has_function_privilege('anon', 'public.email_for_username(text)', 'execute');` must be `false`; the same for `public.login_address_for_username(text)` must be `true`.
8. Decide about dashboard settings the migration cannot control: CAPTCHA on sign-up and sign-in, per-IP rate limits, "Confirm email" (see `docs/SUPABASE.md` and ARC-017). Sign-in rate limits are Supabase Auth's.
9. Optional: tell existing users who signed up with an email that they now sign in with that email (they could sign in by username before, through the leak).

Not verifiable without Supabase: that `auth.users.email` is stored lowercase the way the function assumes for the synthetic domain (the function lowercases both sides), that GoTrue's own error text for a wrong password is still `Invalid login credentials`, and the real behaviour of the Auth rate limits.

## DL-016 (014)

1. Run 014. It ends with a catch-up pass over all profiles; on a large project run it outside peak hours. Expect no errors.
2. `select kind, count(*) from xp_catalog group by 1;` Expected: `question` 150, `python` 150 or more, `scenario`, `lesson` (course and daily keys, about 1,900), `note` (about 170).
3. Honest path: in the staging app, signed in with a public profile, solve one SQL question, pass one Python exercise, finish one daily exercise, read one note, review one flashcard. Expected in `select source_key, xp from xp_events where user_id = '<you>'`: `sql:<n>` 20, `py:<slug>` 15, `lesson:daily:...#...` 10, `note:<slug>` 5, `card:...` 2, plus the day bonus. `/leaderboard` shows you.
4. Forgery path: with the signed-in session in the dev tools, update your own profile state with invented keys: `update profiles set state = '{"lessons":{"py:made-up":"2026-01-01T00:00:00Z","x#y":"2026-01-01T00:00:00Z"},"read":{"made-up-note":"2026-01-01T00:00:00Z"}}'` (via the REST API with your own token). Expected: the update succeeds (it is your row) and no new `xp_events` row appears.
5. Run the review query from the header comment of `014_xp_catalog_guard.sql`. It lists XP rows that were paid before 014 for keys outside the catalogue. Decide, row by row, what to delete (service role). Achievements already unlocked from those rows are not recomputed; remove them by hand if you want to.
6. Check timing: sync a progress save and confirm the save is not noticeably slower (the triggers now do catalogue lookups; the table is small and indexed by its primary key).
7. Check that the weekly and all-time leaderboard (`/leaderboard`, both "XP" and "Solved") look sane after the change.
8. After the next content release (new exercise, question or note), regenerate the catalogue (`docs/SUPABASE.md`, "Regenerating the catalogue") and run 014 again. The `siteSecurityXpCatalog` test fails until that is done, so the release will not pass CI silently with a stale catalogue.

Not verifiable without Supabase: the real `auth.uid()` and RLS behaviour for `profiles_update_self` (the tests use a stand-in), real PostgREST/GoTrue behaviour, and the real production data (how many existing XP rows fall outside the catalogue).

## Known limits after these changes

- A learner can still mark a real exercise as done without doing it, once per exercise; grading is in the browser. XP can no longer exceed what finishing every real exercise earns. Server-side grading or admin review is the only complete fix.
- `challenge_ranking()` (the weekly challenge) still counts solved rows of the challenge's own questions as reported by the browser; it is bounded to those questions.
- A user with a real email can no longer sign in by username (by design, see `docs/SUPABASE.md`).
- Re-running 001, 002 or 006 re-opens the corresponding hole until 013 or 014 is applied again. The migrations are applied by hand, so this stays an operator step; the coordinator may want to fold 013 and 014 into 001 and 006 later.
