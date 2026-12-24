/**
 * Renderer hardening R2 (2026-12-24): every diagram of every handwritten note file (all statuses), rendered for the web and
 * the PDF, draws Md marks as styled runs: no raw backtick or `**` reaches the visible SVG text unless the source shows it
 * literally (malformed or code-like marks such as `2 ** 3`, `*args, **kwargs`, `password: ***`), no private-use run marker
 * leaks, and every SVG stays well-formed. Structured assertions only (DOMParser), no screenshots.
 */
import { describe, expect, it } from "vitest";
import { loadAllHandwritten } from "../site/lib/dual/registry";
import { isDiagram, renderDiagram } from "../site/lib/vnotes/diagrams";
import { renderDiagramSpec } from "../site/lib/vnotes/diagrams/spec";
import { inlinePlain } from "../site/lib/vnotes/inline";
import type { DiagramBlock, NoteBlock } from "../site/lib/vnotes/types";
import type { DiagramSpec } from "../site/lib/klib/types";

type Found = { note: string; block?: DiagramBlock; spec?: DiagramSpec };
const strings = (o: unknown, out: string[] = []): string[] => {
  if (typeof o === "string") out.push(o);
  else if (Array.isArray(o)) o.forEach((x) => strings(x, out));
  else if (o && typeof o === "object") Object.values(o).forEach((x) => strings(x, out));
  return out;
};
const visible = (svg: string) => {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  return [...doc.querySelectorAll("text")].map((t) => (t.textContent ?? "").replace(/ /g, " "));
};

describe("R2: Md marks in every handwritten-note diagram", () => {
  it("draw as styled runs on web and PDF targets", async () => {
    const all = await loadAllHandwritten();
    const found: Found[] = [];
    const walk = (o: unknown, note: string) => {
      if (Array.isArray(o)) { o.forEach((x) => walk(x, note)); return; }
      if (!o || typeof o !== "object") return;
      const r = o as Record<string, unknown>;
      if (r.type === "diagram" && r.spec && typeof r.spec === "object") { found.push({ note, spec: r.spec as DiagramSpec }); return; }
      if (typeof r.type === "string" && isDiagram(r as unknown as NoteBlock) && r.type !== "doodle") { found.push({ note, block: r as unknown as DiagramBlock }); return; }
      Object.values(r).forEach((v) => walk(v, note));
    };
    for (const { note } of all) walk(note, note.sourceId);

    const problems: string[] = [];
    let svgs = 0, codeSpans = 0, boldSpans = 0, styledDiagrams = 0;
    for (const [i, f] of found.entries()) {
      const src = strings(f.block ?? f.spec).map(inlinePlain);
      const allowTick = src.some((s) => s.includes("`")), allowStar = src.some((s) => s.includes("**"));
      for (const [target, width] of [["web", 360], ["pdf", 515]] as const) {
        const svg = f.spec
          ? renderDiagramSpec(f.spec, { width, seed: `scan${i}`, target }).svg
          : renderDiagram(f.block!, { width, seed: `scan${i}`, target }).svg;
        svgs++;
        if (/[-]/.test(svg)) problems.push(`${f.note} #${i} ${target}: run marker leaked`);
        const texts = visible(svg);
        if (!allowTick && texts.some((t) => t.includes("`"))) problems.push(`${f.note} #${i} ${target}: raw backtick: ${texts.find((t) => t.includes("`"))}`);
        if (!allowStar && texts.some((t) => t.includes("**"))) problems.push(`${f.note} #${i} ${target}: raw **: ${texts.find((t) => t.includes("**"))}`);
        const c = (svg.match(/class="vn-svg-code"/g) ?? []).length, b = (svg.match(/<tspan [^>]*font-weight="bold"/g) ?? []).length;
        if (target === "web") { codeSpans += c; boldSpans += b; if (c + b) styledDiagrams++; }
      }
    }
    console.log(`[R2 scan] notes ${all.length}, diagrams ${found.length}, svgs ${svgs}, diagrams with styled runs ${styledDiagrams}, code tspans ${codeSpans}, bold tspans ${boldSpans} (web 360)`);
    expect(found.length).toBeGreaterThan(500);
    expect(problems).toEqual([]);
  }, 600_000);
});
