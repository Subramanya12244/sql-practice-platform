// Dual-format progress (Agent A): prints a compact summary and regenerates the inventory.
//   npm run dual:status              print progress; rewrite docs/dual-format/inventory.json and
//                                    docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md when they differ
//   npm run dual:status -- --check   change nothing; exit 1 when either file is out of date
// Everything is derived from files (see scripts/dual-inventory.ts); output is deterministic.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { INVENTORY_JSON, INVENTORY_MD, ROOT, buildInventory } from "./dual-inventory";

const inv = await buildInventory();
for (const line of inv.summary) console.log(line);

const outputs: [string, string][] = [[INVENTORY_JSON, inv.jsonText], [INVENTORY_MD, inv.md]];
const changed = outputs.filter(([f, t]) => !existsSync(f) || readFileSync(f, "utf8") !== t);
const rel = (f: string) => path.relative(ROOT, f);
if (process.argv.includes("--check")) {
  console.log(changed.length ? `out of date: ${changed.map(([f]) => rel(f)).join(", ")} (run npm run dual:status)` : "inventory is current.");
  if (changed.length) process.exit(1);
} else {
  for (const [f, t] of changed) { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, t); }
  console.log(`inventory: ${changed.length} written, ${outputs.length - changed.length} unchanged (${outputs.map(([f]) => rel(f)).join(", ")}).`);
}
