// @vitest-environment node
// SQL-007: comments are ignored when the visualizer classifies a statement, finds its first keyword and counts statements,
// and the clause ranges still point at the right text of the ORIGINAL string (the editor highlight uses them).
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { parseSelect, parseSetOperation } from "../site/lib/sqlClauses";
import { visualize, type Run } from "../site/lib/visualize";

const files = import.meta.glob("../../public/data/q/*.json", { eager: true, import: "default" }) as Record<string, { number: number; referenceQuery: string; title: string; tables: string[] }>;
const questions = Object.values(files).sort((a, b) => a.number - b.number);

let run: Run;
beforeAll(async () => {
  const pg = new PGlite();
  await pg.exec(northwind);
  run = (sql) => execute(pg as unknown as SqlDb, sql);
}, 60_000);

/** The text the host passes to visualize(): trimmed, one trailing semicolon removed (VizViewClassic). */
const hostBody = (sql: string) => sql.trim().replace(/;\s*$/, "");
/** The header every SQL Practice question starts with (PracticePanel starter). */
const header = (q: { number: number; title: string; tables: string[] }) => `-- Q${q.number}: ${q.title}\n-- Tables: ${q.tables.join(", ")}\n\n`;
/** The slice of the original text each parsed clause range covers, trimmed. */
const slices = (sql: string, ranges: Record<string, [number, number] | undefined>) =>
  Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, sql.slice(r![0], r![1]).trim()]));

describe("parseSelect ignores comments (SQL-007)", () => {
  const plain = "SELECT product_name, unit_price FROM products WHERE unit_price > 50 ORDER BY unit_price DESC";

  it("a leading -- comment does not make the statement 'not a SELECT'", () => {
    const sql = `-- all expensive products\n${plain}`;
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.clauses).toEqual(parseSelect(plain).clauses);
  });

  it("the two starter comment lines produce the same clauses as the query alone, and the ranges match the ORIGINAL text", () => {
    const head = "-- Q1: Product Revenue\n-- Tables: products, order_details\n\n";
    const sql = `${head}${plain}`;
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.clauses).toEqual(parseSelect(plain).clauses);
    expect(slices(sql, p.ranges)).toEqual({
      select: "SELECT product_name, unit_price",
      from: "FROM products",
      where: "WHERE unit_price > 50",
      "order by": "ORDER BY unit_price DESC",
    });
    // Offsets shift by exactly the header length.
    for (const [k, r] of Object.entries(parseSelect(plain).ranges)) expect(p.ranges[k as keyof typeof p.ranges]).toEqual([r![0] + head.length, r![1] + head.length]);
  });

  it("a leading /* block */ comment is ignored", () => {
    const sql = `/* top products;\n   by price */\n${plain}`;
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.clauses).toEqual(parseSelect(plain).clauses);
    expect(sql.slice(...p.ranges.select!).trim()).toBe("SELECT product_name, unit_price");
  });

  it("comments between and inside clauses are ignored and do not leak into the clause text", () => {
    const sql = "SELECT product_name -- the name\nFROM products /* source */\nWHERE unit_price > 50 -- cheap ones out\nORDER BY unit_price";
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.clauses.select).toBe("product_name");
    expect(p.clauses.from).toBe("products");
    expect(p.clauses.where).toBe("unit_price > 50");
    expect(p.clauses["order by"]).toBe("unit_price");
    expect(sql.slice(...p.ranges.where!)).toContain("WHERE unit_price > 50");
    expect(sql.slice(...p.ranges["order by"]!)).toBe("ORDER BY unit_price");
  });

  it("a keyword inside a comment is not a clause", () => {
    const p = parseSelect("SELECT 1 -- FROM nowhere WHERE x\nFROM products");
    expect(p.clauses.from).toBe("products");
    expect(p.clauses.where).toBeUndefined();
  });

  it("a ';' followed by a trailing comment is one statement", () => {
    for (const sql of ["SELECT 1 FROM products; -- done", "SELECT 1 FROM products;\n/* note; more */", "SELECT 1 FROM products; /* a */ ; -- b"]) {
      const p = parseSelect(sql);
      expect(p.unsupported, sql).toBeUndefined();
      expect(p.clauses.from).toBe("products");
    }
  });

  it("a ';' inside a comment is not a statement separator", () => {
    expect(parseSelect("SELECT 1 FROM products -- a; b\nWHERE 1=1").unsupported).toBeUndefined();
    expect(parseSelect("SELECT 1 FROM products /* a; b */").unsupported).toBeUndefined();
  });

  it("comment markers inside string literals, quoted identifiers and dollar quotes are NOT comments", () => {
    const sql = "SELECT '-- not a comment' AS a, '/* nor this */' AS b, \"x--y\" FROM products WHERE product_name <> 'a;b' AND note = $$ -- ; /* $$";
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.clauses.select).toBe("'-- not a comment' AS a, '/* nor this */' AS b, \"x--y\"");
    expect(p.clauses.where).toBe("product_name <> 'a;b' AND note = $$ -- ; /* $$");
  });

  it("two real statements are still refused, with or without comments", () => {
    expect(parseSelect("SELECT 1; SELECT 2").unsupported).toMatch(/one statement/);
    expect(parseSelect("-- a\nSELECT 1; -- b\nSELECT 2").unsupported).toMatch(/one statement/);
  });

  it("a query that is only comments is reported as empty, not as 'not a SELECT'", () => {
    for (const sql of ["-- nothing here", "-- a\n-- b\n\n", "/* only a block */", "-- a\n/* b */;"]) {
      const p = parseSelect(sql);
      expect(p.unsupported, sql).toBeDefined();
      expect(p.unsupported, sql).toMatch(/only comments|empty/i);
    }
  });

  it("a non-SELECT statement under comments is still refused", () => {
    expect(parseSelect("-- clean up\nDELETE FROM orders").unsupported).toMatch(/Only SELECT/);
  });

  it("WITH under leading comments is split correctly", () => {
    const sql = "-- uk\nWITH uk AS (SELECT * FROM customers WHERE country = 'UK') -- cte\nSELECT COUNT(*) FROM uk";
    const p = parseSelect(sql);
    expect(p.unsupported).toBeUndefined();
    expect(p.with).toMatch(/^WITH uk AS/);
    expect(p.clauses.from).toBe("uk");
    expect(sql.slice(...p.ranges.select!)).toMatch(/^SELECT COUNT/);
  });
});

describe("parseSetOperation ignores comments (SQL-007)", () => {
  const union = "SELECT country FROM customers UNION SELECT country FROM suppliers";
  it("a trailing '; -- x' does not hide a set operation, and a leading comment does not change the branches", () => {
    const a = parseSetOperation(union);
    const b = parseSetOperation(`-- both\n${union}; -- done`);
    expect(a.kind).toBe("setop");
    expect(b.kind).toBe("setop");
    if (a.kind === "setop" && b.kind === "setop") expect(b.query.root.kind === "op" && b.query.root.keyword).toBe(a.query.root.kind === "op" && a.query.root.keyword);
  });
  it("a set keyword inside a comment or string is not a set operation", () => {
    expect(parseSetOperation("SELECT 'a union b' FROM customers -- union\n").kind).toBe("none");
  });
  it("two real statements are not read as one set operation", () => {
    expect(parseSetOperation("SELECT 1 UNION SELECT 2; -- x\nSELECT 3").kind).toBe("none");
  });
});

describe("visualize() through the host's text handling (SQL-007)", () => {
  const stageList = (v: Awaited<ReturnType<typeof visualize>>) => v.stages.map((s) => `${s.clause}:${s.rowsOut ?? "-"}`);

  it("the starter comments over a typed query give the same stages as the query alone", async () => {
    const q = "SELECT product_name, unit_price FROM products WHERE unit_price > 50;";
    const alone = await visualize(hostBody(q), run);
    const starter = hostBody("-- Q1: Product Revenue\n-- Tables: products, order_details\n\n" + q);
    const withHeader = await visualize(starter, run);
    expect(alone.unsupported).toBeUndefined();
    expect(withHeader.unsupported).toBeUndefined();
    expect(stageList(withHeader)).toEqual(stageList(alone));
    expect(stageList(withHeader)).toEqual(["from:77", "where:7", "select:7"]);
    expect(withHeader.final?.rowCount).toBe(7);
    // The highlight ranges the visualizer hands to the editor cut the right clauses out of the text it was given.
    expect(slices(starter, withHeader.parsed.ranges)).toEqual({
      select: "SELECT product_name, unit_price",
      from: "FROM products",
      where: "WHERE unit_price > 50",
    });
  });

  it("a trailing '; -- note' after the query still stages", async () => {
    const v = await visualize(hostBody("SELECT product_name FROM products WHERE unit_price > 50; -- done"), run);
    expect(v.unsupported).toBeUndefined();
    expect(v.stages.map((s) => s.clause)).toEqual(["from", "where", "select"]);
    expect(v.stages.every((s) => !s.error)).toBe(true);
    expect(v.final?.rowCount).toBe(7);
  });

  it("a comment after a WHERE condition does not break the derived stage queries", async () => {
    const v = await visualize("SELECT product_name FROM products\nWHERE unit_price > 50 -- expensive only\nORDER BY product_name", run);
    expect(v.unsupported).toBeUndefined();
    expect(v.stages.every((s) => !s.error), JSON.stringify(v.stages.map((s) => s.error))).toBe(true);
    expect(v.stages.find((s) => s.clause === "where")?.rowsOut).toBe(7);
  });

  it("a set operation under comments and with a trailing '; -- x' still stages", async () => {
    const v = await visualize(hostBody("-- all places\nSELECT country FROM customers\nUNION\nSELECT country FROM suppliers; -- end"), run);
    const bare = await visualize("SELECT country FROM customers\nUNION\nSELECT country FROM suppliers", run);
    expect(v.unsupported).toBeUndefined();
    expect(bare.stages.length).toBeGreaterThan(0);
    expect(v.stages.map((s) => [s.clause, s.rowsOut])).toEqual(bare.stages.map((s) => [s.clause, s.rowsOut]));
  });

  it("a query that is only comments is unsupported with an 'empty' message", async () => {
    const v = await visualize("-- nothing\n-- here", run);
    expect(v.unsupported).toMatch(/only comments|empty/i);
  });

  it(
    "every one of the 150 reference queries stages, with the same stage list, with and without the starter comment header",
    async () => {
      expect(questions).toHaveLength(150);
      const failures: string[] = [];
      let staged = 0;
      for (const q of questions) {
        const body = hostBody(q.referenceQuery);
        const bare = await visualize(body, run);
        const text = header(q) + body;
        const withHeader = await visualize(text, run);
        const sig = (v: typeof bare) => JSON.stringify(v.stages.map((s) => [s.clause, s.title, s.rowsIn, s.rowsOut, s.error ?? null]));
        // Queries the visualizer cannot stage at all (DDL batches Q190 and Q191) must say the same thing with the header.
        if (bare.unsupported) {
          if (withHeader.unsupported !== bare.unsupported) failures.push(`Q${q.number}: unsupported message changed with header: ${withHeader.unsupported}`);
          continue;
        }
        if (withHeader.unsupported) failures.push(`Q${q.number}: unsupported with header: ${withHeader.unsupported}`);
        else if (sig(withHeader) !== sig(bare)) failures.push(`Q${q.number}: stage list differs`);
        else if (JSON.stringify(withHeader.final?.rows) !== JSON.stringify(bare.final?.rows)) failures.push(`Q${q.number}: final result differs`);
        else staged++;
        // Highlight ranges: every range of the header version is the bare range shifted by the header length.
        {
          for (const [k, r] of Object.entries(bare.parsed.ranges)) {
            const w = withHeader.parsed.ranges[k as keyof typeof bare.parsed.ranges];
            if (!w || w[0] !== r![0] + header(q).length || w[1] !== r![1] + header(q).length) failures.push(`Q${q.number}: range ${k} not shifted by the header`);
          }
        }
      }
      expect(failures).toEqual([]);
      expect(staged).toBeGreaterThanOrEqual(146);
    },
    600_000,
  );
});
