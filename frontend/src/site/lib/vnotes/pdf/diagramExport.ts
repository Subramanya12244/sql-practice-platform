/**
 * Diagram export: standalone SVG (renders without the site's fonts thanks to font-family fallbacks)
 * and PNG (the same SVG rasterised on a canvas at 2×, with the handwriting font embedded as a data URI).
 * GIF is not offered: see docs/roadmap/VISUAL_NOTES_E_NOTES.md ("GIF decision").
 */
import { isDiagram, renderDiagram, type DiagramResult } from "../diagrams";
import type { DiagramBlock, NoteBlock, VisualNote } from "../types";
import { VN_FONTS } from "../ink";
import { escapeXml } from "./sketch";

export interface NoteDiagram { key: string; label: string; block: DiagramBlock; seed: string; sectionId: string }

const TYPE_LABEL: Record<DiagramBlock["type"], string> = {
  flow: "Flow", mindmap: "Mind map", er: "ER diagram", table: "Table", dataframe: "DataFrame", array: "Array", transform: "Transform", trace: "Trace", doodle: "Sketch",
};
const plain = (md: string) => md.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "").trim();

/** Diagrams of a note in reading order (doodles are decoration and are skipped; spoilers only when included). */
export function listNoteDiagrams(note: VisualNote, includeSpoilers: boolean): NoteDiagram[] {
  const out: NoteDiagram[] = [];
  for (const sec of note.sections) {
    if (sec.spoiler && !includeSpoilers) continue;
    const visit = (b: NoteBlock, seed: string) => {
      if (b.type === "compare") { b.left.blocks.forEach((x, i) => visit(x, `${seed}-l${i}`)); b.right.blocks.forEach((x, i) => visit(x, `${seed}-r${i}`)); return; }
      if (!isDiagram(b) || b.type === "doodle") return;
      if (b.type === "trace" && b.spoiler && !includeSpoilers) return;
      const n = out.filter((d) => d.sectionId === sec.id).length + 1;
      const what = b.caption ? plain(b.caption) : b.type === "mindmap" ? b.center : TYPE_LABEL[b.type];
      out.push({ key: seed, seed, sectionId: sec.id, block: b, label: `${sec.heading} — ${TYPE_LABEL[b.type]}${n > 1 ? ` ${n}` : ""}${what && what !== TYPE_LABEL[b.type] ? `: ${what}` : ""}`.slice(0, 120) });
    };
    sec.blocks.forEach((b, i) => visit(b, `${note.id}#${sec.id}#${i}`));
  }
  return out;
}

export const FONT_STACK = {
  [VN_FONTS.hand]: `'${VN_FONTS.hand}', Kalam, 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive`,
  [VN_FONTS.text]: `'${VN_FONTS.text}', Inter, 'DejaVu Sans', 'Helvetica Neue', Arial, sans-serif`,
  [VN_FONTS.mono]: `'${VN_FONTS.mono}', 'JetBrains Mono', 'DejaVu Sans Mono', Menlo, Consolas, monospace`,
} as Record<string, string>;
const familyStack = (value: string) => {
  const first = value.split(",")[0].trim().replace(/['"]/g, "");
  const map: Record<string, string> = { "vn hand": VN_FONTS.hand, kalam: VN_FONTS.hand, "vn text": VN_FONTS.text, dejavusans: VN_FONTS.text, "vn mono": VN_FONTS.mono, dejavusansmono: VN_FONTS.mono };
  const key = map[first.toLowerCase()];
  return key ? FONT_STACK[key] : value;
};

/**
 * Make a renderer SVG standalone: XML prolog, xmlns, title + role, font-family fallback stacks (attributes and
 * inline styles), no animation attributes, no scripts or event handlers. `fontCss` (an @font-face block) is embedded
 * in a <style> for PNG rasterising.
 */
export function standaloneSvg(svg: string, o: { title: string; fontCss?: string }): string {
  let s = svg.trim().replace(/^<\?xml[^>]*>\s*/, "");
  s = s.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/\son[a-z]+="[^"]*"/gi, "");
  s = s.replace(/\sdata-vn-[\w-]+="[^"]*"/g, "");
  s = s.replace(/font-family="([^"]*)"/g, (_m, v: string) => `font-family="${familyStack(v.replace(/&quot;/g, "'")).replace(/"/g, "'")}"`);
  s = s.replace(/font-family='([^']*)'/g, (_m, v: string) => `font-family="${familyStack(v).replace(/"/g, "'")}"`);
  s = s.replace(/font-family:\s*([^;"]+)/g, (_m, v: string) => `font-family: ${familyStack(v.trim()).replace(/"/g, "'")}`);
  const open = /<svg\b[^>]*>/.exec(s);
  if (!open) throw new Error("Not an SVG document.");
  let tag = open[0];
  if (!/\sxmlns=/.test(tag)) tag = tag.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/\srole=/.test(tag)) tag = tag.replace("<svg", '<svg role="img"');
  if (!/\saria-label=/.test(tag)) tag = tag.replace("<svg", `<svg aria-label="${escapeXml(o.title)}"`);
  if (!/\sfont-family=/.test(tag)) tag = tag.replace(/\/?>$/, (end) => ` font-family="${FONT_STACK[VN_FONTS.text].replace(/"/g, "'")}"${end}`);
  const hasTitle = /<title[\s>]/.test(s.slice(open.index + open[0].length, open.index + open[0].length + 400));
  const head = (hasTitle ? "" : `<title>${escapeXml(o.title)}</title>`) + (o.fontCss ? `<style>${o.fontCss}</style>` : "");
  return `<?xml version="1.0" encoding="UTF-8"?>\n${s.slice(0, open.index)}${tag}${head}${s.slice(open.index + open[0].length)}`;
}

export interface ExportedDiagram { svg: string; width: number; height: number }
/** Render a note diagram for export. Uses the "pdf" target: self-contained output with literal font names. */
export function exportDiagramSvg(d: NoteDiagram, o: { width?: number; roughness?: number; fontCss?: string; render?: (b: DiagramBlock, x: Parameters<typeof renderDiagram>[1]) => DiagramResult } = {}): ExportedDiagram {
  const r = (o.render ?? renderDiagram)(d.block, { width: o.width ?? 960, seed: d.seed, target: "pdf", roughness: o.roughness ?? 1 });
  return { svg: standaloneSvg(r.svg, { title: d.label, fontCss: o.fontCss }), width: r.width, height: r.height };
}

// ── Browser only ─────────────────────────────────────────────────────────
/** Agent A's web handwriting fonts (src/site/fonts/vn-*.woff2); empty until they exist. */
const HAND_WOFF2 = import.meta.glob<string>("../../../fonts/vn-*.woff2", { query: "?url", import: "default" });
const MAX_FONT_BYTES = 160_000;
let fontCss: Promise<string> | null = null;
/** @font-face rules with the handwriting font as data URIs ("" when unavailable or too large). */
export function handFontCss(): Promise<string> {
  fontCss ??= (async () => {
    const rules: string[] = [];
    for (const [path, get] of Object.entries(HAND_WOFF2)) {
      try {
        const url = await get();
        const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
        if (buf.length > MAX_FONT_BYTES) continue;
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        const weight = /bold|700/i.test(path) ? 700 : 400;
        rules.push(`@font-face{font-family:'${VN_FONTS.hand}';font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`);
      } catch { /* skip this face; the fallback stack still renders */ }
    }
    return rules.join("");
  })();
  return fontCss;
}

/** Largest canvas area that every current browser accepts (Safari: 16.7 Mpx). */
const MAX_AREA = 16_000_000;
/** Rasterise an SVG on a white canvas at `scale` (2× by default, reduced if the canvas would be too large). */
export async function svgToPng(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const s = Math.max(0.5, Math.min(scale, Math.sqrt(MAX_AREA / (width * height))));
  const img = new Image();
  img.decoding = "sync";
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  // Embedded data-URI fonts are ready after decode in Chromium/Firefox; one more frame helps WebKit.
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * s); canvas.height = Math.round(height * s);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed."))), "image/png"));
}

export async function diagramBlob(d: NoteDiagram, format: "svg" | "png", roughness: 0 | 1 = 1): Promise<Blob> {
  if (format === "svg") return new Blob([exportDiagramSvg(d, { roughness }).svg], { type: "image/svg+xml" });
  const e = exportDiagramSvg(d, { roughness, fontCss: await handFontCss() });
  return svgToPng(e.svg, e.width, e.height, 2);
}
