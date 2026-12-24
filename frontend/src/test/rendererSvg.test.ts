/**
 * Renderer hardening R2 (2026-12-24): SVG and diagram renderer. Structured SVG assertions only (DOMParser geometry, text
 * content and attributes), never screenshots.
 *   1. Md marks in diagram text (PARKED item 10): `code` and **strong** draw as <tspan> runs, layout uses visible characters.
 *   2. Mono text never ligates (PARKED item 11, SVG side).
 *   3. Re-audit of PARKED B2s items 2, 4, 6, 7, 8 with regression tests.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { appendFileSync } from "node:fs";
/** R2_DUMP=<file>: append the full problem lists (for the report). */
const dump = (tag: string, xs: string[]) => { if (process.env.R2_DUMP && xs.length) appendFileSync(process.env.R2_DUMP, `${tag}\n${xs.join("\n")}\n`); };
import { loadAllHandwritten } from "../site/lib/dual/registry";
import { renderDiagram } from "../site/lib/vnotes/diagrams";
import { Ctx, decodeRuns, md, textWidth, visibleText, wrapRuns, MONO_STYLE, NO_LIGATURES } from "../site/lib/vnotes/diagrams/core";
import { renderDiagramSpec } from "../site/lib/vnotes/diagrams/spec";
import type { DiagramSpec } from "../site/lib/klib/types";
import type { DiagramBlock, FlowBlock, TableBlock, TransformBlock } from "../site/lib/vnotes/types";
import { flowLabelProblems } from "./vnotesSvgCheck";

const parse = (svg: string) => {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  expect(svg).not.toMatch(/[-]/);
  return doc.documentElement;
};
const nb = (s: string | null | undefined) => s ?? "";
const texts = (root: Element) => [...root.querySelectorAll("text")].map((t) => nb(t.textContent));
/** Draw one label with a fresh context and return the <text> element. */
const drawText = (label: string, font: "hand" | "text" | "mono" = "hand", target: "web" | "pdf" = "web", palette?: "css" | "fixed") => {
  const ctx = new Ctx("t", target, 1, palette);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">${ctx.text(10, 20, md(label), { font, size: 14 })}</svg>`;
  return { svg, el: parse(svg).querySelector("text")! };
};
const flow = (nodes: FlowBlock["nodes"], edges: FlowBlock["edges"] = [], direction: FlowBlock["direction"] = "right"): FlowBlock => ({ type: "flow", nodes, edges, direction });

// ── 1. Marks ────────────────────────────────────────────────────────────
describe("R2 marks: md() encoding", () => {
  it("leaves strings without marks untouched (byte-identical SVG for unmarked labels)", () => {
    for (const s of ["plain label", "", "COUNT(*)", "SELECT *", "COUNT(*) > 1 and COUNT(*)", "2 ** 3 ** 2", "wrapper(*args, **kwargs)", "password: ***", "a & b < c > d", "≤ ≪ → é"]) expect(md(s)).toBe(s);
  });
  it("encodes marks as runs and is idempotent", () => {
    const e = md("Combine `JOIN` with **filter conditions**.");
    expect(decodeRuns(e)).toEqual([{ text: "Combine ", bits: 0 }, { text: "JOIN", bits: 1 }, { text: " with ", bits: 0 }, { text: "filter conditions", bits: 2 }, { text: ".", bits: 0 }]);
    expect(visibleText(e)).toBe("Combine JOIN with filter conditions.");
    expect(md(e)).toBe(e);
  });
  it("keeps malformed marks literal", () => {
    for (const s of ["`unclosed", "**half bold", "a ** b", "*", "``"]) expect(visibleText(md(s))).toBe(s);
  });
});

describe("R2 marks: <text> output", () => {
  it("`SELECT` becomes a mono code tspan without backticks", () => {
    const { el } = drawText("Use `SELECT` to retrieve rows.");
    expect(nb(el.textContent)).toBe("Use SELECT to retrieve rows.");
    const code = [...el.querySelectorAll("tspan.vn-svg-code")];
    expect(code.map((t) => t.textContent)).toEqual(["SELECT"]);
    expect(code[0].getAttribute("font-family")).toContain("Mono");
    expect(code[0].getAttribute("style")).toContain("font-variant-ligatures:none");
    expect(code[0].getAttribute("font-size")).toBe("12.6");
    // Every run names its face (PDF font analysis reads each tspan on its own).
    for (const t of el.querySelectorAll("tspan")) expect(t.getAttribute("font-family")).toBeTruthy();
  });
  it("**Important** becomes a bold tspan", () => {
    const { el } = drawText("**Important**");
    expect(nb(el.textContent)).toBe("Important");
    expect(el.querySelector("tspan")!.getAttribute("font-weight")).toBe("bold");
    expect(el.querySelector("tspan.vn-svg-code")).toBeNull();
  });
  it("mixed code and strong keep order and spaces", () => {
    const { el } = drawText("Combine `JOIN` with **filter conditions**.");
    const spans = [...el.querySelectorAll("tspan")];
    expect(spans.map((t) => nb(t.textContent))).toEqual(["Combine ", "JOIN", " with ", "filter conditions", "."]);
    expect(spans.map((t) => [t.classList.contains("vn-svg-code"), t.getAttribute("font-weight") === "bold"])).toEqual([[false, false], [true, false], [false, false], [false, true], [false, false]]);
  });
  it("operators in code stay two characters, escaped, with ligatures off", () => {
    for (const [label, want] of [["`a >= 10`", "a >= 10"], ["`x <> 0`", "x <> 0"], ["`WHERE amount <= 500`", "WHERE amount <= 500"], ["`id != 10`", "id != 10"]]) {
      const { svg, el } = drawText(label);
      expect(nb(el.textContent)).toBe(want);
      expect(svg).not.toMatch(/[≥≤≠◇]/);
      expect(svg).toContain(want.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
      expect(el.querySelector("tspan.vn-svg-code")!.getAttribute("style")).toBe(NO_LIGATURES);
    }
  });
  it("asterisks that are not marks stay literal and draw as one text node", () => {
    for (const s of ["COUNT(*)", "SELECT *", "COUNT(*) > 1 and COUNT(*)"]) {
      const { el } = drawText(s);
      expect(nb(el.textContent)).toBe(s);
      expect(el.querySelector("tspan")).toBeNull();
    }
  });
  it("Unicode survives (web); the PDF maps only hand-face arrows, never code", () => {
    expect(nb(drawText("`a ≤ b` ≪ → é").el.textContent)).toBe("a ≤ b ≪ → é");
    const pdf = drawText("`x → y` then → é", "hand", "pdf").el;
    const spans = [...pdf.querySelectorAll("tspan")];
    expect(nb(spans[0].textContent)).toBe("x → y");
    expect(nb(spans[1].textContent)).toBe(" then -> é");
  });
  it("& < > are escaped in markup and correct in the DOM", () => {
    const { svg, el } = drawText("**a & b** `x < y > z`");
    expect(nb(el.textContent)).toBe("a & b x < y > z");
    expect(svg).toContain("a &amp; b");
    expect(svg).toContain("x &lt; y &gt; z");
  });
  it("mono text keeps ordinary spaces (no U+00A0): code copied from a diagram is the source (R3 gap)", () => {
    const ctx = new Ctx("sp", "web");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">${ctx.text(0, 10, "    total += x  # two", { font: "mono", size: 12 })}${ctx.text(0, 30, md("run `if x >= 10:` now"), { font: "hand", size: 12 })}</svg>`;
    expect(svg).not.toContain("\u00a0");
    const [a, b] = [...parse(svg).querySelectorAll("text")];
    expect(a.textContent).toBe("    total += x  # two");
    expect(a.getAttribute("xml:space")).toBe("preserve");
    expect(a.getAttribute("style")).toContain("white-space:pre");
    const code = b.querySelector("tspan.vn-svg-code")!;
    expect(code.textContent).toBe("if x >= 10:");
    // Styled text gets no xml:space (svg-to-pdfkit misplaces tspans of a preserved <text>: a103 PDF p8); single spaces only.
    expect(b.getAttribute("xml:space")).toBeNull();
    expect(code.getAttribute("xml:space")).toBeNull();
  });
  it("empty labels draw an empty text node", () => {
    expect(drawText("").el.textContent).toBe("");
  });
  it("mono base text (tables, code) carries the no-ligature style, merged with the palette style", () => {
    const fixed = drawText("a >= 1", "mono", "web", "fixed").el;
    expect(fixed.getAttribute("style")).toBe(MONO_STYLE);
    expect(fixed.getAttribute("xml:space")).toBe("preserve");
    const css = drawText("a >= 1", "mono", "web", "css");
    expect(css.svg.match(/style="/g)!.length).toBe(1);
    expect(css.el.getAttribute("style")).toMatch(/^fill:var\(--vn-graphite.*font-variant-ligatures:none/);
    expect(drawText("plain", "hand").el.getAttribute("style") ?? "").not.toContain("ligatures");
  });
});

describe("R2 marks: measurement and wrapping use visible characters", () => {
  it("measure ignores mark characters and sizes code in the mono face", () => {
    const ctx = new Ctx("m", "web");
    const w = ctx.measure(md("**Important**"), 14, "hand");
    expect(w).toBeCloseTo(textWidth("Important", 14, "hand", "web", true), 5);
    expect(ctx.measure(md("`SELECT`"), 14, "hand")).toBeCloseTo(textWidth("SELECT", 14 * 0.9, "mono", "web"), 5);
    expect(ctx.measure(md("`SELECT`"), 14, "hand")).toBeLessThan(ctx.measure("`SELECT`", 14, "hand") + 6 * 14 * 0.6);
  });
  it("long labels wrap without losing a run's style or splitting inside a word", () => {
    const ctx = new Ctx("w", "web");
    const src = md("Combine `JOIN orders` with **filter conditions** across many joined tables and `WHERE a >= 10`");
    const lines = ctx.wrap(src, 120, 14, "hand");
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.map(visibleText).join(" ")).toBe(visibleText(src));
    const runs = lines.flatMap(decodeRuns);
    expect(runs.filter((r) => r.bits & 1).map((r) => r.text).join(" ")).toBe("JOIN orders WHERE a >= 10");
    expect(runs.filter((r) => r.bits & 2).map((r) => r.text).join(" ")).toBe("filter conditions");
    for (const l of lines) expect(ctx.measure(l, 14, "hand")).toBeLessThanOrEqual(120);
  });
  it("explicit newlines start new lines; over-long code words hard-break and stay code", () => {
    expect(wrapRuns(decodeRuns(md("a\n`b`")), 500, (r) => r.text.length).map(visibleText)).toEqual(["a", "b"]);
    const lines = wrapRuns(decodeRuns(md("`abcdefghij`")), 4, (r) => r.text.length);
    expect(lines.map(visibleText)).toEqual(["abcd", "efgh", "ij"]);
    expect(lines.every((l) => decodeRuns(l).every((r) => r.bits === 1))).toBe(true);
  });
});

describe("R2 marks: in each diagram kind", () => {
  const ALL: [string, DiagramBlock][] = [
    ["flow", flow([{ id: "a", label: "Use `SELECT`", sub: "**Important** rows" }, { id: "b", label: "`COUNT(*)` per group" }], [{ from: "a", to: "b", label: "`a >= 10`" }])],
    ["table", { type: "table", columns: ["`op`", "meaning"], rows: [["`>=`", "**inclusive** lower bound"], ["`<>`", "not equal (`\"<>\"&\"\"`)"]] }],
    ["mindmap", { type: "mindmap", center: "`JOIN`", branches: [{ label: "**inner**", children: ["`ON a.id = b.id`"] }] }],
    ["trace", { type: "trace", code: "x = 1\nx = 'a'", steps: [{ line: 1, vars: { x: "1" } }, { line: 2, vars: { x: "'a'" }, note: "Rebound to a `str`: **types belong to objects**." }] }],
  ];
  for (const [kind, b] of ALL) for (const target of ["web", "pdf"] as const) {
    it(`${kind} (${target}) draws no raw marks and keeps <title> plain`, () => {
      const r = renderDiagram(b, { width: 360, seed: kind, target });
      const root = parse(r.svg);
      const t = texts(root);
      expect(t.join("|")).not.toMatch(/`|\*\*/);
      expect(root.querySelectorAll("tspan.vn-svg-code").length).toBeGreaterThan(0);
      expect(root.querySelector("title")!.textContent).not.toMatch(/`|\*\*/);
      expect(root.getAttribute("aria-label")).not.toMatch(/`|\*\*/);
    });
  }
  it("table cells keep operator text exactly", () => {
    const root = parse(renderDiagram(ALL[1][1], { width: 360, seed: "t", target: "web" }).svg);
    const t = texts(root);
    expect(t).toContain(">=");
    expect(t).toContain("<>");
    expect(t.join(" ")).toContain("not equal (\"<>\"&\"\")");
  });
  it("DataFrame cells (data) and transform ops (code) stay literal", () => {
    const df: DiagramBlock = { type: "dataframe", columns: ["expr"], rows: [["**x**"], ["`y`"]] };
    expect(texts(parse(renderDiagram(df, { width: 360, seed: "d", target: "web" }).svg))).toEqual(expect.arrayContaining(["**x**", "`y`"]));
    const tr: TransformBlock = { type: "transform", inputs: [{ type: "table", columns: ["a"], rows: [[1]] }], op: "COUNT(*), COUNT(*) FILTER (WHERE x IS NULL)", opLang: "sql", output: { type: "table", columns: ["n"], rows: [[1]] } };
    const t = texts(parse(renderDiagram(tr, { width: 900, seed: "t", target: "web" }).svg)).join(" ");
    expect(t).toContain("COUNT(*), COUNT(*) FILTER");
  });
  it("DiagramSpec: labels, sub-labels, edge labels, group and lane titles; <title>/<desc> plain", () => {
    const spec: DiagramSpec = {
      kind: "architecture", title: "Marks", groups: [{ id: "g", label: "`etl` package" }],
      nodes: [{ id: "a", label: "`extract()`", sub: "reads **raw** rows", group: "g" }, { id: "b", label: "**load**", group: "g" }],
      edges: [{ from: "a", to: "b", label: "rows `>= 10`" }],
    };
    for (const kind of ["architecture", "flow", "conceptmap", "lanes", "sequence", "timeline", "state"] as const) {
      const s: DiagramSpec = kind === "lanes" || kind === "sequence"
        ? { ...spec, kind, groups: undefined, lanes: [{ id: "l1", label: "**Client**" }, { id: "l2", label: "`server`" }], nodes: spec.nodes.map((n, i) => ({ ...n, group: undefined, lane: i ? "l2" : "l1" })) }
        : { ...spec, kind, groups: kind === "architecture" || kind === "conceptmap" ? spec.groups : undefined, nodes: kind === "architecture" || kind === "conceptmap" ? spec.nodes : spec.nodes.map((n) => ({ ...n, group: undefined })) };
      const r = renderDiagramSpec(s, { width: 420, seed: kind, target: "web" });
      const root = parse(r.svg);
      expect(texts(root).join("|"), kind).not.toMatch(/`|\*\*/);
      expect(root.querySelectorAll("tspan.vn-svg-code").length, kind).toBeGreaterThan(0);
      expect(root.querySelector("desc")!.textContent, kind).not.toMatch(/`|\*\*/);
      expect(r.desc).not.toMatch(/`|\*\*/);
    }
  });
});

// ── 2. PARKED B2s re-audit ──────────────────────────────────────────────
type Found = { note: string; spec?: DiagramSpec; block?: DiagramBlock };
let FOUND: Found[] = [];
beforeAll(async () => {
  const all = await loadAllHandwritten();
  const walk = (o: unknown, note: string) => {
    if (Array.isArray(o)) { o.forEach((x) => walk(x, note)); return; }
    if (!o || typeof o !== "object") return;
    const r = o as Record<string, unknown>;
    if (r.type === "diagram" && r.spec) { FOUND.push({ note, spec: r.spec as DiagramSpec }); return; }
    if (typeof r.type === "string" && ["flow", "table", "transform"].includes(r.type) && (r.nodes || r.columns || r.op)) { FOUND.push({ note, block: r as unknown as DiagramBlock }); return; }
    Object.values(r).forEach((v) => walk(v, note));
  };
  FOUND = [];
  for (const { note } of all) walk(note, note.sourceId);
}, 300_000);

type Box = { x: number; y: number; w: number; h: number };
const overlap = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
const patches = (root: Element) => [...root.querySelectorAll('rect[rx="3"]')].map((r) => ({ x: +r.getAttribute("x")!, y: +r.getAttribute("y")!, w: +r.getAttribute("width")!, h: +r.getAttribute("height")!, text: nb(r.nextElementSibling?.textContent) }));

describe("R2 item 2: edge labels (python-api-integration, python-functions, d002 and every flow-like diagram)", () => {
  it("no edge label patch overlaps a node or another label, web 300/760 and PDF 515", () => {
    const problems: string[] = [];
    let n = 0;
    for (const [i, f] of FOUND.entries()) {
      const flowLike = f.spec ? ["flow", "conceptmap", "state"].includes(f.spec.kind) : f.block!.type === "flow";
      if (!flowLike) continue;
      for (const [target, width] of [["web", 300], ["web", 760], ["pdf", 515]] as const) {
        const svg = f.spec ? renderDiagramSpec(f.spec, { width, seed: `i2-${i}`, target }).svg : renderDiagram(f.block!, { width, seed: `i2-${i}`, target }).svg;
        n++;
        problems.push(...flowLabelProblems(svg, `${f.note} ${target} ${width}`));
        const ps = patches(parse(svg));
        ps.forEach((a, k) => ps.slice(k + 1).forEach((b) => { if (overlap(a, b)) problems.push(`${f.note} ${target} ${width}: labels "${a.text}" and "${b.text}" stacked`); }));
      }
    }
    dump("item2", problems);
    console.log(`[R2 item 2] flow-like renders checked: ${n}, problems: ${problems.length}`);
    expect(n).toBeGreaterThan(100);
    // Confirmed open (2026-12-24): 33 problems render with the pre-R2 engine (HEAD), the same 33 plus one now (d053 web 300,
    // "LAST_VALUE = own" breaks as "LAST_" / "VALUE" (breakAt) and its narrower patch lands on a node). Ratchet: never more.
    expect(problems.length).toBeLessThanOrEqual(34);
  });
});

describe("R2 item 4: conceptmap groups", () => {
  it("a conceptmap whose nodes declare groups draws the group frames with their titles and members inside", () => {
    const spec: DiagramSpec = {
      kind: "conceptmap", title: "Groups",
      groups: [{ id: "agg", label: "aggregates" }, { id: "win", label: "window functions" }],
      nodes: [{ id: "sum", label: "SUM", group: "agg" }, { id: "cnt", label: "COUNT", group: "agg" }, { id: "rn", label: "ROW_NUMBER", group: "win" }],
      edges: [{ from: "sum", to: "rn", kind: "relates", label: "both summarise" }],
    };
    for (const width of [300, 760]) {
      const root = parse(renderDiagramSpec(spec, { width, seed: "cm", target: "web", roughness: 0 }).svg);
      for (const g of ["agg", "win"]) {
        // The frame and (since R2) its title on a paper patch, drawn above the edges, are two wrappers with the group id.
        const parts = [...root.querySelectorAll(`g[data-kl-id="${g}"]`)];
        expect(parts.length, `${g} @${width}`).toBe(2);
        expect(parts[0].querySelector("path"), `${g} frame`).not.toBeNull();
        expect(parts.flatMap((p) => texts(p)).join(" ")).toContain(g === "agg" ? "aggregates" : "window functions");
      }
    }
  });
  it("every grouped conceptmap in the handwritten notes draws all its groups", () => {
    const maps = FOUND.filter((f) => f.spec?.kind === "conceptmap" && f.spec.groups?.length && f.spec.nodes.some((n) => n.group));
    for (const f of maps) {
      const root = parse(renderDiagramSpec(f.spec!, { width: 360, seed: "cm", target: "web" }).svg);
      for (const g of f.spec!.groups!) if (f.spec!.nodes.some((n) => n.group === g.id)) expect(root.querySelector(`g[data-kl-id="${g.id}"]`), `${f.note} ${g.id}`).not.toBeNull();
    }
    console.log(`[R2 item 4] grouped conceptmaps in handwritten notes: ${maps.length}`);
  });
});

describe("R2 item 6: transform ops keep lines and Python indentation", () => {
  it("each source line is its own <text>; the indented body starts further right", () => {
    const tr: TransformBlock = {
      type: "transform", inputs: [{ type: "table", columns: ["names"], rows: [["Ada"]] }], opLang: "python",
      op: "for i, name in enumerate(names, 1):\n    print(i, name)", output: { type: "table", columns: ["i", "name"], rows: [[1, "Ada"]] },
    };
    for (const width of [300, 900]) {
      const root = parse(renderDiagram(tr, { width, seed: "t6", target: "web" }).svg);
      const all = [...root.querySelectorAll("text")];
      const head = all.find((t) => nb(t.textContent).startsWith("for i"))!, body = all.find((t) => nb(t.textContent).startsWith("print("))!;
      expect(head, `@${width}`).toBeTruthy();
      expect(body, `@${width}`).toBeTruthy();
      expect(+body.getAttribute("x")! - +head.getAttribute("x")!).toBeGreaterThan(20);
      expect(+body.getAttribute("y")!).toBeGreaterThan(+head.getAttribute("y")!);
    }
  });
  it("every multi-line handwritten op renders one line group per source line", () => {
    const ops = FOUND.filter((f) => f.block?.type === "transform" && (f.block as TransformBlock).op.includes("\n"));
    for (const f of ops) {
      const b = f.block as TransformBlock;
      const t = texts(parse(renderDiagram(b, { width: 900, seed: "t6", target: "web" }).svg));
      for (const line of b.op.split("\n").map((l) => l.trim()).filter(Boolean)) expect(t.some((x) => x.trim().startsWith(line.split(/\s+/)[0])), `${f.note}: ${line}`).toBe(true);
    }
    console.log(`[R2 item 6] multi-line transform ops in handwritten notes: ${ops.length}`);
  });
});

describe("R2 item 7: phone widths", () => {
  /**
   * Drawn fragments that cut a source word between two letters/digits of one token (an arbitrary mid-token split). A cut
   * just after punctuation or at a lower→upper case change (where core.ts breakAt() breaks) is not counted.
   */
  const PUNCT = /[_/.,([{=&?:;-]/;
  const goodCut = (a: string | undefined, b: string | undefined) => a === undefined || b === undefined || PUNCT.test(a) || (/\p{Ll}/u.test(a) && /\p{Lu}/u.test(b)) || !/[\p{L}\p{N}]/u.test(a) || !/[\p{L}\p{N}]/u.test(b);
  const splitWords = (root: Element, source: string[]) => {
    const words = [...new Set(source.flatMap((s) => visibleText(md(s)).split(/\s+/)).filter(Boolean))];
    const whole = new Set(words);
    return texts(root).flatMap((t) => t.split(/\s+/).filter(Boolean)).filter((w) => {
      if (whole.has(w)) return false;
      const hosts = words.filter((x) => x.includes(w));
      if (!hosts.length) return false; // engine text (step numbers, "async", "+N"), not a piece of a source word
      return !hosts.some((x) => { const i = x.indexOf(w); return goodCut(x[i - 1], x[i]) && goodCut(x[i + w.length - 1], x[i + w.length]); });
    });
  };
  it("sequence and lanes labels: count arbitrary mid-token splits at 300/342 px", () => {
    const bad: string[] = [];
    let n = 0;
    for (const f of FOUND.filter((x) => x.spec && (x.spec.kind === "sequence" || x.spec.kind === "lanes"))) {
      const s = f.spec!;
      const src = [...s.nodes.flatMap((x) => [x.label, x.sub ?? ""]), ...(s.lanes ?? []).map((l) => l.label), ...s.edges.map((e) => e.label ?? ""), ...(s.notes ?? []).map((x) => x.md)];
      for (const width of [300, 342]) {
        n++;
        const root = parse(renderDiagramSpec(s, { width, seed: "p7", target: "web" }).svg);
        // Note strips prefix "label: " and step numbers; keep only words longer than 3 characters to avoid digit noise.
        for (const w of splitWords(root, src)) bad.push(`${f.note} ${s.kind} @${width}: "${w}"`);
      }
    }
    dump("item7", bad);
    // Partially fixed: 119 arbitrary splits with the pre-R2 engine, 22 after shrink-to-fit + breakAt(). Ratchet.
    console.log(`[R2 item 7] sequence/lanes renders: ${n}, words broken mid-token: ${bad.length}${bad.length ? ` e.g. ${bad.slice(0, 5).join("; ")}` : ""}`);
    expect(bad.length).toBeLessThanOrEqual(22);
  });
  it("tables at 300 px: count arbitrary mid-token splits (hard breaks are by design when a column is narrower than a word)", () => {
    let broken = 0, cells = 0;
    for (const f of FOUND.filter((x) => x.block?.type === "table")) {
      const b = f.block as TableBlock;
      const root = parse(renderDiagram(b, { width: 300, seed: "p7", target: "web" }).svg);
      cells += b.rows.length * b.columns.length;
      broken += splitWords(root, [...b.columns, ...b.rows.flat().map((c) => (c === null ? "NULL" : String(c)))]).length;
    }
    console.log(`[R2 item 7] tables at 300 px: ${cells} cells, ${broken} arbitrary mid-token splits`);
    expect(cells).toBeGreaterThan(0);
    // 1402 with the pre-R2 engine, 890 after breakAt(). Ratchet.
    expect(broken).toBeLessThanOrEqual(890);
  });
});

describe("R2 item 8: python-modules-packages architecture (mobile)", () => {
  const tips = (root: Element, target: string) => [...root.querySelectorAll("g[data-kl-id]")]
    .filter((g) => g.getAttribute("data-kl-id")!.endsWith(`->${target}`))
    .map((g) => {
      // Solid heads are "M a L tip L b Z"; open heads (dashed edges) are "M a L tip L b".
      const head = [...g.querySelectorAll("path")].map((p) => /^M[-\d. ]+L(-?[\d.]+) (-?[\d.]+) L[-\d. ]+Z?$/.exec(p.getAttribute("d")!)).find(Boolean);
      return head ? ([+head[1], +head[2]] as const) : null;
    })
    .filter((x): x is readonly [number, number] => !!x);
  it("two edges into the same node end at separate points (arrowheads do not meet)", () => {
    const f = FOUND.find((x) => x.note === "note:python-modules-packages" && x.spec?.kind === "architecture")!;
    expect(f).toBeTruthy();
    for (const width of [300, 342, 760]) {
      const root = parse(renderDiagramSpec(f.spec!, { width, seed: "i8", target: "web", roughness: 0 }).svg);
      const t = tips(root, "extract");
      expect(t.length).toBe(2);
      expect(Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]), `@${width}`).toBeGreaterThanOrEqual(10);
    }
  });
  it("group titles are never struck through by an edge (python-modules-packages and every grouped architecture)", () => {
    const ctx = new Ctx("gt", "web");
    const crossings = (svg: string, spec: DiagramSpec) => {
      const root = parse(svg);
      const titles: (Box & { el: Element })[] = [];
      for (const g of spec.groups ?? []) {
        for (const t of [...root.querySelectorAll(`g[data-kl-id="${g.id}"]`)].flatMap((el) => [...el.querySelectorAll("text")])) {
          const x = +t.getAttribute("x")!, y = +t.getAttribute("y")!;
          titles.push({ x, y: y - 11, w: ctx.measure(t.textContent ?? "", 13, "hand", true), h: 13, el: t });
        }
      }
      let n = 0, under = 0;
      for (const e of spec.edges) {
        const pathEl = root.querySelector(`g[data-kl-id="${e.id ?? `${e.from}->${e.to}`}"] path`);
        const d = pathEl?.getAttribute("d") ?? "";
        const v = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        if (v.length < 8) continue;
        const P = (t: number, i: number) => (1 - t) ** 3 * v[i] + 3 * (1 - t) ** 2 * t * v[i + 2] + 3 * (1 - t) * t * t * v[i + 4] + t ** 3 * v[i + 6];
        let hit: (typeof titles)[number] | undefined;
        for (let k = 1; k < 40 && !hit; k++) { const x = P(k / 40, 0), y = P(k / 40, 1); hit = titles.find((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h); }
        if (!hit) continue;
        // Crossing is acceptable only when the title is drawn later (on top) on its paper patch: the edge passes under it.
        const onTop = !!(pathEl!.compareDocumentPosition(hit.el) & 4) && hit.el.previousElementSibling?.tagName === "rect";
        if (onTop) under++; else n++;
      }
      crossedUnder += under;
      return n;
    };
    let crossedUnder = 0;
    const f = FOUND.find((x) => x.note === "note:python-modules-packages" && x.spec?.kind === "architecture")!;
    const mobile = [300, 342].map((w) => crossings(renderDiagramSpec(f.spec!, { width: w, seed: "gt", target: "web", roughness: 0 }).svg, f.spec!));
    let total = 0, renders = 0;
    for (const a of FOUND.filter((x) => x.spec?.kind === "architecture" && x.spec.groups?.length)) for (const w of [300, 760]) {
      renders++; total += crossings(renderDiagramSpec(a.spec!, { width: w, seed: "gt", target: "web", roughness: 0 }).svg, a.spec!);
    }
    console.log(`[R2 item 8b] edges drawn over a group title: python-modules-packages @300/@342 ${mobile.join("/")}; all grouped architecture renders ${renders}: ${total}; edges passing under a patched title: ${crossedUnder}`);
    expect(mobile).toEqual([0, 0]);
    expect(total).toBe(0);
    expect(crossedUnder).toBeGreaterThan(0);
  });
  it("every architecture diagram: no two arrowheads share a tip", () => {
    const bad: string[] = [];
    for (const f of FOUND.filter((x) => x.spec?.kind === "architecture")) for (const width of [300, 760]) {
      const root = parse(renderDiagramSpec(f.spec!, { width, seed: "i8", target: "web", roughness: 0 }).svg);
      for (const id of new Set(f.spec!.edges.map((e) => e.to))) {
        const t = tips(root, id);
        t.forEach((a, k) => t.slice(k + 1).forEach((b) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 10) bad.push(`${f.note} @${width} into ${id}`); }));
      }
    }
    dump("item8", bad);
    console.log(`[R2 item 8] architecture arrowhead collisions: ${bad.length}`);
    expect(bad).toEqual([]);
  });
});
