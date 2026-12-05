// Every diagram of every real note (registry: datasets, subjects, SQL problems, Python problems) rendered at phone, desk and
// wide widths for the web and at A4 width for the PDF: no text outside the canvas, no edge label over a node, width respected.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setJsonFetcher } from "../site/lib/data";
import { listNotes, loadNote } from "../site/lib/vnotes/registry";
import { isDiagram, renderDiagram } from "../site/lib/vnotes/diagrams";
import { FIXTURE_NOTE, FIXTURE_STRESS_NOTE } from "../site/lib/vnotes/fixtures";
import type { DiagramBlock, NoteBlock, VisualNote } from "../site/lib/vnotes/types";
import { erLabelProblems, flowLabelProblems, svgProblems } from "./vnotesSvgCheck";

const ROOT = path.resolve(__dirname, "../..");
const diagrams = (blocks: NoteBlock[]): DiagramBlock[] =>
  blocks.flatMap((b) => (b.type === "compare" ? diagrams([...b.left.blocks, ...b.right.blocks]) : isDiagram(b) ? [b] : []));

function check(note: VisualNote): string[] {
  const problems: string[] = [];
  for (const s of note.sections) {
    diagrams(s.blocks).forEach((b, i) => {
      for (const [target, width] of [["web", 360], ["web", 640], ["web", 900], ["pdf", 515]] as const) {
        const label = `${note.id} ${s.id} #${i} ${b.type} ${target}@${width}`;
        const r = renderDiagram(b, { width, seed: `${note.id}#${s.id}#${i}`, target });
        if (b.type !== "doodle" && r.width > width) problems.push(`${label}: width ${r.width} > ${width}`);
        problems.push(...svgProblems(r.svg, target, label));
        if (b.type === "flow") problems.push(...flowLabelProblems(r.svg, label));
        if (b.type === "er") problems.push(...erLabelProblems(r.svg, label));
      }
    });
  }
  return problems;
}

describe("vnotes diagrams over the whole registry", () => {
  beforeAll(() => {
    setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "public", p), "utf8")));
  });

  it("fixtures pass the geometry checks", () => {
    expect([...check(FIXTURE_NOTE), ...check(FIXTURE_STRESS_NOTE)]).toEqual([]);
  });

  it("every diagram of every real note stays on its canvas and keeps edge labels off the nodes and ER labels off the cards", async () => {
    const metas = await listNotes();
    expect(metas.length).toBeGreaterThan(300);
    const problems: string[] = [];
    let count = 0;
    for (const m of metas) {
      const [kind, ...rest] = m.id.split(":");
      const note = await loadNote(kind, rest.join(":"));
      expect(note, m.id).toBeTruthy();
      count += note!.sections.reduce((a, s) => a + diagrams(s.blocks).length, 0);
      problems.push(...check(note!));
    }
    expect(count).toBeGreaterThan(300);
    expect(problems.slice(0, 40), `${problems.length} problems`).toEqual([]);
  }, 600_000);
});
