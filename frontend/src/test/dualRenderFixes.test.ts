/**
 * B2 renderer fixes (docs/dual-format/B_ENGINE_NOTES.md, "B2 fixes"): regression pins for the defects the H1 visual scan found on the
 * handwritten sheets, reproduced with minimal specs so the tests do not depend on any note's content.
 *   - architecture: edge labels keep off zone titles ("upsert rows" landed on "pipeline");
 *   - flow: a back edge's label may use the strip under the band (it fell back onto the next label, "3rd call");
 *   - array: a long name over a short array widens the canvas (it was clipped by the viewBox at phone width);
 *   - conceptmap with groups draws zone frames (it ignored `groups`);
 *   - lanes: parallel nodes in one lane and rank stack (they were drawn on top of each other);
 *   - routes that would cut through a node bow around it;
 *   - inline code chips (.vn-ic) keep tone inks >= 4.5:1;
 *   - the PDF's last node has no bottom margin (python-file-handling ended with a blank page).
 */
import { describe, expect, it } from "vitest";
import { renderDiagram } from "../site/lib/vnotes/diagrams";
import { textWidth, type FontKind } from "../site/lib/vnotes/diagrams/core";
import { renderDiagramSpec } from "../site/lib/vnotes/diagrams/spec";
import { comparisonProblems, type DiagramSpec } from "../site/lib/klib/types";
import { pathBox, svgProblems } from "./vnotesSvgCheck";
import { readFileSync } from "node:fs";
import path from "node:path";
import { INK } from "../site/lib/vnotes/ink";
import { buildDocDefinition } from "../site/lib/vnotes/pdf/doc";
import { hwToVisualNote } from "../site/lib/dual/toVisualNote";
import cte from "../site/content/handwritten/guide/cte";

/** WCAG 2 contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

interface TBox { t: string; x: number; y: number; w: number; h: number }
const fontKind = (family: string): FontKind => (family.includes("Hand") ? "hand" : family.includes("Mono") ? "mono" : "text");
function textBoxes(svg: string): TBox[] {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  return [...doc.querySelectorAll("text")].filter((t) => (t.textContent ?? "").trim()).map((t) => {
    let ox = 0, oy = 0;
    for (let p = t.parentElement; p; p = p.parentElement) {
      const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(p.getAttribute("transform") ?? "");
      if (m) { ox += +m[1]; oy += +m[2]; }
    }
    const size = +t.getAttribute("font-size")!;
    const w = textWidth(t.textContent ?? "", size, fontKind(t.getAttribute("font-family") ?? ""), "web", t.getAttribute("font-weight") === "bold");
    const x = +t.getAttribute("x")! + ox, y = +t.getAttribute("y")! + oy;
    const anchor = t.getAttribute("text-anchor") ?? "start";
    return { t: t.textContent!.trim(), x: anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x, y: y - size * 0.8, w, h: size };
  });
}
/** Same rule as the QA scan (e2e/dual-qa-h1.spec.ts): two text boxes overlapping more than half of the smaller one. */
function overlaps(svg: string): string[] {
  const b = textBoxes(svg), out: string[] = [];
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    const w = Math.min(b[i].x + b[i].w, b[j].x + b[j].w) - Math.max(b[i].x, b[j].x), h = Math.min(b[i].y + b[i].h, b[j].y + b[j].h) - Math.max(b[i].y, b[j].y);
    if (w > 0 && h > 0 && (w * h) / Math.min(b[i].w * b[i].h, b[j].w * b[j].h) > 0.5) out.push(`"${b[i].t}" x "${b[j].t}"`);
  }
  return out;
}

const WATERMARK: DiagramSpec = {
  kind: "architecture", title: "Watermark loop",
  groups: [{ id: "src", label: "source", style: "dashed" }, { id: "pipe", label: "pipeline" }, { id: "db", label: "warehouse" }],
  nodes: [
    { id: "state", label: "watermark table", sub: "max updated_at loaded", shape: "db", group: "db" },
    { id: "client", label: "API client with retries", shape: "service", group: "pipe" },
    { id: "api", label: "REST API pages", shape: "service", group: "src" },
    { id: "flatten", label: "flatten JSON", sub: "json_normalize", group: "pipe" },
    { id: "stage", label: "staging table", shape: "db", group: "db" },
  ],
  edges: [
    { from: "state", to: "client", label: "updated_since" }, { from: "client", to: "api", label: "paged GETs" }, { from: "api", to: "flatten", label: "JSON" },
    { from: "flatten", to: "stage", label: "upsert rows" }, { from: "stage", to: "state", label: "save new max, only after load", tone: "result" },
  ],
};
const RETRY: DiagramSpec = {
  kind: "flow", title: "retry", direction: "right",
  nodes: [
    { id: "call", label: "flaky()", sub: "the name now points to wrapper", shape: "pill" },
    { id: "wrap", label: "wrapper(*args, **kwargs)", sub: "closure: times=3, fn", tone: "advanced" },
    { id: "orig", label: "original flaky", sub: "raises ConnectionError twice" },
    { id: "ok", label: "\"ok\"", sub: "returned on attempt 3", tone: "result" },
  ],
  edges: [
    { from: "call", to: "wrap" }, { from: "wrap", to: "orig", label: "attempt 1..3" },
    { from: "orig", to: "wrap", label: "ConnectionError: try again", style: "dashed", tone: "warning" }, { from: "orig", to: "ok", label: "3rd call" },
  ],
};
const GROUPED_MAP: DiagramSpec = {
  kind: "conceptmap", title: "Outer joins",
  groups: [{ id: "types", label: "join types", tone: "definition" }, { id: "habits", label: "habits and traps", tone: "warning", style: "dashed" }],
  nodes: [
    { id: "outer", label: "Outer joins", sub: "keep unmatched, pad NULLs", tone: "result", shape: "pill" },
    { id: "left", label: "LEFT JOIN", group: "types" }, { id: "right", label: "RIGHT JOIN", group: "types" }, { id: "full", label: "FULL OUTER JOIN", group: "types" },
    { id: "chain", label: "Chained LEFT JOINs", group: "habits" }, { id: "coal", label: "COALESCE padded NULLs", group: "habits" },
  ],
  edges: [
    { from: "outer", to: "left", kind: "relates" }, { from: "outer", to: "right", kind: "relates" }, { from: "outer", to: "full", kind: "relates" },
    { from: "left", to: "chain", kind: "relates" }, { from: "left", to: "coal", kind: "relates", label: "fix with" },
  ],
};
const WIDTHS = Array.from({ length: 18 }, (_, i) => 300 + i * 40); // 300..980 px, phone to desktop sheet widths

describe("B2 renderer fixes", () => {
  it("architecture: edge labels do not overlap zone titles or node labels", () => {
    for (const width of WIDTHS) {
      const r = renderDiagramSpec(WATERMARK, { width, seed: "t", target: "web" });
      expect(overlaps(r.svg), `width ${width}`).toEqual([]);
      expect(svgProblems(r.svg, "web", `arch ${width}`)).toEqual([]);
    }
  });

  it("flow: a back-edge label does not land on another label", () => {
    for (const width of WIDTHS) {
      const r = renderDiagramSpec(RETRY, { width, seed: "t", target: "web" });
      expect(overlaps(r.svg), `width ${width}`).toEqual([]);
      expect(svgProblems(r.svg, "web", `flow ${width}`)).toEqual([]);
    }
  });

  it("array: a long name over a short array stays inside the canvas", () => {
    for (const width of [300, 340, 640]) {
      const r = renderDiagram({ type: "array", name: "items (list = dynamic array)", dtype: "slots 0..3.", values: [1, 2, 3, 4] }, { width, seed: "t", target: "web" });
      expect(svgProblems(r.svg, "web", `array ${width}`)).toEqual([]);
    }
  });

  it("conceptmap with groups draws zone frames like architecture; without groups it stays a flowchart", () => {
    const r = renderDiagramSpec(GROUPED_MAP, { width: 640, seed: "t", target: "web" });
    expect(r.svg).toContain('data-kl-id="types"');
    expect(r.svg).toContain('data-kl-id="habits"');
    expect(r.svg).toMatch(/>join types</);
    expect(overlaps(r.svg)).toEqual([]);
    expect(svgProblems(r.svg, "web", "map")).toEqual([]);
    const { groups: _g, ...rest } = GROUPED_MAP;
    const plain = renderDiagramSpec({ ...rest, nodes: rest.nodes.map(({ group: _x, ...n }) => n) }, { width: 640, seed: "t", target: "web" });
    expect(plain.svg).not.toMatch(/>join types</);
  });

  it("lanes: parallel nodes in the same lane and rank stack instead of overlapping", () => {
    const spec: DiagramSpec = {
      kind: "lanes", title: "waves",
      lanes: [{ id: "w1", label: "wave 1" }, { id: "w2", label: "wave 2 (parallel)" }, { id: "w3", label: "wave 3" }],
      nodes: [{ id: "start", label: "start", lane: "w1" }, { id: "customers", label: "customers", lane: "w2" }, { id: "orders", label: "orders", lane: "w2" }, { id: "join", label: "join", lane: "w3" }],
      edges: [{ from: "start", to: "customers" }, { from: "start", to: "orders" }, { from: "customers", to: "join" }, { from: "orders", to: "join" }],
    };
    for (const width of WIDTHS) {
      const r = renderDiagramSpec(spec, { width, seed: "t", target: "web" });
      expect(overlaps(r.svg), `width ${width}`).toEqual([]);
      expect(svgProblems(r.svg, "web", `lanes ${width}`)).toEqual([]);
    }
  });

  it("a route that would cut through a stacked node bows around it", () => {
    const spec: DiagramSpec = {
      kind: "architecture", title: "stack", groups: [{ id: "g", label: "zone" }],
      nodes: [{ id: "a", label: "first", group: "g" }, { id: "b", label: "second", group: "g" }, { id: "c", label: "third", group: "g" }],
      edges: [{ from: "a", to: "b" }, { from: "a", to: "c", label: "skips" }],
    };
    const r = renderDiagramSpec(spec, { width: 640, seed: "t", target: "web" });
    expect(overlaps(r.svg)).toEqual([]);
    expect(svgProblems(r.svg, "web", "stack")).toEqual([]);
    // The a→c edge bows out beside the column instead of running straight down through "second".
    const g = /<g data-kl-id="a-&gt;c">([\s\S]*?)<\/g>/.exec(r.svg)?.[1] ?? "";
    const d = /<path[^>]* d="([^"]+)"/.exec(g)?.[1] ?? "";
    const box = pathBox(d);
    expect(box).not.toBeNull();
    expect(box!.w).toBeGreaterThan(25);
  });

  it("inline code chips keep every tone ink at >= 4.5:1 (warning #b4500e was 4.41:1 on #f0eee7)", () => {
    const css = readFileSync(path.resolve(__dirname, "../site/styles/vnotes.css"), "utf8");
    const bg = /\.vn-ic\s*\{[^}]*?background:\s*(#[0-9a-f]{6})/i.exec(css)?.[1];
    expect(bg).toBeDefined();
    for (const [tone, t] of Object.entries(INK)) if (tone !== "highlight") expect(contrast(t.ink, bg!), `${tone} ${t.ink} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it("pdf: the last node, and every node before a page break, keep no bottom margin (it pushed an empty page)", () => {
    const vn = hwToVisualNote(cte);
    const { def } = buildDocDefinition([vn, vn], { generatedAt: "2026-12-16", roughness: 0, title: "t", includeSpoilers: true }); // a book: note 2 breaks before
    const content = def.content as unknown as Record<string, unknown>[];
    const breaks = (n: Record<string, unknown> | undefined): boolean => !!n && (n.pageBreak === "before" || breaks((n.stack as Record<string, unknown>[] | undefined)?.[0]));
    let checked = 0;
    content.forEach((top, i) => {
      if (i < content.length - 1 && !breaks(content[i + 1])) return;
      checked++;
      for (let n: Record<string, unknown> | undefined = top, depth = 0; n; depth++) {
        const m = n.margin;
        if (m !== undefined) expect(Array.isArray(m) ? (m as number[])[3] : m, `node ${i} depth ${depth}`).toBe(0);
        const s = n.stack as Record<string, unknown>[] | undefined;
        n = s?.[s.length - 1];
      }
    });
    expect(checked).toBeGreaterThan(1);
  });

  it("transform: a code op keeps its line breaks and indentation (Python bodies were flattened)", () => {
    const op = "for order in orders:\n    name = order[\"customer\"]\n    totals[name] = totals.get(name, 0) + order[\"total\"]";
    for (const width of [340, 640, 980]) {
      const r = renderDiagram({ type: "transform", inputs: [{ type: "table", columns: ["customer", "total"], rows: [["Ada", 120], ["Bo", 80.5]] }], op, opLang: "python", output: { type: "table", columns: ["customer", "amount"], rows: [["Ada", 120], ["Bo", 80.5]] } }, { width, seed: "t", target: "web" });
      expect(svgProblems(r.svg, "web", `transform ${width}`)).toEqual([]);
      const t = textBoxes(r.svg);
      const head = t.find((b) => /^for\sorder/.test(b.t)), body = t.find((b) => /^name\s=/.test(b.t));
      expect(head && body, `width ${width}: ${JSON.stringify(t.map((b) => b.t))}`).toBeTruthy();
      expect(body!.x - head!.x, `width ${width}: body indented 4 mono chars`).toBeGreaterThan(20);
      expect(body!.y).toBeGreaterThan(head!.y);
    }
  });

  it("comparison grids report rows whose cell count differs from the column count", () => {
    const ok = { type: "comparison" as const, columns: [{ title: "a" }, { title: "b" }], rows: [{ label: "x", cells: ["1", "2"] }] };
    expect(comparisonProblems(ok)).toEqual([]);
    expect(comparisonProblems({ ...ok, rows: [{ label: "x", cells: ["1"] }] })).toEqual(['row 1 "x": 1 cells for 2 columns']);
  });
});
