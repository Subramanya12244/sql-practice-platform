/**
 * Node helpers for the Visual Notes PDF tests: render exactly like the worker (same buildDocDefinition and
 * renderToBuffer), with font files read from disk, then read back with pdf.js (src/test/pdfLayout.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { buildDocDefinition, type DiagramRenderer, type PdfOptions } from "../site/lib/vnotes/pdf/doc";
import { pickHandFiles } from "../site/lib/vnotes/pdf/fonts";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import type { VisualNote } from "../site/lib/vnotes/types";
import { inspect } from "./pdfLayout";

const DIRS = ["src/site/lib/notes/fonts", "node_modules/dejavu-fonts-ttf/ttf", "src/site/lib/vnotes/fonts"];
export const HAND_DIR = "src/site/lib/vnotes/fonts";
export const handFiles = () => pickHandFiles(fs.existsSync(HAND_DIR) ? fs.readdirSync(HAND_DIR) : []);

export async function loadFont(file: string): Promise<string> {
  for (const d of DIRS) {
    const p = path.join(d, file);
    if (fs.existsSync(p)) return fs.readFileSync(p).toString("base64");
  }
  throw new Error(`font file not found: ${file}`);
}

export async function renderNotes(notes: VisualNote[], o: Partial<PdfOptions> = {}, renderDiagram?: DiagramRenderer) {
  const opts: PdfOptions = { includeSpoilers: true, generatedAt: "2026-12-05", siteUrl: "https://example.test", ...o };
  const { def, report } = buildDocDefinition(notes, opts, { renderDiagram });
  const out = await renderToBuffer(def, handFiles(), loadFont);
  return { ...out, report, r: await inspect(out.bytes) };
}

/** Text of each page, joined, for simple presence checks. */
export const pageText = (r: Awaited<ReturnType<typeof inspect>>, n: number) => r.pages[n - 1].boxes.map((b) => b.str).join(" ");
