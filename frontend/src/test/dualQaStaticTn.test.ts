// @vitest-environment node
/**
 * Theory-notes round (TN): static, screenshot-free checks of handwritten note structure.
 *   TN_LABEL=<batch> TN_IDS=note/a,note/b npx vitest run src/test/dualQaStaticTn.test.ts
 *
 * Fails on structural defects:
 *   - a `diagram` spec edge, step or note that points at an unknown node id;
 *   - a diagram with no nodes.
 * Records, without failing, the label lines a reviewer must judge:
 *   - any `label`/`sub` line in a drawn block longer than 24 characters (phones clip long SVG labels);
 *   - diagrams with more than 12 nodes (hard to read at 390 px).
 * Findings: docs/dual-format/qa/tn/<label>-static.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { HandwrittenNote } from "../site/lib/dual/types";
import { HW_DIAGRAM_BLOCKS } from "../site/lib/dual/types";

const LABEL = process.env.TN_LABEL ?? "adhoc";
const IDS = (process.env.TN_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_LINE = 24;
const MAX_NODES = 12;
const modules = import.meta.glob<HandwrittenNote>("../site/content/handwritten/*/*.ts", { eager: true, import: "default" });
const findings: Record<string, unknown> = {};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Every block object in the note, depth-first. */
function blocks(v: unknown, out: Obj[] = []): Obj[] {
  if (Array.isArray(v)) v.forEach((x) => blocks(x, out));
  else if (isObj(v)) {
    if (typeof v.type === "string") out.push(v);
    for (const x of Object.values(v)) blocks(x, out);
  }
  return out;
}

/** label/sub strings anywhere inside a drawn block, with a short path for the report. */
function labels(v: unknown, where: string, out: { where: string; text: string }[] = []): typeof out {
  if (Array.isArray(v)) v.forEach((x, i) => labels(x, `${where}[${i}]`, out));
  else if (isObj(v)) {
    for (const [k, x] of Object.entries(v)) {
      if ((k === "label" || k === "sub") && typeof x === "string") out.push({ where: `${where}.${k}`, text: x });
      else if (typeof x === "object") labels(x, `${where}.${k}`, out);
    }
  }
  return out;
}

// Ad-hoc QA tool: skipped in the full suite unless TN_IDS is set.
describe.skipIf(IDS.length === 0)(`TN ${LABEL}: static structure`, () => {
  it("has ids", () => expect(IDS.length, "set TN_IDS").toBeGreaterThan(0));
  for (const ref of IDS) {
    it(`${ref}: diagram references resolve; long labels recorded`, () => {
      const note = modules[`../site/content/handwritten/${ref}.ts`];
      expect(note, `missing note file ${ref}`).toBeDefined();
      const broken: string[] = [];
      const longLines: string[] = [];
      const crowded: string[] = [];
      const drawn = blocks(note.sections).filter((b) => (HW_DIAGRAM_BLOCKS as readonly string[]).includes(b.type as string));
      drawn.forEach((b, i) => {
        const tag = `${b.type}#${i + 1}`;
        if (b.type === "diagram" && isObj(b.spec)) {
          const spec = b.spec as { title?: string; nodes?: { id: string }[]; edges?: { from: string; to: string }[]; steps?: { show: string[] }[]; notes?: { target: string }[] };
          const name = `${tag} "${spec.title ?? ""}"`;
          const nodes = new Set((spec.nodes ?? []).map((n) => n.id));
          const edgeIds = new Set((spec.edges ?? []).map((e, j) => (e as { id?: string }).id ?? `e${j}`));
          if (!nodes.size) broken.push(`${name}: no nodes`);
          for (const e of spec.edges ?? []) for (const end of [e.from, e.to]) if (!nodes.has(end)) broken.push(`${name}: edge ${e.from}->${e.to} unknown node ${end}`);
          for (const s of spec.steps ?? []) for (const id of s.show) if (!nodes.has(id) && !edgeIds.has(id)) broken.push(`${name}: step shows unknown id ${id}`);
          for (const n of spec.notes ?? []) if (!nodes.has(n.target)) broken.push(`${name}: note targets unknown node ${n.target}`);
          if (nodes.size > MAX_NODES) crowded.push(`${name}: ${nodes.size} nodes`);
        }
        for (const { where, text } of labels(b, tag)) {
          for (const line of text.split("\n")) if (line.length > MAX_LINE) longLines.push(`${where} (${line.length}): ${line}`);
        }
      });
      findings[ref] = { drawn: drawn.length, broken, longLines, crowded };
      expect(broken).toEqual([]);
    });
  }
});

afterAll(() => {
  if (IDS.length === 0) return;
  const dir = path.resolve(process.cwd(), "../docs/dual-format/qa/tn");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${LABEL}-static.json`), JSON.stringify(findings, null, 2));
});
