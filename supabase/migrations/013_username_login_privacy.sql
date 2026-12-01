-- ARC-001: stop `email_for_username` from disclosing the email behind a username.
-- Apply after 012_admin_insights.sql. Safe to re-run. Adds one function, changes one function, revokes grants.
-- Re-run this file after re-running 001_accounts.sql (001 recreates the old function and grants it to anon again).
--
-- Problem
--   001 created public.email_for_username(u text): SECURITY DEFINER, reads auth.users.email, granted to
--   anon and authenticated. Usernames are public (leaderboard, profiles, comments), so anyone with the
--   public publishable key could turn a username into the real email address of a learner who added one
--   at sign-up ("Never shown to others"). It also had no rate limit.
--
-- Design (option "synthetic address only")
--   Accounts created without an email sign in with a synthetic address `<username>@users.sqlpractice.local`
--   (frontend/src/site/lib/account.ts usernameToEmail). That address is derived from the username and
--   cannot receive mail, so it is not private. Accounts created with a real email sign in with that
--   email; the real address is never needed to resolve a username.
--
--   1. New function public.login_address_for_username(u text) returns ONLY a synthetic-domain address:
--      - the stored address of the account, when that account uses a synthetic one (this matters because
--        handle_new_user renames a colliding username, e.g. `bob` -> `bob1`, while the stored address
--        stays `bob@users.sqlpractice.local`);
--      - otherwise the address derived from the typed text, whether the username exists or not. So the
--        answer is the same shape for unknown usernames, real-email accounts and wrong spelling: it is
--        not an email oracle, and an account with a real email gets the normal "wrong username or
--        password" result from Auth when signed in by username.
--   2. The old public.email_for_username is replaced by a body that always returns null, and its execute
--      grant is revoked from public, anon and authenticated. Cached old clients that still call it get a
--      permission error; their code falls back to the derived synthetic address, which is exactly what
--      synthetic accounts need.
--
-- Rate limiting
--   Not added on purpose. The new function discloses nothing that is not already derivable from the
--   username, so there is nothing to protect by throttling it. Password guessing is limited by Supabase
--   Auth itself (per-IP sign-in rate limits and the dashboard CAPTCHA, see docs/SUPABASE.md).
--
-- Rollback
--   drop function if exists public.login_address_for_username(text);
--   then restore the old behaviour ONLY if you accept the leak (not recommended):
--   create or replace function public.email_for_username(u text) returns text
--   language sql stable security definer set search_path = public, auth as $$
--     select au.email from profiles p join auth.users au on au.id = p.id where p.username = u::citext; $$;
--   grant execute on function public.email_for_username(text) to anon, authenticated;

create or replace function public.login_address_for_username(u text) returns text
language sql stable security definer set search_path = public, auth as $$
  select case
    -- Only usernames the app can create (same pattern as profiles.username). Anything else: no address.
    when u is null or btrim(u) !~ '^[A-Za-z0-9._-]{3,32}$' then null
    else coalesce(
      (select lower(au.email)
         from public.profiles p
         join auth.users au on au.id = p.id
        where p.username = btrim(u)::citext
          and lower(au.email) like '%@users.sqlpractice.local'),
      lower(btrim(u)) || '@users.sqlpractice.local')
  end;
$$;

revoke all on function public.login_address_for_username(text) from public;
grant execute on function public.login_address_for_username(text) to anon, authenticated;

-- Neutralise the old function (kept so existing callers get a clean answer instead of "function not found").
create or replace function public.email_for_username(u text) returns text
language sql stable security invoker set search_path = public as $$
  select null::text;
$$;
revoke all on function public.email_for_username(text) from public, anon, authenticated;
