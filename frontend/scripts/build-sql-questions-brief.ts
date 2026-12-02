// Runs every candidate reference query of scripts/sqlQuestionsBrief.ts on the reduced PGlite database and writes
// docs/roadmap/PHASE3_SQL_QUESTIONS_BRIEF.md from the real results (audit SQL-011).
//   npx vite-node scripts/build-sql-questions-brief.ts           write the brief
//   npx vite-node scripts/build-sql-questions-brief.ts --check   change nothing; exit 1 when the committed brief is stale
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CANDIDATES, renderBrief, verifyAll } from "./sqlQuestionsBrief";

const out = join(import.meta.dirname, "..", "..", "docs/roadmap/PHASE3_SQL_QUESTIONS_BRIEF.md");

const text = renderBrief(await verifyAll());
if (process.argv.includes("--check")) {
  const same = readFileSync(out, "utf8") === text;
  console.log(same ? "Brief is current." : "Brief is stale: run without --check.");
  if (!same) process.exit(1);
} else {
  writeFileSync(out, text, "utf8");
  console.log(`Wrote ${out} (${CANDIDATES.length} questions).`);
}
