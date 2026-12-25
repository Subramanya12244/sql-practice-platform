/**
 * pdfmake rendering shared by the worker and Node tests: plan the fonts (sanitising the definition),
 * load only the files the plan names, render to bytes, count pages.
 */
import type { TDocumentDefinitions } from "pdfmake/interfaces";
import { planFonts, type FontPlan, type HandFiles } from "./fonts";
import { PAGE } from "./doc";

export interface FontReport { tier: FontPlan["tier"]; hand: FontPlan["hand"]; files: string[]; outside: string[]; handOutside: string[] }
type Dyn = (p: number, n: number, s: unknown) => unknown;
/** The pdfkit document pdfmake returns from getStream() (a readable stream). */
interface PdfKitDoc { on: (ev: string, fn: (x?: unknown) => void) => void; read: (n: number) => Uint8Array | null; end: () => void }
interface PdfMake { createPdf: (d: unknown, a: unknown, f: unknown, v: unknown) => { getStream: () => PdfKitDoc } }

/** `load(file)` returns the font file as base64 (worker: fetch + cache; tests: fs). */
export async function renderToBuffer(def: TDocumentDefinitions, hand: HandFiles, load: (file: string) => Promise<string>): Promise<{ bytes: Uint8Array; pages: number; fonts: FontReport }> {
  const size = { width: PAGE.W, height: PAGE.H, orientation: "portrait" };
  const header = def.header as Dyn | undefined, footer = def.footer as Dyn | undefined;
  const plan = planFonts(def as unknown as Record<string, unknown>, [header?.(2, 2, size), footer?.(2, 2, size)].filter(Boolean), hand);
  const vfs: Record<string, string> = {};
  for (const f of plan.files) vfs[f] = await load(f);
  let pages = 0;
  // planFonts wraps header/footer with the per-glyph fallback: count pages around the wrapped footer.
  const planned = def.footer as Dyn | undefined;
  if (planned) def.footer = ((p: number, n: number, s: unknown) => { pages = n; return planned(p, n, s); }) as TDocumentDefinitions["footer"];
  const mod = await import("pdfmake/build/pdfmake");
  const pdfMake = ((mod as { default?: unknown }).default ?? mod) as PdfMake;
  const bytes: Uint8Array = await new Promise((resolve, reject) => {
    try {
      // getStream() without a callback builds the document synchronously, so a layout error (pdfmake throws strings such as
      // "Node id 'x' already exists") lands in this catch. getBuffer() builds it inside a promise callback pdfmake never
      // handles: the error became an unhandled rejection and the request hung with no message (the merged-export stall, J3).
      // getBuffer's only other step pre-fetches http(s) fonts and images; every font here comes from `vfs` and no image is a URL.
      // The bytes are read exactly as pdfmake's own _flushDoc reads them.
      const doc = pdfMake.createPdf(def, undefined, plan.fonts, vfs).getStream();
      const chunks: Uint8Array[] = [];
      doc.on("readable", () => {
        let chunk: Uint8Array | null;
        while ((chunk = doc.read(Number.MAX_SAFE_INTEGER)) !== null) chunks.push(chunk);
      });
      doc.on("end", () => {
        const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
        let at = 0;
        for (const c of chunks) { out.set(c, at); at += c.byteLength; }
        resolve(out);
      });
      doc.on("error", (e) => reject(e instanceof Error ? e : new Error(String(e))));
      doc.end();
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
  return { bytes, pages, fonts: { tier: plan.tier, hand: plan.hand, files: plan.files, outside: plan.outside, handOutside: plan.handOutside } };
}
