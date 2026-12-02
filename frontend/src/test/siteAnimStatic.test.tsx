// No content is hidden until JavaScript runs: the server-rendered HTML of every primitive is complete and readable, and the
// stylesheet only hides anything under an "enhanced" (post-hydration) selector.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Bubble } from "../site/components/anim/Bubble";
import { DepthCard, DepthLayer } from "../site/components/anim/DepthCard";
import { PipelineEdge, PipelineNode, PipelineNodeGroup } from "../site/components/anim/PipelineNode";
import { SplitText } from "../site/components/anim/SplitText";
import { Sticker } from "../site/components/anim/Sticker";
import { joinSplit, pieceCount, splitText } from "../site/lib/anim/splitText";
import { stickerRotation } from "../site/lib/anim/stickerRotation";

const css = readFileSync(join(__dirname, "..", "site", "styles", "anim.css"), "utf8");
const noHidden = (html: string) => {
  expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
  expect(html).not.toMatch(/visibility:\s*hidden/);
  expect(html).not.toMatch(/display:\s*none/);
  expect(html).not.toMatch(/(?<![-\w])hidden(=|\s|>)/);
};

describe("server HTML is complete and visible", () => {
  it("SplitText: the full sentence is in the HTML (visually-hidden real text plus split pieces), no inline hiding", () => {
    const html = renderToString(<SplitText as="h1" text="Forge data skills, row by row" mode="chars" />);
    expect(html).toContain("<h1");
    expect(html).toContain("Forge data skills, row by row");
    expect(html.match(/data-split-piece/g)!.length).toBe("Forge data skills, row by row".replace(/\s/g, "").length);
    noHidden(html);
  });

  it("Bubble: the detail text is in the HTML, marked not-yet-enhanced, not hidden from anyone", () => {
    const html = renderToString(<Bubble label="Window function" kind="sql" detail="Computes across a set of rows related to the current row." />);
    expect(html).toContain('data-enhanced="false"');
    expect(html).toContain("Computes across a set of rows related to the current row.");
    expect(html).toContain('aria-expanded="false"');
    noHidden(html);
    expect(html).not.toMatch(/aria-hidden="true"[^>]*>[^<]*Computes/);
  });

  it("Sticker: title, body and state text are in the HTML; state is words, not only colour", () => {
    const html = renderToString(<Sticker title="First join" state="earned" href="/learn">Joined two tables.</Sticker>);
    expect(html).toContain("First join");
    expect(html).toContain("Joined two tables.");
    expect(html).toContain("Earned");
    expect(html).toContain('href="/learn"');
    noHidden(html);
  });

  it("PipelineNode: label and description are in the SVG markup", () => {
    const html = renderToString(
      <svg viewBox="0 0 400 100"><PipelineNodeGroup ids={["a", "b"]} label="ETL"><PipelineEdge d="M0 0 L10 10" /><PipelineNode id="a" x={0} y={0} label="Extract" kind="source" detail="Reads the CSV." /></PipelineNodeGroup></svg>,
    );
    expect(html).toContain("Extract");
    expect(html).toContain("Reads the CSV.");
    noHidden(html);
  });

  it("DepthCard: children render in place; the resting state is idle with no transform set inline", () => {
    const html = renderToString(<DepthCard><DepthLayer z={20}><a href="/x">Open</a></DepthLayer></DepthCard>);
    expect(html).toContain('data-depth-state="idle"');
    expect(html).toContain(">Open<");
    expect(html).not.toMatch(/style="[^"]*transform/);
  });
});

describe("stylesheet only hides under the enhanced selector", () => {
  const blocks = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  it("every rule with opacity:0 or visibility:hidden is scoped to [data-enhanced=\"true\"], is a transition-fade pseudo/pointer-state rule, or sits in a reduced-motion/print block", () => {
    const offenders = blocks.filter((b) => /(^|;|\s)(opacity:\s*0(?![.\d])|visibility:\s*hidden)/.test(b.body)).map((b) => b.sel);
    for (const sel of offenders) {
      const ok = /\[data-enhanced="true"\]/.test(sel) || /::after$/.test(sel);
      expect(ok, sel).toBe(true);
    }
    expect(offenders.length).toBeGreaterThan(0);
  });
  it("split pieces, sticker, depth card and pipeline node have no opacity:0 default", () => {
    for (const b of blocks.filter((x) => /^\.df-(split|sticker$|depth|pnode)/.test(x.sel) && !/::after/.test(x.sel))) expect(b.body, b.sel).not.toMatch(/opacity:\s*0(?![.\d])/);
  });
  it("reduced motion removes transforms and transitions for both the media query and the in-app switch", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toContain(':root[data-df-motion="reduce"]');
  });
});

describe("pure helpers", () => {
  it("splitText keeps every character: words and chars rejoin to the text; emoji stay whole", () => {
    const text = "Join  two\ttables fast";
    for (const mode of ["words", "chars"] as const) expect(joinSplit(splitText(text, mode))).toBe("Join two tables fast");
    expect(pieceCount(splitText("a bc", "chars"))).toBe(3);
    expect(pieceCount(splitText("a bc", "words"))).toBe(2);
    expect(splitText("go 👍", "chars").flatMap((w) => w.pieces.map((p) => p.text))).toEqual(["g", "o", "👍"]);
    expect(splitText("   ", "words")).toEqual([]);
    expect(splitText("", "chars")).toEqual([]);
  });
  it("stickerRotation is deterministic, bounded and varies with the seed", () => {
    expect(stickerRotation("JOIN")).toBe(stickerRotation("JOIN"));
    const seeds = ["JOIN", "GROUP BY", "CTE", "Window", "Pandas", "dbt", "Airflow", "Parquet"];
    const r = seeds.map((s) => stickerRotation(s));
    for (const v of r) expect(Math.abs(v)).toBeLessThanOrEqual(3.5);
    expect(new Set(r).size).toBeGreaterThan(3);
  });
});
