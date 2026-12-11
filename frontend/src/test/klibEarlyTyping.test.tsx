// F3-02 (agent E): text typed into a prerendered search field before hydration must survive hydration and drive the filter.
import { afterEach, describe, expect, it } from "vitest";
import { act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { typedBeforeHydration, useUrlFilter } from "../site/lib/useUrlFilter";
import { hubFiltersFromDom } from "../site/pages/VisualNotesPages";

interface F { q: string; level: string }
const parse = (s: string): F => { const p = new URLSearchParams(s); return { q: p.get("q") ?? "", level: p.get("level") ?? "" }; };
const serialize = (f: F) => { const p = new URLSearchParams(); if (f.q) p.set("q", f.q); if (f.level) p.set("level", f.level); const s = p.toString(); return s ? `?${s}` : ""; };
const WORDS = ["inner join", "left join", "window rank", "group by"];

function Filtered() {
  const [f, setF] = useUrlFilter<F>({ q: "", level: "" }, parse, serialize);
  const shown = WORDS.filter((w) => w.includes(f.q));
  return (
    <div>
      <input type="search" aria-label="Search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      <p data-testid="count">{shown.length}</p>
      <button type="button" onClick={() => setF({ ...f, level: "hard" })}>rerender</button>
    </div>
  );
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

/** Prerender, let the visitor type into the static HTML, then hydrate. */
async function typeThenHydrate(typed: string | null, url = "/") {
  window.history.replaceState(null, "", url);
  const host = document.createElement("div");
  host.innerHTML = renderToString(<Filtered />);
  document.body.appendChild(host);
  const input = host.querySelector("input")!;
  if (typed !== null) {
    input.focus();
    input.value = typed; // no React listener yet: exactly what a pre-hydration keystroke does
  }
  await act(async () => { root = hydrateRoot(host, <Filtered />); });
  return host;
}

describe("useUrlFilter keeps text typed before hydration", () => {
  it("adopts the focused field's typed text, filters with it and writes ?q=", async () => {
    const host = await typeThenHydrate("join");
    const input = host.querySelector("input")!;
    expect(input.value).toBe("join");
    expect(host.querySelector("[data-testid=count]")!.textContent).toBe("2");
    expect(window.location.search).toBe("?q=join");
    // A later controlled re-render must not wipe it.
    await act(async () => { host.querySelector("button")!.click(); });
    expect(input.value).toBe("join");
    expect(window.location.search).toBe("?q=join&level=hard");
  });

  it("typed text wins over ?q= in the address; other params are kept", async () => {
    const host = await typeThenHydrate("rank", "/?q=join&level=easy");
    expect(host.querySelector("input")!.value).toBe("rank");
    expect(host.querySelector("[data-testid=count]")!.textContent).toBe("1");
    expect(window.location.search).toBe("?q=rank&level=easy");
  });

  it("without typing, the address applies as before", async () => {
    const host = await typeThenHydrate(null, "/?q=left");
    expect(host.querySelector("input")!.value).toBe("left");
    expect(host.querySelector("[data-testid=count]")!.textContent).toBe("1");
  });

  it("typedBeforeHydration ignores unfocused, untouched, non-text and dialog fields", () => {
    document.body.innerHTML = `<input id="a" type="search" value=""><input id="b" type="checkbox"><div role="dialog"><input id="c" type="text" value=""></div><input id="d" name="query" type="text" value="x">`;
    const a = document.getElementById("a") as HTMLInputElement;
    expect(typedBeforeHydration(document)).toBeNull(); // nothing focused
    a.focus();
    expect(typedBeforeHydration(document)).toBeNull(); // untouched (value === defaultValue)
    a.value = "cte";
    expect(typedBeforeHydration(document)).toEqual(["q", "cte"]);
    (document.getElementById("b") as HTMLInputElement).focus();
    expect(typedBeforeHydration(document)).toBeNull();
    const c = document.getElementById("c") as HTMLInputElement;
    c.focus(); c.value = "dialog";
    expect(typedBeforeHydration(document)).toBeNull();
    const d = document.getElementById("d") as HTMLInputElement;
    d.focus(); d.value = "xy";
    expect(typedBeforeHydration(document)).toEqual(["query", "xy"]);
  });
});

describe("Visual Notes hub: filters to adopt after hydration", () => {
  const form = (q: string, subject = "") => {
    document.body.innerHTML = `<form><input name="q" type="search" value=""><select name="subject"><option value="">All</option><option value="sql">SQL</option><option value="pandas">Pandas</option></select><select name="topic"><option value="">All</option></select><select name="dataset"><option value="">All</option></select><select name="difficulty"><option value="">Any</option></select></form>`;
    const f = document.querySelector("form")!;
    (f.elements.namedItem("q") as HTMLInputElement).value = q;
    (f.elements.namedItem("subject") as HTMLSelectElement).value = subject;
    return f;
  };
  it("DOM text first, then the address, null when empty", () => {
    expect(hubFiltersFromDom(form("above average"), "")).toMatchObject({ q: "above average", subject: "" });
    expect(hubFiltersFromDom(form("", "pandas"), "?q=groupby")).toMatchObject({ q: "groupby", subject: "pandas" });
    expect(hubFiltersFromDom(form("typed"), "?q=link")).toMatchObject({ q: "typed" });
    expect(hubFiltersFromDom(form(""), "")).toBeNull();
    expect(hubFiltersFromDom(null, "?subject=nope")).toBeNull();
    expect(hubFiltersFromDom(null, "?subject=sql&q=join")).toMatchObject({ subject: "sql", q: "join" });
  });
});
