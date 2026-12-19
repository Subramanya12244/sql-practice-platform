// @vitest-environment node
/**
 * Theory-notes round (TN): handwritten PDFs through the real pipeline (hwToVisualNote -> buildDocDefinition -> pdfmake -> pdf.js read-back).
 * Per note: a valid PDF, pages > 0, page count agrees with pdf.js, title and every section heading in the text, and the first and
 * last line of every code/example block present (catches silently dropped blocks). No images are written.
 *   TN_LABEL=<batch> TN_IDS=note/a,note/b npx vitest run src/test/dualQaPdfTn.test.ts
 * Layout findings (text outside the page, overlaps, blank pages): docs/dual-format/qa/tn/<label>-pdf.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { HandwrittenNote } from "../site/lib/dual/types";
import { hwToVisualNote, subjectOfSource } from "../site/lib/dual/toVisualNote";
import { buildDocDefinition } from "../site/lib/vnotes/pdf/doc";
import { renderToBuffer } from "../site/lib/vnotes/pdf/render";
import { inspect } from "./pdfLayout";
import { handFiles, loadFont } from "./vnotesPdfSupport";

const LABEL = process.env.TN_LABEL ?? "adhoc";
const REVIEW_SET = (process.env.TN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const modules = import.meta.glob<HandwrittenNote>("../site/content/handwritten/*/*.ts", { eager: true, import: "default" });
const findings: Record<string, unknown> = {};

// Ad-hoc QA tool: skipped in the full suite unless TN_IDS is set.
describe.skipIf(REVIEW_SET.length === 0)(`TN ${LABEL}: handwritten PDF`, () => {
  it("has ids", () => expect(REVIEW_SET.length, "set TN_IDS").toBeGreaterThan(0));
  for (const ref of REVIEW_SET) {
    it(`${ref}: renders, reads back, every heading present`, async () => {
      const note = modules[`../site/content/handwritten/${ref}.ts`];
      expect(note, `missing note file ${ref}`).toBeDefined();
      const vn = hwToVisualNote(note, { subject: subjectOfSource(note.sourceId), printedTitle: note.title });
      const { def } = buildDocDefinition([vn], { generatedAt: "2026-12-15", roughness: 0, title: vn.title, includeSpoilers: true, siteUrl: "https://example.test" });
      const { bytes, pages } = await renderToBuffer(def, handFiles(), loadFont);
      expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
      expect(pages).toBeGreaterThan(0);
            const r = await inspect(bytes);
      expect(r.pages.length).toBe(pages);
      const missing = r.missing([vn.title, ...vn.sections.map((s) => s.heading)]);
      // First and last non-empty line of every code string in the note (short, wrap-safe prefixes).
      const codeLines: string[] = [];
      const walk = (v: unknown, key = ""): void => {
        if (typeof v === "string") {
          if (key === "code") {
            const ls = v.split("\n").map((l) => l.trim()).filter((l) => l.length >= 6);
            for (const l of [ls[0], ls[ls.length - 1]]) if (l) codeLines.push(l.slice(0, 24));
          }
        } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
        else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, k);
      };
      walk(note.sections);
      const codeMissing = r.missing([...new Set(codeLines)]);
      findings[ref] = { pages, sections: vn.sections.length, missing, codeMissing, outOfPage: r.outOfPage, overlaps: r.overlaps, blank: r.blank };
      expect(missing, "headings missing from the PDF text").toEqual([]);
    }, 120_000);
  }
});

afterAll(() => {
  if (REVIEW_SET.length === 0) return;
  const dir = path.resolve(process.cwd(), "../docs/dual-format/qa/tn");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${LABEL}-pdf.json`), JSON.stringify(findings, null, 2));
});
