/**
 * Pipeline model for the Project Lab (Phase 4, agent L). Pure functions, no DOM.
 *
 * Where the data comes from: every project's Markdown has an "Architecture" section with a mermaid `flowchart LR` that is the
 * project's own data flow (source, steps, tables, deliverable). `parseFlow` reads that diagram out of `project.body`, so the
 * nodes and edges are the project's real ones, not invented. `kindOf` classifies each node from its position in the graph
 * (nothing feeds it: source; nothing leaves it: serve or store) and from the names it uses (staging, dim_, fact_, mart_ ...).
 * `relatedTasks` links a node to the tasks that mention it by identifier or by two or more of its significant words.
 * If a project has no diagram, `fallbackFlow` builds an honest overview from the task list and says so (`origin: "tasks"`).
 */
import type { PipelineKind } from "../anim/PipelineNode";

export interface FlowNode { id: string; label: string }
export interface FlowEdge { from: string; to: string }
export interface Flow { nodes: FlowNode[]; edges: FlowEdge[]; origin: "diagram" | "tasks" }

const FENCE = /```mermaid\s*\n([\s\S]*?)```/;
/** `id["Label"]`, `id[Label]`, `id("Label")` or a bare `id`. */
const NODE_REF = /^\s*([A-Za-z_][\w]*)\s*(?:\[\s*"?([^\]"]*)"?\s*\]|\(\s*"?([^)"]*)"?\s*\))?\s*$/;
const ARROW = /\s*(?:-->|---|-\.->|==>)\s*(?:\|[^|]*\|\s*)?/;

/** Read the first mermaid flowchart of a Markdown body. Returns null when there is none or it has no edge. */
export function parseFlow(body: string): Flow | null {
  const m = FENCE.exec(body);
  if (!m) return null;
  const labels = new Map<string, string>();
  const order: string[] = [];
  const edges: FlowEdge[] = [];
  const seen = (id: string, label?: string) => {
    if (!labels.has(id)) { labels.set(id, label?.trim() || id); order.push(id); }
    else if (label?.trim()) labels.set(id, label.trim());
  };
  for (const raw of m[1].split("\n")) {
    const line = raw.trim();
    if (!line || /^(flowchart|graph|%%|subgraph|end\b|classDef|class\s|style\s|linkStyle)/i.test(line)) continue;
    const ids: string[] = [];
    for (const part of line.split(ARROW)) {
      const ref = NODE_REF.exec(part);
      if (!ref) return null; // a syntax this reader does not know: fall back rather than draw a wrong graph
      const id = ref[1];
      seen(id, ref[2] ?? ref[3]);
      ids.push(id);
    }
    for (let i = 1; i < ids.length; i++) if (!edges.some((e) => e.from === ids[i - 1] && e.to === ids[i])) edges.push({ from: ids[i - 1], to: ids[i] });
  }
  if (!edges.length) return null;
  return { nodes: order.map((id) => ({ id, label: labels.get(id)! })), edges, origin: "diagram" };
}

/** An overview built from the task list when a project has no diagram: dataset, then each task in order, then the deliverable. */
export function fallbackFlow(dataset: string, tasks: { id: string; title: string }[]): Flow {
  const nodes: FlowNode[] = [{ id: "dataset", label: `Dataset: ${dataset}` }, ...tasks.map((t) => ({ id: `t-${t.id}`, label: t.title })), { id: "deliverable", label: "Deliverable" }];
  return { nodes, edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })), origin: "tasks" };
}

/** The flow of a project: its own diagram when it has one, otherwise the task overview. */
export function projectFlow(p: { body: string; dataset: string; tasks: { id: string; title: string }[] }): Flow {
  return parseFlow(p.body) ?? fallbackFlow(p.dataset, p.tasks);
}

// ── Graph structure ─────────────────────────────────────────────────────
/** Edges that close a loop (found by depth-first search from the sources). They are drawn underneath, not as forward edges. */
export function backEdges(flow: Flow): Set<string> {
  const out = new Map<string, string[]>();
  const indeg = new Map<string, number>(flow.nodes.map((n) => [n.id, 0]));
  for (const e of flow.edges) { (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e.to); indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1); }
  const state = new Map<string, 1 | 2>();
  const back = new Set<string>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const to of out.get(id) ?? []) {
      const s = state.get(to);
      if (s === 1) back.add(`${id}>${to}`);
      else if (!s) visit(to);
    }
    state.set(id, 2);
  };
  const roots = flow.nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0);
  for (const n of roots.length ? roots : flow.nodes.slice(0, 1)) if (!state.has(n.id)) visit(n.id);
  for (const n of flow.nodes) if (!state.has(n.id)) visit(n.id);
  return back;
}

const STORE = /(stg_|staging|stage|raw|bronze|silver|gold|dim_|fact_|mart_|clean_|_clean|quarantine|dq_|dw_|api_|snap_|watermark|results|table|warehouse)/i;

/** source: nothing feeds it. serve: nothing leaves it and it is not a table. store: a table or stored result. transform: the rest. */
export function kindOf(flow: Flow, id: string, back: Set<string> = backEdges(flow)): PipelineKind {
  const node = flow.nodes.find((n) => n.id === id);
  if (!node) return "transform";
  const fwdIn = flow.edges.filter((e) => e.to === id && !back.has(`${e.from}>${e.to}`));
  const fwdOut = flow.edges.filter((e) => e.from === id && !back.has(`${e.from}>${e.to}`));
  // Names count only when they look like identifiers (staging_orders, dim_employee): a sentence such as "Extract rows newer than
  // watermark" is a step, not a table.
  const tokens = node.label.split(/\s+/);
  const named = tokens.some((t) => t.includes("_") && STORE.test(t)) || (tokens.length === 1 && (STORE.test(node.label) || STORE.test(node.id)));
  if (flow.origin === "tasks") return id === "dataset" ? "source" : id === "deliverable" ? "serve" : "transform";
  if (!fwdIn.length) return "source";
  if (!fwdOut.length) return named ? "store" : "serve";
  return named ? "store" : "transform";
}

const STOP = new Set(["the", "and", "for", "with", "from", "into", "than", "that", "this", "python", "sql", "data", "table", "tables", "source", "run", "any", "new"]);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length >= 4 && !STOP.has(w));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface TaskLike { id: string; title: string; instructions?: string }

/**
 * Tasks related to one node: the task text names its identifier (`staging_orders`, `dim_employee`), or the task title shares at
 * least two significant words with the node label. Never invents a link: with no match the list is empty.
 */
export function relatedTasks(node: FlowNode, tasks: TaskLike[]): TaskLike[] {
  const idents = [node.id, ...node.label.split(/[^A-Za-z0-9_]+/)].filter((t) => t.includes("_") && t.length >= 4);
  const labelWords = words(node.label);
  return tasks.filter((t) => {
    const hay = `${t.id} ${t.title} ${t.instructions ?? ""}`.toLowerCase();
    if (idents.some((i) => new RegExp(`(^|[^a-z0-9_])${escapeRe(i.toLowerCase())}([^a-z0-9_]|$)`).test(hay))) return true;
    const titleWords = new Set(words(t.title));
    return labelWords.length >= 2 && labelWords.filter((w) => titleWords.has(w)).length >= 2;
  });
}

// ── Layout ──────────────────────────────────────────────────────────────
export const NODE_H = 56;
const MIN_W = 148;
const COL_GAP = 64;
const ROW_GAP = 20;
const PAD = 16;
const BACK_DROP = 52;
/** Cut of the 45 degree bends in an edge and of the node corner: the chamfer of the anvil mark, drawn in the diagram. */
const BEND = 8;

export interface LaidNode { id: string; label: string; kind: PipelineKind; x: number; y: number; w: number; h: number; layer: number }
export interface LaidEdge { key: string; from: string; to: string; d: string; back: boolean; head: string }
export interface Layout { nodes: LaidNode[]; edges: LaidEdge[]; width: number; height: number; layers: number; hasBack: boolean }

/** Wide enough for the label at 13px semibold (about 7.3 px a character) plus the 14 px padding on both sides. */
export const nodeWidth = (label: string) => Math.max(MIN_W, Math.ceil(label.length * 7.3) + 32);

/** Sizes for a layout. The defaults are the project page's; a plate uses `PLATE_LAYOUT` (numbered balloons, no label inside). */
export interface LayoutOpts { measure?: (label: string) => number; minW?: number; colGap?: number; rowGap?: number; nodeH?: number; pad?: number; backDrop?: number; bend?: number }
export const PLATE_LAYOUT: LayoutOpts = { measure: () => 56, minW: 56, colGap: 44, rowGap: 14, nodeH: 40, pad: 12, backDrop: 30, bend: 6 };

/**
 * A forward edge: out of the source, one bend in the gap before the target, into the target. Bends are 45 degree cuts, so the
 * route is a ruled line with chamfered corners (never a curve). Level edges are a straight line.
 */
export function forwardPath(x1: number, y1: number, x2: number, y2: number, gap: number, bend = BEND): string {
  const end = x2 - 8;
  if (Math.abs(y2 - y1) < 1) return `M ${x1} ${y1} H ${end}`;
  const xm = Math.max(x1 + bend * 2, x2 - gap / 2);
  const dy = y2 - y1;
  const c = Math.min(bend, Math.abs(dy) / 2, (xm - x1) / 2);
  const s = Math.sign(dy);
  return `M ${x1} ${y1} H ${xm - c} L ${xm} ${y1 + s * c} V ${y2 - s * c} L ${xm + c} ${y2} H ${end}`;
}

/** A loop-back edge: down out of the source, along under the diagram, up into the target. */
export function backPath(sx: number, sy: number, dx: number, dy: number, drop: number, bend = BEND): string {
  const yb = Math.max(sy, dy) + drop / 2;
  const dir = dx < sx ? -1 : 1;
  const c = Math.min(bend, Math.abs(sx - dx) / 2);
  return `M ${sx} ${sy} V ${yb - c} L ${sx + dir * c} ${yb} H ${dx - dir * c} L ${dx} ${yb - c} V ${dy + 2}`;
}

export function layoutFlow(flow: Flow, opts: LayoutOpts = {}): Layout {
  const measure = opts.measure ?? nodeWidth;
  const minW = opts.minW ?? MIN_W;
  const colGap = opts.colGap ?? COL_GAP;
  const rowGap = opts.rowGap ?? ROW_GAP;
  const nodeH = opts.nodeH ?? NODE_H;
  const pad = opts.pad ?? PAD;
  const backDrop = opts.backDrop ?? BACK_DROP;
  const bend = opts.bend ?? BEND;
  const back = backEdges(flow);
  const fwd = flow.edges.filter((e) => !back.has(`${e.from}>${e.to}`));
  const preds = new Map<string, string[]>(flow.nodes.map((n) => [n.id, []]));
  for (const e of fwd) preds.get(e.to)!.push(e.from);
  // longest path from a source: memoised over the DAG that remains once back edges are removed
  const layerOf = new Map<string, number>();
  const depth = (id: string): number => {
    const known = layerOf.get(id);
    if (known !== undefined) return known;
    const l = preds.get(id)!.length ? Math.max(...preds.get(id)!.map(depth)) + 1 : 0;
    layerOf.set(id, l);
    return l;
  };
  for (const n of flow.nodes) depth(n.id);
  const layerCount = Math.max(...flow.nodes.map((n) => layerOf.get(n.id)!)) + 1;
  const cols: string[][] = Array.from({ length: layerCount }, () => []);
  for (const n of flow.nodes) cols[layerOf.get(n.id)!].push(n.id);
  // one barycentre pass so edges cross less: order a layer by the mean row of its predecessors
  const rowOf = new Map<string, number>();
  cols.forEach((col, ci) => {
    if (ci > 0) {
      const bary = (id: string) => { const p = preds.get(id)!; return p.length ? p.reduce((s, x) => s + (rowOf.get(x) ?? 0), 0) / p.length : 0; };
      col.sort((a, b) => bary(a) - bary(b));
    }
    col.forEach((id, r) => rowOf.set(id, r));
  });
  const widthOf = new Map(flow.nodes.map((n) => [n.id, Math.max(minW, measure(n.label))]));
  const colW = cols.map((c) => Math.max(minW, ...c.map((id) => widthOf.get(id)!)));
  const colX: number[] = [];
  colW.reduce((x, w, i) => { colX[i] = x; return x + w + colGap; }, pad);
  const tallest = Math.max(...cols.map((c) => c.length));
  const bodyH = tallest * nodeH + (tallest - 1) * rowGap;
  const nodes: LaidNode[] = [];
  cols.forEach((col, ci) => {
    const colH = col.length * nodeH + (col.length - 1) * rowGap;
    col.forEach((id, r) => {
      const n = flow.nodes.find((x) => x.id === id)!;
      nodes.push({ id, label: n.label, kind: kindOf(flow, id, back), x: colX[ci], y: pad + (bodyH - colH) / 2 + r * (nodeH + rowGap), w: widthOf.get(id)!, h: nodeH, layer: ci });
    });
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const hasBack = back.size > 0;
  const edges: LaidEdge[] = flow.edges.map((e) => {
    const a = byId.get(e.from)!;
    const b = byId.get(e.to)!;
    const isBack = back.has(`${e.from}>${e.to}`);
    if (isBack) {
      const sx = a.x + a.w / 2, sy = a.y + a.h, dx = b.x + b.w / 2, dy = b.y + b.h;
      return { key: `${e.from}>${e.to}`, from: e.from, to: e.to, back: true,
        d: backPath(sx, sy, dx, dy, backDrop, bend),
        head: `M ${dx - 5} ${dy + 10} L ${dx} ${dy + 1} L ${dx + 5} ${dy + 10} Z` };
    }
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
    return { key: `${e.from}>${e.to}`, from: e.from, to: e.to, back: false,
      d: forwardPath(x1, y1, x2, y2, colGap, bend),
      head: `M ${x2 - 9} ${y2 - 5} L ${x2 - 1} ${y2} L ${x2 - 9} ${y2 + 5} Z` };
  });
  const width = colX[layerCount - 1] + colW[layerCount - 1] + pad;
  const height = pad * 2 + bodyH + (hasBack ? backDrop - 12 : 0);
  return { nodes, edges, width, height, layers: layerCount, hasBack };
}

/** Stage ids in reading order (left to right, top to bottom): the order of the text list, the arrow keys and the plate's numbers. */
export const stageOrder = (layout: Layout): string[] => layout.nodes.slice().sort((a, b) => a.layer - b.layer || a.y - b.y).map((n) => n.id);

/** Plate width in rem: proportional to the project's task count (a project with more tasks gets a wider sheet). */
export const PLATE_REM_PER_TASK = 6.5;
export const plateWidthRem = (taskCount: number) => Math.round(Math.max(1, taskCount) * PLATE_REM_PER_TASK * 10) / 10;

/** "Plate 07". */
export const plateLabel = (n: number) => `Plate ${String(n).padStart(2, "0")}`;

// ── Text equivalent ─────────────────────────────────────────────────────
export const KIND_TEXT: Record<PipelineKind, string> = {
  source: "Where data comes in",
  transform: "A processing step",
  store: "A table or stored result",
  serve: "What the pipeline delivers",
};

export interface NodeText { id: string; label: string; kind: PipelineKind; kindText: string; reads: string[]; feeds: string[]; loopsTo: string[]; tasks: TaskLike[]; sentence: string }

/** Everything the diagram shows about each node, as words. Drives the list under the diagram and each node's description. */
export function describeFlow(flow: Flow, tasks: TaskLike[]): NodeText[] {
  const back = backEdges(flow);
  const label = (id: string) => flow.nodes.find((n) => n.id === id)?.label ?? id;
  return flow.nodes.map((n) => {
    const reads = flow.edges.filter((e) => e.to === n.id && !back.has(`${e.from}>${e.to}`)).map((e) => label(e.from));
    const feeds = flow.edges.filter((e) => e.from === n.id && !back.has(`${e.from}>${e.to}`)).map((e) => label(e.to));
    const loopsTo = flow.edges.filter((e) => e.from === n.id && back.has(`${e.from}>${e.to}`)).map((e) => label(e.to));
    const rel = flow.origin === "tasks" ? tasks.filter((t) => `t-${t.id}` === n.id) : relatedTasks(n, tasks);
    const kind = kindOf(flow, n.id, back);
    const parts = [KIND_TEXT[kind] + "."];
    if (reads.length) parts.push(`Reads from ${reads.join(", ")}.`);
    if (feeds.length) parts.push(`Feeds ${feeds.join(", ")}.`);
    if (loopsTo.length) parts.push(`Loops back to ${loopsTo.join(", ")}.`);
    if (rel.length) parts.push(`Related tasks: ${rel.map((t) => t.title).join("; ")}.`);
    return { id: n.id, label: n.label, kind, kindText: KIND_TEXT[kind], reads, feeds, loopsTo, tasks: rel, sentence: parts.join(" ") };
  });
}

/** Mini task flow for a gallery card: one mark per task, in order. Shape carries the type so colour is never the only cue. */
export type MiniShape = "circle" | "square" | "diamond" | "ring";
export const MINI_SHAPE: Record<"sql" | "python" | "decision" | "checklist", MiniShape> = { sql: "circle", python: "square", decision: "diamond", checklist: "ring" };

export function taskMix(tasks: { type: "sql" | "python" | "decision" | "checklist" }[]): string {
  const n = (t: string) => tasks.filter((x) => x.type === t).length;
  const bits = [[n("sql"), "SQL"], [n("python"), "Python"], [n("decision"), "decision"], [n("checklist"), "manual"]].filter(([c]) => (c as number) > 0).map(([c, l]) => `${c} ${l}`);
  return `${tasks.length} steps: ${bits.join(" · ")}`;
}
