-- Progress reset guard. Apply after 014_xp_catalog_guard.sql. Safe to re-run.
--
-- Incident 2026-12-10: 77 wrongly seeded solves deleted from one account kept coming back. Every signed-in browser
-- holds a copy of the learner's progress, and the client sync uploads the union of that copy and the account. A server-side
-- delete (an admin cleanup, or the learner's own "delete my account progress" on another device) was therefore undone by the
-- next device that synced.
--
-- The fix is a reset marker: profiles.state.resetAt (ISO timestamp), "everything this account had before this moment was
-- deliberately removed".
--   1. Clients (lib/progressSync.ts) that have not seen the current marker drop their browser copy and take the account's.
--   2. This file enforces it on the server too, for clients still running older code:
--      - a progress row that does not exist yet, with a solved_at before the marker, is silently skipped (insert or upsert);
--      - existing rows are never blocked, so review schedules on kept solves still sync;
--      - the marker can only move forward: a client that writes profiles.state without it (old code) cannot erase it.
--
-- To reset a learner's progress (admin, SQL editor):
--   update profiles set state = state || jsonb_build_object('resetAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
--     where username = '<name>';
--   then delete the unwanted rows from progress. Order matters: marker first, so a sync in between cannot re-add them.

create or replace function public.progress_reset_at(p_user uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when state ->> 'resetAt' ~ '^\d{4}-\d{2}-\d{2}T' then (state ->> 'resetAt')::timestamptz end
  from profiles where id = p_user;
$$;
revoke all on function public.progress_reset_at(uuid) from public, anon, authenticated;

create or replace function public.progress_block_pre_reset() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  reset_at timestamptz;
begin
  if new.solved_at is null then return new; end if;
  reset_at := progress_reset_at(new.user_id);
  if reset_at is null or new.solved_at >= reset_at then return new; end if;
  -- An existing row is the account's own data (kept on purpose at the reset): let an upsert update it.
  if exists (select 1 from progress where user_id = new.user_id and question_number = new.question_number) then return new; end if;
  return null; -- a solve from before the reset that the account no longer has: a stale browser copy re-uploading it
end $$;

drop trigger if exists progress_block_pre_reset on public.progress;
create trigger progress_block_pre_reset
  before insert on public.progress
  for each row execute function public.progress_block_pre_reset();

create or replace function public.profiles_keep_reset_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.state ? 'resetAt'
     and (not (new.state ? 'resetAt') or coalesce(new.state ->> 'resetAt', '') < (old.state ->> 'resetAt')) then
    new.state := coalesce(new.state, '{}'::jsonb) || jsonb_build_object('resetAt', old.state -> 'resetAt');
  end if;
  return new;
end $$;

drop trigger if exists profiles_keep_reset_at on public.profiles;
create trigger profiles_keep_reset_at
  before update of state on public.profiles
  for each row execute function public.profiles_keep_reset_at();

-- The one-off guard added by hand during the incident is replaced by the general rule above.
drop trigger if exists block_seed_reupload on public.progress;
drop function if exists public.block_seed_reupload();
