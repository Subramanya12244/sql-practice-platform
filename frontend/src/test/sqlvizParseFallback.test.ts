// @vitest-environment node
/**
 * Fallback when libpg-query cannot load (wasm fetch blocked, old browser): pgsql-ast-parser gives a statement outline only,
 * labelled "limited" with a "limited-structure" diagnostic. Never presented as the full structure.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { analyzeSql, parserLoadError, scopeAt, setPgParserLoaderForTests } from "../site/lib/sqlviz";

afterAll(() => setPgParserLoaderForTests(null));

describe("sqlviz parse fallback (parser unavailable)", () => {
  it("wasm load failure: status limited, honest diagnostic and message", async () => {
    setPgParserLoaderForTests(async () => { throw new Error("wasm blocked (test)"); });
    const a = await analyzeSql("SELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id");
    expect(a.backend).toBe("pgsql-ast-parser");
    expect(a.status).toBe("limited");
    expect(a.diagnostics.map((d) => d.code)).toContain("limited-structure");
    expect(a.fallbacks[0].reason.code).toBe("parser-unavailable");
    expect(a.fallbacks[0].message).toMatch(/limited/);
    expect(Object.keys(a.blocks)).toEqual(["main"]);
    expect(parserLoadError()).toContain("wasm blocked");
  });

  it("fallback still refuses data-changing statements", async () => {
    setPgParserLoaderForTests(async () => { throw new Error("wasm blocked (test)"); });
    const a = await analyzeSql("DELETE FROM orders");
    expect(a.status).toBe("unsupported");
    expect(a.statement?.readOnly.readOnly).toBe(false);
  });

  it("scopeAt without the parser: lexical scope, labelled", () => {
    setPgParserLoaderForTests(async () => { throw new Error("wasm blocked (test)"); });
    const s = scopeAt("SELECT  FROM orders o", 7);
    expect(s.confidence).toBe("lexical");
    expect(s.visible[0].map((r) => r.alias)).toEqual(["o"]);
  });

  it("real question corpus through the fallback backend: parse count", async () => {
    const dir = path.resolve(__dirname, "../../public/data/q");
    const counts: Record<string, number> = {};
    let n = 0;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      for (const key of ["referenceQuery", "solution", "mySolution"]) {
        const sql = d[key];
        if (typeof sql !== "string" || !sql.trim() || (key !== "referenceQuery" && sql === d.referenceQuery)) continue;
        n++;
        const a = await analyzeSql(sql, { backend: "pgsql-ast-parser" });
        expect(a.backend).toBe("pgsql-ast-parser");
        counts[a.status] = (counts[a.status] ?? 0) + 1;
      }
    }
    expect(n).toBe(174);
    // Measured 2026-12-07. Never "ok": the fallback only gives an outline. unsupported = 6 data-changing CTEs + 1 ALTER TABLE.
    // q190 (CREATE TABLE AS) does not parse in pgsql-ast-parser: limited, kind unknown, readOnly false (parse-error), so never executed.
    // q71's own draft is accepted by pgsql-ast-parser although PostgreSQL rejects it: limited (outline only).
    expect(counts).toEqual({ limited: 167, unsupported: 7 });
  }, 30_000);
});
