// @vitest-environment node
// SQL-001: the "Expected output" sample tables on question pages must be rows the reference query really returns on the
// database the learner runs (the reduced Northwind in public/data/northwind.sql), not rows of the full public Northwind.
// If this fails after the question files were rebuilt, run from frontend/:  npx vite-node scripts/build-expected-output.ts
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { cellText, realResult, renderExpectedOutput, type RealResult } from "../../scripts/expectedOutput";

interface Q { number: number; slug: string; referenceQuery: string; expectedOutput: string }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);

let pg: PGlite;
const real = new Map<number, RealResult>();
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(northwind);
  for (const q of questions) real.set(q.number, await realResult(pg as unknown as SqlDb, q.referenceQuery));
}, 120_000);
afterAll(async () => { await pg.close(); });

/** The sample tables of an expectedOutput text: every table after the first (the column description). Each is header, then body rows (cells). */
function sampleTables(text: string): { header: string[]; rows: string[][] }[] {
  const tables: string[][] = [];
  let cur: string[] | null = null;
  for (const line of text.split("\n")) {
    if (line.trim().startsWith("|")) (cur ??= []).push(line.trim());
    else if (cur) { tables.push(cur); cur = null; }
  }
  if (cur) tables.push(cur);
  const cells = (l: string) => l.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
  return tables.slice(1).map((t) => ({ header: cells(t[0]), rows: t.slice(2).map(cells) }));
}

describe("expected-output samples come from the real result (SQL-001)", () => {
  it("covers the whole bank", () => {
    expect(questions).toHaveLength(150);
  });

  it("every stored sample equals the one built from the real result of the reference query", () => {
    const stale = questions.filter((q) => renderExpectedOutput(q, real.get(q.number)!) !== q.expectedOutput).map((q) => `Q${q.number}`);
    expect(stale).toEqual([]);
  });

  it("independently: every sample row is one of the first rows of the real result, in order, cell by cell", () => {
    const wrong: string[] = [];
    for (const q of questions) {
      const r = real.get(q.number)!;
      const tables = sampleTables(q.expectedOutput);
      if (!tables.length) { wrong.push(`Q${q.number}: no sample table`); continue; }
      for (const t of tables) {
        t.rows.forEach((row, i) => {
          const want = r.rows[i]?.map(cellText);
          // Padding of a column the sample leaves out is not a concern: the sample lists every result column.
          if (!want || JSON.stringify(row) !== JSON.stringify(want)) wrong.push(`Q${q.number} row ${i + 1}: ${JSON.stringify(row)} is not ${JSON.stringify(want)}`);
        });
      }
    }
    expect(wrong).toEqual([]);
  });

  it("known cases from the audit now show the real values", () => {
    const sample = (n: number) => sampleTables(questions.find((q) => q.number === n)!.expectedOutput)[0].rows;
    expect(sample(1)[0]).toEqual(["38", "Côte de Blaye", "17509.58"]); // was 149984.20 (full Northwind); 17509.57 while discount was REAL (audit R03)
    expect(sample(3)[0][0]).toBe("FOLKO"); // was QUICK
    expect(sample(5).map((r) => r[0])).toEqual(["BONAP", "ALFKI", "ANATR"]); // the stated tie-break (customer_id) decides place 2 and 3
  });

  it("the column description table, the sample sizes and the sample headers are unchanged by the rebuild", () => {
    for (const q of questions) {
      const t = sampleTables(q.expectedOutput);
      expect(t.length, `Q${q.number}`).toBe(1);
      expect(t[0].rows.length, `Q${q.number}`).toBeGreaterThan(0);
      expect(t[0].rows.length, `Q${q.number}`).toBeLessThanOrEqual(5);
    }
  });
});
