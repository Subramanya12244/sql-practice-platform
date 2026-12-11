/**
 * ConceptNoteView (Agent D): server render of sql-cte and a11y basics — one h1, h2 per section in order, h3 below,
 * diagram <title>/<desc> + sr-only description, labelled output, hidden recall answers, inline sheet CSS, no autoplay.
 */
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import cte from "../site/content/klib/sql/sql-cte";
import { ConceptNoteView, SHEET_CSS } from "../site/components/klib/sheet/ConceptNoteView";
import { SECTION_TITLE } from "../site/lib/klib/toVisualNote";
import type { ConceptNote } from "../site/lib/klib/types";

const NOTES = Object.values(import.meta.glob<{ default: ConceptNote }>("../site/content/klib/*/*.ts", { eager: true })).map((m) => m.default).filter(Boolean);
const ssr = (note: ConceptNote) => renderToString(<MemoryRouter><ConceptNoteView note={note} related={[{ id: "note:recursive-cte", title: "Recursive CTEs", href: "/notes/recursive-cte", kind: "concept" }]} /></MemoryRouter>);
const dom = (html: string) => { const d = document.createElement("div"); d.innerHTML = html; return d; };

describe("ConceptNoteView (SSR)", () => {
  const html = ssr(cte);
  const root = dom(html);

  it("renders the whole note on the server with its own inline CSS (nothing in the entry stylesheet)", () => {
    expect(root.querySelector("style")?.textContent).toBe(SHEET_CSS);
    expect(SHEET_CSS).toContain(".kl-sheet");
    expect(SHEET_CSS).toContain("html.dark .kl-sheet:not([data-kl-sheet=\"paper\"]){--vn-graphite:#e8e6e1");
    expect(root.querySelector("article.vn-paper.kl-sheet[data-vn-paper='ruled']")).not.toBeNull();
    expect(root.textContent).toContain("Customers who spend more than average");
  });

  it("heading outline: one h1, then h2 per section in the 20-section order, h3 only inside sections", () => {
    const hs = [...root.querySelectorAll("h1, h2, h3")];
    expect(hs.filter((h) => h.tagName === "H1").map((h) => h.textContent)).toEqual([cte.title]);
    expect(hs[0].tagName).toBe("H1");
    const h2 = hs.filter((h) => h.tagName === "H2").map((h) => h.textContent);
    expect(h2).toEqual(["learn", "definition", "why", "analogy", "how-it-works", "visual", "syntax", "examples", "mistakes", "when-to-use", "when-not-to-use", "interview", "related", "practice", "revision", "key-terms"].map((id) => SECTION_TITLE[id as keyof typeof SECTION_TITLE]));
    let level = 0;
    for (const h of hs) { const l = Number(h.tagName[1]); expect(l - level).toBeLessThanOrEqual(1); level = l; }
    // Every section is labelled by its h2 and reachable from the section nav.
    for (const s of root.querySelectorAll("section.kl-sec")) {
      expect(root.querySelector(`#${s.getAttribute("aria-labelledby")}`)?.tagName).toBe("H2");
      expect(root.querySelector(`.kl-toc a[href="#${s.id}"]`)).not.toBeNull();
    }
  });

  it("diagram: role img with <title> and <desc>, sr-only description, numbered steps; nothing hidden or playing", () => {
    const svg = root.querySelector(".kl-fig svg")!;
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.querySelector("title")?.textContent).toBe("Data flowing through a two-step CTE query");
    expect(svg.querySelector("desc")?.textContent).toMatch(/Base table orders feeds CTE customer_totals/);
    const fig = root.querySelector(".kl-fig")!;
    expect(root.querySelector(`#${fig.getAttribute("aria-describedby")}`)?.className).toBe("kl-sr");
    expect([...root.querySelectorAll(".kl-steps li")].map((l) => l.textContent)).toEqual(cte.visual[0].type === "diagram" ? cte.visual[0].spec.steps!.map((s, i) => `${i + 1}${s.label}`) : []);
    expect(html).not.toContain("data-kl-off");
    expect(html).not.toContain("data-vn-playing");
  });

  it("syntax slots, code walkthrough buttons, labelled verified output table, mistake cards", () => {
    expect([...root.querySelectorAll(".kl-slot")].map((s) => s.textContent)).toEqual(["name1", "column list2", "MATERIALIZED3", "defining query4", "more CTEs5", "main statement6"]);
    expect(root.querySelectorAll(".kl-notes button[aria-pressed='false']")).toHaveLength(cte.examples[0].walkthrough.length);
    expect(root.querySelector(".kl-out-tag")?.textContent).toBe("Verified output · PGlite (PostgreSQL 18)");
    expect([...root.querySelectorAll(".kl-table th")].map((t) => t.textContent)).toEqual(["customer", "total"]);
    expect([...root.querySelectorAll(".kl-table td")].map((t) => t.textContent)).toEqual(["Chen", "300.00", "Asha", "200.00"]);
    expect(root.querySelectorAll(".kl-mist")).toHaveLength(cte.mistakes.length);
    expect(root.querySelector(".kl-code-scroll")?.getAttribute("tabindex")).toBe("0"); // code scrolls inside its box, keyboard reachable
  });

  it("recall cards: answers hidden until opened (aria-expanded/controls), the widget slot uses D2's WidgetMount", () => {
    const qs = [...root.querySelectorAll(".kl-card-q")];
    expect(qs).toHaveLength(cte.interview.length);
    for (const q of qs) {
      expect(q.getAttribute("aria-expanded")).toBe("false");
      expect(root.querySelector(`#${q.getAttribute("aria-controls")}`)?.hasAttribute("hidden")).toBe(true);
    }
    expect(root.querySelector("[data-widget-mount], .klw-mount")).not.toBeNull();
    expect(root.textContent).not.toContain("Interactive explanation coming");
  });

  it("an unregistered widget shows its caption and says so, without faking", () => {
    const r = dom(ssr({ ...cte, interactive: [{ widget: "not-registered" as never, caption: "Checks gate a load." }] }));
    expect(r.querySelector(".kl-widget-soon")?.textContent).toBe("Checks gate a load. Interactive explanation coming.");
  });

  it("every concept note server-renders", () => {
    for (const n of NOTES) expect(() => ssr(n), n.id).not.toThrow();
  });
});

describe("ConceptNoteView (client)", () => {
  it("opening a recall card reveals its answer; stepping a diagram dims later steps; nothing starts by itself", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<MemoryRouter><ConceptNoteView note={cte} /></MemoryRouter>));
    expect(el.querySelector("[data-kl-off]")).toBeNull();
    const q = el.querySelector<HTMLButtonElement>(".kl-card-q")!;
    await act(async () => q.click());
    expect(q.getAttribute("aria-expanded")).toBe("true");
    expect(el.querySelector(`#${q.getAttribute("aria-controls")}`)?.hasAttribute("hidden")).toBe(false);
    const start = [...el.querySelectorAll<HTMLButtonElement>(".kl-player button")].find((b) => b.textContent?.startsWith("Step through"))!;
    await act(async () => start.click());
    expect(el.querySelectorAll("[data-kl-step='1']:not([data-kl-off])").length).toBeGreaterThan(0);
    expect(el.querySelectorAll("[data-kl-step='3'][data-kl-off]").length).toBeGreaterThan(0);
    expect(el.querySelector(".kl-steps button[aria-current='step']")?.textContent).toContain("Step 1");
    const walk = el.querySelector<HTMLButtonElement>(".kl-notes button")!;
    await act(async () => walk.click());
    expect(el.querySelectorAll(".kl-code .kl-ln[data-on]").length).toBe(5); // lines 1–5
    await act(async () => root.unmount());
    el.remove();
  });
});
