// @vitest-environment node
// Visual Notes (Agent C): the "expected output" rows of every SQL problem note are the real first rows of the reference query
// on the practice Northwind (public/data/northwind.sql), run through the grader's own code path (runRaw: one rolled-back
// transaction, so DML/DDL questions leave the database unchanged).
// Regenerate after the question files change:  VNOTES_WRITE=1 npx vitest run src/test/vnotesProblemsSqlResults.test.ts
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { runRaw, type SqlDb } from "../site/lib/sqlRunner";
import { cellText } from "../../scripts/expectedOutput";
import stored from "../site/content/vnotes/problems/sql-results.json";
import type { SqlResult } from "../site/lib/vnotes/problems/sqlNote";

interface Q { number: number; slug: string; referenceQuery: string }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);
const SAMPLE = 5;

let pg: PGlite;
const fresh: Record<string, SqlResult> = {};
const errors: string[] = [];
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  for (const q of questions) {
    try {
      const r = await runRaw(pg as unknown as SqlDb, q.referenceQuery);
      fresh[q.slug] = { columns: r.columns, rows: r.rows.slice(0, SAMPLE).map((row) => row.map((v) => (v === null || v === undefined ? null : cellText(v).replace(/\\\|/g, "|")))), total: r.rows.length };
    } catch (e) {
      errors.push(`${q.slug}: ${(e as Error).message}`);
    }
  }
  if (process.env.VNOTES_WRITE) {
    const out = { generatedBy: "src/test/vnotesProblemsSqlResults.test.ts (PGlite, public/data/northwind.sql, runRaw)", sample: SAMPLE, results: fresh };
    writeFileSync(fileURLToPath(new URL("../site/content/vnotes/problems/sql-results.json", import.meta.url)), `${JSON.stringify(out, null, 1)}\n`);
  }
}, 180_000);
afterAll(async () => { await pg.close(); });

describe("SQL problem notes: precomputed reference results", () => {
  it("every reference query runs", () => {
    expect(questions).toHaveLength(150);
    expect(errors).toEqual([]);
  });
  it("the stored JSON equals a fresh PGlite run (columns, first rows, total)", () => {
    const s = (stored as unknown as { results: Record<string, SqlResult> }).results;
    expect(Object.keys(s).sort()).toEqual(questions.map((q) => q.slug).sort());
    const stale = questions.filter((q) => JSON.stringify(s[q.slug]) !== JSON.stringify(fresh[q.slug])).map((q) => q.slug);
    expect(stale).toEqual([]);
  });
});
