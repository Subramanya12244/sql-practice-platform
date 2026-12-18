// @vitest-environment node
/**
 * Dual-format library: quality gates for every handwritten note (content/handwritten/<type>/<ref>.ts).
 * Contract: docs/roadmap/DUAL_FORMAT_CONTRACT.md. Types: src/site/lib/dual/types.ts. Sources: ./dualSources.ts.
 *
 * Per note:
 *   - it maps to a real printed source, sits at the right path, and its sourceHash matches the source as it is now;
 *   - every source heading (## / ###, mind-map branch, shortcut operation) is covered by a section or listed in `omitted`,
 *     and `covers` names only real headings; every mind-map label appears in the sheet;
 *   - it is visual: drawn diagrams plus enough visual blocks for the source's length; diagram specs are consistent;
 *   - source code is carried over verbatim (at least half of the fenced blocks, all when there are 4 or fewer, minus
 *     documented `omittedCode`), and any longer code block that is NOT from the source must be an `example` block;
 *   - every `example` claiming pglite / cpython is executed and must match its stated output;
 *   - `published` only after QA (Agent H) passed both content and visual review, and never self-reviewed.
 * Completion (DUAL_STRICT=1): every in-scope printed source has a published handwritten note.
 */
import { describe, expect, it } from "vitest";
import type { HandwrittenNote, HwBlock } from "../site/lib/dual/types";
import { HW_DIAGRAM_BLOCKS, HW_SOURCE_TYPES, HW_VISUAL_BLOCKS } from "../site/lib/dual/types";
import { comparisonProblems, type ComparisonBlock, type DiagramSpec } from "../site/lib/klib/types";
import { listPrintedSources, normCode } from "./dualSources";
import { cell, hasPython, PYTHON, runPy, runSql } from "./exampleRunners";

const files = Object.entries(import.meta.glob<HandwrittenNote>("../site/content/handwritten/*/*.ts", { eager: true, import: "default" }));
const sources = new Map(listPrintedSources().map((s) => [s.sourceId, s]));

/** Every block, including blocks nested in compare columns. */
function allBlocks(n: HandwrittenNote): HwBlock[] {
  const out: HwBlock[] = [];
  const visit = (b: HwBlock) => {
    out.push(b);
    if (b.type === "compare") [...b.left.blocks, ...b.right.blocks].forEach((x) => visit(x as HwBlock));
  };
  n.sections.forEach((s) => s.blocks.forEach(visit));
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[`*_]/g, "").replace(/\s+/g, " ").trim();
const visualTarget = (words: number) => Math.max(2, Math.min(8, Math.ceil(words / 700)));
const codeTarget = (n: number) => (n <= 4 ? n : Math.ceil(n / 2));

function checkSpec(spec: DiagramSpec, where: string) {
  const ids = new Set(spec.nodes.map((x) => x.id));
  expect(spec.title?.length ?? 0, `${where}: diagram title`).toBeGreaterThan(3);
  expect(spec.nodes.length, `${where}: diagram nodes`).toBeGreaterThanOrEqual(2);
  expect(ids.size, `${where}: unique node ids`).toBe(spec.nodes.length);
  const lanes = new Set((spec.lanes ?? []).map((l) => l.id));
  const groups = new Set((spec.groups ?? []).map((g) => g.id));
  for (const nd of spec.nodes) {
    if (nd.lane) expect(lanes.has(nd.lane), `${where}: node ${nd.id} lane ${nd.lane}`).toBe(true);
    if (nd.group) expect(groups.has(nd.group), `${where}: node ${nd.id} group ${nd.group}`).toBe(true);
  }
  const edgeIds = new Set(spec.edges.map((e) => e.id).filter(Boolean));
  for (const e of spec.edges) expect(ids.has(e.from) && ids.has(e.to), `${where}: edge ${e.from}->${e.to}`).toBe(true);
  for (const st of spec.steps ?? []) for (const s of st.show) expect(ids.has(s) || edgeIds.has(s), `${where}: step shows ${s}`).toBe(true);
  for (const nt of spec.notes ?? []) expect(ids.has(nt.target) || edgeIds.has(nt.target), `${where}: note target ${nt.target}`).toBe(true);
}

it("every source type folder is known", () => {
  for (const [path] of files) {
    const type = /\/handwritten\/([^/]+)\//.exec(path)?.[1];
    expect(HW_SOURCE_TYPES.includes(type as never), `${path}: unknown folder ${type}`).toBe(true);
  }
});

it("one handwritten note per source", () => {
  const seen = new Set<string>();
  for (const [, n] of files) {
    expect(seen.has(n.sourceId), `duplicate ${n.sourceId}`).toBe(false);
    seen.add(n.sourceId);
  }
});

it.skipIf(!files.some(([, n]) => allBlocks(n).some((b) => b.type === "example" && b.example.run === "cpython")) || hasPython)("has Python for cpython examples", () => {
  throw new Error(`No Python at ${PYTHON}. Create .venv-daily or set KLIB_PYTHON.`);
});

for (const [path, n] of files) {
  describe(`handwritten ${n.sourceId}`, () => {
    const src = sources.get(n.sourceId);

    it("maps to a current printed source at the right path", () => {
      expect(src, `${n.sourceId} is not an in-scope printed source (see dualSources.ts)`).toBeDefined();
      if (!src) return;
      expect(path.endsWith(`/handwritten/${src.type}/${src.ref}.ts`), `${path} must be content/handwritten/${src.type}/${src.ref}.ts`).toBe(true);
      expect(n.sourceHash, `source ${src.file} changed since conversion (now ${src.hash}): re-check the note against it, then update sourceHash`).toBe(src.hash);
      expect(n.version).toBe(1);
    });

    it("has the required structure", () => {
      expect(n.title.trim().length).toBeGreaterThan(3);
      expect(n.summary.length, "summary").toBeGreaterThan(30);
      expect(n.sections.length, "sections").toBeGreaterThanOrEqual(3);
      expect(n.takeaways.length, "takeaways").toBeGreaterThanOrEqual(3);
      expect(n.takeaways.length, "takeaways").toBeLessThanOrEqual(8);
      expect(n.author.length, "author").toBeGreaterThan(0);
      const ids = new Set<string>();
      for (const s of n.sections) {
        expect(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id), `section id ${s.id}`).toBe(true);
        expect(ids.has(s.id), `duplicate section ${s.id}`).toBe(false);
        ids.add(s.id);
        expect(s.blocks.length, `section ${s.id} blocks`).toBeGreaterThan(0);
      }
      // Comparison grids: one cell per column in every row (B2r, QA H5r).
      for (const b of allBlocks(n)) if (b.type === "comparison") expect(comparisonProblems(b as ComparisonBlock), `comparison "${(b as ComparisonBlock).title ?? ""}"`).toEqual([]);
      const text = JSON.stringify(n);
      expect(/\bTODO\b|lorem ipsum|TBD\b/i.test(text), "placeholder text").toBe(false);
    });

    it("covers every source heading", () => {
      if (!src) return;
      const real = new Set(src.headings.map(norm));
      const covered = new Set<string>();
      for (const s of n.sections) for (const c of s.covers) {
        expect(real.has(norm(c)), `section ${s.id} covers "${c}", which is not a heading of the source`).toBe(true);
        covered.add(norm(c));
      }
      for (const o of n.omitted ?? []) {
        expect(real.has(norm(o.heading)), `omitted "${o.heading}" is not a heading of the source`).toBe(true);
        expect(o.reason.length, `reason for omitting "${o.heading}"`).toBeGreaterThan(10);
        covered.add(norm(o.heading));
      }
      const missing = src.headings.filter((h) => !covered.has(norm(h)));
      expect(missing, "source headings neither covered nor omitted").toEqual([]);
      if (src.labels.length) {
        const sheet = norm(JSON.stringify(n.sections));
        const absent = src.labels.filter((l) => !sheet.includes(norm(l)));
        expect(absent, "mind-map labels missing from the sheet").toEqual([]);
      }
    });

    it("is genuinely visual", () => {
      const blocks = allBlocks(n);
      const visual = blocks.filter((b) => (HW_VISUAL_BLOCKS as readonly string[]).includes(b.type));
      const drawn = blocks.filter((b) => (HW_DIAGRAM_BLOCKS as readonly string[]).includes(b.type));
      expect(drawn.length, "drawn diagrams").toBeGreaterThanOrEqual(1);
      if (src) expect(visual.length, `visual blocks for a ${src.words}-word source`).toBeGreaterThanOrEqual(visualTarget(src.words));
      blocks.forEach((b, i) => { if (b.type === "diagram") checkSpec(b.spec, `block ${i}`); });
    });

    it("carries the source code over", () => {
      if (!src) return;
      const mine = allBlocks(n).flatMap((b) => (b.type === "code" ? [normCode(b.code)] : b.type === "example" ? [normCode(b.example.code)] : []));
      const srcCode = src.code.map(normCode);
      const documented = new Set((n.omittedCode ?? []).map((o) => o.index));
      for (const o of n.omittedCode ?? []) {
        expect(o.index >= 0 && o.index < srcCode.length, `omittedCode index ${o.index}`).toBe(true);
        expect(o.reason.length).toBeGreaterThan(10);
      }
      const reproduced = srcCode.filter((c) => mine.includes(c)).length;
      const needed = Math.max(0, codeTarget(srcCode.length) - documented.size);
      expect(reproduced, `${reproduced}/${srcCode.length} source code blocks reproduced verbatim (need ${needed})`).toBeGreaterThanOrEqual(needed);
      for (const b of allBlocks(n)) {
        if (b.type !== "code") continue;
        const c = normCode(b.code);
        const fromSource = srcCode.some((s) => s.includes(c));
        const short = !b.code.includes("\n") && b.code.length <= 80;
        expect(fromSource || short, `code block not from the source must be an "example" block (verified or illustrative): ${b.code.slice(0, 60)}`).toBe(true);
      }
    });

    for (const [i, b] of allBlocks(n).entries()) {
      if (b.type !== "example") continue;
      const ex = b.example;
      const label = `example ${i} "${ex.title}"`;
      it(`${label}: well-formed`, () => {
        const lines = ex.code.split("\n").length;
        for (const w of ex.walkthrough) expect(w.lines[0] >= 1 && w.lines[0] <= w.lines[1] && w.lines[1] <= lines, `lines ${w.lines} of ${lines}`).toBe(true);
        if (ex.run === "pglite") expect(ex.lang).toBe("sql");
        if (ex.run === "cpython") expect(ex.lang).toBe("python");
        if (ex.run !== "none") expect(ex.output, "executed examples must state their output").toBeDefined();
        if (ex.run === "none" && ex.output) expect(ex.outputNote, "illustrative output needs an outputNote").toBeDefined();
      });
      if (ex.run === "pglite") {
        it(`${label}: output matches PGlite`, async () => {
          const got = await runSql(ex);
          expect(ex.output?.kind).toBe("table");
          if (ex.output?.kind !== "table") return;
          expect(got.columns).toEqual(ex.output.columns);
          expect(got.rows).toEqual(ex.output.rows.map((r) => r.map(cell)));
        }, 120_000);
      }
      if (ex.run === "cpython") {
        it.skipIf(!hasPython)(`${label}: output matches CPython`, async () => {
          const r = await runPy(ex.code);
          expect(r.status, r.stderr).toBe(0);
          expect(ex.output?.kind).toBe("text");
          if (ex.output?.kind !== "text") return;
          expect(r.stdout.replace(/\s+$/, "")).toBe(ex.output.text.replace(/\s+$/, ""));
        }, 120_000);
      }
    }

    it("is published only after independent QA", () => {
      if (n.status !== "published") return;
      expect(n.review.content, "content review").toBe("passed");
      expect(n.review.visual, "visual review").toBe("passed");
      expect(n.review.reviewer ?? "", "reviewer must be the QA agent (H...)").toMatch(/^H/);
      expect(n.review.reviewer).not.toBe(n.author);
    });
  });
}

it.runIf(process.env.DUAL_STRICT === "1")("every in-scope printed source has a published handwritten note", () => {
  const published = new Set(files.filter(([, n]) => n.status === "published").map(([, n]) => n.sourceId));
  const missing = [...sources.keys()].filter((id) => !published.has(id));
  expect(missing, `${missing.length} of ${sources.size} sources lack a published handwritten note`).toEqual([]);
});
