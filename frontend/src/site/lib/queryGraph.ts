/**
 * Diagrams from a user's SQL, built from a real PostgreSQL AST (pgsql-ast-parser).
 *
 * - Flow: the LOGICAL order SQL is defined to evaluate (FROM/JOIN → WHERE → GROUP BY → HAVING →
 *   window → SELECT → DISTINCT → ORDER BY → LIMIT). It is not the physical plan; the Plan view
 *   (EXPLAIN) shows what PostgreSQL actually runs.
 * - Relationships: the tables the statement reads, their aliases, and each join's type and column
 *   pairs.
 * Labels are sliced from the user's own text (parser locations), not regenerated SQL.
 * If the parser can't read the statement, the result is { ok: false } and no diagram is drawn.
 */

type Ast = Record<string, unknown> & { type?: string; _location?: { start: number; end: number } };

export type FlowKind = "cte" | "source" | "subquery" | "join" | "where" | "group" | "having" | "window" | "select" | "distinct" | "order" | "limit" | "setop" | "branch" | "result";
export interface FlowNode {
  id: string; kind: FlowKind; title: string; detail: string[];
  /** Character range of the clause in the (trimmed, semicolon-free) query text, when known. */
  range?: [number, number];
}
export interface FlowEdge { from: string; to: string; label?: string }
export interface FlowGraph { nodes: FlowNode[]; edges: FlowEdge[] }

export interface RelTable { name: string; aliases: string[]; cte: boolean }
export interface RelJoin { left: string; right: string; type: string; on: string; pairs: { left: string; right: string }[] }
export interface RelGraph { tables: RelTable[]; joins: RelJoin[] }

export type GraphResult =
  | { ok: true; flow: FlowGraph; rel: RelGraph; statement: string; notes: string[] }
  | { ok: false; reason: string };

const AGG = new Set(["count", "sum", "avg", "min", "max", "string_agg", "array_agg", "json_agg", "jsonb_agg", "bool_and", "bool_or", "every", "stddev", "stddev_pop", "stddev_samp", "variance", "var_pop", "var_samp", "percentile_cont", "percentile_disc", "mode"]);
const SETOP = /^(union|union all|intersect|intersect all|except|except all)$/;

function walk(node: unknown, fn: (n: Ast) => boolean | void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((x) => walk(x, fn));
  const n = node as Ast;
  if (typeof n.type === "string" && fn(n) === false) return;
  for (const [k, v] of Object.entries(n)) if (k !== "_location" && v && typeof v === "object") walk(v, fn);
}

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function buildGraphs(sql: string): Promise<GraphResult> {
  const text = sql.replace(/;\s*$/, "").trim();
  if (!text) return { ok: false, reason: "Write a query to see its diagram." };
  let stmts: Ast[];
  try {
    const { parse } = await import("pgsql-ast-parser");
    stmts = parse(text, { locationTracking: true }) as unknown as Ast[];
  } catch (e) {
    // The older parser cannot read INTERSECT, EXCEPT, window frames, named windows or HAVING without GROUP BY (VZ-F):
    // PostgreSQL's own grammar (the structure analyzer) draws those.
    const viaPg = await graphsFromAnalysis(text);
    if (viaPg) return viaPg;
    return { ok: false, reason: `The SQL parser couldn't read this statement, so no diagram is drawn (${(e as Error).message.split("\n")[0].slice(0, 120)}).` };
  }
  if (stmts.length !== 1) return { ok: false, reason: "Diagrams work on one statement at a time." };
  // Set operations: the older parser hangs a trailing ORDER BY / LIMIT on the last branch although it applies to the whole
  // result, and nests mixed operators wrongly. The analyzer reads them as PostgreSQL does.
  const top = stmts[0].type === "with" || stmts[0].type === "with recursive" ? (stmts[0].in as Ast) : stmts[0];
  if (SETOP.test(String(top?.type))) {
    const viaPg = await graphsFromAnalysis(text);
    if (viaPg) return viaPg;
  }
  const src = (n: unknown) => {
    const loc = (n as Ast | undefined)?._location;
    return loc ? text.slice(loc.start, loc.end).replace(/\s+/g, " ").trim() : "";
  };

  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const notes: string[] = [];
  const tables = new Map<string, RelTable>();
  const joins: RelJoin[] = [];
  let seq = 0;
  /** Span from the start of the first AST node to the end of the last one (all from `text`). */
  const span = (...ns: unknown[]): [number, number] | undefined => {
    const locs = ns.flat(2).map((n) => (n as Ast | undefined)?._location).filter((l): l is { start: number; end: number } => !!l);
    return locs.length ? [Math.min(...locs.map((l) => l.start)), Math.max(...locs.map((l) => l.end))] : undefined;
  };
  const add = (kind: FlowKind, title: string, detail: string[] = [], range?: [number, number]) => {
    const id = `${kind}-${seq++}`;
    nodes.push({ id, kind, title, detail, ...(range ? { range } : {}) });
    return id;
  };
  const link = (from: string, to: string, label?: string) => edges.push({ from, to, label });
  const noteTable = (name: string, alias: string | undefined, cte: boolean) => {
    const t = tables.get(name) ?? { name, aliases: [], cte };
    if (alias && alias !== name && !t.aliases.includes(alias)) t.aliases.push(alias);
    tables.set(name, t);
  };

  let root = stmts[0];
  const cteNames = new Set<string>();
  const cteNodes = new Map<string, string>();
  if (root.type === "with" || root.type === "with recursive") {
    for (const b of (root.bind as Ast[]) ?? []) {
      const name = String((b.alias as Ast).name).toLowerCase();
      cteNames.add(name);
    }
    for (const b of (root.bind as Ast[]) ?? []) {
      const name = String((b.alias as Ast).name).toLowerCase();
      const reads: string[] = [];
      walk(b.statement, (n) => { if (n.type === "table") reads.push(String((n.name as Ast).name).toLowerCase()); });
      const id = add("cte", `CTE ${name}`, [root.type === "with recursive" && reads.includes(name) ? "recursive" : "", `reads: ${[...new Set(reads)].join(", ") || "—"}`, clip(src(b.statement), 120)].filter(Boolean), span(b.statement));
      cteNodes.set(name, id);
      noteTable(name, undefined, true);
      for (const r of new Set(reads)) {
        if (cteNodes.has(r) && r !== name) link(cteNodes.get(r)!, id, "feeds");
        else if (!cteNames.has(r)) noteTable(r, undefined, false);
      }
      // Joins inside the CTE still matter for the relationship view.
      walk(b.statement, (n) => { if (n.type === "select") { collectJoins(n); return false; } });
    }
    root = root.in as Ast;
  }

  /** Relationship view: joins and their column pairs, resolving aliases to table names. */
  function collectJoins(sel: Ast) {
    const alias = new Map<string, string>();
    const from = (sel.from as Ast[] | undefined) ?? [];
    for (const f of from) {
      if (f.type === "table") {
        const nm = String((f.name as Ast).name).toLowerCase();
        const al = (f.name as Ast).alias ? String((f.name as Ast).alias).toLowerCase() : undefined;
        alias.set(al ?? nm, nm);
        alias.set(nm, nm);
        noteTable(nm, al, cteNames.has(nm));
      } else if (f.alias) alias.set(String(f.alias).toLowerCase(), `(subquery ${String(f.alias)})`);
    }
    let prev = from[0] ? (from[0].type === "table" ? String((from[0].name as Ast).name).toLowerCase() : `(subquery ${String(from[0].alias ?? "")})`) : "";
    for (const f of from.slice(1)) {
      const right = f.type === "table" ? String((f.name as Ast).name).toLowerCase() : `(subquery ${String(f.alias ?? "")})`;
      const j = f.join as Ast | undefined;
      const pairs: { left: string; right: string }[] = [];
      walk(j?.on, (n) => {
        if (n.type === "binary" && n.op === "=" && (n.left as Ast).type === "ref" && (n.right as Ast).type === "ref") {
          const side = (r: Ast) => `${alias.get(String((r.table as Ast | undefined)?.name ?? "").toLowerCase()) ?? String((r.table as Ast | undefined)?.name ?? "?")}.${String(r.name)}`;
          pairs.push({ left: side(n.left as Ast), right: side(n.right as Ast) });
        }
      });
      const on = j?.on ? src(j.on) : j?.using ? `USING (${((j.using as Ast[]) ?? []).map((u) => String(u.name)).join(", ")})` : "";
      // The edge joins the newly joined table to the table its condition compares it with
      // (the first pair side that isn't the joined table), else to the previous table.
      const other = pairs.flatMap((p) => [p.left, p.right]).map((c) => c.split(".")[0]).find((t) => t !== right) ?? prev;
      joins.push({ left: other, right, type: j ? String(j.type) : "CROSS JOIN (comma)", on, pairs });
      prev = right;
    }
  }

  /** Flow for one SELECT; returns the id of its last node. */
  function selectFlow(sel: Ast, label = ""): string {
    collectJoins(sel);
    const from = (sel.from as Ast[] | undefined) ?? [];
    let last = "";
    from.forEach((f, i) => {
      let sid: string;
      if (f.type === "table") {
        const nm = String((f.name as Ast).name);
        const al = (f.name as Ast).alias ? String((f.name as Ast).alias) : undefined;
        sid = add("source", nm, [al ? `alias ${al}` : "", cteNames.has(nm.toLowerCase()) ? "from CTE" : "table"].filter(Boolean), span(f.name ?? f));
        const c = cteNodes.get(nm.toLowerCase());
        if (c) link(c, sid, "reads");
      } else {
        sid = add("subquery", `Subquery ${f.alias ? String(f.alias) : ""}`.trim(), [clip(src(f.statement ?? f), 120)], span(f.statement ?? f));
      }
      const j = f.join as Ast | undefined;
      if (i === 0) last = sid;
      else {
        const jid = add("join", j ? String(j.type) : "CROSS JOIN", [j?.on ? `ON ${clip(src(j.on), 110)}` : j?.using ? `USING (${((j.using as Ast[]) ?? []).map((u) => String(u.name)).join(", ")})` : "no condition (Cartesian product)"], span(f, j?.on));
        link(last, jid);
        link(sid, jid);
        last = jid;
      }
    });
    if (!from.length) last = add("source", "No FROM", ["constant expressions only"]);

    const subqueriesIn = (n: unknown) => {
      let k = 0;
      walk(n, (x) => { if (x.type === "select" || SETOP.test(String(x.type))) { k++; return false; } });
      return k;
    };
    if (sel.where) {
      const sq = subqueriesIn(sel.where);
      const w = add("where", "WHERE", [clip(src(sel.where), 120), sq ? `${sq} subquery${sq > 1 ? "ies" : ""} inside` : ""].filter(Boolean), span(sel.where));
      link(last, w, "rows");
      last = w;
    }
    const cols = (sel.columns as Ast[] | undefined) ?? [];
    const aggs: string[] = [];
    const wins: string[] = [];
    walk([cols, sel.having, sel.orderBy], (n) => {
      if (n.type === "call") {
        const fn = String((n.function as Ast).name).toLowerCase();
        if (n.over) wins.push(clip(src(n), 90));
        else if (AGG.has(fn)) aggs.push(clip(src(n), 60));
      }
      if (n.type === "select") return false;
    });
    if ((sel.groupBy as Ast[] | undefined)?.length || (aggs.length && !wins.length)) {
      const g = add("group", (sel.groupBy as Ast[] | undefined)?.length ? "GROUP BY" : "Aggregate (one group)", [
        (sel.groupBy as Ast[] | undefined)?.length ? `by ${(sel.groupBy as Ast[]).map(src).join(", ")}` : "",
        aggs.length ? `aggregates: ${[...new Set(aggs)].join(", ")}` : "",
      ].filter(Boolean), span(sel.groupBy ?? []));
      link(last, g, "rows");
      last = g;
    }
    if (sel.having) {
      const h = add("having", "HAVING", [clip(src(sel.having), 120)], span(sel.having));
      link(last, h, "groups");
      last = h;
    }
    if (wins.length) {
      const w = add("window", "Window functions", [...new Set(wins)]);
      link(last, w);
      last = w;
    }
    const sq = subqueriesIn(cols);
    const s = add("select", label ? `SELECT ${label}` : "SELECT", [clip(cols.map((c) => src(c)).join(", "), 140), sq ? `${sq} scalar subquer${sq > 1 ? "ies" : "y"}` : ""].filter(Boolean), span(cols));
    link(last, s);
    last = s;
    if (sel.distinct) {
      const d = add("distinct", sel.distinct === "distinct" ? "DISTINCT" : "DISTINCT ON", [Array.isArray(sel.distinct) ? (sel.distinct as Ast[]).map(src).join(", ") : "remove duplicate rows"]);
      link(last, d);
      last = d;
    }
    last = tail(sel, last);
    return last;
  }

  function tail(n: Ast, last: string): string {
    if ((n.orderBy as Ast[] | undefined)?.length) {
      const o = add("order", "ORDER BY", [(n.orderBy as Ast[]).map((x) => `${src(x.by)}${x.order ? ` ${String(x.order)}` : ""}`).join(", ")], span((n.orderBy as Ast[]).map((x) => x.by)));
      link(last, o);
      last = o;
    }
    const lim = n.limit as Ast | undefined;
    if (lim && (lim.limit || lim.offset)) {
      const l = add("limit", "LIMIT / OFFSET", [lim.limit ? `limit ${src(lim.limit)}` : "", lim.offset ? `offset ${src(lim.offset)}` : ""].filter(Boolean), span(lim.limit, lim.offset));
      link(last, l);
      last = l;
    }
    return last;
  }

  let end: string;
  let statement: string;
  if (root.type === "select") {
    end = selectFlow(root);
    statement = "SELECT";
  } else if (SETOP.test(String(root.type))) {
    const branches: { op: string; n: Ast }[] = [];
    const flatten = (n: Ast, op: string) => {
      if (SETOP.test(String(n.type))) { flatten(n.left as Ast, op); flatten(n.right as Ast, String(n.type).toUpperCase()); }
      else branches.push({ op, n });
    };
    flatten(root, "");
    const ends = branches.map((b, i) => (b.n.type === "select" ? selectFlow(b.n, `branch ${i + 1}`) : add("branch", `Branch ${i + 1}`, [clip(src(b.n), 100)])));
    const ops = [...new Set(branches.slice(1).map((b) => b.op))];
    const s = add("setop", ops.join(" / "), [`${branches.length} branches combined`, ops.some((o) => !o.endsWith("ALL")) ? "duplicates removed" : "duplicates kept"]);
    ends.forEach((e) => link(e, s));
    end = tail(root, s);
    statement = "Set operation";
  } else {
    return { ok: false, reason: `Diagrams cover SELECT queries (with CTEs, joins, subqueries and set operations). This is a ${String(root.type).toUpperCase()} statement.` };
  }
  const r = add("result", "Result", []);
  link(end, r);
  if (cteNodes.size) statement = `WITH ${cteNodes.size} CTE${cteNodes.size > 1 ? "s" : ""} + ${statement}`;
  notes.push("Logical order: how SQL is defined to evaluate the clauses. PostgreSQL may run it differently; see the Plan view for the physical plan.");
  return { ok: true, flow: { nodes, edges }, rel: { tables: [...tables.values()], joins }, statement, notes };
}

/* ───────────── PostgreSQL-grammar diagram (structure analyzer, libpg-query) ───────────── */

type Analysis = import("./sqlviz/types").QueryAnalysis;
type Block = import("./sqlviz/types").QueryBlock;
type Range = import("./sqlviz/types").SourceRange;

/**
 * The same diagrams built from the structure analyzer (PostgreSQL's own parser), for statements the older parser cannot read
 * and for set operations. null when the analyzer cannot read it either: the caller then refuses as before.
 */
export async function graphsFromAnalysis(text: string): Promise<GraphResult | null> {
  let a: Analysis;
  try {
    const { analyzeSql } = await import("./sqlviz/analyze");
    a = await analyzeSql(text);
  } catch {
    return null;
  }
  if (a.status === "error" || a.status === "unsupported" || !a.rootId || a.statements.length !== 1) return null;
  const blocks = a.blocks;
  const root = blocks[a.rootId];
  if (!root) return null;
  const at = (r: Range | undefined | null) => (r ? text.slice(r.start, r.end).replace(/\s+/g, " ").trim() : "");
  const rg = (r: Range | undefined | null): [number, number] | undefined => (r ? [r.start, r.end] : undefined);
  const clauseOf = (b: Block, kind: string) => b.clauses.find((c) => c.kind === kind);

  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const tables = new Map<string, RelTable>();
  const joins: RelJoin[] = [];
  let seq = 0;
  const add = (kind: FlowKind, title: string, detail: string[] = [], range?: [number, number]) => {
    const id = `${kind}-${seq++}`;
    nodes.push({ id, kind, title, detail: detail.filter(Boolean), ...(range ? { range } : {}) });
    return id;
  };
  const link = (from: string, to: string, label?: string) => edges.push({ from, to, label });
  const noteTable = (name: string, alias: string | undefined, cte: boolean) => {
    const t = tables.get(name) ?? { name, aliases: [], cte };
    if (alias && alias !== name && !t.aliases.includes(alias)) t.aliases.push(alias);
    tables.set(name, t);
  };
  const subtree = (id: string): Block[] => {
    const out: Block[] = [];
    const walkB = (x: string) => { const b = blocks[x]; if (!b) return; out.push(b); b.childIds.forEach(walkB); };
    walkB(id);
    return out;
  };

  // CTEs of the main query, in WITH-list order.
  const w = clauseOf(root, "with");
  const ctes = w && w.detail.kind === "with" ? w.detail.cteIds.map((id) => blocks[id]).filter(Boolean).sort((x, y) => (x.cte?.index ?? 0) - (y.cte?.index ?? 0)) : [];
  const cteNode = new Map<string, string>();
  for (const c of ctes) {
    const inside = subtree(c.id);
    const readsCte = [...new Set(inside.flatMap((b) => b.ctesRead))].map((id) => blocks[id]).filter(Boolean);
    const names = [...new Set([...readsCte.map((x) => x.name ?? ""), ...inside.flatMap((b) => b.tablesRead)])].filter(Boolean);
    const id = add("cte", `CTE ${c.name ?? ""}`, [c.cte?.recursive ? "recursive" : "", `reads: ${names.join(", ") || "—"}`, clip(at(c.range), 120)], rg(c.range));
    cteNode.set(c.id, id);
    noteTable((c.name ?? "").toLowerCase(), undefined, true);
    for (const r of readsCte) if (r.id !== c.id && cteNode.has(r.id)) link(cteNode.get(r.id)!, id, "feeds");
    for (const b of inside) collect(b);
  }

  /** Relationship view for one block: tables, aliases and joins with their column pairs. */
  function collect(b: Block) {
    const alias = new Map<string, string>();
    const nameOf = (i: number) => {
      const f = b.fromItems[i];
      return f.source.kind === "table" ? f.source.name.toLowerCase() : `(subquery ${f.alias})`;
    };
    b.fromItems.forEach((f, i) => {
      alias.set(f.alias.toLowerCase(), nameOf(i));
      if (f.source.kind === "table") { alias.set(f.source.name.toLowerCase(), nameOf(i)); noteTable(f.source.name.toLowerCase(), f.alias.toLowerCase(), Boolean(f.source.cteId)); }
    });
    let prev = b.fromItems[0] ? nameOf(0) : "";
    b.fromItems.slice(1).forEach((f, k) => {
      const right = nameOf(k + 1);
      const j = f.join;
      const cond = j?.condition;
      const on = cond?.kind === "on" ? at(cond.expr.range) : cond?.kind === "using" ? `USING (${cond.columns.join(", ")})` : "";
      const pairs: { left: string; right: string }[] = [];
      for (const m of (cond?.kind === "on" ? on : "").matchAll(/([A-Za-z_][\w$]*)\.([A-Za-z_][\w$]*)\s*=\s*([A-Za-z_][\w$]*)\.([A-Za-z_][\w$]*)/g)) {
        pairs.push({ left: `${alias.get(m[1].toLowerCase()) ?? m[1]}.${m[2]}`, right: `${alias.get(m[3].toLowerCase()) ?? m[3]}.${m[4]}` });
      }
      const other = pairs.flatMap((p) => [p.left, p.right]).map((c) => c.split(".")[0]).find((t) => t !== right) ?? prev;
      joins.push({ left: other, right, type: j ? `${j.natural ? "NATURAL " : ""}${j.type.toUpperCase()} JOIN` : "CROSS JOIN (comma)", on, pairs });
      prev = right;
    });
  }

  let branchNo = 0;
  /** Flow for one SELECT block; returns its last node. */
  function selectFlow(b: Block, label = ""): string {
    collect(b);
    let last = "";
    b.fromItems.forEach((f, i) => {
      let sid: string;
      if (f.source.kind === "table") {
        sid = add("source", f.source.name, [f.alias !== f.source.name ? `alias ${f.alias}` : "", f.source.cteId ? "from CTE" : "table"], rg(f.range));
        const c = f.source.cteId ? cteNode.get(f.source.cteId) : undefined;
        if (c) link(c, sid, "reads");
      } else if (f.source.kind === "function") {
        sid = add("source", clip(at(f.source.call.range), 60), [`alias ${f.alias}`, "set-returning function"], rg(f.range));
      } else {
        const inner = blocks[f.source.blockId];
        sid = add("subquery", `Subquery ${f.alias ?? ""}`.trim(), [clip(at(inner?.range ?? f.range), 120)], rg(inner?.range ?? f.range));
      }
      if (i === 0) { last = sid; return; }
      const j = f.join;
      const cond = j?.condition;
      const title = j ? `${j.natural ? "NATURAL " : ""}${j.type.toUpperCase()} JOIN` : "CROSS JOIN";
      const detail = cond?.kind === "on" ? `ON ${clip(at(cond.expr.range), 110)}` : cond?.kind === "using" ? `USING (${cond.columns.join(", ")})` : cond?.kind === "natural" ? "columns with the same name" : j ? "no condition (Cartesian product)" : "comma: no condition (Cartesian product)";
      const jid = add("join", title, [detail], rg(j?.range ?? f.range));
      link(last, jid);
      link(sid, jid);
      last = jid;
    });
    if (!b.fromItems.length) last = add("source", "No FROM", ["constant expressions only"]);
    const subIn = (clause: string) => b.childIds.filter((id) => blocks[id]?.context.clause === clause).length;
    const where = clauseOf(b, "where");
    if (where && where.detail.kind === "where") {
      const sq = subIn("where");
      const id = add("where", "WHERE", [clip(at(where.detail.predicate.range), 120), sq ? `${sq} subquer${sq > 1 ? "ies" : "y"} inside` : ""], rg(where.bodyRange));
      link(last, id, "rows");
      last = id;
    }
    const g = clauseOf(b, "group-by");
    if (g && g.detail.kind === "group-by") {
      const aggs = [...new Set(g.detail.aggregates.map((x) => clip(at(x.call.range), 60)))];
      const id = add("group", g.implicit ? "Aggregate (one group)" : "GROUP BY", [g.implicit ? "" : `by ${at(g.bodyRange)}`, aggs.length ? `aggregates: ${aggs.join(", ")}` : ""], rg(g.bodyRange));
      link(last, id, "rows");
      last = id;
    }
    const h = clauseOf(b, "having");
    if (h && h.detail.kind === "having") {
      const id = add("having", "HAVING", [clip(at(h.detail.predicate.range), 120)], rg(h.bodyRange));
      link(last, id, "groups");
      last = id;
    }
    const win = clauseOf(b, "window");
    if (win && win.detail.kind === "window") {
      const calls = [...new Set(win.detail.calls.map((x) => clip(at(x.call.range), 90)))];
      const named = win.detail.named.map((n) => clip(at(n.range), 90));
      const frames = [...new Set(win.detail.calls.filter((x) => x.spec.frame.source === "explicit" && x.spec.frame.range).map((x) => `frame: ${clip(at(x.spec.frame.range), 60)}`))];
      const id = add("window", "Window functions", [...calls, ...(named.length ? [`WINDOW ${named.join(", ")}`] : []), ...frames], rg(win.bodyRange));
      link(last, id);
      last = id;
    }
    const sel = clauseOf(b, "select");
    const sq = subIn("select");
    const sid = add("select", label ? `SELECT ${label}` : "SELECT", [clip(at(sel?.bodyRange), 140), sq ? `${sq} scalar subquer${sq > 1 ? "ies" : "y"}` : ""], rg(sel && sel.detail.kind === "select" && sel.detail.items.length ? { start: sel.detail.items[0].range.start, end: sel.detail.items[sel.detail.items.length - 1].range.end } : sel?.bodyRange));
    link(last, sid);
    last = sid;
    const d = clauseOf(b, "distinct") ?? clauseOf(b, "distinct-on");
    if (d) {
      const id = add("distinct", d.kind === "distinct" ? "DISTINCT" : "DISTINCT ON", [d.detail.kind === "distinct-on" ? d.detail.keys.map((k) => at(k.range)).join(", ") : "remove duplicate rows"]);
      link(last, id);
      last = id;
    }
    return tail(b, last);
  }

  function tail(b: Block, last: string): string {
    const o = clauseOf(b, "order-by");
    if (o && o.detail.kind === "order-by") {
      const id = add("order", "ORDER BY", [at(o.bodyRange)], rg(o.bodyRange));
      link(last, id);
      last = id;
    }
    const lim = clauseOf(b, "limit") ?? clauseOf(b, "fetch");
    const off = clauseOf(b, "offset");
    if (lim || off) {
      const parts = [lim ? `${lim.kind === "fetch" ? "fetch" : "limit"} ${at(lim.bodyRange)}` : "", off ? `offset ${at(off.bodyRange)}` : ""];
      const rs = [lim?.bodyRange, off?.bodyRange].filter((r): r is Range => Boolean(r));
      const id = add("limit", "LIMIT / OFFSET", parts, rs.length ? [Math.min(...rs.map((r) => r.start)), Math.max(...rs.map((r) => r.end))] : undefined);
      link(last, id);
      last = id;
    }
    return last;
  }

  /** A set-operation node: both inputs first (inner operations before outer ones), then the operation. */
  function setFlow(b: Block): string {
    const so = b.setOp!;
    const side = (id: string) => {
      const x = blocks[id];
      if (!x) return add("branch", "Branch", []);
      if (x.setOp) return setFlow(x);
      if (x.shape === "setop") { const inner = x.childIds.map((c) => blocks[c]).find((c) => c?.kind === "setop" && c.setOp); return inner ? tail(x, setFlow(inner)) : add("branch", "Branch", [clip(at(x.range), 100)], rg(x.range)); }
      if (x.shape === "select") return selectFlow(x, `branch ${++branchNo}`);
      return add("branch", `Branch ${++branchNo}`, [clip(at(x.range), 100)], rg(x.range));
    };
    const l = side(so.leftId);
    const r = side(so.rightId);
    const name = `${so.op.toUpperCase()}${so.all ? " ALL" : ""}`;
    const rule = so.op === "union" ? (so.all ? "duplicates kept" : "duplicates removed") : so.op === "intersect" ? `rows found in both inputs${so.all ? " (copies kept)" : ""}` : `rows of the left input not in the right${so.all ? " (copies counted)" : ""}`;
    const id = add("setop", name, ["2 inputs combined", rule], rg(so.keywordRange));
    link(l, id);
    link(r, id);
    return id;
  }

  let end: string;
  let statement: string;
  if (root.shape === "select") {
    end = selectFlow(root);
    statement = "SELECT";
  } else if (root.shape === "setop") {
    const node = root.setOp ? root : root.childIds.map((c) => blocks[c]).find((c) => c?.kind === "setop" && c.setOp);
    if (!node) return null;
    // ORDER BY / LIMIT written after the last input apply to the whole result: drawn after the set operation.
    end = tail(root, setFlow(node));
    statement = "Set operation";
  } else {
    return null;
  }
  link(end, add("result", "Result", []));
  if (ctes.length) statement = `WITH ${ctes.length} CTE${ctes.length > 1 ? "s" : ""} + ${statement}`;
  const notes = ["Logical order: how SQL is defined to evaluate the clauses. PostgreSQL may run it differently; see the Plan view for the physical plan."];
  return { ok: true, flow: { nodes, edges }, rel: { tables: [...tables.values()], joins }, statement, notes };
}
