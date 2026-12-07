// Writes src/site/content/registry.json, the one source of every content count the site displays (lib/contentRegistry.ts).
//   npx vite-node scripts/build-content-registry.ts           write the registry
//   npx vite-node scripts/build-content-registry.ts --check   change nothing; exit 1 when the committed registry is stale
// src/test/contentRegistry.test.ts runs the same build and fails on drift, so a content change that moves a count fails CI
// until this script is run.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildRegistry, registryText } from "./contentRegistryBuild";
import { REGISTRY_FILE } from "./contentCounts";

const text = registryText(await buildRegistry());
const rel = path.relative(process.cwd(), REGISTRY_FILE);
if (process.argv.includes("--check")) {
  const same = readFileSync(REGISTRY_FILE, "utf8") === text;
  console.log(same ? `${rel} is current.` : `${rel} is stale: run without --check.`);
  if (!same) process.exit(1);
} else {
  writeFileSync(REGISTRY_FILE, text);
  console.log(`Wrote ${rel}`);
}
