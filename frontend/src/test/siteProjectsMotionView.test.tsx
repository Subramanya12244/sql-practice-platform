// Project Lab gallery and pipeline: server HTML is complete and visible, the text equivalents exist, links and data attributes the
// existing tests rely on are present, and the keyboard model is wired.
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadAllProjects, loadProjectIndex, type Project, type ProjectMeta } from "../site/lib/projects";
import { ProjectStrip } from "../site/components/projects-motion/ProjectGallery";
import { ProjectPipeline } from "../site/components/projects-motion/ProjectPipeline";
import { parseFlow } from "../site/components/projects-motion/pipelineModel";

let meta: ProjectMeta[];
let projects: Project[];
beforeAll(async () => { meta = await loadProjectIndex(); projects = await loadAllProjects(); });

const css = readFileSync(join(__dirname, "..", "site", "components", "projects-motion", "projects-motion.css"), "utf8");

describe("gallery server HTML", () => {
  it("renders every card with its link, data-project, technologies, progress and task flow, nothing hidden", () => {
    const tasksOf = (slug: string) => projects.find((p) => p.slug === slug)!.tasks.map((t) => ({ id: t.id, type: t.type, title: t.title }));
    const beginners = meta.filter((p) => p.level === "Beginner");
    const html = renderToString(<MemoryRouter><ProjectStrip level="Beginner" label="Beginner" projects={beginners} tasksOf={tasksOf} summaries={{}} stateMap={{}} /></MemoryRouter>);
    expect((html.match(/data-project=/g) ?? []).length).toBe(beginners.length);
    for (const p of beginners) {
      expect(html).toContain(`href="/projects-lab/${p.slug}"`);
      expect(html).toContain(p.title);
    }
    expect(html).toContain('aria-label="Technologies"');
    expect(html).toContain('role="progressbar"');
    expect(html).toMatch(/\d+ steps: /);
    expect(html).toContain('aria-label="Scroll Beginner projects left"');
    expect(html).toContain('aria-label="Scroll Beginner projects right"');
    expect(html).toContain('data-depth-state="idle"');
    expect(html).not.toMatch(/opacity:\s*0(?![.\d])/);
    expect(html).not.toMatch(/visibility:\s*hidden/);
    expect(html).not.toMatch(/display:\s*none/);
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
  it("the strip is a stack below 768 px and scrolls natively above it, without mandatory snap", () => {
    expect(css).toMatch(/@media \(min-width: 768px\)[\s\S]*overflow-x: auto/);
    expect(css).toContain("scroll-snap-type: x proximity");
    expect(css).not.toMatch(/scroll-snap-type:\s*x mandatory/);
    expect(css).not.toMatch(/@media \(max-width[^)]*\)[^{]*\{[^}]*overflow-x/);
  });
  it("nothing is hidden by the stylesheet (only the button row is made invisible after measuring, by attribute)", () => {
    expect(css.match(/opacity:\s*0(?![.\d])/g) ?? []).toHaveLength(0);
    expect(css).not.toMatch(/display:\s*none[^;]*;\s*}\s*\.pl-strip/);
  });
  it("reduced motion removes the transitions (system setting and in-app switch)", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.pl-card[\s\S]*transition: none/);
    expect(css).toMatch(/data-df-motion="reduce"[\s\S]*pl-card/);
  });
  it("only transform and opacity animate (plus colour and border for hover feedback)", () => {
    expect(css).not.toMatch(/transition:[^;]*\b(width|height|top|left|margin|padding)\b/);
  });
});

describe("source rules", () => {
  it("no file in projects-motion imports gsap directly", () => {
    for (const f of ["ProjectGallery.tsx", "ProjectPipeline.tsx", "pipelineModel.ts"]) {
      expect(readFileSync(join(__dirname, "..", "site", "components", "projects-motion", f), "utf8")).not.toMatch(/from\s+["']gsap/);
    }
  });
  it("no wheel handler anywhere in the gallery (no scroll hijack)", () => {
    const src = readFileSync(join(__dirname, "..", "site", "components", "projects-motion", "ProjectGallery.tsx"), "utf8");
    expect(src).not.toMatch(/onWheel|["']wheel["']/);
  });
});
