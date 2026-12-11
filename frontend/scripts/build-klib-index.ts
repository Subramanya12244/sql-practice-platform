// Writes src/site/content/klib/generated/*.json, the Knowledge Library index (summary, one file per subject, search, context).
//   npm run klib:index                change files that differ, delete stale ones
//   npm run check:klib-index          change nothing; exit 1 when the committed index is stale
// src/test/klibRegistry.test.ts runs the same build and fails on drift, so a content change (a new note, Visual Note, Daily
// lesson or concept note) fails CI until this script is run.
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { GENERATED_DIR, buildKlibFiles } from "./klibIndexBuild";

const files = await buildKlibFiles();
const rel = path.relative(process.cwd(), GENERATED_DIR);
const current = existsSync(GENERATED_DIR) ? readdirSync(GENERATED_DIR).filter((f) => f.endsWith(".json")) : [];
const stale = current.filter((f) => !(f in files));
const changed = Object.keys(files).filter((f) => !current.includes(f) || readFileSync(path.join(GENERATED_DIR, f), "utf8") !== files[f]);
if (process.argv.includes("--check")) {
  const ok = !changed.length && !stale.length;
  console.log(ok ? `${rel} is current.` : `${rel} is stale (${[...changed, ...stale].join(", ")}): run npm run klib:index.`);
  if (!ok) process.exit(1);
} else {
  mkdirSync(GENERATED_DIR, { recursive: true });
  for (const f of changed) writeFileSync(path.join(GENERATED_DIR, f), files[f]);
  for (const f of stale) unlinkSync(path.join(GENERATED_DIR, f));
  console.log(`${rel}: ${changed.length} written, ${stale.length} removed, ${Object.keys(files).length - changed.length} unchanged.`);
}
