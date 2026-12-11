// LibrarySearch (agent E): pre-hydration typing survives, lazy index buffers the query, keyboard nav, <mark>, filters, empty state.
import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { act, fireEvent } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { LibraryEntry } from "../site/lib/klib/types";
import { LibrarySearch, initialSearchState } from "../site/components/klib/search/LibrarySearch";
import { CONTEXT_PATH } from "../site/lib/klib/context";

const e = (id: string, title: string, over: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id, title, kind: "concept", subject: "sql", topics: [], category: "", summary: `${title} summary`, keywords: [], tags: [], prerequisites: [], related: [],
  source: { type: "theory-note", ref: id, href: `/notes/${id}` }, status: "published", ...over,
});
const ENTRIES = [
  e("cte", "Common Table Expressions", { keywords: ["cte"], difficulty: "Intermediate" }),
  e("left-join", "LEFT JOIN", { difficulty: "Beginner" }),
  e("q06", "Customers above average revenue", { kind: "problem", summary: "Uses a CTE.", source: { type: "vnote", ref: "sql:q06", href: "/visual-notes/sql/q06" } }),
  e("http", "HTTP fundamentals", { subject: "apis", difficulty: "Beginner" }),
];

function deferred<T>() { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p>; }
const tree = (load: () => Promise<LibraryEntry[]>) => (
  <MemoryRouter initialEntries={["/knowledge-library"]}>
    <Routes>
      <Route path="/knowledge-library" element={<LibrarySearch loadEntries={load} />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>
);

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; window.history.replaceState(null, "", "/"); });

async function mount(load: () => Promise<LibraryEntry[]>, typed?: string, url = "/knowledge-library") {
  window.history.replaceState(null, "", url);
  const host = document.createElement("div");
  host.innerHTML = renderToString(tree(load));
  document.body.appendChild(host);
  const input = host.querySelector<HTMLInputElement>("input[name=q]")!;
  if (typed) { input.focus(); input.value = typed; }
  await act(async () => { root = hydrateRoot(host, tree(load)); });
  return { host, input: () => host.querySelector<HTMLInputElement>("input[name=q]")! };
}
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const options = (host: HTMLElement) => [...host.querySelectorAll("[role=option]")];

describe("LibrarySearch", () => {
  it("server HTML is a GET form to the hub with a named field (Enter works before hydration)", () => {
    const html = renderToString(tree(() => Promise.resolve(ENTRIES)));
    expect(html).toMatch(/<form[^>]*method="get"[^>]*action="\/knowledge-library"/);
    expect(html).toContain('name="q"');
    expect(html).toContain('role="combobox"');
  });

  it("keeps text typed before hydration, buffers it until the index loads, then shows highlighted results", async () => {
    const d = deferred<LibraryEntry[]>();
    const { host, input } = await mount(() => d.promise, "cte");
    expect(input().value).toBe("cte");
    expect(host.querySelector("[data-testid=klib-search-status]")!.textContent).toMatch(/Loading/);
    await act(async () => { d.resolve(ENTRIES); });
    await wait(150);
    expect(input().value).toBe("cte");
    const opts = options(host);
    expect(opts.map((o) => o.getAttribute("data-entry"))).toEqual(["cte", "q06"]);
    expect(opts[1].querySelector("mark")!.textContent).toBe("CTE"); // summary of q06; the concept matched on its keyword
    expect(opts[1].getAttribute("data-kind")).toBe("problem");
    expect(opts[1].textContent).toContain("Problem note");
    expect(window.location.search).toBe("?q=cte");
  });

  it("reads ?q= and filters from the address after mount", async () => {
    const { host, input } = await mount(() => Promise.resolve(ENTRIES), undefined, "/knowledge-library?q=join&difficulty=Beginner");
    await wait(150);
    expect(input().value).toBe("join");
    expect(options(host).map((o) => o.getAttribute("data-entry"))).toEqual(["left-join"]);
    expect(initialSearchState(null, "?kind=bogus&subject=apis").subject).toBe("apis");
    expect(initialSearchState(null, "?kind=bogus").kind).toBe("");
  });

  it("keyboard: ArrowDown/ArrowUp move aria-activedescendant, Enter opens, Escape clears selection then text", async () => {
    const { host, input } = await mount(() => Promise.resolve(ENTRIES), "e");
    await wait(150);
    const el = input();
    fireEvent.change(el, { target: { value: "revenue" } });
    await wait(150);
    fireEvent.change(el, { target: { value: "cte" } });
    await wait(150);
    fireEvent.keyDown(el, { key: "ArrowDown" });
    const first = options(host)[0];
    expect(el.getAttribute("aria-activedescendant")).toBe(first.id);
    expect(first.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(el, { key: "ArrowDown" });
    expect(el.getAttribute("aria-activedescendant")).toBe(options(host)[1].id);
    fireEvent.keyDown(el, { key: "ArrowUp" });
    fireEvent.keyDown(el, { key: "Escape" });
    expect(el.getAttribute("aria-activedescendant")).toBeNull();
    fireEvent.keyDown(el, { key: "Escape" });
    expect(el.value).toBe("");
    fireEvent.change(el, { target: { value: "http" } });
    await wait(150);
    fireEvent.keyDown(el, { key: "ArrowDown" });
    await act(async () => { fireEvent.keyDown(el, { key: "Enter" }); });
    expect(host.querySelector("[data-testid=where]")!.textContent).toBe("/notes/http");
  });

  it("filters combine with the query; facets count; empty state offers a correction and live suggestions", async () => {
    const { host, input } = await mount(() => Promise.resolve(ENTRIES), "cte");
    await wait(150);
    const kind = host.querySelector<HTMLSelectElement>("select[name=kind]")!;
    expect(kind.querySelector("option[value=problem]")!.textContent).toBe("Problem Notes (1)");
    fireEvent.change(kind, { target: { value: "problem" } });
    expect(options(host).map((o) => o.getAttribute("data-entry"))).toEqual(["q06"]);
    expect(window.location.search).toBe("?q=cte&kind=problem");
    fireEvent.change(kind, { target: { value: "" } });
    fireEvent.change(input(), { target: { value: "commn" } });
    await wait(150);
    const empty = host.querySelector("[data-testid=klib-search-empty]")!;
    expect(empty.textContent).toContain("Did you mean");
    expect(empty.textContent).toContain("common");
    expect([...empty.querySelectorAll(".kls-chip")].map((c) => c.textContent)).toEqual(expect.arrayContaining(["cte", "joins"]));
  });

  it("no query: suggestion chips, no results list", async () => {
    const { host } = await mount(() => Promise.resolve(ENTRIES));
    await wait(10);
    expect(host.querySelector("[data-testid=klib-search-suggestions]")).not.toBeNull();
    expect(options(host)).toHaveLength(0);
  });
});

describe("routes.tsx mirrors the context path test", () => {
  it("KLIB_CONTEXT_PATH in routes.tsx equals CONTEXT_PATH", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../site/routes.tsx"), "utf8");
    const m = src.match(/const KLIB_CONTEXT_PATH = (\/.*\/);/);
    expect(m?.[1]).toBe(String(CONTEXT_PATH));
  });
});
