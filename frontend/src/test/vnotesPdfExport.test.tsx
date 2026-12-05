// Visual Notes export (Agent E): SVG export, diagram listing, collections, downloads record, download menu.
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FIXTURE_NOTE } from "../site/lib/vnotes/fixtures";
import { VN_KEYS, metaOf, type NoteMeta, type VisualNote } from "../site/lib/vnotes/types";
import { exportDiagramSvg, listNoteDiagrams, standaloneSvg } from "../site/lib/vnotes/pdf/diagramExport";
import { MAX_NOTES_PER_PDF, collectDataset, collectTopic, readDownloads, recordDownloads, type RegistryDeps } from "../site/lib/vnotes/pdf";
import NoteDownloadMenu from "../site/components/vnotes/export";

const parse = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml");
const wellFormed = (svg: string) => {
  const doc = parse(svg);
  expect(doc.getElementsByTagName("parsererror").length, svg.slice(0, 200)).toBe(0);
  expect(doc.documentElement.nodeName).toBe("svg");
  return doc;
};

describe("diagram SVG export", () => {
  it("is standalone, well-formed and escaped, with font fallbacks and no animation attributes or scripts", () => {
    const raw = `<svg width="100" height="40" viewBox="0 0 100 40"><text x="1" y="20" font-family="VN Hand" data-vn-anim="text" data-vn-step="0" onclick="alert(1)">a &lt; b</text><text style="font-family: VN Mono; font-size: 10px">m</text><script>alert(1)</script></svg>`;
    const out = standaloneSvg(raw, { title: `Revenue <by> "customer" & 'more'` });
    const doc = wellFormed(out);
    expect(out.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(doc.documentElement.getAttribute("xmlns")).toBe("http://www.w3.org/2000/svg");
    expect(doc.documentElement.getAttribute("role")).toBe("img");
    expect(doc.getElementsByTagName("title")[0].textContent).toBe(`Revenue <by> "customer" & 'more'`);
    expect(doc.documentElement.getAttribute("aria-label")).toBe(`Revenue <by> "customer" & 'more'`);
    expect(out).not.toMatch(/data-vn-|<script|onclick/);
    const t = doc.getElementsByTagName("text");
    expect(t[0].getAttribute("font-family")).toMatch(/^'VN Hand', Kalam, .*cursive$/);
    expect(t[1].getAttribute("style")).toMatch(/font-family: 'VN Mono', 'JetBrains Mono', .*monospace/);
    expect(doc.documentElement.getAttribute("font-family")).toMatch(/sans-serif$/);
    const withFont = standaloneSvg(raw, { title: "x", fontCss: "@font-face{font-family:'VN Hand';src:url(data:font/woff2;base64,AAAA) format('woff2');}" });
    expect(wellFormed(withFont).getElementsByTagName("style")[0].textContent).toContain("@font-face");
  });

  it("exports every diagram of the fixture with the real renderer as well-formed SVG", () => {
    const list = listNoteDiagrams(FIXTURE_NOTE, true);
    expect(list.map((d) => d.block.type)).toEqual(["flow", "mindmap", "er", "table", "dataframe", "array", "transform", "trace"]); // doodles skipped
    expect(new Set(list.map((d) => d.key)).size).toBe(list.length);
    for (const d of list) {
      const e = exportDiagramSvg(d);
      const doc = wellFormed(e.svg);
      expect(e.width).toBeGreaterThan(0);
      expect(doc.getElementsByTagName("title").length).toBeGreaterThan(0);
      expect(e.svg).not.toMatch(/font-family="VN Hand"/); // replaced by the fallback stack
    }
  });

  it("lists no spoiler diagrams unless included", () => {
    const n: VisualNote = { ...FIXTURE_NOTE, sections: [{ id: "s", heading: "Solution", spoiler: true, blocks: [{ type: "flow", nodes: [{ id: "a", label: "A" }], edges: [] }] },
      { id: "t", heading: "Trace", blocks: [{ type: "trace", spoiler: true, code: "x = 1", steps: [{ line: 1, vars: { x: "1" } }] }] }] };
    expect(listNoteDiagrams(n, false)).toEqual([]);
    expect(listNoteDiagrams(n, true).length).toBe(2);
  });
});

describe("downloads record", () => {
  beforeEach(() => localStorage.clear());
  it("records { noteId: isoDate } and tolerates bad JSON", () => {
    localStorage.setItem(VN_KEYS.downloads, "{not json");
    expect(readDownloads()).toEqual({});
    recordDownloads(["sql:a", "dataset:northwind"], new Date("2026-12-05T10:00:00Z"));
    expect(JSON.parse(localStorage.getItem(VN_KEYS.downloads)!)).toEqual({ "sql:a": "2026-12-05T10:00:00.000Z", "dataset:northwind": "2026-12-05T10:00:00.000Z" });
    localStorage.setItem(VN_KEYS.downloads, JSON.stringify(["array"]));
    expect(readDownloads()).toEqual({});
    localStorage.setItem(VN_KEYS.downloads, JSON.stringify({ "sql:a": "2026-01-01", bad: 3 }));
    recordDownloads(["sql:b"], new Date("2026-12-06T00:00:00Z"));
    expect(readDownloads()).toEqual({ "sql:a": "2026-01-01", "sql:b": "2026-12-06T00:00:00.000Z" });
  });
});

describe("collections", () => {
  const problem = (i: number, topic = "Joins", kind: "sql" | "python" = "sql"): VisualNote => ({
    ...FIXTURE_NOTE, id: `${kind}:p${i}`, kind, subject: kind, title: `Problem ${i}`, topic, source: { datasetId: "northwind" }, related: [],
  });
  const dataset: VisualNote = { ...FIXTURE_NOTE, id: "dataset:northwind", kind: "dataset", title: "Northwind", related: [{ id: "sql:p1", href: "/x", label: "P1", kind: "problem" }, { id: "python:p2", href: "/y", label: "P2", kind: "problem" }, { href: "/schema", label: "Schema", kind: "lesson" }] };
  const all = [dataset, ...Array.from({ length: 52 }, (_, i) => problem(i)), problem(2, "Joins", "python"), problem(99, "Window functions")];
  const deps: RegistryDeps = {
    listNotes: async (kinds) => all.filter((n) => !kinds || kinds.includes(n.kind)).map(metaOf) as NoteMeta[],
    loadNoteById: async (id) => all.find((n) => n.id === id) ?? null,
  };

  it("dataset collection: the dataset note plus its related problem notes; Python notes marked redacted", async () => {
    const steps: string[] = [];
    const c = await collectDataset("northwind", { withProblems: true }, (p) => steps.push(p.label), deps);
    expect(c.notes.map((n) => n.id)).toEqual(["dataset:northwind", "sql:p1", "python:p2"]);
    expect(c.redacted).toEqual(["python:p2"]);
    expect(c.truncated).toBe(false);
    expect(steps).toEqual(["Loading note 2 of 3", "Loading note 3 of 3"]);
    expect((await collectDataset("northwind", {}, undefined, deps)).notes.length).toBe(1);
    await expect(collectDataset("nope", {}, undefined, deps)).rejects.toThrow(/No dataset note/);
  });

  it("dataset collection without links falls back to problems tagged with the dataset, capped", async () => {
    const d = { ...deps, loadNoteById: async (id: string) => (id === "dataset:northwind" ? { ...dataset, related: [] } : deps.loadNoteById(id)) };
    const c = await collectDataset("northwind", { withProblems: true }, undefined, d);
    expect(c.notes.length).toBe(MAX_NOTES_PER_PDF);
    expect(c.truncated).toBe(true);
    expect(c.message).toMatch(/first 39 of 54 related problem notes \(limit 40 notes per PDF\)/);
  });

  it("topic collection: same kind, subject and topic; capped at 40 with a clear message", async () => {
    const steps: number[] = [];
    const c = await collectTopic({ kind: "sql", subject: "sql", topic: "Joins" }, (p) => steps.push(p.done), deps);
    expect(c.notes.length).toBe(40);
    expect(c.notes.every((n) => n.kind === "sql" && n.topic === "Joins")).toBe(true);
    expect(c.total).toBe(52);
    expect(c.message).toMatch(/first 40 of 52 notes in "Joins"/);
    expect(steps.length).toBe(40);
    const w = await collectTopic({ kind: "sql", subject: "sql", topic: "Window functions" }, undefined, deps);
    expect(w.notes.map((n) => n.id)).toEqual(["sql:p99"]);
    expect(w.truncated).toBe(false);
  });
});

describe("NoteDownloadMenu", () => {
  it("is a keyboard-operable menu button with the right items per note kind", async () => {
    render(<NoteDownloadMenu note={FIXTURE_NOTE} />);
    const btn = screen.getByRole("button", { name: /download/i });
    expect(btn.getAttribute("aria-haspopup")).toBe("menu");
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    await act(async () => { fireEvent.keyDown(btn, { key: "ArrowDown" }); });
    const menu = screen.getByRole("menu");
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    const items = screen.getAllByRole("menuitem");
    expect(items[0].textContent).toBe("Download PDF");
    expect(document.activeElement).toBe(items[0]);
    expect(screen.getByRole("menuitem", { name: /topic collection: Fixture/ })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /dataset collection/ })).toBeNull();
    expect(screen.getByRole("group", { name: "Diagrams" })).toBeTruthy();
    expect(screen.getAllByRole("menuitem", { name: /download SVG$/ }).length).toBe(8);
    const box = screen.getByRole("menuitemcheckbox", { name: /Include reference solutions/ });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(screen.getByRole("menuitemcheckbox", { name: /Include reference solutions/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).not.toBe(items[0]);
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement?.textContent).toBe("Download PDF");
    fireEvent.keyDown(menu, { key: "ArrowUp" }); // wraps to the last item
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/download PNG$/);
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(btn);
  });

  it("dataset notes offer the dataset collection; subject notes no solutions toggle", async () => {
    const ds: VisualNote = { ...FIXTURE_NOTE, id: "dataset:northwind", kind: "dataset", topic: undefined };
    const { unmount } = render(<NoteDownloadMenu note={ds} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /download/i })); });
    expect(screen.getByRole("menuitem", { name: /dataset collection/ })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /topic collection/ })).toBeNull();
    expect(screen.queryByRole("menuitemcheckbox", { name: /reference solutions/ })).toBeNull();
    unmount();
  });
});
