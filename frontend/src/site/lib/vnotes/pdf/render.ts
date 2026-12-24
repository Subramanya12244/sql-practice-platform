/**
 * pdfmake rendering shared by the worker and Node tests: plan the fonts (sanitising the definition),
 * load only the files the plan names, render to bytes, count pages.
 */
import type { TDocumentDefinitions } from "pdfmake/interfaces";
import { planFonts, type FontPlan, type HandFiles } from "./fonts";
import { PAGE } from "./doc";

export interface FontReport { tier: FontPlan["tier"]; hand: FontPlan["hand"]; files: string[]; outside: string[]; handOutside: string[] }
type Dyn = (p: number, n: number, s: unknown) => unknown;
interface PdfMake { createPdf: (d: unknown, a: unknown, f: unknown, v: unknown) => { getBuffer: (cb: (b: Uint8Array) => void) => void } }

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
    try { pdfMake.createPdf(def, undefined, plan.fonts, vfs).getBuffer(resolve); } catch (e) { reject(e); }
  });
  return { bytes, pages, fonts: { tier: plan.tier, hand: plan.hand, files: plan.files, outside: plan.outside, handOutside: plan.handOutside } };
}
