/**
 * Section D: the specifics of joins, groups and aggregates, windows and subqueries, block by block.
 * Semantics sentences describe PostgreSQL's defined meaning (label "parsed"); numbers come only from stages or C's metrics,
 * labelled as those were. Correlated subqueries are described logically ("for each outer row"), and their per-outer-row
 * samples are shown only when a stage evaluated them.
 */
import type { AggregateCall, ClauseDetail, JoinInfo, QueryBlock, WindowCall } from "../../../sqlviz/types";
import { cap, code, describeRow, item, list, num, plural, rowsText, type Ctx, keyCode } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const fn = (s: string) => s.toLowerCase();
const RANKING = new Set(["row_number", "rank", "dense_rank", "percent_rank", "cume_dist", "ntile"]);

function joinItems(x: Ctx, b: QueryBlock, j: JoinInfo, idx: number, out: ExplainItem[]) {
  const ref = { blockId: b.id, clause: "join" as const, range: j.range };
  const id = `D:join:${b.id}:${idx}`;
  const left = list(j.leftAliases.map((a) => code(a, 20)));
  const right = code(j.rightAlias, 20);
  let how = "";
  if (j.condition.kind === "on") {
    const c = j.condition;
    if (c.equiPairs.length && !c.residual) how = `Rows pair up when ${list(c.equiPairs.map((p) => `${code(p.left.text, 30)} equals ${code(p.right.text, 30)}`))}.`;
    else if (c.equiPairs.length) how = `Rows pair up when the whole ON condition is true: the key equality ${list(c.equiPairs.map((p) => `${code(p.left.text, 30)} = ${code(p.right.text, 30)}`))} and the other conditions.`;
    else how = `Rows pair up when ${code(c.expr.text, 70)} is true.`;
  } else if (j.condition.kind === "using") how = `Rows pair up when ${list(j.condition.columns.map((c) => code(c, 20)))} ${j.condition.columns.length === 1 ? "is" : "are"} equal on both sides.`;
  else if (j.condition.kind === "natural") how = "NATURAL JOIN pairs rows on every column name the two sides share.";
  else how = "With no condition, every left row pairs with every right row.";
  out.push(item(id, `D-join-${j.type}`, `${code(j.keyword || j.type.toUpperCase() + " JOIN", 30)} adds ${right} to ${left}. ${how}`, "parsed", [ref]));
  if (j.type === "left" || j.type === "right" || j.type === "full") {
    const side = j.type === "left" ? right : j.type === "right" ? left : "either side";
    out.push(item(`${id}:nulls`, "D-join-outer-null", `After this join, NULL in the columns of ${side} can mean "no matching row", not a stored NULL. ${j.type === "left" ? `\`WHERE ${j.rightAlias}.<key> IS NULL\` finds exactly the left rows that had no match.` : ""}`.trim(), "parsed", [ref], { depth: 1 }));
  }
  if (j.lateral) out.push(item(`${id}:lateral`, "D-join-lateral", `LATERAL lets ${right} use columns of the items before it: logically it is evaluated for each row of those items.`, "parsed", [ref], { depth: 1 }));
  // Exact counts from C.
  const clause = b.clauses.filter((c) => c.kind === "join")[idx];
  const st = clause ? x.exec.stageOf(clause, idx) : undefined;
  const mt = st ? x.exec.metrics(st.id)?.join : undefined;
  if (st && mt) {
    const lab = x.exec.metrics(st.id)!.label;
    const bits: string[] = [];
    const nums: Record<string, number> = {};
    if (mt.leftRows !== undefined && mt.rightRows !== undefined) { bits.push(`${plural(mt.leftRows, "row")} on the left meet ${plural(mt.rightRows, "row")} on the right`); nums.leftRows = mt.leftRows; nums.rightRows = mt.rightRows; }
    if (mt.matchedPairs !== undefined) { bits.push(`${plural(mt.matchedPairs, "matching pair")}`); nums.matchedPairs = mt.matchedPairs; }
    if (mt.unmatchedLeft !== undefined) { bits.push(`${plural(mt.unmatchedLeft, "left row")} with no match ${j.type === "left" || j.type === "full" ? "kept with NULLs" : "dropped"}`); nums.unmatchedLeft = mt.unmatchedLeft; }
    if (mt.unmatchedRight !== undefined) { bits.push(`${plural(mt.unmatchedRight, "right row")} with no match ${j.type === "right" || j.type === "full" ? "kept with NULLs" : "dropped"}`); nums.unmatchedRight = mt.unmatchedRight; }
    if (bits.length) out.push(item(`${id}:counts`, "D-join-counts", `In this run: ${bits.join("; ")}.`, lab, [{ ...ref, stageId: st.id }], { nums, depth: 1 }));
    const fan = (mt.maxMatches !== undefined && mt.maxMatches > 1) || (mt.matchedPairs !== undefined && mt.leftRows !== undefined && j.type !== "right" && mt.matchedPairs > mt.leftRows);
    if (fan) {
      const n2: Record<string, number> = {};
      if (mt.maxMatches !== undefined) n2.maxMatches = mt.maxMatches;
      out.push(item(`${id}:fanout`, "D-join-fanout", `Some left rows match more than one right row${mt.maxMatches !== undefined ? ` (up to ${num(mt.maxMatches)})` : ""}, so they repeat once per match. A SUM or COUNT after this join counts each repeat.`, lab, [{ ...ref, stageId: st.id }], { nums: n2, depth: 1, tone: "warning" }));
    }
  }
}

function aggSentence(a: AggregateCall): string {
  const f = fn(a.fn);
  const call = code(a.call.text, 50);
  const filt = a.filter ? ` Only rows where ${code(a.filter.text, 40)} are included (FILTER).` : "";
  if (f === "count" && a.star) return `${call} counts every row of the group, NULLs included.${filt}`;
  if (f === "count") return `${call} counts the rows where the value is not NULL${a.distinct ? ", each different value once" : ""}.${filt}`;
  if (["sum", "avg", "min", "max"].includes(f)) return `${call} ${f === "sum" ? "adds" : f === "avg" ? "averages" : f === "min" ? "takes the smallest of" : "takes the largest of"} the non-NULL values of the group${a.distinct ? " (each different value once)" : ""}; over a group with no non-NULL value it gives NULL.${filt}`;
  return `${call} is computed once per group.${filt}`;
}

function windowSentences(w: WindowCall, sql: string): string[] {
  const f = fn(w.fn);
  const s = w.spec;
  const out: string[] = [];
  out.push(`${code(w.call.text, 60)}: ${s.partitionBy.length ? `rows are split into partitions by ${list(s.partitionBy.map((p) => code(p.text, 30)))}, and the function starts again in each partition` : "there is no PARTITION BY, so the window is all the rows of this step"}${s.orderBy.length ? `; inside the window, rows are taken in the order ${list(s.orderBy.map((k) => `${code(k.expr.text, 30)} ${k.direction === "desc" ? "descending" : "ascending"}`))} (this is the window's own order, not the query's ORDER BY)` : ""}.`);
  if (w.overAggregate) out.push("It is applied to the grouped rows: logically after GROUP BY and HAVING, so it sees one row per group.");
  if (f === "row_number") out.push("ROW_NUMBER gives every row a different number; rows that tie on the window order get numbers in no defined order.");
  else if (f === "rank") out.push("RANK gives tied rows the same number and then skips numbers.");
  else if (f === "dense_rank") out.push("DENSE_RANK gives tied rows the same number and does not skip.");
  else if (f === "lag" || f === "lead") out.push(`${f.toUpperCase()} reads the ${f === "lag" ? "previous" : "next"} row in the window order; for the ${f === "lag" ? "first" : "last"} row of each partition there is none, so it gives NULL${w.args.length >= 3 ? " (or the default you gave)" : ""}.`);
  else if (w.frameSensitive && !RANKING.has(f)) {
    if (s.frame.source === "default") out.push(s.orderBy.length ? "No frame is written, so PostgreSQL's default applies: from the start of the partition to the current row and the rows that tie with it on the window order. With ORDER BY this gives a running value; tied rows get the same value." : "No frame and no ORDER BY in the window, so every row sees the whole partition and gets the same value.");
    else if (s.frame.range) out.push(`The frame ${code(sql.slice(s.frame.range.start, s.frame.range.end), 60)} decides which rows of the partition each row's value is computed over.`);
  }
  return out;
}

function subqueryItems(x: Ctx, b: QueryBlock, out: ExplainItem[]) {
  const ref = { blockId: b.id, range: b.outerRange };
  const id = `D:sub:${b.id}`;
  const neg = b.predicate?.negated;
  const meaning: Record<string, string> = {
    "subquery-scalar": "it is used as one value: if it returns no row the value is NULL, and more than one row is an error.",
    "subquery-in": neg ? "NOT IN is true when the value is not in the list. If the list contains a NULL, NOT IN is never true (it is unknown), so such a row is removed." : "IN is true when the value is equal to one of the values in the list. A NULL in the list never matches.",
    "subquery-exists": `${neg ? "NOT EXISTS" : "EXISTS"} only asks whether the subquery returns at least one row; the selected columns do not matter.`,
    "subquery-any": `${(b.predicate?.quantifier ?? "any").toUpperCase()} compares the value with every value of the list.`,
    "subquery-from": "its rows are read like a table by the query around it.",
    lateral: "it can use columns of the FROM items before it.",
  };
  const m = meaning[b.kind];
  if (!m) return;
  out.push(item(id, `D-${b.kind}`, `${cap(x.label(b.id))}: ${m}`, "parsed", [ref]));
  if (b.outerRefs.length) {
    const refs = [...new Set(b.outerRefs.map((o) => o.ref.text))];
    out.push(item(`${id}:corr`, "D-correlated", `Logically, it is evaluated once per outer row, with ${list(refs.map((r) => code(r, 30)))} taking that row's value. That is the meaning; the Database plan shows whether PostgreSQL really runs it per row or turns it into a join.`, "parsed", [ref], { depth: 1 }));
    const evals = x.exec.perOuterRow(b.id);
    for (const st of evals) {
      const r = x.exec.result(st.id);
      if (!r || (r.status !== "ok" && r.status !== "capped") || !r.sample?.length) continue;
      const cols = r.columns.map((c) => c.name);
      const shown = r.sample.slice(0, 3);
      const n = st.perOuterRow?.sample ?? r.rowCount?.value ?? shown.length;
      out.push(item(`${id}:eval:${st.id}`, "D-correlated-sample", `For ${plural(n, "sampled outer row")}, the subquery gave (first ${num(shown.length)}): ${shown.map((row) => code(describeRow(cols, row), 90)).join("; ")}.`, st.label, [{ ...ref, stageId: st.id }], { nums: { sampled: n, shown: shown.length }, depth: 1 }));
    }
    const nullKeys = evals.map((s) => x.exec.metrics(s.id)).find((mm) => mm?.nulls);
    if (nullKeys?.nulls) {
      for (const [col, n] of Object.entries(nullKeys.nulls)) if (n > 0) out.push(item(`${id}:nullkey:${col}`, "D-correlated-nullkey", `${plural(n, "outer row")} ${n === 1 ? "has" : "have"} NULL in ${code(col, 30)}. For ${n === 1 ? "it" : "them"}, an equality with that column matches no inner row (NULL = NULL is not true), so the subquery finds nothing.`, nullKeys.label, [ref], { nums: { rows: n }, depth: 1, tone: "warning" }));
    }
    return;
  }
  // Uncorrelated: its own result, when it ran.
  const res = x.exec.blockResult(b.id);
  const c = x.exec.count(res);
  const r = res ? x.exec.result(res.id) : undefined;
  if (!c || !res) return;
  if (b.kind === "subquery-scalar") {
    const v = r?.sample?.[0]?.[0];
    const text = c.value === 0 ? "In this run it returned no row, so its value is NULL." : c.value === 1 && r?.sample?.length ? `In this run its value is ${code(v === null || v === undefined ? "NULL" : String(v), 40)}, the same for every row that uses it.` : `In this run it returned ${rowsText(c)}.`;
    out.push(item(`${id}:value`, "D-scalar-value", text, c.label, [{ ...ref, stageId: res.id }], { nums: { rows: c.value }, depth: 1 }));
  } else if (b.kind === "subquery-in" || b.kind === "subquery-any") {
    const nulls = x.exec.metrics(res.id)?.nulls;
    const nn = nulls ? Object.values(nulls).reduce((a, z) => a + z, 0) : undefined;
    out.push(item(`${id}:list`, "D-in-list", `In this run the list has ${rowsText(c, "value")}${nn !== undefined ? `, ${plural(nn, "NULL", "NULLs")} among them` : ""}.`, c.label, [{ ...ref, stageId: res.id }], { nums: { values: c.value, ...(nn !== undefined ? { nulls: nn } : {}) }, depth: 1, tone: neg && nn ? "warning" : undefined }));
  } else if (b.kind === "subquery-exists") {
    const truth = (c.value > 0) !== Boolean(neg);
    out.push(item(`${id}:rows`, "D-exists-rows", `In this run it returns ${rowsText(c)}, so ${neg ? "NOT EXISTS" : "EXISTS"} is ${truth ? "true" : "false"} for every outer row.`, c.label, [{ ...ref, stageId: res.id }], { nums: { rows: c.value }, depth: 1 }));
  } else {
    out.push(item(`${id}:rows`, "D-derived-rows", `In this run it produces ${rowsText(c)}.`, c.label, [{ ...ref, stageId: res.id }], { nums: { rows: c.value }, depth: 1 }));
  }
}

function recursiveItems(x: Ctx, b: QueryBlock, out: ExplainItem[]) {
  const iters = x.exec.stagesOf(b.id).filter((s) => s.step === "recursive-iteration").sort((p, q) => (p.iteration ?? 0) - (q.iteration ?? 0));
  const counted = iters.map((s) => ({ s, c: x.exec.count(s) })).filter((z) => z.c);
  if (!counted.length) return;
  out.push(item(`D:rec:${b.id}`, "D-recursive-iterations", `Recursive steps in this run: ${counted.map((z) => `step ${num(z.s.iteration ?? 0)} added ${rowsText(z.c!)}`).join("; ")}.`, counted.map((z) => z.c!.label).includes("derived") ? "derived" : "executed", counted.map((z) => ({ blockId: b.id, stageId: z.s.id })), { nums: Object.fromEntries(counted.flatMap((z, i) => [[`iter${i}`, z.s.iteration ?? 0], [`rows${i}`, z.c!.value]])), depth: 1 }));
}

export function specificsSection(x: Ctx): ExplainSection {
  const items: ExplainItem[] = [];
  for (const id of x.order) {
    const b = x.m.blocks[id];
    if (!b) continue;
    // Joins.
    let ji = 0;
    for (const c of b.clauses) if (c.detail.kind === "join") joinItems(x, b, c.detail.join, ji++, items);
    // Groups and aggregates.
    const g = b.clauses.find((c) => c.detail.kind === "group-by");
    const aggs = new Map<string, AggregateCall>();
    for (const c of b.clauses) {
      const d = c.detail as ClauseDetail;
      if (d.kind === "select") for (const it of d.items) for (const a of it.aggregates) aggs.set(a.call.key, a);
      if (d.kind === "having" || d.kind === "group-by") for (const a of d.aggregates) aggs.set(a.call.key, a);
    }
    if (g && g.detail.kind === "group-by") {
      const d = g.detail;
      const st = x.exec.stageOf(g);
      const mt = st ? x.exec.metrics(st.id) : undefined;
      const keys = d.grouping === "implicit" ? "all the rows (no GROUP BY)" : list(d.keys.map((k) => keyCode(b, k, 30)));
      let text = `Groups in the ${x.label(b.id)}: by ${keys}.`;
      if (d.grouping === "plain") text += " Rows whose key is NULL form one group together (GROUP BY treats NULLs as equal).";
      items.push(item(`D:group:${b.id}`, "D-group", text, "parsed", [{ blockId: b.id, clause: "group-by", range: g.range }]));
      if (mt?.groups) {
        const gr = mt.groups;
        const nums: Record<string, number> = { groups: gr.count };
        let t = `In this run: ${plural(gr.count, "group")}`;
        if (gr.minSize !== undefined && gr.maxSize !== undefined) { t += `, of ${num(gr.minSize)} to ${plural(gr.maxSize, "row")} each`; nums.minSize = gr.minSize; nums.maxSize = gr.maxSize; }
        if (gr.nullKeyRows) { t += `; ${plural(gr.nullKeyRows, "row")} with a NULL key share one group`; nums.nullKeyRows = gr.nullKeyRows; }
        items.push(item(`D:group:${b.id}:counts`, "D-group-counts", `${t}.`, mt.label, [{ blockId: b.id, stageId: st!.id }], { nums, depth: 1 }));
      }
    }
    [...aggs.values()].sort((p, q) => p.call.range.start - q.call.range.start).forEach((a, i) => items.push(item(`D:agg:${b.id}:${i}`, "D-aggregate", aggSentence(a), "parsed", [{ blockId: b.id, range: a.call.range }], { depth: 1 })));
    // Windows.
    const win = b.clauses.find((c) => c.detail.kind === "window");
    if (win && win.detail.kind === "window") {
      const st = x.exec.stageOf(win);
      const mt = st ? x.exec.metrics(st.id) : undefined;
      win.detail.calls.forEach((w, i) => {
        const ss = windowSentences(w, x.sql);
        items.push(item(`D:win:${b.id}:${i}`, "D-window", ss.join(" "), "parsed", [{ blockId: b.id, clause: "window", range: w.call.range }]));
      });
      if (mt?.partitions) {
        const p = mt.partitions;
        const nums: Record<string, number> = { partitions: p.count };
        let t = `In this run: ${plural(p.count, "partition")}`;
        if (p.minSize !== undefined && p.maxSize !== undefined) { t += ` of ${num(p.minSize)} to ${plural(p.maxSize, "row")}`; nums.minSize = p.minSize; nums.maxSize = p.maxSize; }
        if (p.ties) { t += `; ${plural(p.ties, "row")} tie with another row on the window order`; nums.ties = p.ties; }
        items.push(item(`D:win:${b.id}:counts`, "D-window-counts", `${t}.`, mt.label, [{ blockId: b.id, stageId: st!.id }], { nums, depth: 1 }));
      }
    }
    subqueryItems(x, b, items);
    if (b.cte?.recursive) recursiveItems(x, b, items);
  }
  if (!items.length) items.push(item("D:none", "D-none", "This query has no joins, groups, windows or subqueries to look at closely.", "parsed", []));
  return { id: "D", key: "specifics", title: "Joins, groups, windows and subqueries", items, status: "complete" };
}
