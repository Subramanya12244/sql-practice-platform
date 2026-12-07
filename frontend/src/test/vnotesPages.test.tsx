import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StrictMode } from "react";
import { FIXTURE_NOTE } from "../site/lib/vnotes/fixtures";
import { metaOf, VN_KEYS, type NoteMeta, type VisualNote } from "../site/lib/vnotes/types";
import { getProgress, recordAttempt, replaceProgress } from "../site/lib/progress";
import { readRecent } from "../site/lib/vnotes/recent";
import { readPrefs } from "../site/lib/vnotes/prefs";
import { setMotionProfile } from "../site/lib/motion-studio";

const page = vi.hoisted(() => ({ value: { data: {} as Record<string, unknown>, params: {} as Record<string, string>, path: "/visual-notes" } }));
vi.mock("../site/SiteApp", () => ({ usePage: () => page.value }));

// A's real blocks are built in parallel; this stand-in keeps the props contract and emits §5 attributes.
vi.mock("../site/components/vnotes/blocks", () => ({
  NoteSectionView: ({ section, revealSpoilers, onRevealSpoilers }: { section: VisualNote["sections"][number]; revealSpoilers?: boolean; onRevealSpoilers?: () => void }) => {
    const spoiler = section.blocks.some((b) => b.type === "code" && b.spoiler);
    return (
      <section data-vn-section={section.id}>
        <h2 data-vn-anim="text">{section.heading}</h2>
        <svg role="img" aria-label="sketch"><path data-vn-anim="stroke" data-vn-step="1" pathLength={1} d="M0 0L10 0" /></svg>
        {spoiler && (revealSpoilers ? <pre data-testid="solution" data-vn-anim="fade">SELECT ...</pre> : <button type="button" onClick={onRevealSpoilers}>Reveal</button>)}
      </section>
    );
  },
  Paper: ({ style, children }: { style?: string; children: React.ReactNode }) => <div data-vn-paper={style}>{children}</div>,
}));
vi.mock("../site/components/vnotes/export", () => ({
  default: ({ note, fullNote }: { note: VisualNote; fullNote?: VisualNote | null }) => <div data-testid="download-menu">{note.id}|{fullNote ? "full" : "base"}</div>,
}));

import { filterNotes, EMPTY_FILTERS, VisualNotePage, VisualNotesHubPage } from "../site/pages/VisualNotesPages";

let reduce = false;
const installMatchMedia = () => {
  window.matchMedia = ((q: string) => ({ matches: reduce && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
};

const meta = (over: Partial<NoteMeta>): NoteMeta => ({
  id: "sql:q01-a", kind: "sql", subject: "sql", title: "Q", summary: "", href: "/visual-notes/sql/q01-a", tags: [], sectionCount: 3, status: "complete", ...over,
});
const NOTES: NoteMeta[] = [
  meta({ id: "dataset:northwind", kind: "dataset", title: "Northwind dataset", summary: "Orders, customers and products", href: "/visual-notes/dataset/northwind", datasetId: "northwind", tags: ["joins"] }),
  meta({ id: "subject:pandas", kind: "subject", subject: "pandas", title: "Pandas overview", summary: "DataFrames", href: "/visual-notes/subject/pandas" }),
  meta({ id: "sql:q01-product-revenue", title: "Product revenue", summary: "Revenue per product", href: "/visual-notes/sql/q01-product-revenue", topic: "Aggregation", difficulty: "Easy", datasetId: "northwind", tags: ["group by", "sum"] }),
  meta({ id: "sql:q02-top-customers", title: "Customers above average", summary: "Compare with the average", href: "/visual-notes/sql/q02-top-customers", topic: "Subqueries", difficulty: "Hard", datasetId: "northwind", tags: ["subquery"], status: "partial" }),
  meta({ id: "python:numpy-broadcast", kind: "python", subject: "numpy", title: "Broadcasting rows", summary: "Add a row vector", href: "/visual-notes/python/numpy-broadcast", topic: "Arrays", difficulty: "Medium", tags: ["broadcasting"] }),
];

const reset = () => {
  localStorage.clear();
  replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
};
beforeEach(() => { reset(); reduce = false; installMatchMedia(); vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8); window.dispatchEvent(new Event("visual-motion")); });
afterEach(cleanup);

const hub = (notes = NOTES) => {
  page.value = { data: { index: [], topics: [], vnotes: notes }, params: {}, path: "/visual-notes" };
  return render(<MemoryRouter><VisualNotesHubPage /></MemoryRouter>);
};
const notePage = (note: VisualNote = FIXTURE_NOTE, index: unknown[] = [], fromServer = false) => {
  page.value = { data: { index, topics: [], vnote: note }, params: {}, path: "/visual-notes/x" };
  return render(<MemoryRouter><VisualNotePage fromServer={fromServer} /></MemoryRouter>);
};
const root = () => document.querySelector("[data-vn-note]")!;

describe("hub", () => {
  it("filters by text over title, summary and tags (all words must match)", () => {
    expect(filterNotes(NOTES, { ...EMPTY_FILTERS, q: "average" }).map((n) => n.id)).toEqual(["sql:q02-top-customers"]);
    expect(filterNotes(NOTES, { ...EMPTY_FILTERS, q: "group sum" }).map((n) => n.id)).toEqual(["sql:q01-product-revenue"]);
    expect(filterNotes(NOTES, { ...EMPTY_FILTERS, subject: "numpy" })).toHaveLength(1);
    expect(filterNotes(NOTES, { ...EMPTY_FILTERS, dataset: "northwind", difficulty: "Hard" }).map((n) => n.id)).toEqual(["sql:q02-top-customers"]);
    expect(filterNotes(NOTES, { ...EMPTY_FILTERS, topic: "Aggregation" })).toHaveLength(1);
  });

  it("shows three groups, counts, search results and an empty state", () => {
    hub();
    expect(screen.getByRole("heading", { name: /Dataset notes/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Subject notes/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Problem notes/ })).toBeInTheDocument();
    expect(screen.getByTestId("vn-result-count")).toHaveTextContent("5 notes.");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "average" } });
    expect(screen.getByTestId("vn-result-count")).toHaveTextContent("1 of 5 notes match.");
    expect(screen.queryByRole("heading", { name: /Dataset notes/ })).toBeNull();
    // Filtered problem groups open by themselves.
    expect(screen.getByRole("link", { name: /Customers above average/ })).toHaveAttribute("href", "/visual-notes/sql/q02-top-customers");
    expect(screen.getByText("Partial")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText("No notes match these filters")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Clear/ })[0]);
    expect(screen.getByTestId("vn-result-count")).toHaveTextContent("5 notes.");
  });

  it("subject filter narrows the topic list; problem topics expand on demand", () => {
    hub();
    const subject = screen.getByLabelText("Subject");
    fireEvent.change(subject, { target: { value: "numpy" } });
    const topic = screen.getByLabelText("Topic") as HTMLSelectElement;
    expect([...topic.options].map((o) => o.value)).toEqual(["", "Arrays"]);
    fireEvent.change(subject, { target: { value: "" } });
    const group = screen.getByRole("button", { name: /SQL · Aggregation/ });
    expect(group).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(group);
    expect(screen.getByRole("link", { name: /Product revenue/ })).toBeInTheDocument();
  });

  it("lists recently viewed, favourites and downloaded notes", () => {
    localStorage.setItem(VN_KEYS.recent, JSON.stringify([{ id: "subject:pandas", title: "Pandas overview", at: "2026-12-01T10:00:00Z" }]));
    localStorage.setItem(VN_KEYS.downloads, JSON.stringify({ "dataset:northwind": "2026-12-02T10:00:00Z", junk: "x" }));
    replaceProgress({ ...getProgress(), bookmarks: ["vn:sql:q01-product-revenue", "q:3"] });
    hub();
    const shelves = screen.getByTestId("vn-shelves");
    expect(within(within(shelves).getByRole("region", { name: "Recently viewed" })).getByRole("link", { name: /Pandas overview/ })).toBeInTheDocument();
    expect(within(within(shelves).getByRole("region", { name: "Favourites" })).getByRole("link", { name: /Product revenue/ })).toBeInTheDocument();
    expect(screen.getByText(/1 downloaded note/)).toBeInTheDocument();
    expect(screen.getAllByText(/Downloaded/).length).toBeGreaterThan(0);
  });

  it("says so honestly when there are no notes", () => {
    hub([]);
    expect(screen.getByText("No visual notes yet")).toBeInTheDocument();
  });
});

describe("note page", () => {
  it("renders header, TOC, sections and the download menu; records the visit", async () => {
    notePage();
    expect(screen.getByRole("heading", { level: 1, name: FIXTURE_NOTE.title })).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    const toc = screen.getByRole("navigation", { name: "Sections" });
    expect(within(toc).getAllByRole("link", { name: /Text blocks/ })[0]).toHaveAttribute("href", "#vn-text");
    expect(document.querySelectorAll("[data-vn-section]")).toHaveLength(FIXTURE_NOTE.sections.length);
    expect(await screen.findByTestId("download-menu")).toHaveTextContent("sql:fixture-every-block|base");
    expect(readRecent()[0]).toMatchObject({ id: FIXTURE_NOTE.id, title: FIXTURE_NOTE.title });
    expect(screen.getByRole("link", { name: "SQL questions" })).toHaveAttribute("href", "/questions");
  });

  it("favourite toggle uses the vn: bookmark key", () => {
    notePage();
    fireEvent.click(screen.getByRole("button", { name: /Add to favourites/ }));
    expect(getProgress().bookmarks).toContain("vn:sql:fixture-every-block");
    expect(screen.getByRole("button", { name: /Favourite/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Favourite/ }));
    expect(getProgress().bookmarks ?? []).not.toContain("vn:sql:fixture-every-block");
  });

  it("paper style switch is persisted", () => {
    notePage();
    fireEvent.click(screen.getByLabelText("Grid"));
    expect(readPrefs().paper).toBe("grid");
    expect(document.querySelector("[data-vn-paper]")).toHaveAttribute("data-vn-paper", "grid");
  });

  it("autoplays: the root is playing and only reached elements are on", () => {
    notePage();
    expect(root()).toHaveAttribute("data-vn-playing");
    const first = document.querySelector('[data-vn-section="text"] [data-vn-anim]')!;
    const later = document.querySelector('[data-vn-section="python"] [data-vn-anim]')!;
    expect(first).toHaveAttribute("data-vn-on");
    expect(later).not.toHaveAttribute("data-vn-on");
    expect((first as HTMLElement).style.getPropertyValue("--vn-dur")).toMatch(/^\d+ms$/);
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Playing. Section 1 of 4: Text blocks");
  });

  it("autoplay survives React StrictMode effect re-runs (dev)", () => {
    page.value = { data: { index: [], topics: [], vnote: FIXTURE_NOTE }, params: {}, path: "/visual-notes/x" };
    render(<StrictMode><MemoryRouter><VisualNotePage /></MemoryRouter></StrictMode>);
    expect(root()).toHaveAttribute("data-vn-playing");
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(root()).toHaveAttribute("data-vn-paused");
  });

  it("show everything removes the playing state; pause and keyboard work", () => {
    notePage();
    const player = screen.getByRole("group", { name: /Note player/ });
    fireEvent.keyDown(player, { key: " " });
    expect(root()).toHaveAttribute("data-vn-paused");
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Paused.");
    fireEvent.keyDown(player, { key: "ArrowRight" });
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Section 2 of 4: Code");
    fireEvent.click(screen.getByRole("button", { name: "Show everything" }));
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Showing everything");
  });

  it("no autoplay when the prerendered note was already on screen, or when autoplay is off", () => {
    notePage(FIXTURE_NOTE, [], true);
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Ready to play");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(root()).toHaveAttribute("data-vn-playing");
    cleanup();
    localStorage.setItem(VN_KEYS.prefs, JSON.stringify({ version: 1, paper: "plain", autoplay: false, speed: 2 }));
    notePage();
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(screen.getByLabelText("Animation speed")).toHaveValue("2");
  });

  it("idle: the counter and the TOC follow the scroll position (D-12)", async () => {
    notePage(FIXTURE_NOTE, [], true);
    const secs = Array.from(document.querySelectorAll<HTMLElement>("[data-vn-section]"));
    // Sections 1-3 have scrolled above the stuck Player bar; section 4 is still below it.
    secs.forEach((el, i) => { el.getBoundingClientRect = () => ({ top: i < 3 ? -200 + i * 50 : 600, bottom: 900, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }); });
    fireEvent.scroll(window);
    await waitFor(() => expect(screen.getByTestId("vn-player-status")).toHaveTextContent(/Section 3 of 4/));
    const toc = screen.getByRole("navigation", { name: "Sections" });
    expect(within(toc).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "location")[0]).toHaveAttribute("href", `#vn-${FIXTURE_NOTE.sections[2].id}`);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent(/Playing\. Section 3 of 4/);
  });

  it("Motion Studio 'minimal' profile: no autoplay, but Play still draws the note (D-08)", () => {
    act(() => { setMotionProfile("minimal"); });
    notePage();
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(document.querySelector("[data-vn-on]")).toBeNull();
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Ready to play");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(root()).toHaveAttribute("data-vn-playing");
    act(() => { setMotionProfile("balanced"); });
  });

  it("reduced motion: complete note, Play disabled with a reason and a link to motion settings", () => {
    reduce = true;
    installMatchMedia();
    notePage();
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(document.querySelector("[data-vn-on]")).toBeNull();
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
    expect(screen.getByTestId("vn-player-reduced")).toHaveTextContent(/reduced motion/);
    expect(screen.getByRole("link", { name: "Motion settings" })).toHaveAttribute("href", "/settings/motion");
    // Section navigation still works.
    fireEvent.click(screen.getByRole("button", { name: "Next section" }));
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Section 2 of 4");
  });

  it("SQL spoilers: hidden until Reveal, open when the question is solved", async () => {
    const note: VisualNote = { ...FIXTURE_NOTE, source: { ...FIXTURE_NOTE.source, problemSlug: "q07-x" } };
    const index = [{ number: 7, slug: "q07-x", title: "x" }];
    notePage(note, index);
    expect(screen.queryByTestId("solution")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reveal" }));
    expect(screen.getByTestId("solution")).toBeInTheDocument();
    expect(getProgress().questions[7]?.revealed).toBe(true);
    // Newly revealed content is not left hidden by the running player: revealing mid-playback shows everything.
    expect(root()).not.toHaveAttribute("data-vn-playing");
    expect(screen.getByTestId("vn-player-status")).toHaveTextContent("Showing everything");
    cleanup();
    reset();
    act(() => recordAttempt(7, "select 1", true));
    notePage(note, index);
    expect(screen.getByTestId("solution")).toBeInTheDocument();
  });

  it("Python: prerendered note has no solution; Reveal asks the browser for the full note", async () => {
    const py: VisualNote = { ...FIXTURE_NOTE, id: "python:numpy-broadcast", kind: "python", subject: "numpy", source: { problemSlug: "numpy-broadcast" }, sections: FIXTURE_NOTE.sections.filter((s) => s.id !== "code") };
    notePage(py);
    const gate = screen.getByTestId("vn-python-gate");
    expect(gate).toHaveTextContent("stay hidden until you reveal them");
    expect(within(gate).getByRole("link", { name: /Try the exercise first/ })).toHaveAttribute("href", "/practice/python/numpy-broadcast");
    fireEvent.click(within(gate).getByRole("button", { name: /Reveal solution notes/ }));
    // Either the builder (Agent C) produced the full note, or an honest error is shown; never the gate text again.
    await waitFor(() => expect(screen.queryByText(/stay hidden until you reveal them/)).toBeNull());
    await waitFor(() => expect(screen.queryByText(/Loading the reference solution/)).toBeNull());
    const menu = await screen.findByTestId("download-menu");
    expect(menu.textContent === "python:numpy-broadcast|full" || screen.queryByRole("alert") !== null).toBe(true);
  });
});

describe("routes", () => {
  it("load the hub and a note through the registry; unknown note is a 404; paths list every note", async () => {
    vi.resetModules();
    vi.doMock("../site/lib/vnotes/registry", () => ({
      listNotes: async () => [metaOf(FIXTURE_NOTE)],
      loadNote: async (kind: string, key: string) => (kind === "sql" && key === "fixture-every-block" ? FIXTURE_NOTE : null),
    }));
    const data = await import("../site/lib/data");
    data.setJsonFetcher(async () => []);
    const { loadPage, matchRoute } = await import("../site/routes");
    const hubPage = await loadPage("/visual-notes");
    expect(hubPage.notFound).toBe(false);
    expect((hubPage.data as { vnotes?: NoteMeta[] }).vnotes).toHaveLength(1);
    const ok = await loadPage("/visual-notes/sql/fixture-every-block");
    expect((ok.data as { vnote?: VisualNote }).vnote?.id).toBe(FIXTURE_NOTE.id);
    expect((await loadPage("/visual-notes/sql/nope")).notFound).toBe(true);
    expect((await loadPage("/visual-notes/bogus/x")).notFound).toBe(true);
    expect(await matchRoute("/visual-notes/sql/x").route.paths()).toEqual(["/visual-notes/sql/fixture-every-block"]);
  }, 30_000);
});
