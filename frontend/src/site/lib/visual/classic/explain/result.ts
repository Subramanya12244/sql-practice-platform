/**
 * Section E: the final result. What each column is (the author's description when the name matches, labelled authored; otherwise
 * how the query computes it, parsed), how many rows there are (from the run of the learner's own query), why a row appears
 * (the grain and the filters, with the stage counts) and what decides the order.
 */
import type { ClauseDetail, OutputColumn, QueryBlock, SourceLabel } from "../../../sqlviz/types";
import { code, item, list, plural, rowsText, weakest, type Ctx, keyCode } from "./context";
import type { DetailOf } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const detail = <K extends ClauseDetail["kind"]>(b: QueryBlock, kind: K) =>
  b.clauses.find((c) => c.detail.kind === kind) as (QueryBlock["clauses"][number] & { detail: DetailOf<K> }) | undefined;

function computedAs(o: OutputColumn, grain: string): string {
  const e = o.expr ? code(o.expr.text, 60) : code(o.name, 40);
  switch (o.kind) {
    case "column": return o.origin ? `the column ${code(`${o.origin.relationAlias}.${o.origin.column}`, 50)}` : `the column ${e}`;
    case "star-expansion": return o.origin ? `the column ${code(`${o.origin.relationAlias}.${o.origin.column}`, 50)}, from ${code("*", 3)}` : "a column from *";
    case "aggregate": return `${e}, one value per ${grain}`;
    case "window": return `${e}, computed for each row over its window`;
    case "literal": return `the constant ${e}`;
    case "subquery": return `the value of the subquery ${e}`;
    default: return `${e}, computed for each ${grain}`;
  }
}

export function resultSection(x: Ctx): ExplainSection {
  const items: ExplainItem[] = [];
  const root = x.m.rootId ? x.m.blocks[x.m.rootId] : undefined;
  if (!root) return { id: "E", key: "result", title: "The result", items, status: "unavailable", reason: "The query could not be read, so its result cannot be described." };
  const finSt = x.exec.finalStage();
  const fin = x.exec.count(finSt);
  const finRes = finSt ? x.exec.result(finSt.id) : undefined;
  const g = detail(root, "group-by");
  const grain = g && g.detail.grouping !== "implicit" ? `group of ${list(g.detail.keys.map((k) => keyCode(root, k, 30)))}` : g ? "query (all rows form one group)" : "row";
  if (fin) items.push(item("E:rows", "E-01", `Your query returns ${rowsText(fin)} with ${plural(finRes?.columns.length ?? root.output?.length ?? 0, "column")}.`, fin.label, [{ stageId: fin.stageId }], { nums: { rows: fin.value, columns: finRes?.columns.length ?? root.output?.length ?? 0 } }));
  else if (finRes?.status === "error" && finRes.error) items.push(item("E:error", "E-02", `PostgreSQL rejected the query, so there is no result: ${finRes.error.message}`, "executed", [{ stageId: finSt!.id }], { tone: "warning", quote: finRes.error.message }));

  // Columns.
  const out = root.output ?? [];
  const desc = new Map((x.q?.expectedColumns ?? []).map((c) => [c.name.toLowerCase(), c.description]));
  const types = new Map((finRes?.columns ?? []).map((c) => [c.name.toLowerCase(), c.type]));
  out.forEach((o, i) => {
    const d = desc.get(o.name.toLowerCase());
    const t = types.get(o.name.toLowerCase()) ?? o.type;
    const how = computedAs(o, grain);
    const ref = { blockId: root.id, range: o.aliasRange ?? o.expr?.range };
    if (d) items.push(item(`E:col:${i}`, "E-03", `${code(o.name, 40)}: ${d}${/[.!?]$/.test(d) ? "" : "."} Your query computes it as ${how}.`, "authored", [ref], { quote: d, depth: 1 }));
    else items.push(item(`E:col:${i}`, "E-04", `${code(o.name, 40)}${t ? ` (type ${code(t, 30)})` : ""}: ${how}.`, "parsed", [ref], { depth: 1 }));
  });
  if (!out.length && root.output === null) items.push(item("E:cols-unknown", "E-05", "The output columns could not be worked out from the text alone (for example * over a relation whose columns are unknown).", "parsed", [{ blockId: root.id }]));

  // Why a row appears: the grain and the filters, with counts from the stages.
  if (!root.setOp) {
    const why: string[] = [];
    const nums: Record<string, number> = {};
    const labels: SourceLabel[] = [];
    const where = detail(root, "where");
    const having = detail(root, "having");
    const cnt = (c: QueryBlock["clauses"][number] | undefined) => (c ? x.exec.count(x.exec.stageOf(c)) : undefined);
    if (g && g.detail.grouping !== "implicit") {
      const gc = cnt(g);
      why.push(`Each row is one ${grain}${gc ? ` (${rowsText(gc, "group")} were formed)` : ""}`);
      if (gc) { nums.groups = gc.value; labels.push(gc.label); }
    } else if (g) why.push("The query aggregates without GROUP BY, so it returns one row");
    else why.push("Each row comes from one row (or one matched combination of rows) of FROM");
    if (where) {
      const wc = cnt(where);
      why.push(`whose row${g ? "s" : ""} passed WHERE ${code(where.detail.predicate.text, 60)}${wc ? ` (${rowsText(wc)} passed)` : ""}`);
      if (wc) { nums.where = wc.value; labels.push(wc.label); }
    }
    if (having) {
      const hc = cnt(having);
      why.push(`and the group passed HAVING ${code(having.detail.predicate.text, 60)}${hc ? ` (${rowsText(hc, "group")} passed)` : ""}`);
      if (hc) { nums.having = hc.value; labels.push(hc.label); }
    }
    const distinct = detail(root, "distinct");
    if (distinct) why.push("with identical rows merged by DISTINCT");
    if (detail(root, "distinct-on")) why.push("keeping one row per DISTINCT ON key (the first of each key in the ORDER BY order)");
    const lim = detail(root, "limit");
    if (lim) why.push(`and it is within the LIMIT${lim.detail.literal !== null ? ` of ${plural(lim.detail.literal, "row")}` : ""}`);
    if (lim?.detail.literal != null) nums.limit = lim.detail.literal;
    items.push(item("E:why-rows", "E-06", `${why.join(", ")}.`, labels.length ? weakest(...labels) : "parsed", [{ blockId: root.id }], { nums }));
  } else {
    items.push(item("E:why-rows", "E-06", `Each row comes from one of the inputs of ${code(`${root.setOp.op.toUpperCase()}${root.setOp.all ? " ALL" : ""}`, 20)}${root.setOp.all ? "" : ", with duplicates removed"}.`, "parsed", [{ blockId: root.id }]));
  }

  // Order.
  const order = detail(root, "order-by");
  if (order) {
    const st = x.exec.stageOf(order);
    const ties = st ? x.exec.metrics(st.id)?.orderTies : undefined;
    const keys = list(order.detail.keys.map((k) => `${keyCode(root, k, 30)} ${k.direction === "desc" ? "descending" : "ascending"}`));
    let t = `Rows are in the order of ${keys}. Where rows tie on these keys, their order is not defined.`;
    const nullNote = order.detail.keys.some((k) => !k.explicitNulls) ? " NULLs sort last when ascending and first when descending, unless NULLS FIRST/LAST says otherwise." : "";
    t += nullNote;
    if (ties !== undefined && st) items.push(item("E:order", "E-07", `${t} In this run ${plural(ties, "row")} ${ties === 1 ? "ties" : "tie"} with another row on them.`, x.exec.metrics(st.id)!.label, [{ blockId: root.id, clause: "order-by", range: order.range, stageId: st.id }], { nums: { ties } }));
    else items.push(item("E:order", "E-07", t, "parsed", [{ blockId: root.id, clause: "order-by", range: order.range }]));
  } else items.push(item("E:order", "E-07", "There is no ORDER BY, so the order of the rows is not defined: another run may list them differently.", "parsed", [{ blockId: root.id }]));

  return { id: "E", key: "result", title: "The result", items, status: fin ? "complete" : "partial", reason: fin ? undefined : "The query has not been run, so the row count is not known." };
}
