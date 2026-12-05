// @vitest-environment node
// Visual Notes PDF export (Agent E): real PDFs rendered with pdfmake + the production fonts, read back with pdf.js.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { FIXTURE_NOTE } from "../site/lib/vnotes/fixtures";
import type { DiagramBlock, NoteBlock, NoteSection, VisualNote } from "../site/lib/vnotes/types";
import type { DiagramOptions, DiagramResult } from "../site/lib/vnotes/diagrams";
import { HIDDEN_SOLUTION, MIN_DIAGRAM_SCALE, PY_REDACTED, codeCols, wrapCodeLines } from "../site/lib/vnotes/pdf/doc";
import { inHand } from "../site/lib/vnotes/pdf/fonts";
import { svgBand } from "../site/lib/vnotes/pdf/sketch";
import type { Report } from "./pdfLayout";
import { HAND_DIR, handFiles, pageText, renderNotes } from "./vnotesPdfSupport";

const clean = (r: Report) => {
  expect(r.outOfPage, "text outside the page").toEqual([]);
  expect(r.outsideMargins, "text outside the margins").toEqual([]);
  expect(r.overlaps, "overlapping text").toEqual([]);
  expect(r.blank, "blank pages").toEqual([]);
};

/** Test renderer: every diagram says which block type it is, so the text layer proves it was embedded. */
const labelled = (b: DiagramBlock, o: DiagramOptions): DiagramResult => {
  const h = 90;
  return { width: o.width, height: h, steps: 1, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${o.width}" height="${h}" viewBox="0 0 ${o.width} ${h}"><rect x="2" y="2" width="${o.width - 4}" height="${h - 4}" fill="none" stroke="#2a2a2e"/><text x="12" y="40" font-family="VN Hand" font-size="16">DIAGRAM-${b.type}</text><text x="12" y="70" font-family="VN Mono" font-size="10">${o.target}</text></svg>` };
};
const tall = (rows: number) => (_b: DiagramBlock, o: DiagramOptions): DiagramResult => {
  const h = rows * 100 + 40;
  const texts = Array.from({ length: rows }, (_, i) => `<g transform="translate(0, ${i * 100})"><rect x="10" y="20" width="${o.width - 20}" height="70" fill="none" stroke="#1d5fa6"/><text x="20" y="60" font-family="VN Text" font-size="14">ROW${String(i).padStart(2, "0")}</text></g>`).join("");
  return { width: o.width, height: h, steps: rows, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${o.width}" height="${h}" viewBox="0 0 ${o.width} ${h}">${texts}</svg>` };
};
const wide = (_b: DiagramBlock, o: DiagramOptions): DiagramResult => {
  const w = Math.max(o.width, 1180), h = 260;
  return { width: w, height: h, steps: 1, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="none" stroke="#000"/><text x="20" y="40" font-size="14">WIDEDIAGRAM</text></svg>` };
};

const note = (over: Partial<VisualNote> & { sections: NoteSection[] }): VisualNote => ({
  version: 1, id: "sql:synthetic", kind: "sql", subject: "sql", title: "Synthetic note", summary: "Synthetic test note.", topic: "Aggregation",
  difficulty: "Easy", source: { datasetId: "northwind" }, tags: [], related: [], validation: { status: "complete", checks: [], missing: [] }, ...over,
});
const flow: DiagramBlock = { type: "flow", nodes: [{ id: "a", label: "A" }], edges: [] };

const LONG_TOKEN = "x".repeat(40) + "_" + Array.from({ length: 30 }, (_, i) => `seg${i}`).join("");
const LONG_CODE = [
  "SELECT customer_id,",
  `       ${LONG_TOKEN} AS very_long_identifier_that_keeps_going_and_going_beyond_the_column_limit_of_the_page,`,
  ...Array.from({ length: 70 }, (_, i) => `       SUM(CASE WHEN EXTRACT(MONTH FROM o.order_date) = ${(i % 12) + 1} THEN od.unit_price * od.quantity ELSE 0 END) AS month_${i},`),
  "       COUNT(*) AS n",
  "FROM orders o JOIN order_details od ON od.order_id = o.order_id GROUP BY customer_id;",
].join("\n");
const LONG_NOTE = note({
  id: "sql:long", title: "Long synthetic note with many sections",
  sections: Array.from({ length: 9 }, (_, i): NoteSection => ({
    id: `s${i}`, heading: `Section number ${i + 1} about grouping and joins`, kicker: String(i + 1),
    blocks: [
      { type: "prose", md: `Paragraph ${i}: ` + "Aggregate functions summarise many rows into one value per group. ".repeat(6) },
      { type: "bullets", items: ["First point with `code`", "Second point with **bold** text", "Third point"], style: i % 2 ? "number" : "dot" },
      { type: "callout", tone: (["definition", "warning", "result", "advanced", "tip"] as const)[i % 5], title: "Remember", md: "Every non-aggregated column goes in `GROUP BY`." },
      ...(i === 4 ? [{ type: "code", lang: "sql", code: LONG_CODE, annotations: [{ line: 2, note: "this line is far too long and wraps" }] } satisfies NoteBlock] : []),
    ],
  })),
});

describe("Visual Notes PDF", () => {
  it("renders the fixture: every block type in the text layer, clean layout, page numbers", async () => {
    const { r, pages, report } = await renderNotes([FIXTURE_NOTE], {}, labelled);
    clean(r);
    expect(pages).toBe(r.pages.length);
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(report.diagrams).toBe(9); // flow, mindmap, er, table, doodle, dataframe, array, transform, trace
    expect(r.missing([
      // title block
      "Fixture: every block type", "SQL PROBLEM NOTE", "Difficulty: Medium", "Topic: Fixture", "Dataset: northwind", "Generated: 2026-12-05", "Status: needs review",
      // headings
      "Text blocks", "Code", "Diagrams", "Python visuals",
      // prose, bullets, callouts (label + glyph), margin, glossary, steps
      "Revenue per line is", "order_details", "Join on", "Group by customer", "DEFINITION · Revenue", "WATCH OUT", "KEY POINT", "ADVANCED", "TIP",
      "Start from the table that holds the measure.", "price at sale", "customer_id", "5-letter code, PK of customers", "Aggregate", "SUM per customer", "with the average",
      // code + annotations + compare
      "SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue", "line 2:", "one row per customer", "Wrong", "Right", "Verdict:",
      // every diagram type embedded as SVG with real text
      ...["flow", "mindmap", "er", "table", "doodle", "dataframe", "array", "transform", "trace"].map((t) => `DIAGRAM-${t}`),
      "See also", "SQL questions",
    ])).toEqual([]);
    for (let p = 1; p <= pages; p++) expect(pageText(r, p)).toContain(`Page ${p} of ${pages}`);
    // Running header: document title on every page, the current section on later pages.
    expect(pageText(r, 1)).toContain("DataForge Visual Notes · Fixture: every block type");
    // The header names the first section that starts on the page (page 1: section 1, page 2: section 2).
    const header = (p: number) => r.pages[p - 1].boxes.filter((b) => b.y < 50).map((b) => b.str).join(" ");
    expect(header(1)).toContain("1. Text blocks");
    expect(header(2)).toContain("2. Code");
    expect(header(pages)).toMatch(/\d\. (Diagrams|Python visuals)/);
  });

  it("renders the fixture with the real renderDiagram (stub or Agent A's) without layout problems", async () => {
    const { r, fonts, report } = await renderNotes([FIXTURE_NOTE], { roughness: 0 });
    expect(r.outOfPage, "text outside the page").toEqual([]);
    expect(r.overlaps, "overlapping text").toEqual([]);
    expect(r.blank, "blank pages").toEqual([]);
    expect(r.outsideMargins, "text outside the margins").toEqual([]);
    expect(report.diagrams).toBe(9);
    expect(fonts.outside).toEqual([]);
    expect(fonts.handOutside, "hand-font SVG text the handwriting font cannot draw").toEqual([]);
    expect(r.missing(["Fixture: every block type", "Python visuals", "customers", "order_details", "Northwind"])).toEqual([]);
  });

  it("excludes spoilers when includeSpoilers is false", async () => {
    const { r } = await renderNotes([FIXTURE_NOTE], { includeSpoilers: false }, labelled);
    clean(r);
    const squash = r.text.replace(/\s+/g, "");
    expect(squash).not.toContain("SUM(od.unit_price*od.quantity*(1-od.discount))ASrevenue");
    expect(r.text).not.toContain("REFERENCE SOLUTION");
    expect(r.missing([HIDDEN_SOLUTION])).toEqual([]);
    // Non-spoiler code (the compare block) stays.
    expect(r.missing(["GROUP BY customer_id;"])).toEqual([]);
    // Spoiler sections are replaced by the same line.
    const sec = note({ sections: [{ id: "sol", heading: "Solution", spoiler: true, blocks: [{ type: "prose", md: "SECRETSOLUTIONTEXT" }] }] });
    const s = await renderNotes([sec], { includeSpoilers: false });
    expect(s.r.text).not.toContain("SECRETSOLUTIONTEXT");
    expect(s.r.missing(["Solution", HIDDEN_SOLUTION])).toEqual([]);
  });

  it("long notes run over several pages; long code lines wrap with a continuation mark and are never clipped", async () => {
    const { r, pages } = await renderNotes([LONG_NOTE]);
    clean(r);
    expect(pages).toBeGreaterThan(2);
    expect(r.missing([LONG_TOKEN, "very_long_identifier_that_keeps_going_and_going_beyond_the_column_limit_of_the_page", "month_69", "GROUP BY customer_id;"])).toEqual([]);
    expect(r.text).toContain("↪");
    for (let p = 1; p <= pages; p++) expect(pageText(r, p)).toContain(`Page ${p} of ${pages}`);
    // Wrapped lines never exceed the column count.
    const cols = codeCols(499.28);
    for (const l of wrapCodeLines(LONG_CODE, "sql", cols)) expect(l.runs.map((x) => x.text).join("").length).toBeLessThanOrEqual(cols);
  });

  it("collections get a cover with contents; every note starts on a new page", async () => {
    const a = note({ id: "sql:a", title: "Alpha note", sections: [{ id: "x", heading: "Alpha section", blocks: [{ type: "prose", md: "alpha body" }] }] });
    const b = note({ id: "sql:b", title: "Beta note", sections: [{ id: "x", heading: "Beta section", blocks: [{ type: "prose", md: "beta body" }] }] });
    const { r, pages } = await renderNotes([a, b, FIXTURE_NOTE], { title: "Topic: Aggregation", subtitle: "Topic collection", notice: "This PDF includes the first 3 of 52 notes." }, labelled);
    clean(r);
    const p1 = pageText(r, 1);
    expect(p1).toContain("Contents");
    expect(p1).toContain("Topic collection · 3 notes");
    expect(p1).toContain("first 3 of 52");
    for (const t of ["Alpha note", "Beta note", "Fixture: every block type"]) expect(p1).toContain(t);
    expect(pageText(r, 2)).toContain("Alpha note");
    expect(pageText(r, 3)).toContain("Beta note");
    expect(pageText(r, 4)).toContain("Fixture: every block type");
    expect(pageText(r, pages)).toContain(`Page ${pages} of ${pages}`);
  });

  it("embeds the fonts (DejaVu text + mono; the handwriting TTF once it exists)", async () => {
    const { bytes, fonts } = await renderNotes([FIXTURE_NOTE], {}, labelled);
    const raw = Buffer.from(bytes).toString("latin1");
    expect(raw).toMatch(/\/BaseFont \/[A-Z]{6}\+DejaVuSans\b/);
    expect(raw).toMatch(/\/BaseFont \/[A-Z]{6}\+DejaVuSansMono/);
    expect(fonts.outside).toEqual([]);
    const hand = handFiles();
    if (hand.regular || hand.bold) {
      expect(fonts.hand).toBe("embedded");
      expect(raw).toMatch(/\/BaseFont \/[A-Z]{6}\+Kalam/);
    } else {
      expect(fonts.hand).toBe("fallback");
    }
    // A character outside the core subsets switches to the full DejaVu fonts.
    const greek = note({ sections: [{ id: "g", heading: "Greek", blocks: [{ type: "prose", md: "Σ over all rows ≈ ∑ → Ωmega ⌘" }] }] });
    const g = await renderNotes([greek]);
    expect(g.fonts.tier).toBe("full");
    expect(g.r.missing(["Σ over all rows"])).toEqual([]);
  });

  it("the handwriting-font character set matches the TTF (skipped until Agent A adds it)", async () => {
    const hand = handFiles();
    if (!hand.regular) return;
    const fontkitPath = "@foliojs-fork/fontkit"; // untyped transitive dependency of pdfmake
    const fontkit = (await import(/* @vite-ignore */ fontkitPath)) as { default?: unknown; create?: unknown };
    const fk = (fontkit.create ? fontkit : fontkit.default) as { create: (b: Buffer) => { hasGlyphForCodePoint: (cp: number) => boolean } };
    const f = fk.create(fs.readFileSync(`${HAND_DIR}/${hand.regular}`));
    const missing: string[] = [];
    for (let cp = 0x20; cp < 0x2100; cp++) if (inHand(cp) && !f.hasGlyphForCodePoint(cp)) missing.push(cp.toString(16));
    expect(missing).toEqual([]);
  });

  it("tall diagrams: own page scaled to fit when readable, else split into parts without duplicate text", async () => {
    const mid = note({ sections: [{ id: "d", heading: "Medium tall", blocks: [{ type: "prose", md: "intro" }, flow] }] });
    const m = await renderNotes([mid], {}, tall(8)); // 840 pt: scaled ≈ 0.72
    clean(m.r);
    expect(m.report.scaled.length).toBe(1);
    expect(m.report.split).toEqual([]);
    const huge = note({ sections: [{ id: "d", heading: "Very tall", blocks: [{ type: "prose", md: "intro" }, flow] }] });
    const h = await renderNotes([huge], {}, tall(26)); // 2640 pt: would need 0.25 → split
    clean(h.r);
    expect(h.report.split.length).toBe(1);
    expect(h.r.text).toContain("part 1 of");
    for (let i = 0; i < 26; i++) {
      const label = `ROW${String(i).padStart(2, "0")}`;
      const n = h.r.pages.flatMap((p) => p.boxes).filter((b) => b.str === label).length;
      expect(n, label).toBeGreaterThanOrEqual(1);
      expect(n, label).toBeLessThanOrEqual(2); // a row in the overlap may repeat once, never more
    }
  });

  it("splitting removes text outside the band", () => {
    const svg = tall(10)(flow, { width: 400, seed: "s", target: "pdf" }).svg;
    const band = svgBand(svg, 300, 300, 400, 300);
    expect(band).toContain("ROW03");
    expect(band).toContain("ROW04");
    expect(band).not.toContain("ROW00");
    expect(band).not.toContain("ROW08");
    expect(MIN_DIAGRAM_SCALE).toBeGreaterThanOrEqual(0.5);
  });

  it("very wide diagrams get a landscape page, then the note returns to portrait", async () => {
    const n = note({ sections: [
      { id: "w", heading: "Wide", blocks: [{ type: "prose", md: "before" }, flow, { type: "prose", md: "AFTERWIDE paragraph" }] },
    ] });
    const { r, report } = await renderNotes([n], {}, wide);
    clean(r);
    expect(report.landscape.length).toBe(1);
    const land = r.pages.find((p) => p.width > p.height)!;
    expect(land.boxes.map((b) => b.str).join(" ")).toContain("WIDEDIAGRAM");
    const after = r.pages.find((p) => p.boxes.some((b) => b.str.includes("AFTERWIDE")))!;
    expect(after.height).toBeGreaterThan(after.width);
  });

  it("a section heading never ends a page (lists, tables and hidden solutions alike)", async () => {
    // Filler of growing length after each list sweeps the next heading across the page bottom.
    const sections: NoteSection[] = Array.from({ length: 24 }, (_, i) => ({
      id: `h${i}`, heading: `HEADING${i} title`,
      blocks: [
        i % 3 === 0
          ? { type: "bullets", items: Array.from({ length: 4 }, (_, k) => `List item ${k} of section ${i} with some words`) }
          : i % 3 === 1
            ? { type: "table", columns: ["a", "b", "c"], rows: Array.from({ length: 15 }, (_, k) => [k, `row ${k}`, k * 2]) }
            : { type: "code", lang: "sql", spoiler: true, code: "SELECT 1;" },
        { type: "prose", md: "Filler words for the sweep. ".repeat(3 + (i * 7) % 23) },
      ],
    }));
    for (const includeSpoilers of [false, true]) {
      const { r } = await renderNotes([note({ sections })], { includeSpoilers }, labelled);
      clean(r);
      for (const pg of r.pages) {
        const bottom = Math.max(...pg.content.map((b) => b.y));
        const stranded = pg.content.filter((b) => /^HEADING\d/.test(b.str) && bottom - b.y < 30);
        expect(stranded.map((b) => b.str), `page ${pg.n} ends with a heading`).toEqual([]);
      }
    }
  });

  it("ruled paper renders; Python notes without the solution say so", async () => {
    const py = note({ id: "python:demo", kind: "python", subject: "pandas", title: "Pandas demo", sections: [{ id: "a", heading: "Idea", blocks: [{ type: "prose", md: "groupby" }] }] });
    const { r } = await renderNotes([py], { paper: "ruled", redacted: ["python:demo"] });
    clean(r);
    expect(r.missing(["PANDAS PROBLEM NOTE", PY_REDACTED])).toEqual([]);
  });

  it("real notes (Agent C providers) render cleanly: q06 with the solution, a redacted Pandas note", async () => {
    const { setJsonFetcher } = await import("../site/lib/data");
    setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(`public${p}`, "utf8")));
    const { loadSqlNote } = await import("../site/lib/vnotes/providers/sql");
    const { loadPythonNote } = await import("../site/lib/vnotes/providers/python");
    const q06 = (await loadSqlNote("q06-customers-above-average-revenue"))!;
    expect(q06).toBeTruthy();
    const sql = await renderNotes([q06], { includeSpoilers: true });
    expect(sql.r.outOfPage).toEqual([]);
    expect(sql.r.overlaps).toEqual([]);
    expect(sql.r.blank).toEqual([]);
    expect(sql.fonts.outside).toEqual([]);
    expect(sql.r.missing([q06.title, ...q06.sections.map((x) => x.heading)])).toEqual([]);
    const hiddenSql = await renderNotes([q06], { includeSpoilers: false });
    expect(hiddenSql.r.missing([HIDDEN_SOLUTION])).toEqual([]);
    const py = (await loadPythonNote("pandas-clean-dataframe"))!;
    expect(py).toBeTruthy();
    const p = await renderNotes([py], { includeSpoilers: true, redacted: [py.id] });
    expect(p.r.outOfPage).toEqual([]);
    expect(p.r.overlaps).toEqual([]);
    expect(p.r.missing([py.title, PY_REDACTED])).toEqual([]);
    if (process.env.VN_PDF_SAMPLES) {
      fs.mkdirSync("../docs/visual-notes/samples", { recursive: true });
      fs.writeFileSync("../docs/visual-notes/samples/e-q06-customers-above-average-revenue.pdf", sql.bytes);
      fs.writeFileSync("../docs/visual-notes/samples/e-pandas-clean-dataframe-redacted.pdf", p.bytes);
      console.log("REAL", { q06: { pages: sql.pages, margins: sql.r.outsideMargins, split: sql.report.split, scaled: sql.report.scaled, hand: sql.fonts.handOutside }, py: { pages: p.pages, margins: p.r.outsideMargins } });
    }
  }, 60_000);

  it("writes sample PDFs and page renders when VN_PDF_SAMPLES=1", async () => {
    if (!process.env.VN_PDF_SAMPLES) return;
    const out = "../docs/visual-notes/samples", shots = "../docs/visual-notes/screenshots";
    fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(shots, { recursive: true });
    const fixture = await renderNotes([FIXTURE_NOTE], { includeSpoilers: true });
    fs.writeFileSync(`${out}/e-fixture-note.pdf`, fixture.bytes);
    const hidden = await renderNotes([FIXTURE_NOTE], { includeSpoilers: false, paper: "ruled" });
    fs.writeFileSync(`${out}/e-fixture-note-no-spoilers-ruled.pdf`, hidden.bytes);
    const coll = await renderNotes([FIXTURE_NOTE, LONG_NOTE], { title: "Sample collection", subtitle: "Topic collection" });
    fs.writeFileSync(`${out}/e-collection.pdf`, coll.bytes);
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const { createCanvas } = await import("@napi-rs/canvas");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(fixture.bytes), useSystemFonts: false }).promise;
    for (const i of [1, 2]) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1.5 });
      const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport: vp }).promise;
      fs.writeFileSync(`${shots}/e-fixture-page${i}.png`, canvas.toBuffer("image/png"));
    }
  }, 60_000);
});
