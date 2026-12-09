// @vitest-environment node
/**
 * F_CASES against agent B's analyzer (analyzeSql, src/site/lib/sqlviz): every case must produce the block model in
 * sqlvizCases.data.ts STRUCTURE (block kinds and counts, CTE names and dependency edges, correlation, set operation, features,
 * volatile calls, parse-error location), and every range must slice the learner's own text.
 *
 * Until B publishes analyzeSql, the suite is SKIPPED with the reason in its title. It never passes without the real API.
 */
import { describe, expect, it } from "vitest";
import type { QueryAnalysis, QueryBlock } from "../site/lib/sqlviz/types";
import { CASES, STRUCTURE } from "./sqlvizCases.data";

type Analyze = (sql: string, opts?: Record<string, unknown>) => Promise<QueryAnalysis>;
// Static glob: a module that does not exist yet simply is not in the map (no import error before B lands).
const mods = import.meta.glob(["../site/lib/sqlviz/*.ts", "!../site/lib/sqlviz/types.ts"]);
async function findAnalyze(): Promise<{ fn: Analyze | null; reason: string }> {
  const paths = Object.keys(mods).sort((a, b) => Number(b.endsWith("/index.ts")) - Number(a.endsWith("/index.ts")));
  const errors: string[] = [];
  for (const p of paths) {
    try {
      const m = (await mods[p]()) as Record<string, unknown>;
      if (typeof m.analyzeSql === "function") return { fn: m.analyzeSql as Analyze, reason: p };
    } catch (e) { errors.push(`${p}: ${(e as Error).message}`); }
  }
  return { fn: null, reason: errors.length ? `analyzeSql modules failed to load (${errors.join("; ")})` : "B has not published analyzeSql in src/site/lib/sqlviz yet (see docs/sqlviz-audit/B_STAGE2_NOTES.md)" };
}
const found = await findAnalyze();
const analyzeSql = found.fn;

/** The consumer of a CTE edge: "main" or the CTE name, from a block id ("main/where:0" -> main, "cte:big_orders/where:0" -> big_orders). */
const ownerOf = (id: string) => (id.startsWith("cte:") ? id.slice(4).split("/")[0] : id.split("/")[0]);

describe.skipIf(!analyzeSql)(`sqlviz cases: analyzeSql block model${analyzeSql ? "" : ` (SKIPPED: ${found.reason})`}`, () => {
  for (const c of CASES) {
    const want = STRUCTURE[c.id];
    it(`${c.id} ${c.title}`, async () => {
      expect(want, `${c.id} has an expected structure`).toBeTruthy();
      const a = await analyzeSql!(c.sql);
      expect(want.status, `status ${a.status}; fallbacks: ${a.fallbacks.map((f) => f.message).join(" | ")}`).toContain(a.status);

      if (want.errorAt !== undefined) {
        const d = a.diagnostics.find((x) => x.severity === "error" && x.source === "syntax");
        expect(d, "a syntax diagnostic").toBeTruthy();
        expect(Math.abs(d!.range.start - want.errorAt), `diagnostic at ${d!.range.start}, PostgreSQL says ${want.errorAt}`).toBeLessThanOrEqual(1);
        return;
      }

      const blocks = Object.values(a.blocks) as QueryBlock[];
      // Every range is the learner's own text.
      for (const b of blocks) {
        expect(b.range.start).toBeGreaterThanOrEqual(0);
        expect(b.range.end).toBeLessThanOrEqual(c.sql.length);
        expect(b.outerRange.start).toBeLessThanOrEqual(b.range.start);
        expect(b.outerRange.end).toBeGreaterThanOrEqual(b.range.end);
      }
      expect(a.rootId).toBeTruthy();
      expect(a.textualOrder.length).toBe(blocks.length);

      if (want.kinds) {
        const counts: Record<string, number> = {};
        for (const b of blocks) if (b.kind !== "main") counts[b.kind] = (counts[b.kind] ?? 0) + 1;
        expect(counts, "block kinds").toEqual(want.kinds);
      }
      if (want.ctes) {
        const ctes = blocks.filter((b) => b.kind === "cte").sort((x, y) => x.range.start - y.range.start);
        expect(ctes.map((b) => ({ name: b.name, recursive: Boolean(b.cte?.recursive) }))).toEqual(want.ctes);
        for (const b of ctes) expect(c.sql.slice(b.outerRange.start, b.outerRange.end)).toContain(b.name!);
      }
      if (want.cteRefs) {
        const edges = a.graph.edges.filter((e) => e.kind === "cte-ref").map((e) => `${ownerOf(e.from)}->${ownerOf(e.to)}`);
        for (const [from, to] of want.cteRefs) expect(edges, `CTE ${from} feeds ${to}`).toContain(`${from}->${to}`);
        // No invented dependencies: every edge is one the SQL has.
        const allowed = new Set(want.cteRefs.map(([f, t]) => `${f}->${t}`));
        for (const e of edges) expect(allowed.has(e), `unexpected CTE edge ${e}`).toBe(true);
      }
      if (want.correlated !== undefined) expect(a.graph.correlated.length, `correlated blocks ${a.graph.correlated.join(", ")}`).toBe(want.correlated);
      if (want.setOp) {
        const s = blocks.find((b) => b.kind === "setop");
        expect(s?.setOp && { op: s.setOp.op, all: s.setOp.all }).toEqual(want.setOp);
        if (s?.setOp?.keywordRange) expect(c.sql.slice(s.setOp.keywordRange.start, s.setOp.keywordRange.end).toUpperCase()).toContain(want.setOp.op.toUpperCase());
      }
      if (want.features) {
        const got = new Set(a.features.map((f) => f.feature));
        for (const f of want.features) expect(got.has(f as never), `feature ${f} (got ${[...got].join(", ")})`).toBe(true);
      }
      if (want.volatile) for (const v of want.volatile) expect(a.volatile.map((x) => x.name.toLowerCase())).toContain(v);
      else expect(a.volatile, "no volatile calls").toEqual([]);
      if (want.maxDepth !== undefined) expect(Math.max(...blocks.map((b) => b.depth))).toBe(want.maxDepth);
      // Read-only verdict: every case is a read-only query.
      expect(a.statement?.readOnly.readOnly ?? true).toBe(true);
    });
  }

  it("refuses data-modifying SQL from the parse tree (DML, data-modifying CTE)", async () => {
    for (const sql of ["DELETE FROM orders WHERE order_id = 1", "WITH x AS (DELETE FROM orders WHERE order_id = 1 RETURNING *) SELECT count(*) FROM x", "UPDATE products SET unit_price = 0"]) {
      const a = await analyzeSql!(sql);
      expect(a.statement?.readOnly.readOnly, sql).toBe(false);
    }
  });

  it("is cached: the same text returns the same analysis object or an equal one, fast", async () => {
    const c = CASES.find((x) => x.id === "C20")!;
    const first = await analyzeSql!(c.sql);
    const t = performance.now();
    const again = await analyzeSql!(c.sql);
    expect(performance.now() - t).toBeLessThan(20);
    expect(again.key).toBe(first.key);
  });
});
