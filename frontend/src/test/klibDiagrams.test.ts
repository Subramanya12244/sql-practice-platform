/**
 * Knowledge Library visual system (Agent D, stage 2): palette roles, the light-sheet pin for existing Visual Notes,
 * DiagramSpec validation over every concept note, and the new renderers (SSR string output, a11y, steps, geometry).
 */
import { describe, expect, it } from "vitest";
import { renderDiagram, isDiagram } from "../site/lib/vnotes/diagrams";
import { LIGHT, SLATE, contrast, cssColor, paint, type ColorRole } from "../site/lib/vnotes/diagrams/palette";
import { renderDiagramSpec, specDescription, validateDiagramSpec, SPEC_KINDS } from "../site/lib/vnotes/diagrams/spec";
import { FIXTURE_NOTE, FIXTURE_STRESS_NOTE } from "../site/lib/vnotes/fixtures";
import type { DiagramBlock, NoteBlock } from "../site/lib/vnotes/types";
import type { ConceptNote, DiagramSpec, KlibBlock } from "../site/lib/klib/types";
import { svgProblems } from "./vnotesSvgCheck";

const diagrams = (blocks: NoteBlock[]): DiagramBlock[] =>
  blocks.flatMap((b) => (b.type === "compare" ? diagrams([...b.left.blocks, ...b.right.blocks]) : isDiagram(b) ? [b] : []));
const FIXTURE_DIAGRAMS = [FIXTURE_NOTE, FIXTURE_STRESS_NOTE].flatMap((n) => n.sections.flatMap((s) => diagrams(s.blocks)));

const NOTES = Object.values(import.meta.glob<{ default: ConceptNote }>("../site/content/klib/*/*.ts", { eager: true })).map((m) => m.default).filter(Boolean);
const specsOf = (n: ConceptNote): { spec: DiagramSpec; where: string }[] => {
  const out: { spec: DiagramSpec; where: string }[] = [];
  const visit = (b: KlibBlock, where: string) => { if (b.type === "diagram") out.push({ spec: b.spec, where }); };
  n.visual.forEach((b, i) => visit(b, `${n.id} visual[${i}]`));
  n.howItWorks.forEach((h, i) => h.blocks.forEach((b, k) => visit(b, `${n.id} howItWorks[${i}].blocks[${k}]`)));
  return out;
};

/** Per element: resolved fill/stroke (var(--x,#hex) → hex) and the markup without any colour, for the light pin. */
function colourless(svg: string) {
  const colours: string[] = [];
  const stripped = svg.replace(/<([a-z]+)\b([^>]*?)(\/?)>/g, (_m, tag: string, attrs: string, close: string) => {
    const got: Record<string, string> = {};
    let rest = attrs.replace(/\s(fill|stroke)="([^"]*)"/g, (_x, k: string, v: string) => { got[k] = v; return ""; });
    rest = rest.replace(/\sstyle="([^"]*)"/g, (_x, st: string) => {
      for (const decl of st.split(";")) {
        const m = /^(fill|stroke):var\(--vn-[\w-]+,(#[0-9a-f]+)\)$/i.exec(decl.trim());
        if (m) got[m[1]] = m[2];
      }
      return "";
    });
    if (got.fill || got.stroke) colours.push(`${tag}:${got.fill ?? ""}|${got.stroke ?? ""}`);
    return `<${tag}${rest}${close}>`;
  });
  return { colours, stripped };
}

describe("palette roles", () => {
  it("fixed palette resolves roles to the print inks; css palette wraps them in var() with the same hex fallback", () => {
    expect(paint("graphite", "fixed")).toBe(LIGHT.graphite);
    expect(paint("#1d5fa6", "fixed")).toBe("#1d5fa6");
    expect(paint("#1d5fa6", "css")).toBe("var(--vn-ink-definition,#1d5fa6)");
    expect(paint("muted", "css")).toBe(cssColor("muted"));
    expect(paint("none", "css")).toBe("none");
    expect(paint("#123456", "css")).toBe("#123456"); // unknown literals stay literal
  });

  it("slate sheet: every text ink >= 4.5:1 on the sheet and on its own wash; strokes-only roles are exempt", () => {
    const text: ColorRole[] = ["graphite", "muted", "ink-definition", "ink-result", "ink-warning", "ink-advanced", "ink-tip"];
    for (const r of text) expect(contrast(SLATE[r], SLATE.sheet), r).toBeGreaterThanOrEqual(4.5);
    for (const t of ["definition", "result", "warning", "advanced", "tip"] as const) expect(contrast(SLATE[`ink-${t}`], SLATE[`wash-${t}`]), t).toBeGreaterThanOrEqual(4.5);
    for (const bg of ["highlight", "code-bg", "sticky", "graphite-wash"] as const) {
      expect(contrast(SLATE.graphite, SLATE[bg]), `graphite on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(SLATE.muted, SLATE[bg]), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("light pin: every existing Visual Notes diagram renders the same on the light sheet (css palette = fixed palette)", () => {
    expect(FIXTURE_DIAGRAMS.length).toBeGreaterThan(20);
    for (const [i, b] of FIXTURE_DIAGRAMS.entries()) {
      const css = renderDiagram(b, { width: 640, seed: `pin${i}`, target: "web" }).svg;
      const fixed = renderDiagram(b, { width: 640, seed: `pin${i}`, target: "web", palette: "fixed" }).svg;
      expect(css).toContain("var(--vn-");
      expect(fixed).not.toContain("var(");
      const a = colourless(css), f = colourless(fixed);
      expect(a.stripped, `${b.type} geometry`).toBe(f.stripped);
      expect(a.colours, `${b.type} colours`).toEqual(f.colours);
    }
  });

  it("the PDF target never emits var() (svg-to-pdfkit and resvg cannot read it)", () => {
    for (const [i, b] of FIXTURE_DIAGRAMS.entries()) expect(renderDiagram(b, { width: 515, seed: `p${i}`, target: "pdf" }).svg).not.toContain("var(");
  });
});

// ── DiagramSpec ─────────────────────────────────────────────────────────
const SEQ: DiagramSpec = {
  kind: "sequence", title: "HTTP request with a refreshed token", provenance: "conceptual",
  lanes: [{ id: "client", label: "Client" }, { id: "api", label: "API server" }, { id: "auth", label: "Auth server" }],
  nodes: [{ id: "check", label: "Validate token", lane: "api", tone: "definition" }],
  edges: [
    { id: "req", from: "client", to: "check", label: "GET /orders + Bearer token", kind: "message" },
    { id: "401", from: "check", to: "client", label: "401 Unauthorized", kind: "return", tone: "warning" },
    { id: "refresh", from: "client", to: "auth", label: "POST /token (refresh)", kind: "message" },
    { id: "tok", from: "auth", to: "client", label: "new access token", kind: "return" },
    { id: "log", from: "api", to: "api", label: "audit log", kind: "async" },
  ],
  notes: [{ target: "401", md: "Expired token: the client may retry once after refreshing." }],
  steps: [{ label: "Request is rejected", show: ["req", "check", "401"] }, { label: "Refresh, then retry", show: ["refresh", "tok", "log"] }],
};
const ARCH: DiagramSpec = {
  kind: "architecture", title: "Batch and stream paths into a warehouse",
  groups: [{ id: "src", label: "Sources", style: "dashed" }, { id: "proc", label: "Processing", tone: "definition" }, { id: "store", label: "Storage", tone: "result" }],
  nodes: [
    { id: "app", label: "App DB", shape: "db", group: "src" }, { id: "events", label: "Click events", shape: "doc", group: "src" },
    { id: "kafka", label: "Kafka topic", shape: "queue", group: "proc" }, { id: "spark", label: "Nightly batch job", shape: "service", group: "proc" },
    { id: "wh", label: "Warehouse", shape: "db", group: "store" }, { id: "analyst", label: "Analyst", shape: "actor" },
  ],
  edges: [
    { from: "events", to: "kafka", label: "stream", kind: "async" }, { from: "app", to: "spark", label: "daily extract" },
    { from: "kafka", to: "wh", label: "micro-batches" }, { from: "spark", to: "wh", label: "load" }, { from: "wh", to: "analyst", label: "SQL" },
  ],
};
const LANES: DiagramSpec = {
  kind: "lanes", title: "Retry with backoff across client and server",
  lanes: [{ id: "c", label: "Client" }, { id: "s", label: "Server" }],
  nodes: [{ id: "a", label: "Send request", lane: "c" }, { id: "b", label: "503 busy", lane: "s", tone: "warning" }, { id: "w", label: "Wait 2s", lane: "c", shape: "pill" }, { id: "d", label: "200 OK", lane: "s", tone: "result" }],
  edges: [{ from: "a", to: "b" }, { from: "b", to: "w", kind: "return" }, { from: "w", to: "d", label: "retry" }],
};
const MAP: DiagramSpec = {
  kind: "conceptmap", title: "How a CTE relates to other query parts",
  nodes: [{ id: "cte", label: "CTE", tone: "definition" }, { id: "sub", label: "Subquery" }, { id: "view", label: "View" }, { id: "temp", label: "Temp table" }],
  edges: [{ from: "cte", to: "sub", label: "named version of", kind: "relates" }, { from: "cte", to: "view", label: "one statement vs stored" }, { from: "cte", to: "temp", label: "not stored, unlike" }],
};
const TIMELINE: DiagramSpec = { kind: "timeline", title: "PostgreSQL CTE history", nodes: [{ id: "a", label: "8.4: WITH", sub: "recursive too" }, { id: "b", label: "12: inlining" }, { id: "c", label: "18: today" }], edges: [] };
const STATE: DiagramSpec = {
  kind: "state", title: "Order states", nodes: [{ id: "n", label: "new" }, { id: "p", label: "paid", tone: "result" }, { id: "x", label: "cancelled", tone: "warning" }],
  edges: [{ from: "n", to: "p", label: "pay" }, { from: "n", to: "x", label: "cancel" }],
};
const FLOW: DiagramSpec = {
  kind: "flow", title: "FlowBlock shapes accepted as is", direction: "down",
  nodes: [{ id: "s", label: "start", shape: "pill" }, { id: "q", label: "ok?", shape: "diamond" }, { id: "d", label: "orders", shape: "db" }, { id: "n", label: "remember", shape: "note" }],
  edges: [{ from: "s", to: "q" }, { from: "q", to: "d", label: "yes" }, { from: "q", to: "n", label: "no", style: "dashed" }],
};
const ALL_SPECS = [SEQ, ARCH, LANES, MAP, TIMELINE, STATE, FLOW];

describe("DiagramSpec validation", () => {
  it("every DiagramSpec in every concept note is valid", () => {
    expect(NOTES.length).toBeGreaterThan(0);
    const errors = NOTES.flatMap((n) => specsOf(n).flatMap(({ spec, where }) => validateDiagramSpec(spec, where)));
    expect(errors).toEqual([]);
  });
  it("the test specs are valid and cover every kind", () => {
    for (const s of ALL_SPECS) expect(validateDiagramSpec(s)).toEqual([]);
    expect(new Set(ALL_SPECS.map((s) => s.kind))).toEqual(new Set(SPEC_KINDS));
  });
  it("reports duplicate ids, missing endpoints, lanes and groups, limits, bad steps", () => {
    const bad: DiagramSpec = {
      kind: "architecture", title: "bad",
      groups: [{ id: "g", label: "G" }],
      nodes: [
        { id: "a", label: "A", group: "nope" }, { id: "a", label: "dup" }, { id: "b", label: "x".repeat(61), lane: "L" },
        ...Array.from({ length: 39 }, (_, i) => ({ id: `n${i}`, label: `n${i}` })),
      ],
      edges: [{ from: "a", to: "zzz" }, { from: "b", to: "b" }],
      steps: [{ label: "one", show: ["ghost"] }],
    };
    const e = validateDiagramSpec(bad).join("\n");
    expect(e).toMatch(/duplicate id "a"/);
    expect(e).toMatch(/group "nope", which does not exist/);
    expect(e).toMatch(/lane "L", which does not exist/);
    expect(e).toMatch(/61 characters; the limit is 60/);
    expect(e).toMatch(/42 nodes; the limit is 40/);
    expect(e).toMatch(/edge to "zzz": no such node/);
    expect(e).toMatch(/loops on itself/);
    expect(e).toMatch(/step 1 shows "ghost"/);
    expect(validateDiagramSpec({ ...TIMELINE, edges: [{ from: "a", to: "b" }] })).toEqual([]);
    expect(validateDiagramSpec({ ...TIMELINE, edges: [{ from: "c", to: "a" }] }).join()).toMatch(/goes backwards/);
    expect(validateDiagramSpec({ kind: "sequence", title: "x", nodes: [{ id: "a", label: "A" }], edges: [] }).join()).toMatch(/at least two actors/);
    expect(validateDiagramSpec({ ...LANES, nodes: [{ id: "a", label: "A" }] }).join()).toMatch(/node "a" needs a lane/);
    expect(validateDiagramSpec({ ...FLOW, kind: "venn" as never }).join()).toMatch(/unknown kind "venn"/);
  });
});

describe("DiagramSpec renderers", () => {
  for (const target of ["web", "pdf"] as const) {
    for (const width of [300, 760]) {
      it(`every kind renders well-formed SVG with <title>/<desc>, text on the canvas (${target}, ${width}px)`, () => {
        for (const s of ALL_SPECS) {
          const r = renderDiagramSpec(s, { width, seed: "t", target });
          const doc = new DOMParser().parseFromString(r.svg, "image/svg+xml");
          expect(doc.getElementsByTagName("parsererror").length, s.kind).toBe(0);
          const root = doc.documentElement;
          expect(root.getAttribute("role")).toBe("img");
          expect(root.getAttribute("aria-label")).toBe(s.title);
          expect(root.querySelector("title")?.textContent).toBe(s.title);
          expect(root.querySelector("desc")?.textContent?.length).toBeGreaterThan(10);
          expect(r.width).toBeGreaterThan(0);
          for (const n of s.nodes) expect(r.svg, `${s.kind} node ${n.id}`).toContain(`data-kl-id="${n.id}"`);
          expect(svgProblems(r.svg, target, `${s.kind}@${width}`)).toEqual([]);
          if (target === "pdf") expect(r.svg).not.toContain("var(");
          else expect(r.svg).toContain("var(--vn-");
        }
      });
    }
  }

  it("every concept-note diagram renders on its canvas (web 300/760, pdf 515)", () => {
    const problems: string[] = [];
    for (const n of NOTES) for (const { spec, where } of specsOf(n)) {
      for (const [target, width] of [["web", 300], ["web", 760], ["pdf", 515]] as const) {
        const r = renderDiagramSpec(spec, { width, seed: where, target });
        problems.push(...svgProblems(r.svg, target, `${where}@${target}${width}`));
      }
    }
    expect(problems).toEqual([]);
  });

  it("is deterministic and SSR-pure (same input, same string)", () => {
    for (const s of ALL_SPECS) expect(renderDiagramSpec(s, { width: 640, seed: "x", target: "web" }).svg).toBe(renderDiagramSpec(s, { width: 640, seed: "x", target: "web" }).svg);
  });

  it("teaching steps: each item carries its step, edges without ids follow their later endpoint, the Player groups by step", () => {
    const r = renderDiagramSpec(SEQ, { width: 640, seed: "s", target: "web" });
    expect(r.stepList.map((s) => s.label)).toEqual(["Request is rejected", "Refresh, then retry"]);
    expect(r.svg).toMatch(/data-kl-id="req" data-kl-step="1"/);
    expect(r.svg).toMatch(/data-kl-id="refresh" data-kl-step="2"/);
    expect(r.svg).toMatch(/data-kl-id="client">/); // lanes in no step stay visible
    const doc = new DOMParser().parseFromString(r.svg, "image/svg+xml");
    for (const g of [...doc.querySelectorAll("[data-kl-step]")]) {
      const k = g.getAttribute("data-kl-step");
      for (const el of [...g.querySelectorAll("[data-vn-step]")]) expect(el.getAttribute("data-vn-step")).toBe(k);
    }
    const cte = NOTES.find((n) => n.id === "sql-cte")!;
    const spec = (cte.visual[0] as { spec: DiagramSpec }).spec;
    const f = renderDiagramSpec(spec, { width: 760, seed: "c", target: "web" });
    expect(f.svg).toMatch(/data-kl-id="orders-&gt;totals" data-kl-step="1"/);
    expect(f.svg).toMatch(/data-kl-id="avg-&gt;final" data-kl-step="3"/);
  });

  it("sequence: messages solid with a filled head, returns dashed, self-message loops, notes as sticky notes", () => {
    const { svg } = renderDiagramSpec(SEQ, { width: 640, seed: "s", target: "pdf" });
    for (const t of ["Client", "API server", "Auth server", "401 Unauthorized", "async", "Expired token"]) expect(svg).toContain(t);
    expect(svg).toContain('stroke-dasharray="6 4"');
    expect(svg).toMatch(/d="M[^"]+Z" fill="#2a2a2e"/); // filled arrow head
    expect(svg).toContain(`fill="${LIGHT.sticky}"`);
  });

  it("architecture draws zones and real shapes; descriptions list the connections", () => {
    const { svg, desc } = renderDiagramSpec(ARCH, { width: 760, seed: "a", target: "pdf" });
    for (const t of ["Sources", "Processing", "Storage", "Kafka topic", "micro-batches"]) expect(svg).toContain(t);
    expect(svg).toContain('stroke-dasharray="7 5"'); // dashed zone
    expect(desc).toMatch(/Click events to Kafka topic \(stream\), asynchronous/);
    expect(specDescription({ ...ARCH, desc: "Custom." })).toBe("Custom.");
  });

  it("lanes switch to vertical lanes on a phone width; timeline goes vertical", () => {
    expect(renderDiagramSpec(LANES, { width: 300, seed: "l", target: "web" }).height).toBeGreaterThan(renderDiagramSpec(LANES, { width: 900, seed: "l", target: "web" }).height);
    expect(renderDiagramSpec(TIMELINE, { width: 300, seed: "t", target: "web" }).height).toBeGreaterThan(renderDiagramSpec(TIMELINE, { width: 900, seed: "t", target: "web" }).height);
  });
});
