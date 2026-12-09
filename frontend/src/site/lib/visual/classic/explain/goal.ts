/**
 * Section A: what the question asks (the author's own words, quoted) and what the query asks for (read from its structure).
 * Nothing is paraphrased: the objective and the column descriptions are quoted verbatim, labelled "authored".
 */
import type { ClauseDetail, QueryBlock } from "../../../sqlviz/types";
import { code, item, list, plural, slice, type Ctx, keyCode } from "./context";
import type { DetailOf } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const detail = <K extends ClauseDetail["kind"]>(b: QueryBlock, kind: K) =>
  b.clauses.find((c) => c.detail.kind === kind)?.detail as DetailOf<K> | undefined;

export function goalSection(x: Ctx): ExplainSection {
  const items: ExplainItem[] = [];
  const q = x.q;
  if (q?.objective) items.push(item("A:objective", "A-01", `The question asks: ${q.objective}`, "authored", [], { quote: q.objective }));
  if (q?.expectedColumns.length) {
    items.push(item("A:columns", "A-02", `The result must have ${plural(q.expectedColumns.length, "column")}, as the question describes them:`, "authored", [], { nums: { columns: q.expectedColumns.length } }));
    q.expectedColumns.forEach((c, i) => {
      const quote = c.description;
      items.push(item(`A:column:${i}`, "A-02", `${code(c.name)}${quote ? `: ${quote}` : ""}`, "authored", [], { quote: quote || undefined, depth: 1 }));
    });
  }
  if (q) {
    if (q.sortRequired && q.orderBy.length) {
      items.push(item("A:order", "A-03", `Row order is checked: by ${q.orderBy.map((o) => `${code(o.column)} ${o.desc ? "descending" : "ascending"}`).join(", then ")}.`, "authored", []));
    } else if (q.sortRequired) {
      items.push(item("A:order", "A-03", "Row order is checked for this question.", "authored", []));
    } else {
      items.push(item("A:order", "A-03", "Row order is not checked: any order of the right rows is accepted.", "authored", []));
    }
  }

  // What the query itself asks for (parsed from the learner's text).
  const root = x.m.rootId ? x.m.blocks[x.m.rootId] : undefined;
  if (root) {
    const out = root.output;
    if (out && out.length) items.push(item("A:returns", "A-04", `Your query returns ${plural(out.length, "column")}: ${list(out.map((o) => code(o.name, 40)))}.`, "parsed", [{ blockId: root.id }], { nums: { columns: out.length } }));
    if (root.setOp) {
      items.push(item("A:shape", "A-04", `It combines the rows of two queries with ${code(`${root.setOp.op.toUpperCase()}${root.setOp.all ? " ALL" : ""}`)}.`, "parsed", [{ blockId: root.id }]));
    } else {
      const g = detail(root, "group-by");
      const where = detail(root, "where");
      const having = detail(root, "having");
      const parts: string[] = [];
      if (g && g.grouping === "implicit") parts.push("one row of aggregates over all the rows that pass its filters");
      else if (g) parts.push(`one row per group of ${list(g.keys.map((k) => keyCode(root, k, 40)))}`);
      else parts.push(where ? "one row per row of FROM that passes its filters" : "one row per row that FROM produces");
      if (where) parts.push(`keeping rows where ${code(where.predicate.text, 70)}`);
      if (having) parts.push(`keeping groups where ${code(having.predicate.text, 70)}`);
      items.push(item("A:grain", "A-05", `It asks for ${parts.join(", ")}.`, "parsed", [{ blockId: root.id }]));
      const lim = detail(root, "limit");
      const order = detail(root, "order-by");
      if (order) items.push(item("A:sorted", "A-05", `Rows are sorted by ${list(order.keys.map((k) => `${keyCode(root, k, 40)} ${k.direction === "desc" ? "descending" : "ascending"}`))}${lim?.literal !== undefined && lim?.literal !== null ? `, and at most ${plural(lim.literal, "row")} are kept` : ""}.`, "parsed", [{ blockId: root.id }], lim?.literal != null ? { nums: { limit: lim.literal } } : {}));
      else if (lim) items.push(item("A:limit", "A-05", `At most ${lim.literal !== null ? plural(lim.literal, "row") : code(slice(x.sql, lim.value?.range), 30) + " rows"} are kept, with no ORDER BY to say which.`, "parsed", [{ blockId: root.id }], lim.literal !== null ? { nums: { limit: lim.literal } } : {}));
    }
    // Columns compared with the question's expected columns (names only; the grader decides correctness).
    if (q?.expectedColumns.length && out && out.length) {
      const want = q.expectedColumns.map((c) => c.name.toLowerCase());
      const have = out.map((o) => o.name.toLowerCase());
      const missing = q.expectedColumns.filter((c) => !have.includes(c.name.toLowerCase())).map((c) => c.name);
      const extra = out.filter((o) => !want.includes(o.name.toLowerCase())).map((o) => o.name);
      if (!missing.length && !extra.length) {
        const same = want.join("\u0000") === have.join("\u0000");
        items.push(item("A:columns-match", "A-06", same ? "Your column names match the expected columns, in the same order." : `Your column names match the expected ones, but in a different order (expected: ${list(q.expectedColumns.map((c) => code(c.name, 30)))}).`, "parsed", [{ blockId: root.id }], { tone: same ? "positive" : "warning" }));
      } else {
        const bits = [missing.length ? `missing ${list(missing.map((n) => code(n, 30)))}` : "", extra.length ? `not expected: ${list(extra.map((n) => code(n, 30)))}` : ""].filter(Boolean);
        items.push(item("A:columns-diff", "A-06", `Compared with the expected columns: ${bits.join("; ")}. Names are compared case-insensitively; use AS to rename.`, "parsed", [{ blockId: root.id }], { tone: "warning" }));
      }
    }
  }
  const status = !items.length ? "unavailable" : q ? "complete" : "partial";
  return { id: "A", key: "goal", title: "What is being asked", items, status, reason: q ? undefined : "No question is attached, so only the query's own structure is described." };
}

