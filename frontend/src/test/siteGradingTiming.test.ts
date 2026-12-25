// @vitest-environment node
// H4 / C1 (production closure, Dec 25): how long each grading phase takes on the real engine (PGlite + Northwind), measured here
// in the test only with performance.now(). Nothing in the app is instrumented, nothing is sent anywhere: the numbers are printed
// as one "GRADING_TIMING {json}" line for docs/production/PRODUCTION_PERFORMANCE.md, and the asserts are loose ceilings that
// catch a gross regression (an order of magnitude), not a benchmark.
//
// Phases: ready = new PGlite + Northwind loaded; prepare = the practice page's policy derivation (derivePolicy of the reference,
// done once per question); execute = one rolled-back run of the reference and of the learner's query (runRaw); compare =
// compareResults on those rows; submit = the whole submit() with the hidden rows, correct and wrong.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { HIDDEN_ROWS, runRaw, submit, type SqlDb } from "../site/lib/sqlRunner";
import { compareResults } from "../site/lib/resultCompare";
import { derivePolicy } from "../site/workspace/adapters/sql/policy";

interface Q { number: number; referenceQuery: string; sortRequired: boolean; orderBy: { column: string; desc: boolean }[] | null }
const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>;
const q1 = Object.values(files).find((q) => q.number === 1)!;

const ms = (t0: number) => Math.round((performance.now() - t0) * 10) / 10;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

let pg: PGlite | null = null;
afterAll(async () => { await pg?.close(); });

describe("grading phase timings (test-only measurement)", () => {
  it("ready, prepare, execute, compare and submit stay within loose ceilings", async () => {
    let t = performance.now();
    pg = new PGlite();
    await pg.exec(northwind);
    const ready = ms(t);
    const db = pg as unknown as SqlDb;

    t = performance.now();
    const policy = (await derivePolicy(q1.referenceQuery)).spec;
    const prepare = ms(t);

    const wrong = q1.referenceQuery.replace(/\bdesc\b/i, "ASC");
    const runs = { execRef: [] as number[], execUser: [] as number[], compare: [] as number[], submitCorrect: [] as number[], submitWrong: [] as number[] };
    for (let i = 0; i < 5; i++) {
      t = performance.now();
      const e = await runRaw(db, q1.referenceQuery);
      runs.execRef.push(ms(t));
      t = performance.now();
      const u = await runRaw(db, wrong, { policy });
      runs.execUser.push(ms(t));
      t = performance.now();
      compareResults(u.columns, u.rows, e.columns, e.rows, q1.sortRequired, q1.orderBy, { user: u.types, expected: e.types });
      runs.compare.push(ms(t));
      t = performance.now();
      expect((await submit(db, q1.referenceQuery, q1.referenceQuery, q1.sortRequired, q1.orderBy, HIDDEN_ROWS, { policy })).correct).toBe(true);
      runs.submitCorrect.push(ms(t));
      t = performance.now();
      expect((await submit(db, wrong, q1.referenceQuery, q1.sortRequired, q1.orderBy, HIDDEN_ROWS, { policy })).correct).toBe(false);
      runs.submitWrong.push(ms(t));
    }
    const out = {
      ready, prepare,
      execRefMedian: median(runs.execRef), execUserMedian: median(runs.execUser), compareMedian: median(runs.compare),
      submitCorrectMedian: median(runs.submitCorrect), submitWrongMedian: median(runs.submitWrong),
      submitCorrectFirst: runs.submitCorrect[0], submitCorrectMax: Math.max(...runs.submitCorrect),
    };
    console.log(`GRADING_TIMING ${JSON.stringify(out)}`);
    expect(ready).toBeLessThan(60_000);
    expect(out.compareMedian).toBeLessThan(250);
    expect(out.submitCorrectMedian).toBeLessThan(5_000);
    expect(out.submitWrongMedian).toBeLessThan(5_000);
  }, 180_000);
});
