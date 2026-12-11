// Visual Notes design review (Agent A, dev artifact; no route, nothing shipped).
// Renders the fixture notes two ways and writes PNGs to docs/visual-notes/screenshots/:
//   1. every diagram block through renderDiagram → resvg (web target, sheet background, 2x), at a desk and a phone width;
//   2. the whole notebook page (Paper + NoteSectionView, server-rendered HTML + styles/vnotes.css) in Playwright Firefox
//      at 1440 px and 390 px, spoilers hidden and revealed.
// Usage (from frontend/):
//   npx vite-node scripts/vnotes-design-review.mts -- [--fonts <dir with Inter-400/700.ttf, JetBrainsMono-400/700.ttf>] [--no-page]
// resvg cannot read woff2; without --fonts the SVG text falls back to DejaVu (the PDF faces), which is close but not the web look.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { FIXTURE_NOTE, FIXTURE_STRESS_NOTE } from "../src/site/lib/vnotes/fixtures";
import { isDiagram, renderDiagram } from "../src/site/lib/vnotes/diagrams";
import { PAPER } from "../src/site/lib/vnotes/ink";
import type { VisualNote } from "../src/site/lib/vnotes/types";
import { NoteSectionView, Paper } from "../src/site/components/vnotes/blocks";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "../docs/visual-notes/screenshots");
mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const flag = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const fontsDir = flag("--fonts");

const fontFiles = [join(root, "src/site/lib/vnotes/fonts/Kalam-Regular.latin.ttf"), join(root, "src/site/lib/vnotes/fonts/Kalam-Bold.latin.ttf")];
if (fontsDir && existsSync(fontsDir)) fontFiles.push(...readdirSync(fontsDir).filter((f) => f.endsWith(".ttf")).map((f) => join(fontsDir, f)));
else for (const f of ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf", "DejaVuSansMono.ttf", "DejaVuSansMono-Bold.ttf"]) fontFiles.push(join(root, "node_modules/dejavu-fonts-ttf/ttf", f));

// resvg resolves a family list that ends in a CSS generic (cursive, monospace) to its own generic face, so the web stacks are
// reduced to the face that the browser would use.
const forResvg = (svg: string) => svg
  .replace(/font-family="[^"]*VN Hand[^"]*"/g, 'font-family="Kalam"')
  .replace(/font-family="[^"]*VN Mono[^"]*"/g, `font-family="${fontsDir ? "JetBrains Mono" : "DejaVu Sans Mono"}"`)
  .replace(/font-family="[^"]*VN Text[^"]*"/g, `font-family="${fontsDir ? "Inter" : "DejaVu Sans"}"`);
const png = (svg: string, file: string) => {
  const r = new Resvg(forResvg(svg), { fitTo: { mode: "zoom", value: 2 }, font: { fontFiles, loadSystemFonts: false, defaultFontFamily: fontsDir ? "Inter" : "DejaVu Sans" } });
  writeFileSync(join(out, file), r.render().asPng());
  return file;
};
const written: string[] = [];

// 1. Diagrams.
for (const note of [FIXTURE_NOTE, FIXTURE_STRESS_NOTE]) {
  const tag = note.id === FIXTURE_NOTE.id ? "fixture" : "stress";
  for (const s of note.sections) {
    s.blocks.forEach((b, i) => {
      if (!isDiagram(b) || b.type === "doodle") return;
      for (const w of [760, 360]) {
        const r = renderDiagram(b, { width: w, seed: `${note.id}#${s.id}#${i}`, target: "web", palette: "fixed", background: PAPER.sheet }); // resvg cannot read var() (palette.ts)
        written.push(png(r.svg, `a-${tag}-${s.id}-${i}-${b.type}-${w}.png`));
      }
    });
  }
}
// Doodle sheet: all 20 sketches on one page.
{
  const doodles = FIXTURE_STRESS_NOTE.sections.find((s) => s.id === "doodles")!.blocks;
  const cell = 140, perRow = 5;
  let body = "";
  doodles.forEach((b, i) => {
    if (b.type !== "doodle") return;
    const r = renderDiagram(b, { width: 120, seed: `doodle#${i}`, target: "web", palette: "fixed" });
    const x = (i % perRow) * cell + 10, y = Math.floor(i / perRow) * (cell + 10) + 10;
    body += `<g transform="translate(${x} ${y})">${r.svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "").replace(/<title>.*?<\/title>/, "")}</g>`;
    body += `<text x="${x + 60}" y="${y + 116}" text-anchor="middle" font-family="Kalam" font-size="14" fill="#55555b">${b.name}</text>`;
  });
  const W = perRow * cell + 20, H = Math.ceil(doodles.length / perRow) * (cell + 10) + 20;
  written.push(png(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${PAPER.sheet}"/>${body}</svg>`, "a-doodles.png"));
}
// Roughness 0 vs 1 (the PDF "clean" option).
{
  const flow = FIXTURE_NOTE.sections.find((s) => s.id === "diagrams")!.blocks[0];
  if (isDiagram(flow)) written.push(png(renderDiagram(flow, { width: 760, seed: "clean", target: "pdf", roughness: 0, background: "#ffffff" }).svg, "a-fixture-flow-pdf-clean.png"));
}

// 2. Whole page.
if (!args.includes("--no-page")) {
  const css = readFileSync(join(root, "src/site/styles/vnotes.css"), "utf8").replace(/url\("\.\.\/fonts\/([^"]+)"\)/g, (_m, f) => `url("${pathToFileURL(join(root, "src/site/fonts", f)).href}")`);
  const page = (note: VisualNote, reveal: boolean, paper: "plain" | "ruled" | "dotted" | "grid", diagramWidth?: number) =>
    renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Paper, { style: paper, children: note.sections.map((s, i) => createElement(NoteSectionView, { key: s.id, noteId: note.id, section: s, index: i, revealSpoilers: reveal, onRevealSpoilers: () => {}, diagramWidth })) })));
  const html = (body: string, dark: boolean) => `<!doctype html><html class="${dark ? "dark" : "light"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;padding:24px 16px;background:${dark ? "#11100f" : "#f6f2ea"}} @media (min-width:700px){body{padding:40px}} .wrap{max-width:1180px;margin:0 auto}</style><style>${css}</style></head><body><div class="wrap">${body}</div></body></html>`;
  const tmp = join(root, "node_modules/.cache/vnotes-review");
  mkdirSync(tmp, { recursive: true });
  const { firefox } = await import("@playwright/test");
  const browser = await firefox.launch();
  const shots: { name: string; note: VisualNote; reveal: boolean; paper: "plain" | "ruled" | "dotted" | "grid"; dark: boolean; width: number }[] = [
    { name: "a-page-fixture-1440", note: FIXTURE_NOTE, reveal: false, paper: "plain", dark: false, width: 1440 },
    { name: "a-page-fixture-revealed-ruled-1440", note: FIXTURE_NOTE, reveal: true, paper: "ruled", dark: false, width: 1440 },
    { name: "a-page-fixture-390", note: FIXTURE_NOTE, reveal: true, paper: "plain", dark: false, width: 390 },
    { name: "a-page-stress-dark-grid-1440", note: FIXTURE_STRESS_NOTE, reveal: false, paper: "grid", dark: true, width: 1440 },
    { name: "a-page-stress-dotted-390", note: FIXTURE_STRESS_NOTE, reveal: false, paper: "dotted", dark: false, width: 390 },
  ];
  for (const s of shots) {
    const file = join(tmp, `${s.name}.html`);
    writeFileSync(file, html(page(s.note, s.reveal, s.paper, s.width < 600 ? 300 : undefined), s.dark));
    const ctx = await browser.newContext({ viewport: { width: s.width, height: 900 }, deviceScaleFactor: s.width < 500 ? 2 : 1 });
    const pg = await ctx.newPage();
    await pg.goto(pathToFileURL(file).href);
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: join(out, `${s.name}.png`), fullPage: true });
    written.push(`${s.name}.png`);
    await ctx.close();
  }
  await browser.close();
}
console.log(`[vnotes-design-review] wrote ${written.length} PNGs to ${out}`);
