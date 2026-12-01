// @vitest-environment node
// Static checks of the SQL text of migrations 013 and 014 (grants, bodies, guards, idempotence, rollback notes), and a
// repo-wide guard: no function that reads auth.users may stay executable by anon. The behavioural proof is
// siteSecurityMigrations.test.ts (PGlite); these checks keep the files honest even where that cannot run.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const DIR = new URL("../../../supabase/migrations/", import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
const read = (name: string) => readFileSync(new URL(name, DIR), "utf8");
const code = (sql: string) => sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
const m013 = read("013_username_login_privacy.sql");
const m014 = read("014_xp_catalog_guard.sql");

describe("013 username login privacy", () => {
  const c = code(m013);
  it("revokes the old function from public, anon and authenticated and never grants it again", () => {
    expect(c).toMatch(/revoke all on function public\.email_for_username\(text\) from public, anon, authenticated;/);
    expect(c).not.toMatch(/grant execute on function public\.email_for_username/i);
  });
  it("the replacement body of the old function returns null and does not read auth.users", () => {
    const body = c.slice(c.indexOf("create or replace function public.email_for_username"), c.indexOf("revoke all on function public.email_for_username"));
    expect(body).toMatch(/select null::text/);
    expect(body).not.toMatch(/auth\.users|\bemail\b.*from/i);
  });
  it("the new function can only return a synthetic-domain address", () => {
    const body = c.slice(c.indexOf("create or replace function public.login_address_for_username"), c.indexOf("revoke all on function public.login_address_for_username"));
    expect(body).toMatch(/like '%@users\.sqlpractice\.local'/);
    expect(body).toMatch(/\|\| '@users\.sqlpractice\.local'/);
    expect(body).toMatch(/!~ '\^\[A-Za-z0-9\._-\]\{3,32\}\$'/);
    expect(body).not.toMatch(/select au\.email\b/); // only lower(au.email) behind the synthetic-domain filter
  });
  it("only the new function is granted to anon, and revoked from public first", () => {
    const grants = [...c.matchAll(/grant execute on function (\S+) to ([^;]+);/gi)].map((m) => `${m[1]} -> ${m[2]}`);
    expect(grants).toEqual(["public.login_address_for_username(text) -> anon, authenticated"]);
    expect(c).toMatch(/revoke all on function public\.login_address_for_username\(text\) from public;/);
  });
  it("is idempotent and documents rollback", () => {
    expect(c).not.toMatch(/^\s*create function/im);
    expect(c).not.toMatch(/\bdrop (table|function|column)\b/i);
    expect(m013).toMatch(/Rollback/);
    expect(m013).toMatch(/after re-running 001/i);
  });
});

describe("014 xp catalogue guard", () => {
  const c = code(m014);
  it("changes no table or column and never deletes ledger rows", () => {
    expect(c).not.toMatch(/\bdrop (table|column)\b/i);
    expect(c).not.toMatch(/\bdelete from\b|\btruncate\b|\balter table[^;]*\bdrop\b/i);
    expect(c).not.toMatch(/update\s+(public\.)?xp_events/i);
  });
  it("is idempotent: create or replace / if not exists / on conflict only", () => {
    expect(c).not.toMatch(/^\s*create (function|trigger)\b/im);
    expect(c).not.toMatch(/^\s*create table (?!if not exists)/im);
    expect(c).toMatch(/drop policy if exists xp_catalog_read on public\.xp_catalog;\s*create policy xp_catalog_read/);
    for (const m of c.matchAll(/^insert into public\.xp_catalog[^\n]*/gim)) expect(m[0]).toMatch(/on conflict do nothing;$/);
  });
  it("gm_state validates every state field against the catalogue", () => {
    const body = c.slice(c.indexOf("create or replace function public.gm_state"), c.indexOf("create or replace function public.gm_on_mock"));
    for (const kind of ["python", "scenario", "lesson", "note", "question"]) expect(body).toContain(`gm_in_catalog('${kind}'`);
    expect(body).not.toMatch(/gm_ts\(kv\.value\)/); // every client date goes through the 2-day clamp
    expect(body).toMatch(/kv\.key !~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'/);
  });
  it("gm_sql, mocks and the leaderboard are guarded", () => {
    expect(c).toMatch(/if not gm_in_catalog\('question', q::text\) then return; end if;/);
    expect(c).toMatch(/new\.total between 1 and 60 and new\.solved between 0 and new\.total/);
    expect(c).toMatch(/< 5 then/);
    expect(c).toMatch(/g\.solved_at <= now\(\)/);
    expect(c).toMatch(/c\.kind = 'question' and c\.key = g\.question_number::text/);
  });
  it("the catalogue is read-only to clients and the helpers are not executable by them", () => {
    expect(c).toMatch(/alter table public\.xp_catalog enable row level security;/);
    expect(c).not.toMatch(/create policy xp_catalog_(insert|update|delete|write)/);
    for (const fn of ["gm_in_catalog(text, text)", "gm_ts_recent(text)", "gm_sql(uuid, int)", "gm_state(uuid, jsonb, jsonb)"]) {
      expect(c).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
    }
  });
  it("documents what it changes, the honest limit and the rollback", () => {
    expect(m014).toMatch(/What was forgeable/);
    expect(m014).toMatch(/What is NOT solved/);
    expect(m014).toMatch(/Rollback/);
  });
});

describe("repo-wide: nothing that reads auth.users stays executable by anon", () => {
  it("every function that selects from auth.users is revoked from anon by the last migration that mentions it", () => {
    const defs = new Map<string, string>(); // fn name -> latest definition text
    const grants = new Map<string, boolean>(); // fn name -> anon can execute after the last statement
    for (const f of files) {
      const sql = code(read(f));
      // A definition runs from its `create or replace function` to the next statement that starts a new function.
      for (const chunk of sql.split(/(?=create or replace function public\.)/).slice(1)) defs.set(chunk.match(/^create or replace function public\.(\w+)/)![1], chunk);
      for (const m of sql.matchAll(/(grant execute|revoke all) on function public\.(\w+)\([^)]*\)\s+(?:to|from) ([^;]+);/gi)) {
        const anon = /\banon\b|\bpublic\b/.test(m[3]);
        if (/grant/i.test(m[1])) { if (anon) grants.set(m[2], true); } else if (anon) grants.set(m[2], false);
      }
    }
    const offenders = [...defs].filter(([name, text]) => /auth\.users/.test(text) && !/handle_new_user|login_address_for_username/.test(name) && grants.get(name) === true).map(([n]) => n);
    expect(offenders).toEqual([]);
    expect(grants.get("email_for_username")).toBe(false);
  });
});
