// @vitest-environment node
// 015_progress_reset_guard.sql on PGlite (real PostgreSQL), as a learner through row-level security: the server-side half of
// the fix for incident 2026-12-10 (deleted solves re-uploaded by browsers running old code). See siteProgressOwnership.test.ts
// for the client half.
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";
import stub from "../../../supabase/tests/auth_stub.sql?raw";
import m001 from "../../../supabase/migrations/001_accounts.sql?raw";
import m002 from "../../../supabase/migrations/002_community.sql?raw";
import m015 from "../../../supabase/migrations/015_progress_reset_guard.sql?raw";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const RESET = "2026-12-10T11:00:00.000Z";
let pg: PGlite;

async function as<T = Record<string, unknown>>(user: string, sql: string): Promise<T[]> {
  await pg.exec(`set role authenticated; select set_config('request.jwt.sub', '${user}', false);`);
  try { return (await pg.query<T>(sql)).rows; } finally { await pg.exec("reset role;"); }
}
const upsert = (user: string, q: number, solvedAt: string, box: number | null = null) => as(user, `
  insert into progress (user_id, question_number, attempts, solved_at, revealed, review_box)
  values ('${user}', ${q}, 1, '${solvedAt}', false, ${box ?? "null"})
  on conflict (user_id, question_number) do update set solved_at = excluded.solved_at, review_box = excluded.review_box, updated_at = now()`);
const questions = async (user: string) =>
  (await pg.query<{ q: number }>(`select question_number as q from progress where user_id = '${user}' order by 1`)).rows.map((r) => r.q);

beforeAll(async () => {
  pg = new PGlite({ extensions: { citext, pgcrypto } });
  for (const m of [stub, m001, m002, m015, m015]) await pg.exec(m); // 015 twice: it must be re-runnable
  await pg.exec(`
    grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@x.test', '{"username":"learner_a"}'), ('${B}', 'b@x.test', '{"username":"learner_b"}');
  `);
}, 60_000);

describe("015 progress reset guard", () => {
  it("without a reset marker nothing changes: old solves upload as before", async () => {
    await upsert(B, 1, "2026-11-04T18:20:11.550Z");
    expect(await questions(B)).toEqual([1]);
  });

  it("after a reset, a solve from before it that the account no longer has is skipped, silently", async () => {
    await upsert(A, 1, "2026-11-04T18:20:11.550Z");
    await upsert(A, 2, "2026-11-04T18:20:11.550Z");
    await pg.exec(`update profiles set state = state || '{"resetAt":"${RESET}"}' where id = '${A}'; delete from progress where user_id = '${A}' and question_number = 2;`);
    await upsert(A, 2, "2026-11-04T18:20:11.550Z"); // a stale browser re-uploading: no error, so old clients do not retry forever
    expect(await questions(A)).toEqual([1]);
  });

  it("a kept row still updates (its review schedule syncs), and new solves after the reset are accepted", async () => {
    await upsert(A, 1, "2026-11-04T18:20:11.550Z", 3);
    expect((await pg.query<{ b: number }>(`select review_box as b from progress where user_id = '${A}' and question_number = 1`)).rows[0].b).toBe(3);
    await upsert(A, 50, "2026-12-10T12:00:00.000Z");
    expect(await questions(A)).toEqual([1, 50]);
  });

  it("the marker only moves forward: a learner write without it (old client) or with an older one cannot erase it", async () => {
    await as(A, `update profiles set state = '{"activeDays":["2026-12-10"]}' where id = '${A}'`);
    await as(A, `update profiles set state = '{"resetAt":"2026-01-01T00:00:00.000Z"}' where id = '${A}'`);
    const s = (await pg.query<{ s: Record<string, unknown> }>(`select state as s from profiles where id = '${A}'`)).rows[0].s;
    expect(s.resetAt).toBe(RESET);
    await as(A, `update profiles set state = '{"resetAt":"2026-12-11T00:00:00.000Z"}' where id = '${A}'`);
    expect((await pg.query<{ r: string }>(`select state->>'resetAt' as r from profiles where id = '${A}'`)).rows[0].r).toBe("2026-12-11T00:00:00.000Z");
  });

  it("removes the one-off incident guard", async () => {
    const t = await pg.query(`select 1 from pg_trigger where tgname = 'block_seed_reupload'`);
    expect(t.rows).toHaveLength(0);
  });
});
