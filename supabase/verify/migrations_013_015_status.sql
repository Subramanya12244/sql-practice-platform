-- Read-only status check for migrations 013, 014 and 015 (plus the 001/006 objects they depend on).
-- How to use and how to read the result: docs/production/SUPABASE_MIGRATION_VERIFICATION.md
--
-- * One SELECT statement. It reads the system catalogs (pg_proc, pg_class, pg_attribute, pg_constraint,
--   pg_trigger, pg_policies, pg_roles) and calls privilege functions (has_function_privilege, has_table_privilege).
-- * The only table rows it reads are public.xp_catalog (the exercise catalogue, no learner data) and, when present,
--   supabase_migrations.schema_migrations (version strings). It reads no profiles, progress, auth.users, emails
--   or user ids. It writes nothing, creates nothing, and does not need to run in a transaction.
-- * information_schema is not used on purpose: its views hide objects the current role has no privilege on,
--   which would turn "insufficient permission" into a false "missing". pg_catalog shows every object to every role.
--
-- Result: one row per migration with status verified / missing / partial / incompatible / permission_unknown,
-- plus a 'prereq' row (001/006 objects that 014 and 015 build on) and a 'history' row (information only).

with
r as (
  select exists (select 1 from pg_roles where rolname = 'anon') as has_anon,
         exists (select 1 from pg_roles where rolname = 'authenticated') as has_auth
),

-- ── Functions ────────────────────────────────────────────────────────────────
-- core: the migration creates it (absent = not applied). absent_ok: absence is acceptable.
-- marker: text that only the migration's version of the body contains. anon/auth: expected EXECUTE (null = not checked).
exp_fn (mig, core, absent_ok, fname, args, result, secdef, marker, anon_exec, auth_exec) as (values
  ('013', true,  false, 'login_address_for_username', 'u text', 'text', true, 'users.sqlpractice.local', true, true),
  ('013', false, true,  'email_for_username', 'u text', 'text', false, 'null::text', false, false),
  ('014', true,  false, 'gm_in_catalog', 'k text, v text', 'boolean', true, 'xp_catalog', false, false),
  ('014', true,  false, 'gm_ts_recent', 'v text', 'timestamp with time zone', false, 'interval ''2 days''', false, false),
  ('014', false, false, 'gm_sql', 'uid uuid, q integer', 'void', true, 'gm_in_catalog(''question''', false, false),
  ('014', false, false, 'gm_state', 'uid uuid, cur jsonb, prev jsonb', 'void', true, 'gm_in_catalog(''note''', false, false),
  ('014', false, false, 'gm_on_mock', '', 'trigger', true, 'between 1 and 60', null, null),
  ('014', false, false, 'leaderboard', 'period text',
     'TABLE(username text, solved bigint, last_solve timestamp with time zone)', true, 'xp_catalog', true, true),
  ('015', true,  false, 'progress_reset_at', 'p_user uuid', 'timestamp with time zone', true, 'resetAt', false, false),
  ('015', true,  false, 'progress_block_pre_reset', '', 'trigger', true, 'progress_reset_at(', null, null),
  ('015', true,  false, 'profiles_keep_reset_at', '', 'trigger', false, 'resetAt', null, null),
  ('prereq', true, false, 'award_xp', 'uid uuid, key text, k text, amount integer, at timestamp with time zone', 'boolean', true, 'xp_events', null, null),
  ('prereq', true, false, 'gm_ts', 'v text', 'timestamp with time zone', false, '', null, null),
  ('prereq', true, false, 'gm_day', 't timestamp with time zone', 'date', false, '', null, null)
),
fn as (
  select e.*, p.oid,
         (select string_agg(coalesce(nullif(pg_get_function_identity_arguments(p2.oid), ''), '()'), ' | ')
            from pg_proc p2 where p2.pronamespace = 'public'::regnamespace and p2.proname = e.fname) as other_sigs
  from exp_fn e
  left join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = e.fname
                     and pg_get_function_identity_arguments(p.oid) = e.args
),
fn_checks as (
  select f.mig, f.core, 'function ' || f.fname || '(' || f.args || ')' as item,
         (f.oid is not null or f.other_sigs is not null) as present,
         case
           when f.oid is null and f.other_sigs is null then case when f.absent_ok then '' else 'absent' end
           when f.oid is null then 'INCOMPATIBLE: exists only as ' || f.other_sigs
           else concat_ws('; ',
             case when pg_get_function_result(f.oid) <> f.result then 'INCOMPATIBLE: returns ' || pg_get_function_result(f.oid) end,
             case when (select prosecdef from pg_proc where oid = f.oid) <> f.secdef
                  then 'INCOMPATIBLE: security ' || case when f.secdef then 'invoker, expected definer' else 'definer, expected invoker' end end,
             case when f.marker <> '' and position(f.marker in (select prosrc from pg_proc where oid = f.oid)) = 0
                  then 'INCOMPATIBLE: body is not the migration''s version (marker "' || f.marker || '" not found; the migration was not applied, or an earlier migration was re-run over it)' end,
             case when f.anon_exec is not null and r.has_anon
                   and has_function_privilege('anon', f.oid, 'EXECUTE') <> f.anon_exec
                  then 'INCOMPATIBLE: anon ' || case when f.anon_exec then 'cannot' else 'can' end || ' execute' end,
             case when f.auth_exec is not null and r.has_auth
                   and has_function_privilege('authenticated', f.oid, 'EXECUTE') <> f.auth_exec
                  then 'INCOMPATIBLE: authenticated ' || case when f.auth_exec then 'cannot' else 'can' end || ' execute' end,
             case when (f.anon_exec is not null and not r.has_anon) or (f.auth_exec is not null and not r.has_auth)
                  then 'UNKNOWN: role anon/authenticated not found, grants not checked' end)
         end as problem
  from fn f cross join r
),

-- ── Triggers ─────────────────────────────────────────────────────────────────
-- tgtype bits: 1 row, 2 before, 4 insert, 8 delete, 16 update. update_col: the trigger must be UPDATE OF that column.
exp_tg (mig, core, absent_ok, tbl, tgname, func, tgtype, update_col) as (values
  ('015', true,  false, 'public.progress', 'progress_block_pre_reset', 'public.progress_block_pre_reset()', 7, null),
  ('015', true,  false, 'public.profiles', 'profiles_keep_reset_at', 'public.profiles_keep_reset_at()', 19, 'state'),
  ('prereq', true, false, 'public.progress', 'gm_progress', 'public.gm_on_progress()', 21, null),
  ('prereq', true, false, 'public.profiles', 'gm_profile', 'public.gm_on_profile()', 17, 'state'),
  ('prereq', true, false, 'public.mock_sessions', 'gm_mock', 'public.gm_on_mock()', 5, null)
),
tg_checks as (
  select e.mig, e.core, 'trigger ' || e.tgname || ' on ' || e.tbl as item,
         t.oid is not null as present,
         case
           when t.oid is null then 'absent'
           else concat_ws('; ',
             case when t.tgfoid is distinct from to_regprocedure(e.func) then 'INCOMPATIBLE: calls ' || t.tgfoid::regprocedure::text end,
             case when t.tgtype <> e.tgtype then 'INCOMPATIBLE: timing/event bits ' || t.tgtype || ', expected ' || e.tgtype end,
             case when t.tgenabled = 'D' then 'INCOMPATIBLE: trigger is disabled' end,
             case when e.update_col is not null and not exists (
                    select 1 from pg_attribute a
                     where a.attrelid = t.tgrelid and a.attname = e.update_col and a.attnum = any (t.tgattr::int2[]))
                  then 'INCOMPATIBLE: not limited to UPDATE OF ' || e.update_col end)
         end as problem
  from exp_tg e
  left join pg_trigger t on t.tgrelid = to_regclass(e.tbl) and t.tgname = e.tgname and not t.tgisinternal
),

-- ── Legacy objects 015 removes (present = 015 not fully applied) ─────────────
legacy_checks as (
  select '015' as mig, false as core, 'legacy trigger block_seed_reupload removed' as item,
         false as present,
         case when exists (select 1 from pg_trigger where tgrelid = to_regclass('public.progress') and tgname = 'block_seed_reupload')
              then 'still present (015 drops it)' else '' end as problem
  union all
  select '015', false, 'legacy function block_seed_reupload() removed', false,
         case when to_regprocedure('public.block_seed_reupload()') is not null then 'still present (015 drops it)' else '' end
),

-- ── Tables, columns, policies, catalogue rows ────────────────────────────────
xp as (
  select to_regclass('public.xp_catalog') as oid,
         case when to_regclass('public.xp_catalog') is not null
               and has_table_privilege(current_user, to_regclass('public.xp_catalog'), 'SELECT')
              then (xpath('/row/s/text()', query_to_xml(
                     'select string_agg(kind || ''='' || n, '', '' order by kind) as s
                        from (select kind, count(*) as n from public.xp_catalog group by kind) t', false, true, '')))[1]::text
         end as counts,
         case when to_regclass('public.xp_catalog') is not null
              then has_table_privilege(current_user, to_regclass('public.xp_catalog'), 'SELECT') end as readable
),
col (tbl, colname, typ) as (values
  ('public.xp_catalog', 'kind', 'text'), ('public.xp_catalog', 'key', 'text'),
  ('public.profiles', 'state', 'jsonb'), ('public.progress', 'user_id', 'uuid'),
  ('public.progress', 'question_number', 'integer'), ('public.progress', 'solved_at', 'timestamp with time zone')
),
col_found as (
  select c.*, format_type(a.atttypid, a.atttypmod) as found_type, a.attnotnull
  from col c left join pg_attribute a on a.attrelid = to_regclass(c.tbl) and a.attname = c.colname and a.attnum > 0 and not a.attisdropped
),
tbl_checks as (
  select '014' as mig, true as core, 'table public.xp_catalog' as item, xp.oid is not null as present,
         case when xp.oid is null then 'absent'
              else concat_ws('; ',
                (select string_agg('INCOMPATIBLE: column ' || c.colname || coalesce(' is ' || c.found_type, ' absent'), '; ')
                   from col_found c where c.tbl = 'public.xp_catalog' and (c.found_type is distinct from c.typ or not c.attnotnull)),
                case when not exists (
                       select 1 from pg_constraint k where k.conrelid = xp.oid and k.contype = 'p'
                          and pg_get_constraintdef(k.oid) = 'PRIMARY KEY (kind, key)')
                     then 'INCOMPATIBLE: primary key is not (kind, key)' end,
                case when not (select relrowsecurity from pg_class where oid = xp.oid) then 'INCOMPATIBLE: row level security is off' end,
                case when not exists (
                       select 1 from pg_policies where schemaname = 'public' and tablename = 'xp_catalog'
                          and policyname = 'xp_catalog_read' and cmd = 'SELECT' and qual = 'true')
                     then 'policy xp_catalog_read (select using true) absent' end,
                case when not xp.readable then 'UNKNOWN: ' || current_user || ' cannot read xp_catalog rows; catalogue size not checked'
                     when xp.counts is null then 'catalogue is empty (no exercise earns server XP)'
                     when (select count(*) from regexp_matches(xp.counts, '(lesson|note|python|question|scenario)=', 'g')) < 5
                       then 'catalogue lacks a kind: ' || xp.counts end)
         end as problem
  from xp
  union all
  select 'prereq', true, 'column ' || c.tbl || '.' || c.colname, c.found_type is not null,
         case when c.found_type is null then 'absent'
              when c.found_type <> c.typ then 'INCOMPATIBLE: type ' || c.found_type || ', expected ' || c.typ else '' end
  from col_found c where c.tbl <> 'public.xp_catalog'
  union all
  select 'prereq', true, 'table ' || t, to_regclass(t) is not null, case when to_regclass(t) is null then 'absent' else '' end
  from unnest(array['public.xp_events', 'public.track_topics']) t
),

checks as (
  select mig, core, item, present, problem from fn_checks
  union all select mig, core, item, present, problem from tg_checks
  union all select mig, core, item, present, problem from legacy_checks
  union all select mig, core, item, present, problem from tbl_checks
),
summary as (
  select mig,
         case
           when count(*) filter (where core and present) = 0 then 'missing'
           when bool_or(problem like 'INCOMPATIBLE%' or problem like '%; INCOMPATIBLE%') then 'incompatible'
           when bool_or(problem <> '' and problem not like 'UNKNOWN%') then 'partial'
           when bool_or(problem like 'UNKNOWN%') then 'permission_unknown'
           else 'verified'
         end as status,
         count(*) filter (where problem = '') as checks_ok,
         count(*) as checks_total,
         coalesce(string_agg(item || ': ' || problem, E'\n' order by item) filter (where problem <> ''), '') as problems
  from checks group by mig
),
history as (
  select 'history'::text as mig, 'info'::text as status, null::bigint as checks_ok, null::bigint as checks_total,
         case
           when to_regclass('supabase_migrations.schema_migrations') is null
             then 'supabase_migrations.schema_migrations absent (expected: this project applies migrations in the SQL editor, which records no history)'
           when not has_table_privilege(current_user, to_regclass('supabase_migrations.schema_migrations'), 'SELECT')
             then 'supabase_migrations.schema_migrations present but not readable by ' || current_user
           else 'supabase_migrations.schema_migrations versions: ' || coalesce((xpath('/row/v/text()', query_to_xml(
                  'select string_agg(version::text, '','' order by version) as v from supabase_migrations.schema_migrations',
                  false, true, '')))[1]::text, '(none)') || ' (a history row is not proof; the catalog checks above are)'
         end as problems
)
select s.mig as migration, s.status, s.checks_ok, s.checks_total,
       case when s.mig = '014' then (select coalesce(counts, case when readable is false then 'not readable' else 'none' end) from xp) end as xp_catalog_rows,
       s.problems,
       current_user as checked_as, now() as checked_at
from summary s
union all
select h.mig, h.status, h.checks_ok, h.checks_total, null, h.problems, current_user, now() from history h
order by 1;
