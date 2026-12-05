import { describe, expect, it } from "vitest";
import { renderDiagram, isDiagram, diagramTitle, MIN_DIAGRAM_WIDTH } from "../site/lib/vnotes/diagrams";
import { textWidth, wrap, type FontKind } from "../site/lib/vnotes/diagrams/core";
import { ADV } from "../site/lib/vnotes/diagrams/metrics";
import { proveRelation } from "../site/lib/vnotes/diagrams/er";
import { DOODLE_NAMES } from "../site/lib/vnotes/diagrams/doodle";
import { FIXTURE_NOTE, FIXTURE_STRESS_NOTE } from "../site/lib/vnotes/fixtures";
import { INK, PAPER, TIP } from "../site/lib/vnotes/ink";
import type { DiagramBlock, ErBlock, FlowBlock, NoteBlock, TableBlock } from "../site/lib/vnotes/types";

const diagrams = (blocks: NoteBlock[]): DiagramBlock[] =>
  blocks.flatMap((b) => (b.type === "compare" ? diagrams([...b.left.blocks, ...b.right.blocks]) : isDiagram(b) ? [b] : []));
const ALL = [FIXTURE_NOTE, FIXTURE_STRESS_NOTE].flatMap((n) => n.sections.flatMap((s) => diagrams(s.blocks)));
const ANIMS = new Set(["stroke", "text", "fade", "pop", "mark"]);

function parse(svg: string): Document {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  return doc;
}
const fontKind = (family: string): FontKind => (family.includes("Hand") ? "hand" : family.includes("Mono") ? "mono" : "text");
/** Sum of translate() offsets of the ancestors. */
function offset(el: Element): [number, number] {
  let x = 0, y = 0;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(p.getAttribute("transform") ?? "");
    if (m) { x += +m[1]; y += +m[2]; }
  }
  return [x, y];
}

describe("vnotes diagrams: every block type", () => {
  it("the fixtures cover every diagram type and every doodle", () => {
    const types = new Set(ALL.map((b) => b.type));
    for (const t of ["flow", "mindmap", "er", "table", "dataframe", "array", "transform", "trace", "doodle"]) expect(types).toContain(t);
    const names = new Set(ALL.flatMap((b) => (b.type === "doodle" ? [b.name] : [])));
    for (const n of DOODLE_NAMES) expect(names).toContain(n);
  });

  for (const target of ["web", "pdf"] as const) {
    for (const width of [MIN_DIAGRAM_WIDTH, 360, 640, 1000]) {
      it(`renders well-formed, accessible, animatable SVG (${target}, ${width}px)`, () => {
        ALL.forEach((b, i) => {
          const r = renderDiagram(b, { width, seed: `t#${i}`, target });
          expect(r.svg, `${b.type} #${i}`).not.toMatch(/NaN|undefined|Infinity|\[object/);
          expect(r.height).toBeGreaterThan(20);
          expect(r.steps).toBeGreaterThan(0);
          const doc = parse(r.svg);
          const root = doc.documentElement;
          expect(root.getAttribute("role")).toBe("img");
          expect(root.getAttribute("aria-label")!.length).toBeGreaterThan(8);
          expect(root.querySelector("title")?.textContent).toBe(root.getAttribute("aria-label"));
          // Width respected (doodles are a fixed 120 px sketch).
          if (b.type !== "doodle") expect(r.width, `${b.type} #${i} width`).toBeLessThanOrEqual(width);
          expect(+root.getAttribute("width")!).toBe(r.width);
          // Animation contract.
          const anim = [...root.querySelectorAll("[data-vn-anim]")];
          expect(anim.length).toBeGreaterThan(0);
          for (const el of anim) {
            expect(ANIMS).toContain(el.getAttribute("data-vn-anim"));
            // Pop/mark scale about the element's own box: the animated element never carries a transform itself.
            expect(el.hasAttribute("transform")).toBe(false);
            const step = Number(el.getAttribute("data-vn-step"));
            expect(Number.isInteger(step) && step >= 0 && step < r.steps).toBe(true);
            if (el.getAttribute("data-vn-anim") === "stroke") {
              expect(el.getAttribute("pathLength")).toBe("1");
              expect(el.hasAttribute("stroke-dasharray")).toBe(false);
            }
          }
          // Nothing drawn outside the canvas: every text run fits horizontally and vertically.
          const W = r.width, H = r.height;
          for (const t of [...root.querySelectorAll("text")]) {
            const [ox, oy] = offset(t);
            const size = +t.getAttribute("font-size")!;
            const w = textWidth(t.textContent ?? "", size, fontKind(t.getAttribute("font-family")!), target, t.getAttribute("font-weight") === "bold");
            const x = +t.getAttribute("x")! + ox, y = +t.getAttribute("y")! + oy;
            const anchor = t.getAttribute("text-anchor") ?? "start";
            const left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
            const msg = `${b.type} #${i} "${t.textContent}"`;
            expect(left, msg).toBeGreaterThanOrEqual(-1);
            expect(left + w, msg).toBeLessThanOrEqual(W + 1);
            expect(y - size, msg).toBeGreaterThanOrEqual(-2);
            expect(y, msg).toBeLessThanOrEqual(H + 1);
          }
        });
      });
    }
  }

  it("is deterministic per seed and varies across seeds", () => {
    for (const b of ALL.slice(0, 12)) {
      const a = renderDiagram(b, { width: 640, seed: "same", target: "web" });
      expect(renderDiagram(b, { width: 640, seed: "same", target: "web" }).svg).toBe(a.svg);
      expect(renderDiagram(b, { width: 640, seed: "other", target: "web" }).svg).not.toBe(a.svg);
    }
  });

  it("roughness 0 is straight and still complete", () => {
    const flow = ALL.find((b) => b.type === "flow")!;
    const clean = renderDiagram(flow, { width: 640, seed: "s", target: "pdf", roughness: 0 });
    const rough = renderDiagram(flow, { width: 640, seed: "s", target: "pdf" });
    expect(clean.svg).not.toBe(rough.svg);
    expect(clean.steps).toBe(rough.steps);
    expect(clean.svg).toMatch(/d="M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L/);
  });

  it("PDF target: logical font names, presentation attributes only, nothing svg-to-pdfkit cannot draw", () => {
    for (const [i, b] of ALL.entries()) {
      const { svg } = renderDiagram(b, { width: 515, seed: `p${i}`, target: "pdf" });
      const fams = new Set([...svg.matchAll(/font-family="([^"]*)"/g)].map((m) => m[1]));
      for (const f of fams) expect(["VN Hand", "VN Text", "VN Mono"]).toContain(f);
      expect(svg).not.toMatch(/\sclass=|<style|\sfilter=|<clipPath|\sclip-path=|<foreignObject|<pattern|<marker|<mask|<image|var\(--/);
      // No glyph the PDF hand font (Kalam subset) lacks in hand-written text.
      for (const m of svg.matchAll(/font-family="VN Hand"[^>]*>([^<]*)</g)) expect(m[1]).not.toMatch(/[→←↑↓✓✗★≡⋮]/);
    }
  });

  it("escapes every label (no markup injection)", () => {
    const evil = `<script>alert("x")</script> & 'q'`;
    const blocks: DiagramBlock[] = [
      { type: "flow", nodes: [{ id: "a", label: evil, sub: evil }, { id: "b", label: "B" }], edges: [{ from: "a", to: "b", label: evil }] },
      { type: "mindmap", center: evil, branches: [{ label: evil, children: [evil] }] },
      { type: "table", columns: [evil], rows: [[evil], [null]] },
      { type: "er", tables: [{ name: "t<1>", columns: [{ name: `c"&`, type: "<int>", pk: true }] }], relations: [] },
      { type: "trace", code: `x = "<b>"`, steps: [{ line: 1, vars: { x: `"<b>"` }, note: evil }] },
      { type: "transform", op: evil, inputs: [{ type: "table", columns: ["a&b"], rows: [["<"]] }], output: { type: "array", name: "<o>", values: [1] } },
    ];
    for (const b of blocks) {
      for (const target of ["web", "pdf"] as const) {
        const { svg } = renderDiagram(b, { width: 640, seed: "x", target });
        expect(svg).not.toMatch(/<script|<b>|<int>|<o>|<1>/);
        const doc = parse(svg);
        expect(doc.querySelector("script")).toBeNull();
        const all = [...doc.querySelectorAll("text")].map((t) => t.textContent).join("|");
        expect(all.replace(/ /g, " ")).toMatch(/<|&/);
      }
    }
  });

  it("wraps long labels inside flow boxes and grows the height", () => {
    const long: FlowBlock = { type: "flow", nodes: [{ id: "a", label: "a very long label ".repeat(8) }, { id: "b", label: "b" }], edges: [{ from: "a", to: "b" }] };
    const short: FlowBlock = { type: "flow", nodes: [{ id: "a", label: "a" }, { id: "b", label: "b" }], edges: [{ from: "a", to: "b" }] };
    const l = renderDiagram(long, { width: 640, seed: "w", target: "web" }), s = renderDiagram(short, { width: 640, seed: "w", target: "web" });
    expect(l.height).toBeGreaterThan(s.height + 40);
    expect(l.width).toBeLessThanOrEqual(640);
  });

  it("wrap() keeps every line within the width (except single characters)", () => {
    for (const kind of ["hand", "text", "mono"] as const) {
      for (const s of ["order_details.unit_price * quantity", "SUPERCALIFRAGILISTICEXPIALIDOCIOUS_IDENTIFIER", "a b c", "line one\nline two"]) {
        for (const line of wrap(s, 90, 14, kind, "web")) {
          if ([...line].length > 1) expect(textWidth(line, 14, kind, "web")).toBeLessThanOrEqual(90);
        }
      }
    }
    expect(wrap("line one\nline two", 500, 14, "text", "web")).toEqual(["line one", "line two"]);
  });

  it("ER: cardinality only where a foreign key proves it", () => {
    const er = FIXTURE_STRESS_NOTE.sections.find((s) => s.id === "schema")!.blocks[1] as ErBlock;
    const proofs = er.relations.map((r) => proveRelation(er, r).manySide);
    expect(proofs).toEqual(["from", "from", null]);
    const { svg } = renderDiagram(er, { width: 900, seed: "er", target: "web" });
    expect(svg).toContain('stroke-dasharray="6 5"'); // the unproven link is dashed
    expect(diagramTitle(er)).toMatch(/many order_details rows to one orders/);
    expect(diagramTitle(er)).toMatch(/orders\.freight relates to products\.unit_price/);
    // keys mode counts the hidden columns
    const keys = FIXTURE_STRESS_NOTE.sections.find((s) => s.id === "schema")!.blocks[0] as ErBlock;
    expect(renderDiagram(keys, { width: 900, seed: "k", target: "web" }).svg).toMatch(/\+ \d+ more columns/);
  });

  it("table: sample footer, NULL cells and highlights carry a non-colour cue", () => {
    const t = FIXTURE_STRESS_NOTE.sections.find((s) => s.id === "data")!.blocks[0] as TableBlock;
    const { svg } = renderDiagram(t, { width: 640, seed: "t", target: "web" });
    expect(svg).toContain("showing 3 of 77 rows");
    expect(svg).toContain(">NULL<");
    expect(svg).toMatch(/data-vn-anim="mark"/);
    expect(svg.match(/data-vn-anim="mark"/g)!.length).toBe(2); // one row + one column
  });

  it("array: shape label and axis arrow", () => {
    const arrays = ALL.filter((b) => b.type === "array");
    const svgs = arrays.map((b) => renderDiagram(b, { width: 640, seed: "a", target: "web" }).svg);
    expect(svgs.join("")).toContain("shape (2, 3)");
    expect(svgs.join("")).toContain("shape (8,)");
    expect(svgs.join("")).toContain("shape (2, 2, 3)");
    expect(svgs.join("")).toContain("axis 0");
    expect(svgs.join("")).toContain("axis 1");
    expect(svgs.join("")).toContain("cube[1]");
    // 18 columns at phone width are elided, not clipped.
    expect(renderDiagram(arrays.find((a) => a.type === "array" && a.name === "m")!, { width: 360, seed: "a", target: "web" }).svg).toContain("...");
  });

  it("an optional background is painted for standalone export only", () => {
    const b = ALL[0];
    const bg = new RegExp(`<rect x="0" y="0" width="\\d+" height="\\d+" fill="${PAPER.sheet}"/>`);
    expect(renderDiagram(b, { width: 640, seed: "b", target: "web" }).svg).not.toMatch(bg);
    expect(renderDiagram(b, { width: 640, seed: "b", target: "web", background: PAPER.sheet }).svg).toMatch(bg);
  });

  it("font metrics tables are complete", () => {
    for (const v of Object.values(ADV)) expect(v.split(",").length).toBe(95);
  });
});

// WCAG relative luminance contrast.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe("vnotes palette contrast (text ≥ 4.5:1)", () => {
  it("ink on the sheet, on its own wash and on the code card; muted text", () => {
    for (const t of [INK.graphite, INK.definition, INK.result, INK.warning, INK.advanced, TIP]) {
      expect(contrast(t.ink, PAPER.sheet)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t.wash)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, "#f6f4ee")).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast("#55555b", PAPER.sheet)).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#55555b", "#f6f4ee")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK.graphite.ink, INK.highlight.wash)).toBeGreaterThanOrEqual(4.5);
  });
});
