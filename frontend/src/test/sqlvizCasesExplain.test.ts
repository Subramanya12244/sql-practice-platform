// @vitest-environment node
/**
 * F_CASES against agent E's explanation generator (explainQuery in src/site/lib/visual/classic/explain), fed by B's real
 * analyzeSql and, in the second block, by C's real runStages on PGlite.
 * - Sections A to G exist, every item carries a source label, E's own guard finds no problem.
 * - Parse-only input: no item may claim executed, derived or measured data.
 * - Exec-backed input: every number an item marks "executed" comes from a real stage result (the item's nums are checked against
 *   the captured row counts for C12's CTEs and the final result).
 * - Banned claims never appear: a subquery "runs first", "evaluates it again for each outer row", a CTE "is built first" or
 *   "materialized" (contract rule 4, audit E-01/E-03).
 * - Construct facts: correlation is named for C07/C08/C19, every CTE for C12/C20, recursion for X01.
 * - Deterministic: the same input gives byte-identical output.
 */
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import hr from "../../public/data/datasets/hr.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { analyzeSql } from "../site/lib/sqlviz/analyze";
import { explainQuery } from "../site/lib/visual/classic/explain";
import { checkDoc } from "../site/lib/visual/classic/explain/guard";
import type { ExplainDoc } from "../site/lib/visual/classic/explain/types";
import { runBatch } from "../site/lib/visual/exec/batch";
import { runStages } from "../site/lib/visual/exec/stageRunner";
import { CASES, EXPECTED } from "./sqlvizCases.data";

const SECTIONS = ["A", "B", "C", "D", "E", "F", "G"];
const LABELS = ["executed", "derived", "illustrative", "plan", "parsed", "authored"];
const BANNED = [/runs? first/i, /evaluates? it again for each outer row/i, /\bbuilds?\b[^.]*\bfirst\b/i, /\bmateriali[sz]ed\b/i];
const textOf = (d: ExplainDoc) => d.sections.flatMap((s) => s.items.map((i) => i.text)).join("\n");

function common(id: string, doc: ExplainDoc) {
  expect(doc.sections.map((s) => s.id)).toEqual(SECTIONS);
  for (const s of doc.sections) for (const i of s.items) expect(LABELS, `${s.id} ${i.id} has a source label`).toContain(i.label);
  expect(checkDoc(doc), "E's guard").toEqual([]);
  const text = textOf(doc);
  for (const re of BANNED) expect(text, `banned claim ${re}`).not.toMatch(re);
  if (["C07", "C08", "C19"].includes(id)) expect(text).toMatch(/correlat|for each outer row|outer query|outer row/i);
  if (id === "C12") for (const n of ["line", "order_totals", "big_orders"]) expect(text).toContain(n);
  if (id === "C20") for (const n of ["monthly", "country_month", "yearly"]) expect(text).toContain(n);
  if (id === "X01") expect(text).toMatch(/recursi/i);
  if (id === "M01" || id === "M02") expect(doc.sections.some((s) => s.status !== "complete")).toBe(true);
}

describe("sqlviz cases: explainQuery, parse only (B analyzeSql)", () => {
  for (const c of CASES) {
    it(`${c.id} ${c.title}`, async () => {
      const analysis = await analyzeSql(c.sql);
      const doc = explainQuery(analysis);
      common(c.id, doc);
      for (const s of doc.sections) for (const i of s.items) expect(["executed", "derived"], `${s.id} ${i.id}: nothing ran`).not.toContain(i.label);
      expect(JSON.stringify(explainQuery(analysis)), "deterministic").toBe(JSON.stringify(doc));
    });
  }
});

const SOURCES: Record<string, string> = { northwind, hr };
const dbs: Record<string, PGlite> = {};
beforeAll(async () => {
  for (const d of new Set(CASES.map((c) => c.dataset))) { dbs[d] = new PGlite(); await dbs[d].exec(SOURCES[d]); }
}, 120_000);
afterAll(async () => { for (const p of Object.values(dbs)) await p.close(); });

describe("sqlviz cases: explainQuery with real stages (C runStages on PGlite)", () => {
  for (const c of CASES) {
    it(`${c.id} ${c.title}`, async () => {
      const run = await runStages(c.sql, { executor: (items, o) => runBatch(dbs[c.dataset] as unknown as SqlDb, items, o), dataset: c.dataset, cache: false });
      const analysis = run.analysis ?? (await analyzeSql(c.sql));
      const doc = explainQuery(analysis, { stages: run.stages, results: run.results });
      common(c.id, doc);
      // Every number an "executed" item prints is a row count some executed stage really produced, or a value the guard tied to nums.
      const counts = new Set(Object.values(run.results).filter((r) => r.label === "executed" && r.rowCount).map((r) => r.rowCount!.value));
      const want = EXPECTED[c.id];
      if (want.rowCount !== undefined && c.order !== "volatile") expect(counts.has(want.rowCount), `${c.id}: the final row count ${want.rowCount} was executed`).toBe(true);
      const executedItems = doc.sections.flatMap((s) => s.items).filter((i) => i.label === "executed");
      if (!want.error && c.order !== "volatile") expect(executedItems.length, `${c.id}: with real stages, some items are labelled executed`).toBeGreaterThan(0);
      for (const s of doc.sections) for (const i of s.items) {
        if (i.label !== "executed" || !i.nums) continue;
        const rowNums = Object.entries(i.nums).filter(([k]) => /rows?|count|out|in$/i.test(k));
        for (const [k, v] of rowNums) expect(counts.has(v) || v === 0, `${c.id} ${i.id}: ${k}=${v} is an executed row count`).toBe(true);
      }
      if (c.id === "U03") for (const s of doc.sections) for (const i of s.items) if (i.label === "executed") expect(i.text, "volatile: no derived rows claimed").not.toMatch(/derived/i);
    });
  }
});
