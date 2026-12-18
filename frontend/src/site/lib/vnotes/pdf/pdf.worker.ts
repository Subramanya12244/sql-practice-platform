/// <reference lib="webworker" />
/**
 * Visual Notes PDF worker (module worker; same messaging pattern as lib/notes/pdf.worker.ts).
 * Builds the definition (incl. renderDiagram for every diagram), loads only the font files it needs
 * (Cache API + memory, content-hashed URLs) and posts the PDF bytes back.
 */
import coreSans from "../../notes/fonts/DejaVuSans.core.ttf?url";
import coreSansBold from "../../notes/fonts/DejaVuSans-Bold.core.ttf?url";
import coreSansIt from "../../notes/fonts/DejaVuSans-Oblique.core.ttf?url";
import coreMono from "../../notes/fonts/DejaVuSansMono.core.ttf?url";
import coreMonoBold from "../../notes/fonts/DejaVuSansMono-Bold.core.ttf?url";
import sans from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import sansBold from "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url";
import sansIt from "dejavu-fonts-ttf/ttf/DejaVuSans-Oblique.ttf?url";
import sansBoldIt from "dejavu-fonts-ttf/ttf/DejaVuSans-BoldOblique.ttf?url";
import mono from "dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf?url";
import monoBold from "dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf?url";
import monoIt from "dejavu-fonts-ttf/ttf/DejaVuSansMono-Oblique.ttf?url";
import monoBoldIt from "dejavu-fonts-ttf/ttf/DejaVuSansMono-BoldOblique.ttf?url";
import type { VisualNote } from "../types";
import { buildDocDefinition, type PdfOptions } from "./doc";
import { pickHandFiles } from "./fonts";
import { renderToBuffer, type FontReport } from "./render";
// G (dual-format library): printed and merged printed + handwritten PDFs, same renderer and fonts.
import { buildDualDoc, type DualPdfRequest } from "../../dual/printedPdf";

/** Agent A's handwriting TTFs (lib/vnotes/fonts/*.ttf); an empty match falls back to DejaVu. */
const HAND_URLS = import.meta.glob<string>("../fonts/*.ttf", { query: "?url", import: "default", eager: true });
const handByName = Object.fromEntries(Object.entries(HAND_URLS).map(([path, url]) => [path.split("/").pop()!, url]));
const HAND = pickHandFiles(Object.keys(handByName));

const URLS: Record<string, string> = {
  "DejaVuSans.core.ttf": coreSans, "DejaVuSans-Bold.core.ttf": coreSansBold, "DejaVuSans-Oblique.core.ttf": coreSansIt,
  "DejaVuSansMono.core.ttf": coreMono, "DejaVuSansMono-Bold.core.ttf": coreMonoBold,
  "DejaVuSans.ttf": sans, "DejaVuSans-Bold.ttf": sansBold, "DejaVuSans-Oblique.ttf": sansIt, "DejaVuSans-BoldOblique.ttf": sansBoldIt,
  "DejaVuSansMono.ttf": mono, "DejaVuSansMono-Bold.ttf": monoBold, "DejaVuSansMono-Oblique.ttf": monoIt, "DejaVuSansMono-BoldOblique.ttf": monoBoldIt,
  ...handByName,
};
const CACHE = "df-vnotes-pdf-fonts-v1";
const memory = new Map<string, Promise<string>>();
function load(file: string): Promise<string> {
  const url = URLS[file];
  if (!url) return Promise.reject(new Error(`Unknown font file ${file}`));
  let p = memory.get(url);
  if (!p) {
    p = (async () => {
      const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => undefined) : undefined;
      let res = cache ? await cache.match(url) : undefined;
      if (!res) {
        res = await fetch(url);
        if (!res.ok) throw new Error(`Font download failed (${res.status})`);
        if (cache) await cache.put(url, res.clone()).catch(() => undefined);
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(bin);
    })();
    memory.set(url, p);
    p.catch(() => memory.delete(url));
  }
  return p;
}

export interface VnPdfRequest { id: number; notes: VisualNote[]; options: PdfOptions }
export type VnPdfResponse =
  | { id: number; ok: true; pdf: ArrayBuffer; pages: number; fonts: FontReport; split: string[]; landscape: string[] }
  | { id: number; ok: false; error: string };

self.onmessage = async (e: MessageEvent<VnPdfRequest | DualPdfRequest>) => {
  const { id } = e.data;
  const post = (m: VnPdfResponse, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
  try {
    // G: a `dual` request carries printed sources and handwritten notes in order; every other request is unchanged.
    const { def, report } = "dual" in e.data
      ? { def: buildDualDoc(e.data.dual, e.data.options).def, report: { split: [] as string[], landscape: [] as string[] } }
      : buildDocDefinition(e.data.notes, e.data.options);
    const { bytes, pages, fonts } = await renderToBuffer(def, HAND, load);
    const pdf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    post({ id, ok: true, pdf, pages, fonts, split: report.split, landscape: report.landscape }, [pdf]);
  } catch (err) {
    post({ id, ok: false, error: (err as Error)?.message || String(err) });
  }
};
