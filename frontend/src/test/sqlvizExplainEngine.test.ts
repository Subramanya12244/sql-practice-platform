// @vitest-environment node
/**
 * The deterministic explanation engine (lib/visual/classic/explain): sections A–G, source labels, real numbers only, no physical
 * claims outside plan items, determinism, and every pitfall rule with a firing and a non-firing case. Fixtures: sqlvizExplainFixtures.ts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkDoc, checkItem, explainQuery, PITFALL_RULES, type ExplainDoc, type ExplainItem } from "../site/lib/visual/classic/explain";
import { questionFacts } from "../site/lib/questionFacts";
import type { Question } from "../site/types";
import { c08, c08Exec, cteWindows, leftJoin, notIn, q207, q207Exec, Q207_PLAN, stages, unionNoAll } from "./sqlvizExplainFixtures";

const LABELS = new Set(["executed", "derived", "illustrative", "plan", "parsed", "authored"]);
const q207Json = JSON.parse(readFileSync(resolve(__dirname, "../../public/data/q/q207-suppliers-with-no-orders-since-june-1998-not-exists-vs-not-in.json"), "utf8")) as Question;
const all = (d: ExplainDoc) => d.sections.flatMap((s) => s.items);
const byRule = (d: ExplainDoc, rule: string) => all(d).filter((i) => i.rule === rule);
const sec = (d: ExplainDoc, id: string) => d.sections.find((s) => s.id === id)!;

function wellFormed(d: ExplainDoc) {
  expect(d.sections.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
  for (const s of d.sections) {
    expect(["complete", "partial", "unavailable"]).toContain(s.status);
    if (s.status === "unavailable") expect(s.reason).toBeTruthy();
    for (const it of s.items) {
      expect(LABELS.has(it.label), `${it.id} label ${it.label}`).toBe(true);
      expect(it.text.length).toBeGreaterThan(0);
      if (it.label === "authored") expect(it.quote ?? it.text).toBeTruthy();
    }
  }
  expect(checkDoc(d)).toEqual([]);
}

const scenarios = {
  q207: () => q207().model(),
  c08: () => c08().model(),
  leftJoin: () => leftJoin().model(),
  cteWindows: () => cteWindows().model(),
  union: () => unionNoAll().model(),
  notIn: () => notIn().model(),
};

describe("shape, labels and guard", () => {
  for (const [name, mk] of Object.entries(scenarios)) {
    it(`${name}: sections A–G, every item labelled, guard clean (text only, with stages, with plan)`, () => {
      wellFormed(explainQuery(mk()));
      if (name === "q207") {
        wellFormed(explainQuery(mk(), q207Exec(), Q207_PLAN, questionFacts(q207Json)));
      }
      if (name === "c08") wellFormed(explainQuery(mk(), c08Exec(true)));
    });
  }

  it("is deterministic and does not mutate its input", () => {
    const m = q207().model();
    const ex = q207Exec();
    const q = questionFacts(q207Json);
    const before = JSON.stringify([m, ex, Q207_PLAN, q]);
    const a = JSON.stringify(explainQuery(m, ex, Q207_PLAN, q));
    const b = JSON.stringify(explainQuery(q207().model(), q207Exec(), JSON.parse(JSON.stringify(Q207_PLAN)), questionFacts(q207Json)));
    expect(a).toBe(b);
    expect(JSON.stringify([m, ex, Q207_PLAN, q])).toBe(before);
  });

  it("without stages nothing is counted: C items are parsed and carry no row numbers", () => {
    const d = explainQuery(q207().model());
    expect(sec(d, "C").status).toBe("partial");
    for (const it of sec(d, "C").items) {
      expect(it.label).toBe("parsed");
      expect(Object.keys(it.nums ?? {}).filter((k) => !["step", "steps", "columns"].includes(k))).toEqual([]);
    }
    expect(sec(d, "G").status).toBe("unavailable");
  });

  it("the guard rejects invented numbers and physical claims, and accepts logical per-row wording", () => {
    const base: ExplainItem = { id: "t", rule: "t", text: "", label: "parsed", refs: [] };
    expect(checkItem({ ...base, text: "There are 12 rows." })).toEqual([{ itemId: "t", problem: "number 12 is not in nums" }]);
    expect(checkItem({ ...base, text: "There are 12 rows.", nums: { rows: 12 } })).toEqual([]);
    expect(checkItem({ ...base, text: "Code `LIMIT 5` is fine." })).toEqual([]);
    expect(checkItem({ ...base, text: "The subquery runs first." })[0].problem).toMatch(/physical claim/);
    expect(checkItem({ ...base, text: "The CTE is materialized." })[0].problem).toMatch(/physical claim/);
    expect(checkItem({ ...base, text: "It is evaluated again for each outer row." })[0].problem).toMatch(/per-outer-row/);
    expect(checkItem({ ...base, text: "Logically, it is evaluated once per outer row." })).toEqual([]);
    expect(checkItem({ ...base, label: "plan", text: "The CTE is materialized." })).toEqual([]);
  });
});

describe("A goal: the question's own words, quoted", () => {
  it("quotes the objective and the expected columns verbatim, labelled authored, and compares the query's columns", () => {
    const q = questionFacts(q207Json)!;
    const d = explainQuery(q207().model(), q207Exec(), undefined, q);
    const obj = all(d).find((i) => i.id === "A:objective")!;
    expect(obj.label).toBe("authored");
    expect(obj.quote).toBe(q207Json.objective.trim());
    const cols = all(d).filter((i) => i.id.startsWith("A:column:"));
    expect(cols.map((c) => c.text.match(/^`([^`]+)`/)![1])).toEqual(["supplier_id", "company_name"]);
    expect(cols.every((c) => c.label === "authored")).toBe(true);
    expect(byRule(d, "A-03")[0].text).toContain("`supplier_id` ascending");
    expect(byRule(d, "A-06")[0].text).toMatch(/match the expected columns, in the same order/);
    expect(sec(d, "A").status).toBe("complete");
  });
  it("without a question, A describes only the query and says so", () => {
    const d = explainQuery(leftJoin().model());
    expect(sec(d, "A").status).toBe("partial");
    expect(all(d).filter((i) => i.label === "authored")).toEqual([]);
    expect(byRule(d, "A-05")[0].text).toContain("one row per group of `c.customer_id`");
  });
});

describe("B structure and C logical steps", () => {
  it("lists blocks in dependency order and never as execution order", () => {
    const d = explainQuery(cteWindows().model());
    const blocks = byRule(d, "B-03").map((i) => i.refs[0].blockId);
    expect(blocks.indexOf("cte:days")).toBeLessThan(blocks.indexOf("cte:flagged"));
    expect(blocks.indexOf("cte:flagged")).toBeLessThan(blocks.indexOf("main"));
    expect(byRule(d, "B-02")[0].text).toMatch(/not when PostgreSQL runs/);
  });
  it("C carries the stage counts with the stage's label (q207: 29 suppliers, 7 kept)", () => {
    const d = explainQuery(q207().model(), q207Exec());
    const where = all(d).find((i) => i.id === "C:main:where:0")!;
    expect(where.label).toBe("executed");
    expect(where.nums).toMatchObject({ rowsIn: 29, rowsOut: 7, removed: 22 });
    expect(where.text).toContain("29 rows in, 7 rows out (22 removed)");
    expect(byRule(d, "C-04")[0].nums).toEqual({ rows: 7 });
    expect(byRule(d, "C-01")[0].text).toMatch(/not the order the clauses are written in/);
  });
  it("a derived stage keeps its derived label; a capped count says 'at least'", () => {
    const m = q207().model();
    const ex = q207Exec();
    ex.stages.find((s) => s.id === "main#where")!.label = "derived";
    ex.results!["main#from"] = { ...ex.results!["main#from"], rowCount: { value: 20, exact: false } };
    const d = explainQuery(m, ex);
    expect(all(d).find((i) => i.id === "C:main:where:0")!.label).toBe("derived");
    expect(all(d).find((i) => i.id === "C:main:from:0")!.text).toContain("at least 20 rows");
  });
});

describe("D specifics", () => {
  it("correlated subqueries are logical per outer row, with sampled evaluations from the stage", () => {
    const d = explainQuery(c08().model(), c08Exec());
    const corr = byRule(d, "D-correlated")[0];
    expect(corr.text).toMatch(/^Logically, it is evaluated once per outer row/);
    expect(corr.text).toContain("`p.category_id`");
    const sample = byRule(d, "D-correlated-sample")[0];
    expect(sample.label).toBe("derived");
    expect(sample.nums).toEqual({ sampled: 3, shown: 3 });
    expect(byRule(d, "D-correlated-nullkey")).toEqual([]);
    const withNull = explainQuery(c08().model(), c08Exec(true));
    expect(byRule(withNull, "D-correlated-nullkey")[0]).toMatchObject({ label: "executed", nums: { rows: 1 }, tone: "warning" });
  });
  it("windows: LAG's first row, the default frame of a running SUM, and the window's own ORDER BY", () => {
    const d = explainQuery(cteWindows().model());
    const w = byRule(d, "D-window").map((i) => i.text);
    expect(w[0]).toMatch(/LAG reads the previous row.*gives NULL/);
    expect(w[1]).toMatch(/default applies.*tie/);
    expect(w.every((t) => /not the query's ORDER BY/.test(t))).toBe(true);
  });
  it("joins: outer-join NULL meaning; exact match counts only from metrics", () => {
    const d = explainQuery(leftJoin().model());
    expect(byRule(d, "D-join-outer-null")[0].text).toMatch(/no matching row/);
    expect(byRule(d, "D-join-counts")).toEqual([]);
    const ex = stages([{ id: "main#join", blockId: "main", step: "join", clause: "join", logical: 2, count: 100, metrics: { label: "executed", join: { leftRows: 91, rightRows: 100, matchedPairs: 100, unmatchedLeft: 2, maxMatches: 3 } } }]);
    const d2 = explainQuery(leftJoin().model(), ex);
    expect(byRule(d2, "D-join-counts")[0].text).toContain("2 left rows with no match kept with NULLs");
    expect(byRule(d2, "D-join-fanout")[0].nums).toEqual({ maxMatches: 3 });
  });
});

describe("E result", () => {
  it("uses the author's column description when the name matches, else how the query computes it", () => {
    const d = explainQuery(q207().model(), q207Exec(), undefined, questionFacts(q207Json));
    expect(byRule(d, "E-03").map((i) => i.label)).toEqual(["authored", "authored"]);
    expect(byRule(d, "E-01")[0].nums).toEqual({ rows: 7, columns: 2 });
    const d2 = explainQuery(leftJoin().model());
    expect(byRule(d2, "E-04").map((i) => i.text)).toEqual(["`customer_id`: the column `c.customer_id`.", "`orders`: `COUNT(*)`, one value per group of `c.customer_id`."]);
    expect(byRule(explainQuery(unionNoAll().model()), "E-06")[0].text).toContain("duplicates removed");
  });
});

describe("F pitfall rules (each fires on its case and not on its contrast)", () => {
  const fired = (d: ExplainDoc) => new Set(all(d).map((i) => i.rule));
  it("F-outer-join-undone and F-count-star-outer", () => {
    expect(fired(explainQuery(leftJoin().model()))).toEqual(expect.objectContaining({}));
    const f1 = fired(explainQuery(leftJoin().model()));
    expect(f1.has("F-outer-join-undone")).toBe(true);
    expect(f1.has("F-count-star-outer")).toBe(true);
    expect(f1.has("F-limit-no-order")).toBe(false);
    const f2 = fired(explainQuery(leftJoin(true).model()));
    expect(f2.has("F-outer-join-undone")).toBe(false);
    expect(f2.has("F-count-star-outer")).toBe(true);
    expect(fired(explainQuery(q207().model())).has("F-count-star-outer")).toBe(false);
  });
  it("F-not-in-null: risk from the text, a warning with the measured NULL count, info when there are none", () => {
    const parsed = byRule(explainQuery(notIn().model()), "F-not-in-null")[0];
    expect(parsed).toMatchObject({ label: "parsed", tone: "warning" });
    const mk = (n: number) => stages([{ id: "main/where:0#block-result", blockId: "main/where:0", step: "block-result", logical: 1, count: 250, metrics: { label: "executed", nulls: { product_id: n } } }]);
    expect(byRule(explainQuery(notIn().model(), mk(2)), "F-not-in-null")[0]).toMatchObject({ label: "executed", nums: { nulls: 2 }, tone: "warning" });
    expect(byRule(explainQuery(notIn().model(), mk(0)), "F-not-in-null")[0]).toMatchObject({ tone: "info" });
    expect(fired(explainQuery(q207().model())).has("F-not-in-null")).toBe(false);
  });
  it("F-unused-cte, F-union-dedupe, F-scalar-global, F-exists-uncorrelated", () => {
    expect(fired(explainQuery(cteWindows().model())).has("F-unused-cte")).toBe(true);
    expect(fired(explainQuery(q207().model())).has("F-unused-cte")).toBe(false);
    expect(fired(explainQuery(unionNoAll().model())).has("F-union-dedupe")).toBe(true);
    expect(fired(explainQuery(c08().model())).has("F-scalar-global")).toBe(false);
    const g = c08();
    g.blocks["main/where:0"].outerRefs = [];
    expect(fired(explainQuery(g.model())).has("F-scalar-global")).toBe(true);
    expect(fired(explainQuery(q207().model())).has("F-exists-uncorrelated")).toBe(false);
    const u = q207();
    u.blocks["main/where:0"].outerRefs = [];
    expect(fired(explainQuery(u.model())).has("F-exists-uncorrelated")).toBe(true);
  });
  it("F-limit-no-order and F-eq-null", () => {
    const f = leftJoin();
    f.blocks.main.clauses = f.blocks.main.clauses.filter((c) => c.kind !== "order-by");
    expect(fired(explainQuery(f.model())).has("F-limit-no-order")).toBe(true);
    const e = leftJoin();
    const w = e.blocks.main.clauses.find((c) => c.kind === "where")!;
    if (w.detail.kind === "where") w.detail.conjuncts[0].expr = { ...w.detail.conjuncts[0].expr, key: "o.freight=null" };
    expect(fired(explainQuery(e.model())).has("F-eq-null")).toBe(true);
    expect(fired(explainQuery(leftJoin().model())).has("F-eq-null")).toBe(false);
  });
  it("every rule documents its detection condition; the author's pitfalls come last, labelled authored", () => {
    for (const r of PITFALL_RULES) expect(r.when.length).toBeGreaterThan(10);
    const d = explainQuery(q207().model(), undefined, undefined, questionFacts(q207Json));
    const f = sec(d, "F").items;
    const firstAuthored = f.findIndex((i) => i.label === "authored");
    expect(firstAuthored).toBeGreaterThan(-1);
    expect(f.slice(firstAuthored).every((i) => i.label === "authored")).toBe(true);
    expect(f.filter((i) => i.rule === "F-authored-pitfall").map((i) => i.quote)).toEqual(q207Json.pitfalls);
    expect(f.some((i) => i.rule === "F-authored-why")).toBe(false);
    expect(byRule(explainQuery(q207().model(), undefined, undefined, questionFacts(q207Json), { includeSolutionNotes: true }), "F-authored-why")).toHaveLength(1);
  });
});

describe("G plan notes, only from a plan", () => {
  it("q207's real EXPLAIN shows a Right Anti hash join: the NOT EXISTS is one join in this plan, labelled plan", () => {
    const d = explainQuery(q207().model(), q207Exec(), Q207_PLAN);
    const g = sec(d, "G");
    expect(g.status).toBe("complete");
    expect(g.items.every((i) => i.label === "plan")).toBe(true);
    expect(byRule(d, "G-01")[0].text).toMatch(/estimates/);
    expect(byRule(d, "G-02")[0].text).toMatch(/not run once per outer row/);
    const seq = all(d).find((i) => i.id === "G:node:Seq Scan")!;
    expect(seq.text).toContain("`order_details`: estimated 1,360 rows");
  });
  it("InitPlan / SubPlan and CTE Scan notes need the matching node", () => {
    const d = explainQuery(c08().model(), undefined, { analyze: true, nodes: [{ type: "Seq Scan", relation: "products", estimatedRows: 77, actualRows: 27, loops: 1 }, { type: "Aggregate", estimatedRows: 1, actualRows: 1, loops: 77, subplanOf: "SubPlan 1" }] });
    expect(byRule(d, "G-05")[0]).toMatchObject({ nums: { loops: 77 } });
    expect(byRule(d, "G-04")).toEqual([]);
    const cte = explainQuery(cteWindows().model(), undefined, { analyze: false, nodes: [{ type: "CTE Scan", cteName: "flagged", estimatedRows: 10 }, { type: "WindowAgg", estimatedRows: 10 }] });
    expect(byRule(cte, "G-06").map((i) => i.refs[0].blockId)).toEqual(["cte:flagged"]);
    expect(byRule(cte, "G-07")).toEqual([]);
    const folded = explainQuery(cteWindows().model(), undefined, { analyze: false, nodes: [{ type: "WindowAgg", estimatedRows: 10 }] });
    expect(byRule(folded, "G-07")).toHaveLength(2);
  });
});

describe("line index", () => {
  it("SELECT is written first but is a later logical step", () => {
    const d = explainQuery(leftJoin().model());
    const sel = d.lines.find((l) => l.blockId === "main" && l.clause === "select")!;
    expect(sel).toMatchObject({ line: 1, writtenStep: 1 });
    expect(sel.logicalStep).toBeGreaterThan(1);
    const from = d.lines.find((l) => l.clause === "from")!;
    expect(from).toMatchObject({ line: 2, logicalStep: 1, writtenStep: 2 });
  });
});

describe("unparsable input", () => {
  it("an error analysis gives honest unavailable sections and keeps the question's own words", () => {
    const m = { ...q207().model(), status: "error" as const, rootId: null, blocks: {}, textualOrder: [], fallbacks: [{ reason: { code: "parse-error" as const, message: 'syntax error at or near "FORM"' }, scope: "query" as const, message: 'The query could not be read: syntax error at or near "FORM".' }] };
    const d = explainQuery(m, undefined, undefined, questionFacts(q207Json));
    expect(d.sections.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
    expect(sec(d, "B").items[0].text).toContain("FORM");
    for (const id of ["C", "D", "E"]) expect(sec(d, id).status).toBe("unavailable");
    expect(sec(d, "F").items.every((i) => i.label === "authored")).toBe(true);
    expect(checkDoc(d)).toEqual([]);
  });
});
