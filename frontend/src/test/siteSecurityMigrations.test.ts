// @vitest-environment node
// ARC-001 (migration 013) and DL-016 (migration 014), executed on PGlite (real PostgreSQL in WASM) with the auth stub.
// Roles anon/authenticated and auth.uid() are stand-ins (supabase/tests/auth_stub.sql), so this proves the SQL logic,
// grants and triggers, not Supabase's own GoTrue/PostgREST layer (see docs/roadmap/PHASE1_SECURITY_STAGING_CHECKLIST.md).
//
// Red-before-green: `SECURITY_SKIP_FIX=1 npx vitest run src/test/siteSecurityMigrations.test.ts` applies 001-012 only
// (no 013/014) and these tests must then fail.
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";
import stub from "../../../supabase/tests/auth_stub.sql?raw";
import m001 from "../../../supabase/migrations/001_accounts.sql?raw";
import m002 from "../../../supabase/migrations/002_community.sql?raw";
import m003 from "../../../supabase/migrations/003_dataforge.sql?raw";
import m004 from "../../../supabase/migrations/004_submission_review.sql?raw";
import m005 from "../../../supabase/migrations/005_public_portfolio.sql?raw";
import m006 from "../../../supabase/migrations/006_gamification.sql?raw";
import m007 from "../../../supabase/migrations/007_activity_tracking.sql?raw";
import m008 from "../../../supabase/migrations/008_admin_analytics.sql?raw";
import m009 from "../../../supabase/migrations/009_study_notes.sql?raw";
import m010 from "../../../supabase/migrations/010_content_management.sql?raw";
import m011 from "../../../supabase/migrations/011_assessments.sql?raw";
import m012 from "../../../supabase/migrations/012_admin_insights.sql?raw";
import m013 from "../../../supabase/migrations/013_username_login_privacy.sql?raw";
import m014 from "../../../supabase/migrations/014_xp_catalog_guard.sql?raw";

const FIX = !process.env.SECURITY_SKIP_FIX;

const STORAGE_STUB = `
  create schema if not exists storage;
  create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text not null, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, delete on storage.objects to authenticated;
  grant select on storage.objects to anon;
`;

const u = (n: number) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;
const REAL = u(1), SYNTH = u(2), BOB_REAL = u(3), BOB_SYNTH = u(4), HONEST = u(5), FORGER = u(6);
const REAL_EMAIL = "real.person@example.test";
const BOB_REAL_EMAIL = "bob.owner@example.test";

let pg: PGlite;

async function boot(migrations: string[]): Promise<PGlite> {
  const db = new PGlite({ extensions: { citext, pgcrypto } });
  for (const m of migrations) {
    if (m === m009) await db.exec(STORAGE_STUB);
    await db.exec(m);
  }
  await db.exec(`
    grant usage on schema public to anon, authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select on all tables in schema public to anon;
    grant usage on all sequences in schema public to authenticated;
  `);
  return db;
}

async function as<T = Record<string, unknown>>(db: PGlite, user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`set role ${user ? "authenticated" : "anon"}; select set_config('request.jwt.sub', '${user ?? ""}', false);`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}

const ALL = [stub, m001, m002, m003, m004, m005, m006, m007, m008, m009, m010, m011, m012];
const withFix = () => [...ALL, ...(FIX ? [m013, m014] : [])];

describe("ARC-001: baseline before the fix (migration 001 only)", () => {
  it("anon gets the real email behind a username (the vulnerability being fixed)", async () => {
    const db = await boot([stub, m001]);
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${REAL}', '${REAL_EMAIL}', '{"username":"realuser"}')`);
    const rows = await as<{ e: string }>(db, null, "select email_for_username('realuser') as e");
    expect(rows[0].e).toBe(REAL_EMAIL);
  }, 60_000);
});

describe("ARC-001: username sign-in does not disclose emails (013)", () => {
  beforeAll(async () => {
    pg = await boot(withFix());
    await pg.exec(`
      insert into auth.users (id, email, raw_user_meta_data) values
        ('${REAL}', '${REAL_EMAIL}', '{"username":"realuser"}'),
        ('${SYNTH}', 'synth@users.sqlpractice.local', '{"username":"Synth"}'),
        ('${BOB_REAL}', '${BOB_REAL_EMAIL}', '{"username":"bob"}'),
        ('${BOB_SYNTH}', 'bob@users.sqlpractice.local', '{"username":"bob"}');
    `);
  }, 120_000);

  const addressFor = async (user: string | null, name: string | null) =>
    (await as<{ a: string | null }>(pg, user, "select public.login_address_for_username($1) as a", [name]))[0].a;

  it("the old function is not executable by anon, authenticated or public, and returns nothing even for its owner", async () => {
    for (const role of ["anon", "authenticated"]) {
      const r = await pg.query<{ ok: boolean }>(`select has_function_privilege('${role}', 'public.email_for_username(text)', 'execute') as ok`);
      expect(r.rows[0].ok).toBe(false);
    }
    await expect(as(pg, null, "select email_for_username('realuser')")).rejects.toThrow(/permission denied/);
    await expect(as(pg, HONEST, "select email_for_username('realuser')")).rejects.toThrow(/permission denied/);
    const owner = await pg.query<{ e: string | null }>("select email_for_username('realuser') as e");
    expect(owner.rows[0].e).toBeNull();
  });

  it("anon resolves a synthetic account to its stored synthetic address", async () => {
    expect(await addressFor(null, "Synth")).toBe("synth@users.sqlpractice.local");
    expect(await addressFor(null, "synth")).toBe("synth@users.sqlpractice.local");
    expect(await addressFor(null, "  SYNTH ")).toBe("synth@users.sqlpractice.local");
  });

  it("keeps working for a username that handle_new_user renamed (bob -> bob1)", async () => {
    const names = (await pg.query<{ username: string }>(`select username::text from profiles where id in ('${BOB_REAL}', '${BOB_SYNTH}') order by created_at, username`)).rows.map((r) => r.username).sort();
    expect(names).toEqual(["bob", "bob1"]);
    expect(await addressFor(null, "bob1")).toBe("bob@users.sqlpractice.local");
  });

  it("never returns a real email: real-email accounts and unknown usernames get the same derived synthetic shape", async () => {
    expect(await addressFor(null, "realuser")).toBe("realuser@users.sqlpractice.local");
    expect(await addressFor(null, "nobody.here")).toBe("nobody.here@users.sqlpractice.local");
    expect(await addressFor(null, "bob")).toBe("bob@users.sqlpractice.local");
    // Exhaustive: every username that exists, asked by anon and by a signed-in user.
    const names = (await pg.query<{ username: string }>("select username::text from profiles")).rows.map((r) => r.username);
    for (const who of [null, HONEST]) {
      for (const n of names) {
        const a = await addressFor(who, n);
        expect(a).toMatch(/@users\.sqlpractice\.local$/);
        expect(a).not.toContain("example.test");
      }
    }
  });

  it("rejects text that cannot be a username", async () => {
    for (const bad of [null, "", "ab", "a b c", "x".repeat(33), "a@b.co", "robert'; drop table profiles;--"]) expect(await addressFor(null, bad)).toBeNull();
    expect((await pg.query("select count(*) from profiles")).rows).toHaveLength(1);
  });

  it("is re-runnable, and re-running 001 re-opens the hole until 013 is applied again", async () => {
    await pg.exec(m013);
    await pg.exec(m013);
    expect(await addressFor(null, "synth")).toBe("synth@users.sqlpractice.local");
    await pg.exec(m001); // documented hazard: 001 recreates and re-grants the old function
    const reopened = await as<{ e: string | null }>(pg, null, "select email_for_username('realuser') as e");
    expect(reopened[0].e).toBe(REAL_EMAIL);
    await pg.exec(m013);
    await expect(as(pg, null, "select email_for_username('realuser')")).rejects.toThrow(/permission denied/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe("DL-016: XP cannot be minted from profiles.state (014)", () => {
  let db: PGlite;
  const state = (user: string, st: object) => as(db, user, "update profiles set state = $1 where id = auth.uid()", [JSON.stringify(st)]);
  const xp = async (user: string) => (await db.query<{ n: number }>(`select coalesce(sum(xp), 0)::int as n from xp_events where user_id = '${user}'`)).rows[0].n;
  const keys = async (user: string) => (await db.query<{ source_key: string }>(`select source_key from xp_events where user_id = '${user}' order by id`)).rows.map((r) => r.source_key);
  const cat = async (kind: string, n = 1) => (await db.query<{ key: string }>("select key from xp_catalog where kind = $1 order by key limit $2", [kind, n])).rows.map((r) => r.key);
  const isoDaysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  const dayStr = (d: number) => isoDaysAgo(d).slice(0, 10);

  beforeAll(async () => {
    db = await boot(withFix());
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
      ('${HONEST}', 'honest@x.test', '{"username":"honest_h"}'), ('${FORGER}', 'forger@x.test', '{"username":"forger_f"}');
      update profiles set public_profile = true;`);
  }, 120_000);

  it("the catalogue exists, is world-readable and writable by nobody", async () => {
    expect((await as<{ n: number }>(db, null, "select count(*)::int as n from xp_catalog"))[0].n).toBeGreaterThan(2000);
    await expect(as(db, FORGER, "insert into xp_catalog (kind, key) values ('python', 'mine')")).rejects.toThrow();
    await expect(as(db, FORGER, "select gm_in_catalog('python', 'x')")).rejects.toThrow(/permission denied/);
  });

  it("invented keys in every state field earn nothing", async () => {
    const lessons: Record<string, string> = {};
    for (let i = 0; i < 200; i++) {
      lessons[`py:fake-${i}`] = new Date().toISOString();
      lessons[`scenario:fake-${i}`] = new Date().toISOString();
      lessons[`fake-lesson#${i}`] = new Date().toISOString();
      lessons[`daily:a001#nope${i}`] = new Date().toISOString();
    }
    const read = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`invented-note-${i}`, new Date().toISOString()]));
    const reviews = { [dayStr(0)]: ["9999", "n:invented#1", "abc", "1; drop table x", ...Array.from({ length: 30 }, (_, i) => `x${i}`)] };
    const qmeta = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [String(9000 + i), { practiced: true }]));
    await as(db, FORGER, `insert into progress (user_id, question_number, attempts, solved_at) select auth.uid(), g, 1, now() from generate_series(9000, 9049) g`);
    await state(FORGER, { lessons, read, reviews, qmeta });
    expect(await xp(FORGER)).toBe(0);
    expect(await keys(FORGER)).toEqual([]);
    expect((await db.query("select * from user_achievements where user_id = $1", [FORGER])).rows).toEqual([]);
  });

  it("malformed qmeta keys and review days do not break the save and earn nothing", async () => {
    await state(FORGER, { qmeta: { "not-a-number": { practiced: true } }, reviews: { "2026-13-45": ["1"], "yesterday": ["1"], [dayStr(-5)]: ["1"], [dayStr(200)]: ["1"] } });
    expect(await xp(FORGER)).toBe(0);
  });

  it("real exercises still pay the same amounts as before (honest behaviour unchanged)", async () => {
    const [py] = await cat("python");
    const [sc] = await cat("scenario");
    const [lessonCourse] = (await db.query<{ key: string }>("select key from xp_catalog where kind = 'lesson' and key not like 'daily:%' order by key limit 1")).rows.map((r) => r.key);
    const [lessonDaily] = (await db.query<{ key: string }>("select key from xp_catalog where kind = 'lesson' and key like 'daily:%' order by key limit 1")).rows.map((r) => r.key);
    const [note] = await cat("note");
    const [q] = await cat("question");
    const now = new Date().toISOString();
    await as(db, HONEST, "insert into progress (user_id, question_number, attempts, solved_at) values (auth.uid(), $1, 1, now())", [Number(q)]);
    await state(HONEST, {
      lessons: { [`py:${py}`]: now, [`scenario:${sc}`]: now, [lessonCourse]: now, [lessonDaily]: now },
      read: { [note]: now },
      reviews: { [dayStr(0)]: [q, `n:${note}#0`] },
      qmeta: { [q]: { practiced: true } },
    });
    const k = await keys(HONEST);
    expect(k).toEqual(expect.arrayContaining([`py:${py}`, `scenario:${sc}`, `lesson:${lessonCourse}`, `lesson:${lessonDaily}`, `note:${note}`, `sql:${q}`, `card:${q}:${dayStr(0)}`, `card:n:${note}#0:${dayStr(0)}`]));
    const amounts = Object.fromEntries((await db.query<{ source_key: string; xp: number }>(`select source_key, xp from xp_events where user_id = '${HONEST}'`)).rows.map((r) => [r.source_key, r.xp]));
    expect(amounts[`py:${py}`]).toBe(15);
    expect(amounts[`scenario:${sc}`]).toBe(15);
    expect(amounts[`lesson:${lessonCourse}`]).toBe(10);
    expect(amounts[`lesson:${lessonDaily}`]).toBe(10);
    expect(amounts[`note:${note}`]).toBe(5);
    expect(amounts[`sql:${q}`]).toBe(20);
    expect(amounts[`card:${q}:${dayStr(0)}`]).toBe(2);
    // Re-sync pays nothing twice.
    const before = await xp(HONEST);
    await state(HONEST, { lessons: { [`py:${py}`]: now }, read: { [note]: now }, dailyGoal: 3 });
    expect(await xp(HONEST)).toBe(before);
  });

  it("flashcard XP stays capped at 20 reviews per day", async () => {
    const qs = await cat("question", 40);
    await state(HONEST, { reviews: { [dayStr(1)]: qs } });
    const n = (await db.query<{ n: number }>(`select count(*)::int as n from xp_events where user_id = '${HONEST}' and kind = 'card' and source_key like '%:${dayStr(1)}'`)).rows[0].n;
    expect(n).toBe(20);
  });

  it("back-dated client dates cannot fake a streak: events are at most 2 days older than their arrival", async () => {
    const lessons = await db.query<{ key: string }>("select key from xp_catalog where kind = 'lesson' and key like 'daily:%' order by key desc limit 40");
    const forged: Record<string, string> = {};
    lessons.rows.slice(0, 35).forEach((r, i) => { forged[r.key] = isoDaysAgo(i); });
    await state(FORGER, { lessons: forged });
    const days = (await db.query<{ n: number }>(`select count(distinct created_at::date)::int as n from xp_events where user_id = '${FORGER}' and kind = 'lesson'`)).rows[0].n;
    expect(days).toBeLessThanOrEqual(3);
    const old = (await db.query<{ n: number }>(`select count(*)::int as n from xp_events where user_id = '${FORGER}' and kind = 'lesson' and created_at < now() - interval '2 days 1 minute'`)).rows[0].n;
    expect(old).toBe(0);
    const achievements = (await db.query<{ achievement_id: string }>(`select achievement_id from user_achievements where user_id = '${FORGER}'`)).rows.map((r) => r.achievement_id);
    expect(achievements).not.toContain("streak-7");
    expect(achievements).not.toContain("streak-30");
  });

  it("the most a forger can mint is what the catalogue is worth, and a catalogue lesson pays once", async () => {
    const all = await db.query<{ key: string }>("select key from xp_catalog where kind = 'lesson'");
    const lessons = Object.fromEntries(all.rows.map((r) => [r.key, new Date().toISOString()]));
    await state(FORGER, { lessons });
    const total = (await db.query<{ n: number }>(`select count(*)::int as n from xp_events where user_id = '${FORGER}' and kind = 'lesson'`)).rows[0].n;
    expect(total).toBe(all.rows.length);
    // Sending the same keys with new dates, or under different spellings, pays nothing more.
    await state(FORGER, { lessons: Object.fromEntries([...all.rows.map((r) => [r.key, new Date().toISOString()]), ...all.rows.slice(0, 50).map((r) => [r.key + " ", new Date().toISOString()])]) });
    expect((await db.query<{ n: number }>(`select count(*)::int as n from xp_events where user_id = '${FORGER}' and kind = 'lesson'`)).rows[0].n).toBe(all.rows.length);
  }, 120_000);

  it("mocks: impossible results earn nothing and at most 5 per day are paid", async () => {
    const before = await xp(HONEST);
    await as(db, HONEST, "insert into mock_sessions (user_id, solved, total, used_sec, duration_min) values (auth.uid(), 9, 3, 600, 30), (auth.uid(), 1, 0, 600, 30), (auth.uid(), 5, 5000, 600, 30)");
    expect(await xp(HONEST)).toBe(before);
    for (let i = 0; i < 12; i++) await as(db, HONEST, "insert into mock_sessions (user_id, solved, total, used_sec, duration_min) values (auth.uid(), 5, 5, 600, 30)");
    const paid = (await db.query<{ n: number }>(`select count(*)::int as n from xp_events where user_id = '${HONEST}' and kind = 'mock'`)).rows[0].n;
    expect(paid).toBe(5);
  });

  it("leaderboard counts only catalogue questions that are not future-dated", async () => {
    await as(db, FORGER, "insert into progress (user_id, question_number, attempts, solved_at) values (auth.uid(), 777777, 1, now()), (auth.uid(), 888888, 1, now() + interval '3 days')");
    const [q] = await cat("question");
    await as(db, HONEST, "insert into progress (user_id, question_number, attempts, solved_at) values (auth.uid(), $1, 1, now()) on conflict do nothing", [Number(q)]);
    const board = await as<{ username: string; solved: number }>(db, null, "select username, solved::int as solved from leaderboard('all')");
    expect(board.map((r) => r.username)).toEqual(["honest_h"]);
    expect(board[0].solved).toBe(1);
  });

  it("is re-runnable and the catch-up pass pays nothing twice", async () => {
    const before = (await db.query<{ n: number }>("select count(*)::int as n from xp_events")).rows[0].n;
    await db.exec(m014);
    await db.exec(m014);
    expect((await db.query<{ n: number }>("select count(*)::int as n from xp_events")).rows[0].n).toBe(before);
  });

  it("the review query from the migration header runs and lists only non-catalogue ledger rows", async () => {
    // Plant a legacy forged row as the table owner (what 006 would have paid), then run the documented query.
    await db.exec(`insert into xp_events (user_id, source_key, kind, xp) values ('${FORGER}', 'py:legacy-forged', 'python', 15), ('${FORGER}', 'lesson:legacy#1', 'lesson', 10)`);
    const header = m014.split("\n").filter((l) => l.startsWith("--     ") || l.startsWith("--      ") || l.startsWith("--        ")).map((l) => l.replace(/^--\s?/, "")).join("\n");
    const sql = header.slice(header.indexOf("select e.user_id")).replace(/;\s*$/, "");
    const rows = (await db.query<{ source_key: string }>(sql)).rows.map((r) => r.source_key);
    expect(rows).toEqual(expect.arrayContaining(["py:legacy-forged", "lesson:legacy#1"]));
    expect(rows.every((k) => k.includes("legacy"))).toBe(true);
  });
});
