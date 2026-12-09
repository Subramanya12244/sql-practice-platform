// @vitest-environment node
/**
 * CP4 sweep: explainQuery on every F_CASES query (docs/sqlviz-audit/F_CASES.md), from B's real analysis.
 * Until B's analyzer (lib/sqlviz/analyze.ts) exists, the sweep is skipped and says so; the engine itself is covered on
 * hand-built analyses in sqlvizExplainEngine.test.ts. When C's stage runner lands, the same sweep gains stage counts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkDoc, explainQuery } from "../site/lib/visual/classic/explain";
import type { QueryAnalysis, SchemaCatalog } from "../site/lib/sqlviz/types";

interface Case { id: string; title: string; sql: string }
function cases(): Case[] {
  const md = readFileSync(resolve(__dirname, "../../../docs/sqlviz-audit/F_CASES.md"), "utf8");
  const out: Case[] = [];
  for (const part of md.split(/\n### /).slice(1)) {
    const head = /^([A-Z]\d{2})\. ([^\n]+)/.exec(part);
    const sql = /```sql\n([\s\S]*?)```/.exec(part);
    if (head && sql) out.push({ id: head[1], title: head[2], sql: sql[1].trim() });
  }
  return out;
}

const analyzers = import.meta.glob<{ analyzeSql: (sql: string, opts?: { schema?: SchemaCatalog }) => Promise<QueryAnalysis> }>("../site/lib/sqlviz/analyze.ts");
const load = Object.values(analyzers)[0];
const all = cases();

describe("F_CASES", () => {
  it("the case file has the owner's 20 cases plus the extra ones", () => {
    expect(all.filter((c) => c.id.startsWith("C"))).toHaveLength(20);
    expect(all.length).toBeGreaterThanOrEqual(30);
  });

  describe.skipIf(!load)("explainQuery on B's analysis (runs once lib/sqlviz/analyze.ts exists)", () => {
    it("GROUP BY / ORDER BY ordinals and aliases show what they name", async () => {
      const { analyzeSql } = await load!();
      const d = explainQuery(await analyzeSql("SELECT country, COUNT(*) AS n FROM customers GROUP BY 1 ORDER BY 2 DESC, country"));
      const text = d.sections.flatMap((s) => s.items.map((i) => i.text)).join("\n");
      expect(text).toMatch(/GROUP BY `1` \(`country`\) puts rows with the same key into one group/);
      expect(text).toMatch(/ORDER BY `2` \(`n`\) descending and `country` ascending/);
      expect(text).toMatch(/one row per group of `1` \(`country`\)/);
      expect(checkDoc(d)).toEqual([]);
      // An output alias is resolved only when the input columns prove no column has that name (B needs the schema for that).
      const aliasSql = "SELECT EXTRACT(year FROM order_date) AS yr, COUNT(*) FROM orders GROUP BY yr";
      const schema = { version: "t", tables: [{ name: "orders", columns: [{ name: "order_id", type: "integer" }, { name: "order_date", type: "date" }] }] };
      const cText = (dd: ReturnType<typeof explainQuery>) => dd.sections.find((s) => s.id === "C")!.items.map((i) => i.text).join("\n");
      expect(cText(explainQuery(await analyzeSql(aliasSql, { schema })))).toMatch(/GROUP BY `yr` \(`EXTRACT\(year FROM order_date\)`\) puts rows/);
      expect(cText(explainQuery(await analyzeSql(aliasSql)))).toMatch(/GROUP BY `yr` puts rows/);
    });
    for (const c of all) {
      it(`${c.id} ${c.title}: sections A–G, labels, guard, determinism`, async () => {
        const { analyzeSql } = await load!();
        const a = await analyzeSql(c.sql);
        const d1 = explainQuery(a);
        const d2 = explainQuery(await analyzeSql(c.sql));
        expect(d1.sections.map((s) => s.id)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
        expect(checkDoc(d1)).toEqual([]);
        expect(JSON.stringify(d2)).toBe(JSON.stringify(d1));
        if (a.status === "ok" || a.status === "partial") {
          const listed = new Set(d1.sections.find((s) => s.id === "B")!.items.filter((i) => i.rule === "B-03").map((i) => i.refs[0].blockId));
          for (const id of Object.keys(a.blocks)) expect(listed.has(id), `${c.id} block ${id} in section B`).toBe(true);
          // No step is described twice, and block labels are distinct (first/second … when two blocks would share one).
          const steps = d1.sections.find((s) => s.id === "C")!.items.map((i) => `${i.refs[0]?.blockId}|${i.text.replace(/^Step \d+ of \d+\. /, "")}`);
          expect(new Set(steps).size, `${c.id} repeated step`).toBe(steps.length);
          const labels = d1.lines.length ? Object.keys(a.blocks).map((id) => d1.sections.find((s) => s.id === "B")!.items.find((i) => i.rule === "B-03" && i.refs[0].blockId === id)!.text.split(":")[0]) : [];
          expect(new Set(labels).size, `${c.id} block labels`).toBe(labels.length);
          if (/\bdistinct\s+on\b/i.test(c.sql)) {
            const cText = d1.sections.find((s) => s.id === "C")!.items.map((i) => i.text).join(" ");
            expect(cText, `${c.id} DISTINCT ON step`).toMatch(/keeps one row per distinct ON key: the first row of each key in the ORDER BY order/);
            expect(cText).not.toMatch(/identical output rows/);
          }
        } else {
          expect(d1.sections.find((s) => s.id === "C")!.status).toBe("unavailable");
        }
      });
    }
  });
});
