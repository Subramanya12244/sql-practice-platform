/**
 * Knowledge Library declarative diagrams (DiagramSpec, lib/klib/types.ts): validation, accessible text and rendering.
 * Agent D, stage 2. Pure and SSR-safe, same Pen/Ctx/colour roles as every Visual Notes renderer, output = one SVG string
 * used by the web sheet (inline), the PDF (pdfmake `svg` node, target "pdf") and exports.
 *
 *   flow / conceptmap / state  → the Visual Notes flowchart layout (diagrams/flow.ts): FlowBlock shapes are accepted as is;
 *                                conceptmap draws labelled "relates" links top-down, state draws states as pills.
 *   conceptmap WITH groups (some node in a declared group) → the architecture layout (zone frames), top-down by default,
 *                                consecutive ungrouped nodes sharing one row; the flowchart cannot draw zones.
 *   sequence / lanes / architecture / timeline → diagrams/specLayouts.ts.
 *
 * Teaching steps (`spec.steps[k].show` = node/edge/lane/group ids): every element of an item first shown in step k gets
 * `data-kl-step="k+1"` on its `<g data-kl-id>` wrapper and `data-vn-step="k+1"` on its drawables (items in no step: 0), so
 * the Visual Notes Player animates step by step and the klib sheet's step control reveals them. An edge without an id is
 * revealed with the later of its two endpoints. In the PDF the steps print as a numbered legend under the figure.
 */
import type { DiagramSpec } from "../../klib/types";
import type { FlowBlock } from "../types";
import { Ctx, esc, joinStyled, md, plain } from "./core";
import { drawFlow } from "./flow";
import type { Drawn } from "./grid";
import type { DiagramResult } from "./index";
import type { PaletteMode } from "./palette";
import { drawArchitecture, drawLanes, drawSequence, drawTimeline, edgeKey } from "./specLayouts";

export const SPEC_KINDS = ["flow", "sequence", "lanes", "architecture", "conceptmap", "timeline", "state"] as const;
export const SPEC_LIMITS = { nodes: 40, label: 60 } as const;
const M = 6;

export interface SpecOptions {
  width: number;
  seed: string;
  target: "web" | "pdf";
  roughness?: number;
  palette?: PaletteMode;
  background?: string;
}
export interface SpecResult extends DiagramResult {
  title: string;
  /** Long description (spec.desc, else generated from the nodes and connections): <desc> and the sr-only text. */
  desc: string;
  /** Teaching steps in order (empty when the spec has none). */
  stepList: { n: number; label: string; md?: string }[];
}

// ── Validation ──────────────────────────────────────────────────────────
/** Build-time checks. Returns human-readable errors (empty = valid). Used by klibDiagrams.test.ts over every concept note. */
export function validateDiagramSpec(spec: DiagramSpec, where = "diagram"): string[] {
  const err: string[] = [];
  const at = (m: string) => err.push(`${where} (${spec.kind ?? "?"} "${spec.title ?? ""}"): ${m}`);
  if (!(SPEC_KINDS as readonly string[]).includes(spec.kind)) { at(`unknown kind "${spec.kind}"; use one of ${SPEC_KINDS.join(", ")}`); return err; }
  if (!spec.title?.trim()) at("title is required (SVG <title> and aria-label)");
  if (!spec.nodes?.length && spec.kind !== "sequence") at("at least one node is required");
  if (spec.nodes.length > SPEC_LIMITS.nodes) at(`${spec.nodes.length} nodes; the limit is ${SPEC_LIMITS.nodes} (split the diagram)`);
  const ids = new Map<string, string>();
  const claim = (id: string, what: string) => {
    if (!id) { at(`${what} without an id`); return; }
    if (ids.has(id)) at(`duplicate id "${id}" (${ids.get(id)} and ${what})`);
    else ids.set(id, what);
  };
  const label = (s: string | undefined, what: string) => { if (s && s.length > SPEC_LIMITS.label) at(`${what} label is ${s.length} characters; the limit is ${SPEC_LIMITS.label}: "${s}"`); };
  for (const l of spec.lanes ?? []) { claim(l.id, `lane`); label(l.label, `lane "${l.id}"`); }
  for (const g of spec.groups ?? []) { claim(g.id, `group`); label(g.label, `group "${g.id}"`); }
  for (const n of spec.nodes) {
    // Sequence: a node with the same id as its own lane describes that actor (header label/sub/tone/shape), not a duplicate.
    const actorNode = spec.kind === "sequence" && n.lane === n.id && (spec.lanes ?? []).some((l) => l.id === n.id);
    if (!actorNode) claim(n.id, "node");
    label(n.label, `node "${n.id}"`);
    if (n.lane && !(spec.lanes ?? []).some((l) => l.id === n.lane)) at(`node "${n.id}" is in lane "${n.lane}", which does not exist`);
    if (n.group && !(spec.groups ?? []).some((g) => g.id === n.group)) at(`node "${n.id}" is in group "${n.group}", which does not exist`);
  }
  const nodeIds = new Set(spec.nodes.map((n) => n.id));
  const laneIds = new Set((spec.lanes ?? []).map((l) => l.id));
  const actorOk = (id: string) => nodeIds.has(id) || (spec.kind === "sequence" && laneIds.has(id));
  for (const e of spec.edges) {
    if (e.id) claim(e.id, "edge");
    label(e.label, `edge ${e.from} → ${e.to}`);
    if (!actorOk(e.from)) at(`edge from "${e.from}": no such ${spec.kind === "sequence" ? "node or lane" : "node"}`);
    if (!actorOk(e.to)) at(`edge to "${e.to}": no such ${spec.kind === "sequence" ? "node or lane" : "node"}`);
    if (e.from === e.to && spec.kind !== "sequence") at(`edge "${edgeKey(e)}" loops on itself; only sequence diagrams draw self-messages`);
  }
  if (spec.kind === "sequence") {
    const actors = spec.lanes?.length ? spec.lanes.length : spec.nodes.length;
    if (actors < 2) at("a sequence diagram needs at least two actors (lanes, or nodes when there are no lanes)");
    if (spec.lanes?.length) for (const n of spec.nodes) if (!n.lane) at(`node "${n.id}" needs a lane (sequence with lanes)`);
    if (!spec.edges.length) at("a sequence diagram needs at least one message (edge)");
  }
  if (spec.kind === "lanes") {
    if (!spec.lanes?.length) at("lanes diagram without lanes");
    for (const n of spec.nodes) if (!n.lane) at(`node "${n.id}" needs a lane`);
  }
  if (spec.kind === "timeline") {
    // Events are drawn in node order; edges may only restate that order (each from an event to a later one).
    const pos = new Map(spec.nodes.map((n, i) => [n.id, i]));
    for (const e of spec.edges) if ((pos.get(e.from) ?? 0) >= (pos.get(e.to) ?? 0)) at(`timeline edge ${e.from} → ${e.to} goes backwards; timelines draw events in node order (use kind flow for other links)`);
  }
  const known = new Set([...ids.keys(), ...spec.edges.map(edgeKey)]);
  (spec.steps ?? []).forEach((s, i) => {
    if (!s.label?.trim()) at(`step ${i + 1} needs a label`);
    for (const id of s.show) if (!known.has(id)) at(`step ${i + 1} shows "${id}", which is not a node, edge, lane or group id`);
  });
  for (const no of spec.notes ?? []) if (!known.has(no.target)) at(`note targets "${no.target}", which does not exist`);
  return err;
}

// ── Accessible text ─────────────────────────────────────────────────────
const KIND_NAME: Record<DiagramSpec["kind"], string> = {
  flow: "Flowchart", sequence: "Sequence diagram", lanes: "Swimlane diagram", architecture: "Architecture diagram",
  conceptmap: "Concept map", timeline: "Timeline", state: "State diagram",
};
export function specDescription(spec: DiagramSpec): string {
  if (spec.desc?.trim()) return spec.desc.trim();
  const name = new Map<string, string>([...spec.nodes.map((n) => [n.id, plain(n.label)] as const), ...(spec.lanes ?? []).map((l) => [l.id, plain(l.label)] as const)]);
  const parts = spec.kind === "timeline"
    ? [`Events in order: ${spec.nodes.map((n) => plain(n.label)).join(", ")}.`]
    : [
      `${KIND_NAME[spec.kind]} with ${spec.nodes.map((n) => plain(n.label)).join(", ")}.`,
      ...(spec.edges.length ? [`${spec.kind === "sequence" ? "Messages in order" : "Connections"}: ${spec.edges.map((e) => `${name.get(e.from) ?? e.from} to ${name.get(e.to) ?? e.to}${e.label ? ` (${plain(e.label)})` : ""}${e.kind === "return" ? ", reply" : e.kind === "async" ? ", asynchronous" : ""}`).join("; ")}.`] : []),
    ];
  return parts.join(" ");
}

// ── Rendering ───────────────────────────────────────────────────────────
type FlowShape = NonNullable<FlowBlock["nodes"][number]["shape"]>;
const FLOW_SHAPE: Record<NonNullable<DiagramSpec["nodes"][number]["shape"]>, FlowShape> = {
  box: "box", pill: "pill", diamond: "diamond", db: "db", note: "note", queue: "box", service: "box", doc: "note", actor: "pill",
};

export function specToFlow(spec: DiagramSpec): FlowBlock {
  return {
    type: "flow",
    direction: spec.direction ?? (spec.kind === "conceptmap" ? "down" : "right"),
    nodes: spec.nodes.map((n) => ({ id: n.id, label: n.label, sub: n.sub, tone: n.tone, shape: spec.kind === "state" ? (n.shape === "diamond" ? "diamond" : "pill") : FLOW_SHAPE[n.shape ?? "box"] })),
    edges: spec.edges.map((e) => ({ from: e.from, to: e.to, label: e.label, tone: e.tone, dashed: e.style === "dashed" || e.style === "dotted" || e.kind === "return" || e.kind === "async" || e.kind === "relates" || undefined })),
  };
}

/** Step number (1-based) per item id; 0 = always visible. */
function stepMap(spec: DiagramSpec): Map<string, number> {
  const m = new Map<string, number>();
  (spec.steps ?? []).forEach((s, i) => { for (const id of s.show) if (!m.has(id)) m.set(id, i + 1); });
  if (spec.steps?.length) {
    for (const e of spec.edges) {
      const k = edgeKey(e);
      if (!m.has(k)) m.set(k, Math.max(m.get(e.from) ?? 0, m.get(e.to) ?? 0));
    }
    for (const no of spec.notes ?? []) m.set(`note:${no.target}`, m.get(no.target) ?? 0);
  }
  return m;
}

/** Notes for layouts that do not place them inline: sticky notes in a strip under the drawing. */
function notesStrip(ctx: Ctx, spec: DiagramSpec, maxW: number, top: number, tag: (id: string, s: string) => string): Drawn {
  let y = top, svg = "";
  const label = new Map(spec.nodes.map((n) => [n.id, n.label]));
  for (const no of spec.notes ?? []) {
    const text = joinStyled(label.get(no.target) ?? no.target, ": ", md(no.md));
    const ls = ctx.wrap(text, maxW - 30, 12.5, "hand");
    const w = Math.min(maxW - 4, Math.max(...ls.map((l) => ctx.measure(l, 12.5, "hand"))) + 20), h = ls.length * 16.5 + 10;
    const s = ctx.step();
    svg += tag(`note:${no.target}`, ctx.path(ctx.pen.boxFill(2, y, w, h), { fill: ctx.color("sticky"), anim: "pop", step: s })
      + ctx.path(ctx.pen.box(2, y, w, h, `note${no.target}`), { stroke: ctx.ink(no.tone), width: 1.2, step: s })
      + ctx.lines(12, y + 5, ls, { font: "hand", size: 12.5, fill: ctx.color("graphite"), step: s }).svg);
    y += h + 10;
  }
  return { svg, w: maxW, h: y - top };
}

/**
 * The spec with every drawn label as a drawable string (core.ts md(): Md marks become styled runs). Ids, order and array
 * indexes are unchanged, so edge keys and steps still match. Title, desc and steps are not drawn in the SVG.
 */
export function drawableSpec(spec: DiagramSpec): DiagramSpec {
  const opt = (s: string | undefined) => (s === undefined ? undefined : md(s));
  return {
    ...spec,
    lanes: spec.lanes?.map((l) => ({ ...l, label: md(l.label) })),
    groups: spec.groups?.map((g) => ({ ...g, label: md(g.label) })),
    nodes: spec.nodes.map((n) => ({ ...n, label: md(n.label), sub: opt(n.sub) })),
    edges: spec.edges.map((e) => ({ ...e, label: opt(e.label) })),
  };
}

export function renderDiagramSpec(source: DiagramSpec, opts: SpecOptions): SpecResult {
  const spec = drawableSpec(source);
  const width = Math.max(280, Math.floor(opts.width || 0));
  const ctx = new Ctx(`${opts.seed}|spec-${spec.kind}`, opts.target, opts.roughness ?? (spec.nodes.length > 12 ? 0.6 : 1), opts.palette);
  const steps = stepMap(spec);
  const hasSteps = !!spec.steps?.length;
  const tag = (id: string, svg: string) => {
    if (!hasSteps) return `<g data-kl-id="${esc(id)}">${svg}</g>`;
    const k = steps.get(id) ?? 0;
    return `<g data-kl-id="${esc(id)}"${k ? ` data-kl-step="${k}"` : ""}>${svg.replace(/data-vn-step="\d+"/g, `data-vn-step="${k}"`)}</g>`;
  };
  const inner = width - 2 * M;
  let d: Drawn;
  switch (spec.kind) {
    case "sequence": d = drawSequence(ctx, spec, inner, tag); break;
    case "lanes": d = drawLanes(ctx, spec, inner, tag); break;
    case "architecture": d = drawArchitecture(ctx, spec, inner, tag); break;
    case "timeline": d = drawTimeline(ctx, spec, inner, tag); break;
    default: {
      if (spec.kind === "conceptmap" && spec.groups?.length && spec.nodes.some((n) => n.group && spec.groups!.some((g) => g.id === n.group))) {
        d = drawArchitecture(ctx, { ...spec, direction: spec.direction ?? "down" }, inner, tag, true);
        break;
      }
      const flow = specToFlow(spec);
      d = drawFlow(ctx, flow, inner, (kind, key, svg) => tag(kind === "node" ? key : edgeKey(spec.edges[Number(key)]), svg));
    }
  }
  if (spec.kind !== "sequence" && spec.notes?.length) {
    const nd = notesStrip(ctx, spec, Math.max(d.w, Math.min(inner, 420)), d.h + 8, tag);
    d = { svg: d.svg + nd.svg, w: Math.max(d.w, nd.w), h: d.h + 8 + nd.h };
  }
  const W = Math.ceil(d.w + 2 * M), H = Math.ceil(d.h + 2 * M);
  const title = source.title, desc = specDescription(source);
  const bg = opts.background ? `<rect x="0" y="0" width="${W}" height="${H}" fill="${opts.background}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" data-kl-kind="${spec.kind}"${hasSteps ? ` data-kl-steps="${spec.steps!.length}"` : ""}><title>${esc(title)}</title><desc>${esc(desc)}</desc>${bg}${ctx.group(M, M, d.svg)}</svg>`;
  return {
    svg, width: W, height: H, steps: hasSteps ? spec.steps!.length + 1 : ctx.steps, title, desc,
    stepList: (source.steps ?? []).map((s, i) => ({ n: i + 1, label: s.label, md: s.md })),
  };
}
