/**
 * Section F: common mistakes and risks. First the rules that fire on this query (each with an explicit detection condition on the
 * block model, plus numbers when C measured them), then the question author's own notes, quoted and labelled "authored".
 * A rule never fires on keywords in the raw text: it reads the parsed blocks, so a construct inside one CTE is never blamed on another.
 */
import type { ClauseDetail, Conjunct, QueryBlock } from "../../../sqlviz/types";
import { cap, code, item, list, plural, type Ctx } from "./context";
import type { DetailOf } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const details = <K extends ClauseDetail["kind"]>(b: QueryBlock, kind: K) => b.clauses.filter((c) => c.detail.kind === kind).map((c) => c.detail as DetailOf<K>);
const first = <K extends ClauseDetail["kind"]>(b: QueryBlock, kind: K) => details(b, kind)[0];
const NULL_TOLERANT = new Set<Conjunct["kind"]>(["is-null", "is-not-null", "is-distinct", "or", "not", "other", "exists"]);

export interface PitfallRule {
  id: string;
  /** What must hold for the rule to fire (documented, and tested with a pass and a fail case). */
  when: string;
  run: (x: Ctx, b: QueryBlock) => ExplainItem[];
}

export const PITFALL_RULES: PitfallRule[] = [
  {
    id: "F-not-in-null",
    when: "a NOT IN (subquery) block",
    run: (x, b) => {
      if (b.kind !== "subquery-in" || !b.predicate?.negated) return [];
      const res = x.exec.blockResult(b.id);
      const nulls = res ? x.exec.metrics(res.id)?.nulls : undefined;
      const n = nulls ? Object.values(nulls).reduce((a, z) => a + z, 0) : undefined;
      if (n !== undefined && res) {
        const lab = x.exec.metrics(res.id)!.label;
        return [item(`F:not-in:${b.id}`, "F-not-in-null", n > 0 ? `The NOT IN list contains ${plural(n, "NULL", "NULLs")} in this run, so NOT IN is never true and no outer row passes. NOT EXISTS, or filtering the NULLs out inside the subquery, avoids this.` : "The NOT IN list has no NULL in this run, so it behaves as expected here. If the column can be NULL, NOT EXISTS is the safe form.", lab, [{ blockId: b.id, stageId: res.id }], { nums: { nulls: n }, tone: n > 0 ? "warning" : "info" })];
      }
      return [item(`F:not-in:${b.id}`, "F-not-in-null", "NOT IN with a subquery: if the subquery returns a NULL, NOT IN is never true and the whole filter returns no rows. NOT EXISTS has no such trap.", "parsed", [{ blockId: b.id, range: b.outerRange }], { tone: "warning" })];
    },
  },
  {
    id: "F-eq-null",
    when: "a WHERE/HAVING/ON conjunct compares with the NULL literal using = or <> (from the conjunct's canonical key)",
    run: (_x, b) => {
      const conj: Conjunct[] = [...details(b, "where"), ...details(b, "having")].flatMap((d) => d.conjuncts);
      for (const d of details(b, "join")) if (d.join.condition.kind === "on") conj.push(...d.join.condition.conjuncts);
      return conj.filter((c) => c.kind === "comparison" && /(?:^|[^<>!=])(?:=|<>|!=)null$|^null(?:=|<>|!=)/.test(c.expr.key)).map((c, i) =>
        item(`F:eq-null:${b.id}:${i}`, "F-eq-null", `${code(c.expr.text, 50)} compares with NULL using an operator, which is never true (the result is unknown). Use IS NULL or IS NOT NULL.`, "parsed", [{ blockId: b.id, range: c.expr.range }], { tone: "warning" }));
    },
  },
  {
    id: "F-outer-join-undone",
    when: "a WHERE conjunct of the same block tests a column from the NULL-filled side of an outer join with a condition that is not NULL-tolerant",
    run: (_x, b) => {
      const outer = details(b, "join").some((d) => d.join.type === "left" || d.join.type === "right" || d.join.type === "full");
      if (!outer) return [];
      const w = first(b, "where");
      if (!w) return [];
      return w.conjuncts.filter((c) => !NULL_TOLERANT.has(c.kind) && c.columnRefs.some((r) => r.resolved?.nullableSide && r.resolved.levelsUp === 0)).map((c, i) => {
        const cols = c.columnRefs.filter((r) => r.resolved?.nullableSide).map((r) => code(r.text, 30));
        return item(`F:outer-undone:${b.id}:${i}`, "F-outer-join-undone", `WHERE ${code(c.expr.text, 60)} tests ${list([...new Set(cols)])}, which is NULL for rows the outer join kept without a match. Such a test is never true for them, so those rows are removed and the outer join acts like an inner join. Put the condition in the ON clause if unmatched rows should stay.`, "parsed", [{ blockId: b.id, clause: "where", range: c.expr.range }], { tone: "warning" });
      });
    },
  },
  {
    id: "F-count-star-outer",
    when: "COUNT(*) in a block that groups and has a LEFT, RIGHT or FULL join in the same block",
    run: (_x, b) => {
      const j = details(b, "join").find((d) => d.join.type === "left" || d.join.type === "right" || d.join.type === "full");
      const g = first(b, "group-by");
      if (!j || !g || g.grouping === "implicit") return [];
      const star = details(b, "select").flatMap((d) => d.items.flatMap((it) => it.aggregates)).concat(details(b, "having").flatMap((d) => d.aggregates)).find((a) => a.fn.toLowerCase() === "count" && a.star);
      if (!star) return [];
      const nullable = j.join.type === "right" ? j.join.leftAliases[0] : j.join.rightAlias;
      return [item(`F:count-star:${b.id}`, "F-count-star-outer", `${code(star.call.text, 30)} counts the NULL-filled row that the outer join keeps for a row with no match, so such a group counts one row instead of none. ${code(`COUNT(${nullable}.<column>)`, 40)} counts only real matches.`, "parsed", [{ blockId: b.id, range: star.call.range }], { tone: "warning" })];
    },
  },
  {
    id: "F-limit-no-order",
    when: "LIMIT, OFFSET or FETCH in a block that has no ORDER BY",
    run: (x, b) => {
      const lim = b.clauses.find((c) => c.kind === "limit" || c.kind === "offset" || c.kind === "fetch");
      if (!lim || b.clauses.some((c) => c.kind === "order-by")) return [];
      return [item(`F:limit:${b.id}`, "F-limit-no-order", `${cap(x.label(b.id))} limits rows without ORDER BY, so which rows are kept is not defined and can change between runs.`, "parsed", [{ blockId: b.id, range: lim.range }], { tone: "warning" })];
    },
  },
  {
    id: "F-exists-uncorrelated",
    when: "an EXISTS / NOT EXISTS block with no outer reference",
    run: (_x, b) => (b.kind === "subquery-exists" && !b.outerRefs.length ? [item(`F:exists:${b.id}`, "F-exists-uncorrelated", `This ${b.predicate?.negated ? "NOT EXISTS" : "EXISTS"} uses no column of the outer query, so it gives the same answer for every outer row: it keeps all of them or none. Usually it needs a condition linking it to the outer row.`, "parsed", [{ blockId: b.id, range: b.outerRange }], { tone: "warning" })] : []),
  },
  {
    id: "F-scalar-global",
    when: "an uncorrelated scalar subquery that reads the same table or CTE as the block around it",
    run: (x, b) => {
      if (b.kind !== "subquery-scalar" || b.outerRefs.length || !b.parentId) return [];
      const p = x.m.blocks[b.parentId];
      if (!p) return [];
      const same = b.tablesRead.filter((t) => p.tablesRead.includes(t)).concat(b.ctesRead.filter((c) => p.ctesRead.includes(c)).map((c) => x.m.blocks[c]?.name ?? c));
      if (!same.length) return [];
      return [item(`F:scalar-global:${b.id}`, "F-scalar-global", `The scalar subquery reads ${list(same.map((s) => code(s, 30)))} like the query around it but is not correlated, so every row is compared with one value over all of it. If the comparison should be within a group (per customer, per category …), the subquery needs a condition on the outer row.`, "parsed", [{ blockId: b.id, range: b.outerRange }], { tone: "info" })];
    },
  },
  {
    id: "F-unused-cte",
    when: "a CTE that nothing reads (graph.unusedCtes)",
    run: (x, b) => (b.kind === "cte" && x.m.graph.unusedCtes.includes(b.id) ? [item(`F:unused:${b.id}`, "F-unused-cte", `${cap(x.label(b.id))} is defined but never read, so it has no effect on the result.`, "parsed", [{ blockId: b.id, range: b.outerRange }], { tone: "info" })] : []),
  },
  {
    id: "F-select-star-main",
    when: "* in the select list of the main query",
    run: (x, b) => (b.id === x.m.rootId && details(b, "select").some((d) => d.items.some((it) => it.kind === "star")) ? [item(`F:star:${b.id}`, "F-select-star-main", "The result uses *, so its columns change if a table changes. Listing the columns the question asks for is more robust.", "parsed", [{ blockId: b.id }], { tone: "info" })] : []),
  },
  {
    id: "F-comma-join",
    when: "a comma between FROM items and no WHERE conjunct that references both sides",
    run: (_x, b) => {
      const items = b.fromItems.filter((f) => f.comma);
      if (!items.length) return [];
      const w = first(b, "where");
      return items.filter((f) => !(w?.conjuncts ?? []).some((c) => { const al = new Set(c.columnRefs.map((r) => r.resolved?.relationAlias ?? r.qualifier)); return al.has(f.alias) && al.size > 1; })).map((f) =>
        item(`F:comma:${b.id}:${f.index}`, "F-comma-join", `${code(f.alias, 30)} follows a comma, and no WHERE condition links it to the other tables, so every row pairs with every row (a cross join).`, "parsed", [{ blockId: b.id, range: f.range }], { tone: "warning" }));
    },
  },
  {
    id: "F-distinct-group",
    when: "DISTINCT and GROUP BY in the same block",
    run: (_x, b) => (first(b, "distinct") && first(b, "group-by") && first(b, "group-by")!.grouping !== "implicit" ? [item(`F:distinct-group:${b.id}`, "F-distinct-group", "DISTINCT together with GROUP BY is usually redundant: grouped rows are already unique on the group keys (unless the select list drops a key).", "parsed", [{ blockId: b.id }], { tone: "info" })] : []),
  },
  {
    id: "F-union-dedupe",
    when: "UNION without ALL",
    run: (_x, b) => (b.setOp?.op === "union" && !b.setOp.all ? [item(`F:union:${b.id}`, "F-union-dedupe", "UNION removes duplicate rows across both inputs. If duplicates should stay (or cannot occur), UNION ALL says so and skips that step.", "parsed", [{ blockId: b.id, range: b.setOp.keywordRange }], { tone: "info" })] : []),
  },
  {
    id: "F-having-no-aggregate",
    when: "a HAVING conjunct with no aggregate in a block with explicit GROUP BY",
    run: (_x, b) => {
      const h = first(b, "having");
      const g = first(b, "group-by");
      if (!h || !g || g.grouping === "implicit" || h.aggregates.length) return [];
      return [item(`F:having:${b.id}`, "F-having-no-aggregate", `HAVING ${code(h.predicate.text, 50)} uses no aggregate, so it could be a WHERE condition, which removes the rows before grouping. The result is the same when it uses only group keys.`, "parsed", [{ blockId: b.id, clause: "having" }], { tone: "info" })];
    },
  },
  {
    id: "F-row-number-ties",
    when: "ROW_NUMBER() with a window ORDER BY (ties get arbitrary numbers); numbers attached when C measured ties",
    run: (x, b) => {
      const w = first(b, "window");
      const rn = w?.calls.find((c) => c.fn.toLowerCase() === "row_number" && c.spec.orderBy.length);
      if (!w || !rn) return [];
      const st = x.exec.stageOf(b.clauses.find((c) => c.kind === "window")!);
      const ties = st ? x.exec.metrics(st.id)?.partitions?.ties : undefined;
      if (ties !== undefined && st) {
        if (!ties) return [];
        return [item(`F:rn-ties:${b.id}`, "F-row-number-ties", `${plural(ties, "row")} tie on the window order of ${code(rn.call.text, 50)} in this run. ROW_NUMBER numbers them in no defined order, so a filter such as \`= 1\` picks one of them arbitrarily. RANK keeps all tied rows.`, x.exec.metrics(st.id)!.label, [{ blockId: b.id, stageId: st.id, range: rn.call.range }], { nums: { ties }, tone: "warning" })];
      }
      return [item(`F:rn-ties:${b.id}`, "F-row-number-ties", `If rows tie on the window order of ${code(rn.call.text, 50)}, ROW_NUMBER numbers them in no defined order. When ties are possible and all tied rows should count, RANK or DENSE_RANK fits.`, "parsed", [{ blockId: b.id, range: rn.call.range }], { tone: "info" })];
    },
  },
  {
    id: "F-fanout-aggregate",
    when: "C measured a join fan-out (maxMatches > 1) in a block that aggregates",
    run: (x, b) => {
      const g = first(b, "group-by");
      if (!g) return [];
      const joins = b.clauses.filter((c) => c.kind === "join");
      for (let i = 0; i < joins.length; i++) {
        const st = x.exec.stageOf(joins[i], i);
        const mt = st ? x.exec.metrics(st.id) : undefined;
        if (st && mt?.join?.maxMatches !== undefined && mt.join.maxMatches > 1) {
          return [item(`F:fanout:${b.id}`, "F-fanout-aggregate", `A join in the ${x.label(b.id)} repeats some rows up to ${plural(mt.join.maxMatches, "time")} before the aggregates run. SUM or COUNT over a column of the repeated side counts it once per repeat; COUNT(DISTINCT …) or aggregating before the join avoids that.`, mt.label, [{ blockId: b.id, stageId: st.id }], { nums: { maxMatches: mt.join.maxMatches }, tone: "warning" })];
        }
      }
      return [];
    },
  },
];

const DUP_MIN = 12;
function duplicateExpressions(x: Ctx): ExplainItem[] {
  const seen = new Map<string, { blockId: string; text: string; range: { start: number; end: number } }>();
  const out: ExplainItem[] = [];
  for (const id of x.order) {
    const b = x.m.blocks[id];
    if (!b) continue;
    const aggs = b.clauses.flatMap((c) => (c.detail.kind === "select" ? c.detail.items.flatMap((it) => it.aggregates) : c.detail.kind === "having" ? c.detail.aggregates : []));
    for (const a of aggs) {
      if (a.call.key.length < DUP_MIN) continue;
      const prev = seen.get(a.call.key);
      if (prev && prev.blockId !== b.id && !out.some((o) => o.id === `F:dup:${a.call.key}`)) {
        out.push(item(`F:dup:${a.call.key}`, "F-duplicate-expression", `The same expression ${code(a.call.text, 60)} is written in the ${x.label(prev.blockId)} and in the ${x.label(b.id)}. If one copy changes and the other does not, the two parts compute different things; a CTE can compute it once.`, "parsed", [{ blockId: prev.blockId, range: prev.range }, { blockId: b.id, range: a.call.range }], { tone: "info" }));
      } else if (!prev) seen.set(a.call.key, { blockId: b.id, text: a.call.text, range: a.call.range });
    }
  }
  return out;
}

export function pitfallsSection(x: Ctx): ExplainSection {
  const items: ExplainItem[] = [];
  for (const id of x.order) {
    const b = x.m.blocks[id];
    if (!b) continue;
    for (const r of PITFALL_RULES) items.push(...r.run(x, b));
  }
  // The same warning from several blocks (two identical subqueries, say) is said once, pointing at all of them.
  for (let i = items.length - 1; i > 0; i--) {
    const first = items.findIndex((o) => o.text === items[i].text);
    if (first < i) { items[first] = { ...items[first], refs: [...items[first].refs, ...items[i].refs] }; items.splice(i, 1); }
  }
  items.push(...duplicateExpressions(x));
  if (!items.length) items.push(item("F:none", "F-none", "None of the common-mistake checks fire on this query.", "parsed", [], { tone: "positive" }));
  const q = x.q;
  if (q?.watchOutFor) items.push(item("F:watch", "F-authored-watch", `From the question: ${q.watchOutFor}`, "authored", [], { quote: q.watchOutFor }));
  q?.pitfalls.forEach((p, i) => items.push(item(`F:authored:${i}`, "F-authored-pitfall", `From the question: ${p}`, "authored", [], { quote: p })));
  if (q?.why && x.opts.includeSolutionNotes) items.push(item("F:why", "F-authored-why", `Why the reference solution works: ${q.why}`, "authored", [], { quote: q.why }));
  return { id: "F", key: "pitfalls", title: "Common mistakes and risks", items, status: "complete" };
}
