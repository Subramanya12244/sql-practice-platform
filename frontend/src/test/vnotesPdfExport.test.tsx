// Visual Notes export (Agent E): SVG export, diagram listing, collections, downloads record, download menu.
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FIXTURE_NOTE } from "../site/lib/vnotes/fixtures";
import { VN_KEYS, metaOf, type NoteMeta, type VisualNote } from "../site/lib/vnotes/types";
import { exportDiagramSvg, listNoteDiagrams, standaloneSvg } from "../site/lib/vnotes/pdf/diagramExport";
import { MAX_NOTES_PER_PDF, buildNotesZip, buildStudyBook, collectDataset, collectTopic, loadNotes, partsOf, readDownloads, recordDownloads, topicIds, type RegistryDeps } from "../site/lib/vnotes/pdf";
import { unzipSync, strFromU8 } from "fflate";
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

// jsdom's Blob has no arrayBuffer(); browsers do. Read through FileReader instead.
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.onerror = () => reject(r.error); r.readAsArrayBuffer(this); });
  };
}

describe("study book and ZIP (D-03, D-09, D-10)", () => {
  const note = (i: number): VisualNote => ({ ...FIXTURE_NOTE, id: `sql:q${i}`, kind: "sql", subject: "sql", title: `Question ${i}`, topic: "Joins", related: [] });
  const ids = Array.from({ length: 85 }, (_, i) => `sql:q${i}` as const);
  const calls: { n: number; o: { subtitle?: string; notice?: string; title?: string } }[] = [];
  const deps: RegistryDeps = {
    listNotes: async () => ids.map((_, i) => metaOf(note(i))),
    loadNoteById: async (id) => {
      if (id === "sql:q7") return null; // a note that does not exist
      if (id === "sql:q50") throw new Error("Failed to load /data/q/q50.json (404)");
      return note(Number(id.slice(5)));
    },
    render: async (notes, o) => {
      calls.push({ n: notes.length, o });
      return { blob: new Blob([`%PDF-1.7 ${notes.map((x) => x.id).join(",")}`], { type: "application/pdf" }), pages: notes.length * 3, fonts: { tier: "core", hand: "kalam", files: [], outside: [], handOutside: [] } as never };
    },
  };
  beforeEach(() => { calls.length = 0; localStorage.clear(); });

  it("loadNotes lists null and failing notes as missing, with the reason, and keeps going", async () => {
    const r = await loadNotes(["sql:q1", "sql:q7", "sql:q50", "sql:q2"], deps);
    expect(r.notes.map((n) => n.id)).toEqual(["sql:q1", "sql:q2"]);
    expect(r.missing).toEqual([{ id: "sql:q7", reason: "no such note" }, { id: "sql:q50", reason: "Failed to load /data/q/q50.json (404)" }]);
  });

  it("splits past 40 notes into numbered parts; missing notes are listed and never counted", async () => {
    expect(partsOf(ids).map((p) => p.length)).toEqual([40, 40, 5]);
    const steps: string[] = [];
    const r = await buildStudyBook(ids, { title: "My book", includeSpoilers: false }, (p) => steps.push(p.label), undefined, deps);
    expect(r.parts.map((p) => p.noteIds.length)).toEqual([39, 39, 5]);
    expect(r.parts.map((p) => p.filename)).toEqual(["dataforge-my-book-part-1-of-3.pdf", "dataforge-my-book-part-2-of-3.pdf", "dataforge-my-book-part-3-of-3.pdf"]);
    expect(r.parts.flatMap((p) => p.noteIds)).not.toContain("sql:q7");
    expect(r.parts.flatMap((p) => p.noteIds)).not.toContain("sql:q50");
    expect(r.missing.map((m) => m.id)).toEqual(["sql:q7", "sql:q50"]);
    expect(r.requested).toBe(85);
    expect(calls.map((c) => c.o.subtitle)).toEqual(["Study book · part 1 of 3", "Study book · part 2 of 3", "Study book · part 3 of 3"]);
    expect(calls[0].o.notice).toMatch(/Part 1 of 3 .* 1 note could not be included: sql:q7\./);
    expect(steps).toContain("Part 1 of 3: loading note 1 of 85");
    expect(steps).toContain("Drawing part 3 of 3 (5 notes)");
    expect(readDownloads()).toEqual({}); // building is not saving
  });

  it("one part when 40 or fewer; fails plainly when nothing loads", async () => {
    const r = await buildStudyBook(["sql:q1", "sql:q2"], { title: "Two", includeSpoilers: true }, undefined, undefined, deps);
    expect(r.parts.length).toBe(1);
    expect(r.parts[0].filename).toBe("dataforge-two.pdf");
    expect(calls[0].o.subtitle).toBe("Study book");
    await expect(buildStudyBook(["sql:q7"], { title: "None", includeSpoilers: false }, undefined, undefined, deps)).rejects.toThrow(/None of the notes could be loaded\. 1 note could not be included: sql:q7/);
  });

  it("Cancel stops before the next note", async () => {
    const ac = new AbortController();
    const slow: RegistryDeps = { ...deps, loadNoteById: async (id) => { if (id === "sql:q3") ac.abort(); return deps.loadNoteById(id); } };
    await expect(buildStudyBook(ids, { title: "x", includeSpoilers: false }, undefined, ac.signal, slow)).rejects.toMatchObject({ name: "AbortError" });
    expect(calls.length).toBe(0);
    await expect(buildNotesZip(ids, { title: "x", includeSpoilers: false }, undefined, ac.signal, deps)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("ZIP: one PDF per loaded note plus CONTENTS.txt naming what was left out; per-note progress", async () => {
    const steps: string[] = [];
    const r = await buildNotesZip(["sql:q1", "sql:q7", "sql:q2", "sql:q50"], { title: "Joins", includeSpoilers: false }, (p) => steps.push(p.label), undefined, deps);
    expect(r.filename).toBe("dataforge-joins-pdfs.zip");
    expect(r.files.map((f) => f.name)).toEqual(["001-question-1.pdf", "003-question-2.pdf"]);
    expect(r.missing.map((m) => m.id)).toEqual(["sql:q7", "sql:q50"]);
    expect(steps).toEqual(["Note 1 of 4", "Note 2 of 4", "Note 3 of 4", "Note 4 of 4", "Packing the ZIP"]);
    const files = unzipSync(new Uint8Array(await r.blob.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual(["001-question-1.pdf", "003-question-2.pdf", "CONTENTS.txt"]);
    expect(strFromU8(files["001-question-1.pdf"])).toBe("%PDF-1.7 sql:q1");
    const contents = strFromU8(files["CONTENTS.txt"]);
    expect(contents).toMatch(/Joins: 2 PDFs/);
    expect(contents).toMatch(/Not included \(could not be loaded\):\nsql:q7: no such note\nsql:q50: Failed to load/);
  });

  it("topicIds lists every note of the topic, not capped", async () => {
    expect((await topicIds({ kind: "sql", subject: "sql", topic: "Joins" }, deps)).length).toBe(85);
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

  it("dataset notes without related problem notes do not offer a collection (D-11)", async () => {
    const ds: VisualNote = { ...FIXTURE_NOTE, id: "dataset:hr", kind: "dataset", topic: undefined, related: [{ href: "/playground", label: "Playground", kind: "dataset" }] };
    const { unmount } = render(<NoteDownloadMenu note={ds} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /download/i })); });
    expect(screen.queryByRole("menuitem", { name: /dataset collection/ })).toBeNull();
    unmount();
  });

  it("dataset notes offer the dataset collection; subject notes no solutions toggle", async () => {
    const ds: VisualNote = { ...FIXTURE_NOTE, id: "dataset:northwind", kind: "dataset", topic: undefined, related: [{ id: "sql:q01-x", href: "/questions/q01-x", label: "Q1", kind: "problem" }] };
    const { unmount } = render(<NoteDownloadMenu note={ds} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /download/i })); });
    expect(screen.getByRole("menuitem", { name: /dataset collection \(with 1 related problem notes\)/ })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /topic collection/ })).toBeNull();
    expect(screen.queryByRole("menuitemcheckbox", { name: /reference solutions/ })).toBeNull();
    unmount();
  });
});
