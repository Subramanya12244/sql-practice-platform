// @vitest-environment node
// Project Lab pipeline model: the graph is read from each project's own architecture diagram, laid out without overlap, and
// described in words. Runs against the real project content.
import { beforeAll, describe, expect, it } from "vitest";
import { loadAllProjects, type Project } from "../site/lib/projects";
import { PLATE_LAYOUT, backEdges, backPath, describeFlow, fallbackFlow, forwardPath, kindOf, layoutFlow, nodeWidth, parseFlow, plateLabel, plateWidthRem, projectFlow, relatedTasks, stageOrder, taskMix, NODE_H } from "../site/components/projects-motion/pipelineModel";

let projects: Project[];
beforeAll(async () => { projects = await loadAllProjects(); });

describe("parseFlow", () => {
  it("reads nodes, labels and edges of a mermaid flowchart", () => {
    const f = parseFlow('text\n```mermaid\nflowchart LR\n  a["Raw file"] --> b["Clean"]\n  b --> c\n  c["Out"]\n```')!;
    expect(f.nodes.map((n) => n.label)).toEqual(["Raw file", "Clean", "Out"]);
    expect(f.edges).toEqual([{ from: "a", to: "b" }, { from: "b", to: "c" }]);
    expect(f.origin).toBe("diagram");
  });
  it("handles chains and edge labels, and refuses syntax it does not know", () => {
    expect(parseFlow("```mermaid\nflowchart LR\n a --> b --> c\n```")!.edges).toHaveLength(2);
    expect(parseFlow("```mermaid\nflowchart LR\n a -->|yes| b\n```")!.edges).toEqual([{ from: "a", to: "b" }]);
    expect(parseFlow("```mermaid\nflowchart LR\n a{{weird}} --> b\n```")).toBeNull();
    expect(parseFlow("no diagram here")).toBeNull();
  });
  // Changed on purpose in Phase 6 stage 4: 12 -> 18 projects (the six capstones bring their own diagrams).
  it("every one of the 18 projects has a real diagram with at least 4 nodes", () => {
    expect(projects).toHaveLength(18);
    for (const p of projects) {
      const f = parseFlow(p.body);
      expect(f, p.slug).not.toBeNull();
      expect(f!.nodes.length, p.slug).toBeGreaterThanOrEqual(4);
      const ids = new Set(f!.nodes.map((n) => n.id));
      for (const e of f!.edges) { expect(ids.has(e.from) && ids.has(e.to), p.slug).toBe(true); }
    }
  });
  it("falls back to an honest task overview, labelled as such", () => {
    const f = projectFlow({ body: "no diagram", dataset: "sales", tasks: [{ id: "a", title: "Load" }, { id: "b", title: "Check" }] });
    expect(f.origin).toBe("tasks");
    expect(f.nodes.map((n) => n.label)).toEqual(["Dataset: sales", "Load", "Check", "Deliverable"]);
    expect(kindOf(f, "dataset")).toBe("source");
    expect(kindOf(f, "deliverable")).toBe("serve");
    expect(fallbackFlow("x", []).edges).toHaveLength(1);
  });
});

describe("graph structure", () => {
  it("finds the loop in the incremental-loading project (the watermark feeds the next extract) and only there", () => {
    for (const p of projects) {
      const back = backEdges(parseFlow(p.body)!);
      if (p.slug === "incremental-loading") expect([...back]).toEqual(["wm>extract"]);
      else expect(back.size, p.slug).toBe(0);
    }
  });
  it("classifies sources, tables and the final deliverable", () => {
    const f = parseFlow(projects.find((p) => p.slug === "csv-to-postgres-etl")!.body)!;
    expect(kindOf(f, "csv")).toBe("source");
    expect(kindOf(f, "parse")).toBe("transform");
    expect(kindOf(f, "stage")).toBe("store");
    expect(kindOf(f, "bi")).toBe("serve");
  });
});

describe("layout", () => {
  it("no two nodes overlap, edges start and end on real nodes, and the canvas contains everything", () => {
    for (const p of projects) {
      const flow = parseFlow(p.body)!;
      const lay = layoutFlow(flow);
      expect(lay.nodes).toHaveLength(flow.nodes.length);
      expect(lay.edges).toHaveLength(flow.edges.length);
      for (const n of lay.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0); expect(n.y).toBeGreaterThanOrEqual(0);
        expect(n.x + n.w).toBeLessThanOrEqual(lay.width); expect(n.y + NODE_H).toBeLessThanOrEqual(lay.height);
        expect(n.w).toBeGreaterThanOrEqual(nodeWidth(n.label));
      }
      for (let i = 0; i < lay.nodes.length; i++) for (let j = i + 1; j < lay.nodes.length; j++) {
        const a = lay.nodes[i], b = lay.nodes[j];
        const hit = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(hit, `${p.slug}: ${a.id} / ${b.id}`).toBe(false);
      }
      // a forward edge always goes to a later column
      const layer = new Map(lay.nodes.map((n) => [n.id, n.layer]));
      for (const e of lay.edges) if (!e.back) expect(layer.get(e.to)!, `${p.slug} ${e.key}`).toBeGreaterThan(layer.get(e.from)!);
    }
  });
});

describe("text equivalent", () => {
  it("every node has a sentence; reads/feeds match the diagram", () => {
    for (const p of projects) {
      const flow = parseFlow(p.body)!;
      const text = describeFlow(flow, p.tasks);
      expect(text).toHaveLength(flow.nodes.length);
      for (const t of text) { expect(t.sentence.length).toBeGreaterThan(10); expect(t.sentence).toContain(t.kindText); }
    }
    const inc = describeFlow(parseFlow(projects.find((p) => p.slug === "incremental-loading")!.body)!, []);
    expect(inc.find((n) => n.id === "wm")!.loopsTo).toEqual(["Extract rows newer than watermark"]);
  });
  it("related tasks come from the task text, never invented", () => {
    expect(relatedTasks({ id: "x", label: "staging_orders" }, [{ id: "t", title: "Load", instructions: "Create `staging_orders`." }])).toHaveLength(1);
    expect(relatedTasks({ id: "x", label: "staging_orders" }, [{ id: "t", title: "Load", instructions: "Nothing relevant" }])).toHaveLength(0);
    expect(relatedTasks({ id: "p", label: "Python parse and clean" }, [{ id: "t", title: "Parse and clean the CSV export" }])).toHaveLength(1);
    expect(relatedTasks({ id: "p", label: "Quality rules" }, [{ id: "t", title: "Load" }])).toHaveLength(0);
  });
  it("report: how many nodes per project link to a task", () => {
    const rows = projects.map((p) => { const t = describeFlow(parseFlow(p.body)!, p.tasks); return `${p.slug}: ${t.filter((n) => n.tasks.length).length}/${t.length}`; });
    // eslint-disable-next-line no-console
    console.log(`NODE TASK LINKS\n${rows.join("\n")}`);
  });
  it("task mix wording", () => {
    expect(taskMix([{ type: "sql" }, { type: "sql" }, { type: "python" }, { type: "checklist" }])).toBe("4 steps: 2 SQL · 1 Python · 1 manual");
  });
});

describe("plates and ruled edges (Phase 4B)", () => {
  it("a plate is numbered Plate NN and its width is proportional to the task count", () => {
    expect(plateLabel(7)).toBe("Plate 07");
    expect(plateLabel(12)).toBe("Plate 12");
    expect(plateWidthRem(8) / 8).toBeCloseTo(plateWidthRem(7) / 7, 5);
    expect(plateWidthRem(9)).toBeGreaterThan(plateWidthRem(7));
    expect(plateWidthRem(0)).toBeGreaterThan(0);
  });
  it("the plate layout of every project fits its canvas without overlap and is as tall as at most the plate's drawing area", () => {
    for (const p of projects) {
      const lay = layoutFlow(projectFlow(p), PLATE_LAYOUT);
      expect(lay.nodes).toHaveLength(parseFlow(p.body)!.nodes.length);
      for (const n of lay.nodes) { expect(n.x + n.w).toBeLessThanOrEqual(lay.width); expect(n.y + n.h).toBeLessThanOrEqual(lay.height); }
      for (let i = 0; i < lay.nodes.length; i++) for (let j = i + 1; j < lay.nodes.length; j++) {
        const a = lay.nodes[i], b = lay.nodes[j];
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, `${p.slug}: ${a.id} / ${b.id}`).toBe(false);
      }
      expect(lay.height, p.slug).toBeLessThanOrEqual(260);
      expect(stageOrder(lay)).toHaveLength(lay.nodes.length);
    }
  });
  it("edges are ruled lines with 45 degree bends: only M, H, V and L commands, never a curve", () => {
    for (const p of projects) for (const lay of [layoutFlow(projectFlow(p)), layoutFlow(projectFlow(p), PLATE_LAYOUT)]) {
      for (const e of lay.edges) expect(e.d, `${p.slug} ${e.key}`).toMatch(/^[MHVL0-9 .\-]+$/);
    }
    expect(forwardPath(0, 10, 100, 10, 40)).toBe("M 0 10 H 92");
    const bent = forwardPath(0, 10, 100, 50, 40);
    expect(bent).toContain("L"); // the bend
    expect(bent).not.toMatch(/C/);
    expect(backPath(100, 50, 20, 50, 30)).toMatch(/^M 100 50 V /);
  });
  it("stage order is reading order and matches the text list numbering", () => {
    for (const p of projects) {
      const lay = layoutFlow(projectFlow(p));
      const order = stageOrder(lay);
      const layers = order.map((id) => lay.nodes.find((n) => n.id === id)!.layer);
      expect([...layers].sort((a, b) => a - b)).toEqual(layers);
    }
  });
});
