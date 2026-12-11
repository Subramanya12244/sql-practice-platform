#!/usr/bin/env node
// Create the owner and admin accounts in Supabase. Optionally import the repo's solved questions into the owner account.
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
//   SEED_USER_PASSWORD=… SEED_ADMIN_PASSWORD=… \
//   node scripts/seed-accounts.mjs
//
// The import marks every non-🆕 repo question SOLVED for SEED_USER_NAME without any practice on the site. It is off unless
// SEED_IMPORT_SOLVES is set to that exact username (incident 2026-12-10: run against a learner account, it showed 91 solved
// where the learner had solved 14). It never runs on an account that already has progress rows.
//
// Never commit these values. The service-role key bypasses RLS: keep it off the frontend.
// Re-running is safe: existing users are reused and progress is upserted.
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const env = (k, fallback) => {
  const v = process.env[k] ?? fallback;
  if (!v) {
    console.error(`Missing ${k}`);
    process.exit(1);
  }
  return v;
};

const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const DOMAIN = "users.sqlpractice.local";
const OWNER = env("SEED_USER_NAME", "Subramanya.a");
const ADMIN = env("SEED_ADMIN_NAME", "admin");

async function findUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email === email);
    if (hit || data.users.length < 200) return hit;
  }
}

async function ensureUser(username, password, role, mustChange) {
  const email = `${username.toLowerCase()}@${DOMAIN}`;
  let user = await findUser(email);
  if (!user) {
    const { data, error } = await sb.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { username },
    });
    if (error) throw error;
    user = data.user;
    console.log(`created ${username}`);
  } else {
    console.log(`exists  ${username} (password unchanged)`);
  }
  const { error } = await sb.from("profiles").update({ role, must_change_password: mustChange }).eq("id", user.id);
  if (error) throw error;
  return user.id;
}

const ownerId = await ensureUser(OWNER, env("SEED_USER_PASSWORD"), "user", false);
await ensureUser(ADMIN, env("SEED_ADMIN_PASSWORD"), "admin", true);

const importFor = process.env.SEED_IMPORT_SOLVES;
if (importFor !== OWNER) {
  console.log(`not importing solved questions (set SEED_IMPORT_SOLVES=${OWNER} to import them into that account)`);
  process.exit(0);
}
const { count: existing, error: countError } = await sb.from("progress").select("question_number", { count: "exact", head: true }).eq("user_id", ownerId);
if (countError) throw countError;
if (existing) {
  console.error(`${OWNER} already has ${existing} progress rows: not importing solved questions into an account in use.`);
  process.exit(1);
}

// Every question in the repo that is not marked 🆕 has been solved by the owner.
const index = JSON.parse(await readFile(new URL("../public/data/index.json", import.meta.url), "utf8"));
const solved = index.filter((q) => !q.isNew);
const now = new Date().toISOString();
const rows = solved.map((q) => ({
  user_id: ownerId,
  question_number: q.number,
  // A question with recorded mistakes took at least two tries.
  attempts: q.hadMistakes ? 2 : 1,
  solved_at: now,
  revealed: false,
  updated_at: now,
}));
const { error } = await sb.from("progress").upsert(rows, { onConflict: "user_id,question_number", ignoreDuplicates: true });
if (error) throw error;
await sb.from("audit_log").insert({ user_id: ownerId, action: "progress_import", detail: { solved: rows.length, source: "northwind-sql-practice" } });
console.log(`imported ${rows.length} solved questions for ${OWNER}`);
