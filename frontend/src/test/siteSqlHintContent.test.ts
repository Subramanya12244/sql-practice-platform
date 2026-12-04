// @vitest-environment node
// Authored SQL hint content (content/workspace/enrichment/sql-hints-g1.json): a concept hint (level 1) and a structural hint (level 3)
// for the SQL questions that have no full enrichment item. This pins what makes them safe to show:
//  - ids are real SQL questions, only levels 1 and 3, no id also present in another enrichment file;
//  - together with the full enrichment items, every one of the 150 questions has an authored level 1 (no template) and level 3 (no auto skeleton);
//  - a hint never holds the reference solution or a whole line of it, and each backticked identifier appears in the solution or the schema;
//  - hints are short, not reused across questions, and differ from the generic template;
//  - the factual claims (row counts) are checked by running the reference solution on PGlite with the Northwind data.
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import type { Question } from "../site/types";
import { enrichmentProblems, mergeEnrichment, sqlQuestionToExercise } from "../site/workspace/sources";
import { leakVerdict } from "../site/lib/learning/hintQuality";
import { leaksSolution } from "../site/workspace/sources/hintMap";
import type { ExerciseEnrichment } from "../site/workspace/types";

interface Q { number: number; slug: string; title: string; difficulty: string; solution: string; tables: string[]; pitfalls: string[] }
const questions = Object.values(import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, Q>).sort((a, b) => a.number - b.number);
const schema = (Object.values(import.meta.glob("../../public/data/schema.json", { eager: true, import: "default" }))[0] as { name: string; columns: { name: string }[] }[]);
const files = import.meta.glob<{ version: number; items: Record<string, ExerciseEnrichment> }>("../site/content/workspace/enrichment/*.json", { eager: true, import: "default" });

const G1_PATH = "../site/content/workspace/enrichment/sql-hints-g1.json";
const g1 = files[G1_PATH]?.items ?? {};
const otherIds = new Set(Object.entries(files).filter(([p]) => p !== G1_PATH).flatMap(([, f]) => Object.keys(f.items ?? {})));
const bySlugId = new Map(questions.map((q) => [`sql:${q.slug}`, q]));
const norm = (s: string) => s.toLowerCase().replace(/[`*_]/g, "").replace(/\s+/g, " ").replace(/\s*([(),;=<>+\-*/])\s*/g, "$1").replace(/;+$/, "").trim();
const entries = Object.entries(g1).flatMap(([id, e]) => (e.hints ?? []).map((h) => ({ id, level: h.level, body: h.body, q: bySlugId.get(id)! })));
const identifiers = (s: string) => s.toLowerCase().match(/[a-z_][a-z0-9_]*/g) ?? [];
const schemaNames = new Set(schema.flatMap((t) => [t.name, ...t.columns.map((c) => c.name)]));
const sentences = (s: string) => s.replace(/\.\.\./g, "~").split(/(?<=[.!?])\s+(?=[A-Z'`])/).filter(Boolean).length;

describe("sql-hints-g1.json: shape", () => {
  it("is a version 1 file with items", () => {
    expect(files[G1_PATH]?.version).toBe(1);
    expect(Object.keys(g1).length).toBeGreaterThan(100);
  });
  it("every id is a real SQL question and appears in no other enrichment file", () => {
    expect(Object.keys(g1).filter((id) => !bySlugId.has(id))).toEqual([]);
    expect(Object.keys(g1).filter((id) => otherIds.has(id))).toEqual([]);
  });
  // Q191's approach (level 2) is the base text that quotes its three statements, so it has an authored replacement.
  const WITH_LEVEL_2 = new Set(["sql:q191-add-column-and-check-constraint-to-products"]);
  it("holds only hints, levels 1 and 3 (plus level 2 for Q191), at most one each, with a title and a body", () => {
    for (const [id, e] of Object.entries(g1)) {
      expect(Object.keys(e), id).toEqual(["hints"]);
      const levels = (e.hints ?? []).map((h) => h.level).sort();
      expect(levels, id).toEqual(WITH_LEVEL_2.has(id) ? [1, 2, 3] : [1, 3]);
      for (const h of e.hints ?? []) { expect(h.title.trim(), id).not.toBe(""); expect(h.body.trim(), id).not.toBe(""); }
    }
  });
  it("with the full enrichment items, all 150 questions have an authored level 1 and level 3", () => {
    const fullL = new Map<string, number[]>();
    for (const [p, f] of Object.entries(files)) if (p !== G1_PATH) for (const [id, e] of Object.entries(f.items ?? {})) fullL.set(id, (e.hints ?? []).map((h) => h.level));
    const lacking = questions.map((q) => `sql:${q.slug}`).filter((id) => {
      const lv = new Set([...(fullL.get(id) ?? []), ...(g1[id]?.hints ?? []).map((h) => h.level)]);
      return !(lv.has(1) && lv.has(3));
    });
    expect(lacking).toEqual([]);
  });
});

describe("sql-hints-g1.json: merged ladder", () => {
  const full = Object.values(import.meta.glob<Question>("../../public/data/q/*.json", { eager: true, import: "default" })).sort((a, b) => a.number - b.number);
  it("every item passes enrichmentProblems and merges without touching validation, starter code or the solution", () => {
    for (const q of full) {
      const item = g1[`sql:${q.slug}`];
      if (!item) continue;
      const base = sqlQuestionToExercise(q);
      expect(enrichmentProblems(base.id, item, base), base.id).toEqual([]);
      const out = mergeEnrichment(base, item);
      expect(out, `${base.id} must merge`).not.toBe(base);
      expect(JSON.stringify({ v: out.validation, s: out.starterCode, c: out.solution?.code })).toBe(JSON.stringify({ v: base.validation, s: base.starterCode, c: base.solution?.code }));
      const at = (e: typeof out, l: number) => e.hints.find((h) => h.level === l)?.body;
      expect(at(out, 1)).toBe(item.hints!.find((h) => h.level === 1)!.body);
      expect(at(out, 3)).toBe(item.hints!.find((h) => h.level === 3)!.body);
      expect(at(out, 2)).toBe(item.hints!.find((h) => h.level === 2)?.body ?? at(base, 2));
      expect(at(out, 4)).toBe(at(base, 4));
      expect(at(out, 1)).not.toBe(at(base, 1));
    }
  });
});

describe("sql-hints-g1.json: safety and quality", () => {
  it("no hint holds the reference solution or any whole line of it", () => {
    const bad: string[] = [];
    for (const { id, level, body, q } of entries) {
      if (leaksSolution(body, q.solution)) bad.push(`${id}@L${level}: whole solution`);
      const nb = norm(body);
      for (const line of q.solution.split("\n")) {
        const l = norm(line.replace(/--.*$/, ""));
        if (l.length >= 25 && nb.includes(l)) bad.push(`${id}@L${level}: line "${l}"`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("every backticked identifier or function is in the reference solution or the schema (no invented names)", () => {
    const bad: string[] = [];
    for (const { id, level, body, q } of entries) {
      const known = new Set([...identifiers(q.solution), ...schemaNames]);
      for (const m of body.matchAll(/`([^`]+)`/g)) {
        for (const w of identifiers(m[1])) if (!known.has(w)) bad.push(`${id}@L${level}: \`${m[1]}\` has "${w}"`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("hints are short (one to three sentences) and not the generic template", () => {
    const bad = entries.filter((e) => sentences(e.body) > 3 || e.body.length > 520 || /^this (question|exercise) practises/i.test(e.body)).map((e) => `${e.id}@L${e.level}`);
    expect(bad).toEqual([]);
  });
  it("no hint text is reused across questions, and a question's own hints differ", () => {
    const seen = new Map<string, string>();
    const reused: string[] = [];
    for (const { id, level, body } of entries) {
      const k = norm(body);
      if (seen.has(k) && seen.get(k) !== id) reused.push(`${id}@L${level} = ${seen.get(k)}`);
      seen.set(k, id);
    }
    expect(reused).toEqual([]);
    for (const [id, e] of Object.entries(g1)) expect(new Set((e.hints ?? []).map((h) => norm(h.body))).size, id).toBe((e.hints ?? []).length);
  });
  it("level 3 is structure, not a copy: its identifier set is not the solution's identifier set", () => {
    const bad: string[] = [];
    for (const { id, level, body, q } of entries) {
      if (level !== 3) continue;
      const a = new Set(identifiers(body)), b = new Set(identifiers(q.solution));
      const inter = [...a].filter((x) => b.has(x)).length;
      const jac = inter / (a.size + b.size - inter);
      if (jac > 0.6) bad.push(`${id}: ${jac.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  });
});

// Claims about the data are tied to numbers that were verified by running the reference on the Northwind data.
const CLAIMS: { n: number; rows: number; level: number }[] = [
  { n: 72, rows: 231, level: 3 }, { n: 73, rows: 232, level: 3 }, { n: 74, rows: 2639, level: 3 },
  { n: 75, rows: 27, level: 3 }, { n: 76, rows: 728, level: 3 }, { n: 77, rows: 693, level: 3 }, { n: 78, rows: 87, level: 3 },
];

describe("sql-hints-g1.json: facts checked on PGlite", () => {
  let pg: PGlite;
  beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); }, 90_000);
  afterAll(async () => { await pg.close(); });
  const rowsOf = async (sql: string) => (await pg.query<Record<string, unknown>>(sql)).rows;
  const hint = (n: number, level: number) => g1[`sql:${questions.find((q) => q.number === n)!.slug}`].hints!.find((h) => h.level === level)!.body;

  for (const c of CLAIMS) {
    it(`Q${c.n}: the reference returns ${c.rows} rows and the level ${c.level} hint states it`, async () => {
      const q = questions.find((x) => x.number === c.n)!;
      expect((await rowsOf(q.solution.replace(/;\s*$/, ""))).length).toBe(c.rows);
      expect(hint(c.n, c.level)).toContain(String(c.rows));
    });
  }
  it("Q72 to Q78: the stated product of row counts matches the table sizes", async () => {
    const count = async (t: string) => Number((await rowsOf(`select count(*) c from ${t}`))[0].c);
    const pairs: [number, string, string][] = [[72, "products", "shippers"], [73, "suppliers", "categories"], [74, "customers", "suppliers"], [75, "employees", "shippers"], [76, "customers", "categories"], [77, "employees", "products"], [78, "suppliers", "shippers"]];
    for (const [n, a, b] of pairs) {
      const x = await count(a), y = await count(b);
      expect([`${x} x ${y} = ${x * y}`, `${y} x ${x} = ${x * y}`].some((t) => hint(n, 3).includes(t)), `Q${n}`).toBe(true);
    }
  });
  it("Q52 and Q54: no NULL side exists in the data, as the hints say", async () => {
    expect((await rowsOf("select 1 from products p full outer join categories c on c.category_id = p.category_id where p.product_id is null or c.category_id is null")).length).toBe(0);
    expect((await rowsOf("select 1 from suppliers s full outer join products p on p.supplier_id = s.supplier_id where p.product_id is null or s.supplier_id is null")).length).toBe(0);
    expect(hint(52, 3)).toContain("no NULL rows");
    expect(hint(54, 3)).toContain("no NULL rows");
  });
  it("Q53: one employee has no orders and one order has no employee, so a full join gives orders + 1 rows", async () => {
    const r = (await rowsOf("select (select count(*) from orders) o, (select count(*) from orders where employee_id is null) no_emp, (select count(*) from employees e where not exists (select 1 from orders o where o.employee_id = e.employee_id)) no_ord"))[0];
    expect(Number(r.no_emp)).toBe(1);
    expect(Number(r.no_ord)).toBe(1);
    const q = questions.find((x) => x.number === 53)!;
    expect((await rowsOf(q.solution)).length).toBe(Number(r.o) + 1);
    expect(hint(53, 3)).toContain("one row more than the number of orders");
  });
  it("Q43: an order without an employee gets a blank name from CONCAT, not NULL", async () => {
    const q = questions.find((x) => x.number === 43)!;
    const rows = await rowsOf(q.solution);
    const blank = rows.filter((r) => String(r.employee_name ?? "NULL").trim() === "");
    expect(blank.length).toBe(1);
    expect(blank[0].employee_name).not.toBeNull();
    expect(hint(43, 3)).toContain("blank name instead of NULL");
  });
  it("Q155: 89 customers in 4 tiers give 23, 22, 22, 22 (the earlier tiers take the extra rows)", async () => {
    const q = questions.find((x) => x.number === 155)!;
    const rows = await rowsOf(q.solution);
    const sizes = [1, 2, 3, 4].map((t) => rows.filter((r) => Number(r.revenue_quartile) === t).length);
    expect(sizes).toEqual([23, 22, 22, 22]);
    expect(hint(155, 3)).toContain("earlier tiers receive the extra rows");
  });
  it("Q201: a customer with no orders drops out of CROSS JOIN LATERAL (89 of 91 customers remain)", async () => {
    const q = questions.find((x) => x.number === 201)!;
    expect((await rowsOf(q.solution)).length).toBe(89);
    expect(Number((await rowsOf("select count(*) c from customers"))[0].c)).toBe(91);
    expect(hint(201, 3)).toContain("a customer with no orders drops out");
  });
  it("Q175: only some descriptions end with an 'and ' item (the hint says 'in some')", async () => {
    const rows = await rowsOf("select description from categories");
    const withAnd = rows.filter((r) => /(^|,)\s*and /.test(String(r.description).split(",").pop() ?? "") ).length;
    expect(withAnd).toBeGreaterThan(0);
    expect(withAnd).toBeLessThan(rows.length);
    expect(hint(175, 3)).toContain("In some descriptions");
  });
  it("Q165: TO_CHAR 'Day' pads names with trailing spaces", async () => {
    expect(String((await rowsOf("select TO_CHAR(DATE '1997-01-06', 'Day') d"))[0].d)).toBe("Monday   ");
    expect(hint(165, 3)).toContain("pads names with trailing spaces");
  });
  it("Q86: plain UNION would collapse the stacked labels (3 rows with a count of 1 each)", async () => {
    const rows = await rowsOf("select entity, count(*) c from (select 'Employee' entity from employees union select 'Supplier' from suppliers union select 'Customer' from customers) t group by entity");
    expect(rows.map((r) => Number(r.c))).toEqual([1, 1, 1]);
    expect(hint(86, 3)).toContain("plain `UNION` would remove duplicate labels");
  });
});

// ---------- the 17 authored level 4 hints that were near-copies of the solution (token-pair coverage >= 80%), now prose ----------
const REWRITTEN_L4 = [63, 71, 8, 15, 193, 202, 147, 148, 153, 163, 161, 79, 80, 204, 177, 159, 206];

describe("rewritten level 4 hints in sql-bank-1.json and sql-bank-2.json", () => {
  const bank = Object.entries(files).filter(([p]) => /sql-bank-\d\.json$/.test(p)).flatMap(([, f]) => Object.entries(f.items ?? {}));
  const l4 = REWRITTEN_L4.map((n) => {
    const q = questions.find((x) => x.number === n)!;
    const item = bank.find(([id]) => id === `sql:${q.slug}`)![1];
    return { n, q, body: item.hints!.find((h) => h.level === 4)!.body };
  });
  it("none is a near-copy of the reference (leak verdict from hintQuality is false) or has an identifier outside the solution and schema", () => {
    for (const { n, q, body } of l4) {
      expect(leakVerdict(body, q.solution, true).leaks, `Q${n}`).toBe(false);
      const known = new Set([...identifiers(q.solution), ...schemaNames]);
      for (const m of body.matchAll(/`([^`]+)`/g)) for (const w of identifiers(m[1])) expect(known.has(w), `Q${n}: \`${m[1]}\` has "${w}"`).toBe(true);
    }
  });
  it("no rewritten hint contains a code fence", () => {
    for (const { n, body } of l4) expect(body.includes("```"), `Q${n}`).toBe(false);
  });
});

// ---------- repeated pitfall strings ----------
describe("SQL pitfalls", () => {
  it("no pitfall string is shared by two questions", () => {
    const seen = new Map<string, number>();
    const dup: string[] = [];
    for (const q of questions) for (const p of q.pitfalls) {
      const k = p.toLowerCase().replace(/\s+/g, " ").trim();
      if (seen.has(k) && seen.get(k) !== q.number) dup.push(`Q${q.number} = Q${seen.get(k)}: ${p.slice(0, 60)}`);
      seen.set(k, q.number);
    }
    expect(dup).toEqual([]);
  });
  it("the cross join pitfalls (Q72 to Q78) state the row count of their own pair of tables", async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    const count = async (t: string) => Number((await pg.query<{ c: number }>(`select count(*) c from ${t}`)).rows[0].c);
    const claims: [number, string, string, string][] = [
      [72, "products", "shippers", "77 products and 3 shippers the result has 231 rows"],
      [73, "suppliers", "categories", "29 x 8 = 232"],
      [74, "customers", "suppliers", "91 customers x 29 suppliers = 2639"],
      [75, "employees", "shippers", "9 x 3 = 27"],
      [76, "customers", "categories", "91 x 8 = 728"],
      [77, "employees", "products", "693"],
      [78, "suppliers", "shippers", "29 x 3 = 87"],
    ];
    for (const [n, a, b, phrase] of claims) {
      const text = questions.find((x) => x.number === n)!.pitfalls.join(" ");
      expect(text, `Q${n}`).toContain(phrase);
      expect(text, `Q${n}`).toContain(String((await count(a)) * (await count(b))));
    }
    await pg.close();
  }, 60_000);
  it("Q30: a condition on od.product_id in the ON clause keeps every product (77 rows); Q29: products has units_in_stock; Q72 and Q78: the tables have no linking column", async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    const rows = (await pg.query("select p.product_id from products p left join order_details od on p.product_id = od.product_id and od.product_id is null")).rows;
    expect(rows.length).toBe(77);
    const cols = (t: string) => schema.find((x) => x.name === t)!.columns.map((c) => c.name);
    expect(cols("products")).toContain("units_in_stock");
    expect(cols("products").some((c) => /ship/.test(c))).toBe(false);
    expect(cols("shippers").some((c) => /supplier/.test(c))).toBe(false);
    expect(cols("suppliers").some((c) => /ship/.test(c))).toBe(false);
    expect(cols("customers")).toContain("country");
    expect(cols("suppliers")).toContain("country");
    await pg.close();
  }, 60_000);
  it("Q71: the reference returns 9 x 8 = 72 rows, as its level 4 hint says", async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    const q = questions.find((x) => x.number === 71)!;
    expect((await pg.query(q.solution.replace(/;\s*$/, ""))).rows.length).toBe(72);
    const body = Object.values(files).flatMap((f) => Object.entries(f.items ?? {})).find(([id]) => id === `sql:${q.slug}`)![1].hints!.find((h) => h.level === 4)!.body;
    expect(body).toContain("9 x 8 = 72");
    await pg.close();
  }, 60_000);
});
