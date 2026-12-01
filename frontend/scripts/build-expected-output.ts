// Rewrites the "Expected output" sample tables of public/data/q/*.json from the reduced database the learner runs on (audit SQL-001).
//   npx vite-node scripts/build-expected-output.ts            write the files (run it after scripts/build_public_data.py, which
//                                                             rebuilds the question files from the question repo with full-Northwind samples)
//   npx vite-node scripts/build-expected-output.ts --check    change nothing; exit 1 when any stored sample differs
// Only the value of `expectedOutput` changes: the rest of each file is kept byte for byte (same compact JSON as the Python build).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SqlDb } from "../src/site/lib/sqlRunner";
import { realResult, renderExpectedOutput } from "./expectedOutput";

const root = join(import.meta.dirname, "..");
const dir = join(root, "public/data/q");
const check = process.argv.includes("--check");

const pg = new PGlite();
await pg.exec(readFileSync(join(root, "public/data/northwind.sql"), "utf8"));
const db = pg as unknown as SqlDb;

let changed = 0;
const changedNumbers: number[] = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const path = join(dir, file);
  const text = readFileSync(path, "utf8");
  const q = JSON.parse(text) as { number: number; referenceQuery: string; expectedOutput: string };
  const next = renderExpectedOutput(q, await realResult(db, q.referenceQuery));
  if (next === q.expectedOutput) continue;
  const old = `"expectedOutput": ${JSON.stringify(q.expectedOutput)}`;
  if (!text.includes(old)) throw new Error(`${file}: expectedOutput is not stored in the expected compact form; refusing to rewrite`);
  changed++;
  changedNumbers.push(q.number);
  if (!check) writeFileSync(path, text.replace(old, () => `"expectedOutput": ${JSON.stringify(next)}`), "utf8");
}
await pg.close();
console.log(`${check ? "Would change" : "Changed"} the expected-output sample of ${changed} question(s): ${changedNumbers.join(", ") || "none"}`);
if (check && changed) process.exit(1);
