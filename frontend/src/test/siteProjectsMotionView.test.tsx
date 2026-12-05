// Project Lab (Phase 4B): the ruled list, the plates rack and the pipeline drawing. Server HTML is complete and visible, the text
// equivalents exist, links and data attributes the existing tests rely on are present, and the keyboard model is wired.
// Changed on purpose in Phase 4B: the Phase 4 `ProjectStrip` of 3D cards (ProjectGallery.tsx) is gone; its checks now target
// `ProjectList` (the default) and `ProjectPlates` (the rack behind the view toggle), and the stylesheet checks follow the new classes.
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { loadAllProjects, loadProjectIndex, type Project, type ProjectMeta } from "../site/lib/projects";
import { ProjectList } from "../site/components/projects-motion/ProjectList";
import { ProjectPlates, usePlateDrawings, type PlateDrawing } from "../site/components/projects-motion/ProjectPlates";
import { ProjectPipeline } from "../site/components/projects-motion/ProjectPipeline";
import { StageNode } from "../site/components/projects-motion/StageNode";
import { PipelineNodeGroup } from "../site/components/anim/PipelineNode";
import { PLATE_LAYOUT, describeFlow, layoutFlow, parseFlow, projectFlow, stageOrder } from "../site/components/projects-motion/pipelineModel";

let meta: ProjectMeta[];
let projects: Project[];
beforeAll(async () => { meta = await loadProjectIndex(); projects = await loadAllProjects(); });

const dir = join(__dirname, "..", "site", "components", "projects-motion");
const css = readFileSync(join(dir, "projects-motion.css"), "utf8");

const props = (level: string) => {
  const tasksOf = (slug: string) => projects.find((p) => p.slug === slug)!.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title }));
  const group = meta.filter((p) => p.level === level);
  return { level, label: level, projects: group, numberOf: (slug: string) => meta.findIndex((m) => m.slug === slug) + 1, tasksOf, summaries: {}, stateMap: {} };
};
const drawingsOf = (): Record<string, PlateDrawing> =>
  Object.fromEntries(projects.map((p) => { const flow = projectFlow(p); const layout = layoutFlow(flow, PLATE_LAYOUT); return [p.slug, { flow, layout, stages: describeFlow(flow, p.tasks), order: stageOrder(layout) }]; }));

describe("ruled list server HTML", () => {
  it("renders every row with its link, data-project, technologies, progress, task rail and library number, nothing hidden", () => {
    const pr = props("Beginner");
    const html = renderToString(<MemoryRouter><ProjectList {...pr} /></MemoryRouter>);
    expect((html.match(/data-project=/g) ?? []).length).toBe(pr.projects.length);
    for (const p of pr.projects) {
      expect(html).toContain(`href="/projects-lab/${p.slug}"`);
      expect(html).toContain(p.title);
    }
    expect(html).toContain('aria-label="Technologies"');
    expect(html).toContain('role="progressbar"');
    expect(html).toMatch(/\d+ steps: /);
    expect(html).toContain(`(${pr.projects.length} projects)`); // the psql footer
    expect(html).toContain("rule-heavy");
    expect(html).toContain("Project 01");
    expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
    expect(html).not.toMatch(/visibility:\s*hidden/);
    expect(html).not.toMatch(/display:\s*none/);
    // the forged ledger: no round cards, no icon tiles, no pills, no 3D depth layers
    expect(html).not.toMatch(/rounded-(xl|card|full|lg)|df-depth|IconTile|shadow-/);
  });
  it("status is a word and a glyph", () => {
    const pr = props("Beginner");
    const html = renderToString(<MemoryRouter><ProjectList {...pr} summaries={{ [pr.projects[0].slug]: { status: "Completed", group: "completed", automated: 2, passed: 2, failed: 0, manual: 0, manualDone: 0, next: null } }} /></MemoryRouter>);
    expect(html).toContain("Completed");
    expect(html).toContain('data-glyph="completed"');
    expect(html).toContain('data-glyph="not-started"');
    expect(html).toContain("All checks passed");
  });
});

describe("plates rack server HTML", () => {
  it("every plate is numbered, drawn from the project's own diagram, with a parts list, and sized by its task count", () => {
    const pr = props("Intermediate");
    const html = renderToString(<MemoryRouter><ProjectPlates {...pr} drawings={drawingsOf()} /></MemoryRouter>);
    expect((html.match(/data-project=/g) ?? []).length).toBe(pr.projects.length);
    for (const p of pr.projects) {
      const n = meta.findIndex((m) => m.slug === p.slug) + 1;
      expect(html).toContain(`Plate ${String(n).padStart(2, "0")}`);
      expect(html).toContain(`href="/projects-lab/${p.slug}"`);
      expect(html).toContain(`--plate-w:${p.taskCount * 6.5}rem`);
      const flow = parseFlow(projects.find((x) => x.slug === p.slug)!.body)!;
      for (const node of flow.nodes) expect(html, `${p.slug} ${node.label}`).toContain(node.label.replace(/&/g, "&amp;"));
    }
    // one drawn node per stage of each project's diagram
    const stages = pr.projects.reduce((s, p) => s + parseFlow(projects.find((x) => x.slug === p.slug)!.body)!.nodes.length, 0);
    expect((html.match(/class="pl-plate__node"/g) ?? []).length).toBe(stages);
    // the scroll region: a name, a tab stop, native scrolling controls named
    expect(html).toContain('role="region"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="Intermediate project plates. Scroll sideways to see more."');
    expect(html).toContain('aria-label="Scroll Intermediate plates left"');
    expect(html).toContain('aria-label="Scroll Intermediate plates right"');
    expect(html).toContain(`(${pr.projects.length} plates)`);
    expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
    expect(html).not.toMatch(/visibility:\s*hidden/);
    expect(html).not.toMatch(/rounded-(xl|card|full|lg)|IconTile|shadow-/);
  });
  it("before the drawings arrive a plate is still a titled, numbered link with its progress", () => {
    const pr = props("Beginner");
    const html = renderToString(<MemoryRouter><ProjectPlates {...pr} drawings={null} /></MemoryRouter>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Plate 01");
    expect(html).toContain('role="progressbar"');
  });
  it("widths are proportional to the task count", () => {
    const widths = meta.map((p) => ({ n: p.taskCount, w: Number(/(\d+(?:\.\d+)?)rem/.exec(renderToString(<MemoryRouter><ProjectPlates {...props(p.level)} projects={[p]} drawings={null} /></MemoryRouter>).match(/--plate-w:[\d.]+rem/)![0])![1]) }));
    for (const x of widths) expect(x.w / x.n).toBeCloseTo(6.5, 5);
  });
  it("loads the drawings only when the plates are asked for", async () => {
    const Probe = ({ wanted }: { wanted: boolean }) => { const d = usePlateDrawings(wanted); return <p data-testid="p">{d ? Object.keys(d).length : "none"}</p>; };
    const { rerender } = render(<Probe wanted={false} />);
    expect(screen.getByTestId("p").textContent).toBe("none");
    rerender(<Probe wanted />);
    // Changed on purpose in Phase 6 stage 4: 12 -> 18 project drawings (the six capstones).
    await vi.waitFor(() => expect(screen.getByTestId("p").textContent).toBe("18"));
  });
});

describe("pipeline server HTML", () => {
  it("every project: all nodes in the SVG, a text list with the same stages, no hidden state", () => {
    for (const p of projects) {
      const flow = parseFlow(p.body)!;
      const html = renderToString(<ProjectPipeline project={p} progress={{ tasks: {}, checklist: {} }} />);
      expect((html.match(/data-pipeline-node=/g) ?? []).length, p.slug).toBe(flow.nodes.length);
      expect((html.match(/class="df-pedge"/g) ?? []).length, p.slug).toBe(flow.edges.length);
      expect(html).toContain('aria-label="Pipeline stages, in text"');
      expect((html.match(/<li /g) ?? []).length, p.slug).toBe(flow.nodes.length);
      expect(html).toContain("From this project&#x27;s own architecture diagram.");
      for (const n of flow.nodes) expect(html, `${p.slug} ${n.label}`).toContain(n.label.replace(/&/g, "&amp;"));
      expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
      expect(html).not.toMatch(/stroke-dashoffset/);
      expect(html).toContain('role="button"');
      expect(html).toContain('tabindex="0"');
    }
  });
  it("a project without a diagram says it is an overview of the task list", () => {
    const p: Project = { ...projects[0], body: "no diagram" };
    const html = renderToString(<ProjectPipeline project={p} progress={{ tasks: {}, checklist: {} }} />);
    expect(html).toContain("no architecture diagram");
    expect(html).toContain("Dataset: ");
  });
});

describe("stylesheet rules", () => {
  it("the rack is a stack below 768 px and scrolls natively above it, without mandatory snap", () => {
    expect(css).toMatch(/@media \(min-width: 768px\)[\s\S]*overflow-x: auto/);
    expect(css).toContain("scroll-snap-type: x proximity");
    expect(css).not.toMatch(/scroll-snap-type:\s*x mandatory/);
    expect(css).not.toMatch(/@media \(max-width[^)]*\)[^{]*\{[^}]*overflow-x/);
  });
  it("the scroll region has a visible focus ring", () => {
    expect(css).toMatch(/\.pl-rack:focus-visible \{[^}]*outline: 2px solid/);
  });
  it("nothing is hidden by the stylesheet except the once-only rail markers", () => {
    expect(css.match(/opacity:\s*0(?![.\d])/g) ?? []).toHaveLength(0);
    const hidden = css.match(/[^{}]*\{[^{}]*(?:visibility:\s*hidden|display:\s*none)[^{}]*\}/g) ?? [];
    for (const rule of hidden) expect(rule, rule).toMatch(/\.pl-rail|\.pl-gallery__buttons|print/);
  });
  it("reduced motion removes the transitions and the row shift (system setting and in-app switch)", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.pl-row[\s\S]*transition: none/);
    expect(css).toMatch(/data-df-motion="reduce"[\s\S]*pl-row/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.pl-row__body \{ transform: none/);
  });
  it("only transform and opacity animate (plus colour and border for hover feedback)", () => {
    expect(css).not.toMatch(/transition:[^;]*\b(width|height|top|left|margin|padding)\b/);
  });
  it("row hover timing is 140 to 200 ms (the motion spec reads it from the row)", () => {
    const m = /\.pl-row__body \{ transition: transform (\d+)ms/.exec(css)!;
    expect(Number(m[1])).toBeGreaterThanOrEqual(140);
    expect(Number(m[1])).toBeLessThanOrEqual(200);
  });
  it("no literal hue: colours come from tokens (the old hard-coded brand blue is gone)", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/--color-brand/);
    expect(css).not.toMatch(/rgba?\(\s*\d/);
    expect(css).not.toMatch(/shadow-glow|box-shadow|border-radius|rx:/);
  });
});

describe("source rules", () => {
  it("no file in projects-motion imports gsap directly", () => {
    for (const f of ["ProjectList.tsx", "ProjectPlates.tsx", "ProjectPipeline.tsx", "StageNode.tsx", "pipelineModel.ts"]) {
      expect(readFileSync(join(dir, f), "utf8")).not.toMatch(/from\s+["']gsap/);
    }
  });
  it("no wheel handler anywhere in the rack (no scroll hijack)", () => {
    const src = readFileSync(join(dir, "ProjectPlates.tsx"), "utf8");
    expect(src).not.toMatch(/onWheel|["']wheel["']/);
  });
  it("the rail markers run once: a one-time ScrollTrigger and no repeat", () => {
    const src = readFileSync(join(dir, "ProjectPipeline.tsx"), "utf8");
    expect(src).toMatch(/once: true/);
    expect(src).not.toMatch(/repeat|yoyo|infinite/);
  });
});

describe("StageNode keeps the PipelineNode keyboard and touch behaviour", () => {
  function Harness({ onPreview }: { onPreview: (id: string | null) => void }) {
    const [sel, setSel] = useState<string | null>(null);
    const nodes = [["a", "Raw CSV", "source"], ["b", "Clean", "transform"], ["c", "Report", "serve"]] as const;
    return (
      <>
        <svg><PipelineNodeGroup ids={nodes.map((n) => n[0])} label="pipeline">
          {nodes.map(([id, label, kind], i) => <StageNode key={id} id={id} x={i * 180} y={10} width={150} height={56} num={i + 1} label={label} kind={kind} detail={`${label} step.`} selected={sel === id} active={false} onSelect={setSel} onPreview={onPreview} />)}
        </PipelineNodeGroup></svg>
        <p data-testid="sel">{sel ?? "none"}</p>
      </>
    );
  }
  it("is a focusable button with a name, a description, a number, and selects with Enter, Space and a click", () => {
    const onPreview = vi.fn();
    render(<Harness onPreview={onPreview} />);
    const nodes = screen.getAllByRole("button");
    expect(nodes).toHaveLength(3);
    for (const n of nodes) expect(n.getAttribute("tabindex")).toBe("0");
    expect(nodes[0].getAttribute("aria-label")).toBe("01, Raw CSV, source. Raw CSV step.");
    expect(nodes[0].querySelector("desc")!.textContent).toBe("Raw CSV step.");
    fireEvent.keyDown(nodes[1], { key: "Enter" });
    expect(screen.getByTestId("sel").textContent).toBe("b");
    fireEvent.keyDown(nodes[2], { key: " " });
    expect(screen.getByTestId("sel").textContent).toBe("c");
    fireEvent.click(nodes[0]);
    expect(screen.getByTestId("sel").textContent).toBe("a");
    expect(nodes[0].getAttribute("aria-pressed")).toBe("true");
  });
  it("focus previews like hover, and arrows, Home and End move between stages", () => {
    const onPreview = vi.fn();
    render(<Harness onPreview={onPreview} />);
    const nodes = screen.getAllByRole("button");
    nodes[0].focus();
    expect(onPreview).toHaveBeenLastCalledWith("a");
    fireEvent.keyDown(nodes[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(nodes[1]);
    fireEvent.keyDown(nodes[1], { key: "End" });
    expect(document.activeElement).toBe(nodes[2]);
    fireEvent.keyDown(nodes[2], { key: "Home" });
    expect(document.activeElement).toBe(nodes[0]);
    fireEvent.pointerEnter(nodes[1], { pointerType: "touch" });
    expect(onPreview).not.toHaveBeenLastCalledWith("b"); // touch never previews: a tap selects
  });
  it("kind has a shape cue besides colour", () => {
    const { container } = render(<Harness onPreview={() => undefined} />);
    expect(container.querySelectorAll(".pl-node__cue")).toHaveLength(2); // source (heavy left edge) and serve (heavy base); a plain step has none
  });
});
