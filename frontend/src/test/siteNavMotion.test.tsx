// Navigation motion (Phase 4, agent N): pure logic, the route transition gate, presence, the search dialog's focus behaviour
// and the mobile menu's Escape. Real-browser checks (frame times, screenshots) are in the agent report.
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAV_MOTION, PAGE_KEYFRAMES, PAGE_TIMING, flipDeltas, nextTrapIndex, shouldPlayPageTransition } from "../site/lib/navMotion";
import { MOTION } from "../site/lib/motion";
import { usePageTransition } from "../site/components/nav/usePageTransition";
import { usePresence } from "../site/components/nav/usePresence";
import { SearchDialog } from "../site/components/SearchDialog";
import { SiteLayout } from "../site/components/SiteLayout";
import { AuthProvider } from "../site/lib/auth";
import { ThemeProvider } from "../contexts/ThemeContext";
import { writeMotionPref } from "../site/lib/visual/motion";

vi.mock("../site/lib/searchIndex", () => ({
  buildIndex: async () => [
    { kind: "Tool", title: "ETL pipeline builder", path: "/etl-builder" },
    { kind: "Tool", title: "DAG simulator", path: "/dag-simulator" },
  ],
  search: (docs: { title: string }[], q: string) => docs.filter((d) => d.title.toLowerCase().includes(q.toLowerCase())),
}));

function mockMatchMedia(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: /prefers-reduced-motion/.test(q) ? reduce : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => { localStorage.clear(); mockMatchMedia(false); });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); delete (HTMLElement.prototype as { animate?: unknown }).animate; });

describe("pure navigation motion logic", () => {
  it("keeps to the everyday tokens and never fully hides new content", () => {
    expect(NAV_MOTION.page).toBe(MOTION.enter);
    expect(NAV_MOTION.panelExit).toBeLessThanOrEqual(MOTION.enter);
    expect(PAGE_TIMING.duration).toBeLessThanOrEqual(MOTION.enter);
    expect(Number((PAGE_KEYFRAMES[0] as { opacity: number }).opacity)).toBeGreaterThan(0.2);
    expect(PAGE_TIMING.fill).toBe("backwards");
    // transform and opacity only
    PAGE_KEYFRAMES.forEach((k) => expect(Object.keys(k).filter((p) => !["offset", "easing", "composite"].includes(p)).sort()).toEqual(["opacity", "transform"]));
  });
  it("plays the route transition only for a real content change", () => {
    const base = { prevKey: "/a", nextKey: "/b", reduced: false, supported: true };
    expect(shouldPlayPageTransition(base)).toBe(true);
    expect(shouldPlayPageTransition({ ...base, prevKey: null })).toBe(false); // first load
    expect(shouldPlayPageTransition({ ...base, nextKey: "/a" })).toBe(false); // same page
    expect(shouldPlayPageTransition({ ...base, reduced: true })).toBe(false);
    expect(shouldPlayPageTransition({ ...base, supported: false })).toBe(false);
  });
  it("flipDeltas reports only rows that moved", () => {
    const before = new Map([["a", 100], ["b", 140], ["c", 180], ["gone", 5]]);
    const after = new Map([["a", 100], ["b", 139.8], ["c", 120], ["new", 9]]);
    expect([...flipDeltas(before, after)]).toEqual([["c", 60]]);
  });
  it("nextTrapIndex wraps both ways and recovers from outside", () => {
    expect(nextTrapIndex(2, 3, false)).toBe(0);
    expect(nextTrapIndex(0, 3, true)).toBe(2);
    expect(nextTrapIndex(1, 3, false)).toBe(2);
    expect(nextTrapIndex(-1, 3, false)).toBe(0);
    expect(nextTrapIndex(-1, 3, true)).toBe(2);
    expect(nextTrapIndex(0, 0, false)).toBe(-1);
  });
});

function Page({ k }: { k: string }) {
  const ref = useRef<HTMLElement>(null);
  usePageTransition(ref, k);
  return <main ref={ref} data-testid="main">{k}</main>;
}

describe("route transition hook", () => {
  const install = () => {
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    return { animate, cancel };
  };
  it("does nothing on the first load, animates a swap, cancels the previous one on a rapid second swap", () => {
    const { animate, cancel } = install();
    const { rerender } = render(<Page k="/a" />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Page k="/b" />);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate).toHaveBeenCalledWith(PAGE_KEYFRAMES, PAGE_TIMING);
    rerender(<Page k="/c" />);
    expect(cancel).toHaveBeenCalledTimes(1); // the first was interrupted, not stacked
    expect(animate).toHaveBeenCalledTimes(2);
    rerender(<Page k="/c" />);
    expect(animate).toHaveBeenCalledTimes(2); // a re-render of the same page is not a navigation
  });
  it("does nothing under reduced motion: system setting or the in-app switch", () => {
    const { animate } = install();
    mockMatchMedia(true);
    const a = render(<Page k="/a" />);
    a.rerender(<Page k="/b" />);
    expect(animate).not.toHaveBeenCalled();
    a.unmount();
    mockMatchMedia(false);
    writeMotionPref("reduce");
    const b = render(<Page k="/a" />);
    b.rerender(<Page k="/b" />);
    expect(animate).not.toHaveBeenCalled();
  });
  it("cancels the running animation on unmount", () => {
    const { cancel } = install();
    const { rerender, unmount } = render(<Page k="/a" />);
    rerender(<Page k="/b" />);
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});

function Presence({ open }: { open: boolean }) {
  const p = usePresence(open, 140);
  return <output data-testid="p">{JSON.stringify(p)}</output>;
}
const pres = () => JSON.parse(screen.getByTestId("p").textContent ?? "{}") as { mounted: boolean; shown: boolean };

describe("usePresence", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it("mounts closed, shows a frame later, stays mounted through the exit, then unmounts", () => {
    const { rerender } = render(<Presence open={false} />);
    expect(pres()).toEqual({ mounted: false, shown: false });
    rerender(<Presence open />);
    expect(pres()).toEqual({ mounted: true, shown: false }); // closed state first, so a CSS transition has a start
    act(() => { vi.advanceTimersByTime(50); });
    expect(pres()).toEqual({ mounted: true, shown: true });
    rerender(<Presence open={false} />);
    expect(pres()).toEqual({ mounted: true, shown: false });
    act(() => { vi.advanceTimersByTime(100); });
    expect(pres().mounted).toBe(true);
    act(() => { vi.advanceTimersByTime(100); });
    expect(pres()).toEqual({ mounted: false, shown: false });
  });
  it("reopening during the exit keeps the element and cancels the unmount", () => {
    const { rerender } = render(<Presence open />);
    act(() => { vi.advanceTimersByTime(50); });
    rerender(<Presence open={false} />);
    act(() => { vi.advanceTimersByTime(60); });
    rerender(<Presence open />);
    act(() => { vi.advanceTimersByTime(500); });
    expect(pres()).toEqual({ mounted: true, shown: true });
  });
  it("under reduced motion there is no frame delay and no exit wait", () => {
    mockMatchMedia(true);
    const { rerender } = render(<Presence open={false} />);
    rerender(<Presence open />);
    expect(pres()).toEqual({ mounted: true, shown: true });
    rerender(<Presence open={false} />);
    expect(pres()).toEqual({ mounted: false, shown: false });
  });
});

function Harness() {
  return (
    <MemoryRouter>
      <SearchHost />
    </MemoryRouter>
  );
}
import { useState } from "react";
function SearchHost() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>opener</button>
      <button>other</button>
      <SearchDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

describe("search dialog focus behaviour (UX-004)", () => {
  it("focuses the field, traps Tab, closes on Escape from anywhere in it and gives focus back to the opener", async () => {
    mockMatchMedia(true); // no exit wait: the dialog is gone as soon as it closes
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "opener" });
    await user.click(opener);
    const field = await screen.findByRole("combobox", { name: "Search the site" });
    expect(field).toHaveFocus();
    // Tab wraps: field -> close button -> (nothing else tabbable but option buttons) -> back to the field
    const close = screen.getByRole("button", { name: "Close search" });
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
    // Focus never leaves the dialog to the page behind it
    act(() => { screen.getByRole("button", { name: "other" }).focus(); });
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
    // Escape with focus on the close button (not the field) closes it
    act(() => { close.focus(); });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
  it("Escape also works when focus is on the page body", async () => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "opener" }));
    await screen.findByRole("dialog");
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("stays mounted but inert during the exit when motion is on, then unmounts", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "opener" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    const dialog = document.querySelector("[role=dialog]");
    expect(dialog).not.toBeNull();
    expect(dialog!.hasAttribute("inert")).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, NAV_MOTION.panelExit + 120)); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("mobile menu (UX-014)", () => {
  it("opens, closes on Escape from inside it, and returns focus to the menu button", async () => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/notes/left-join"]}>
        <ThemeProvider><AuthProvider><SiteLayout loading={false} error={null}><p>x</p></SiteLayout></AuthProvider></ThemeProvider>
      </MemoryRouter>,
    );
    const toggle = screen.getByRole("button", { name: "Open menu" });
    await user.click(toggle);
    const nav = await screen.findByRole("navigation", { name: "Mobile" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The drawer opens on the current page's group (Learn); a tap closes it, and a closed group's list is really hidden (B-01).
    const learn = screen.getAllByRole("button", { name: "Learn" }).find((b) => nav.contains(b))!;
    expect(learn).toHaveAttribute("aria-expanded", "true");
    const lists = [...nav.querySelectorAll<HTMLElement>("[data-group-list]")];
    expect(lists.filter((l) => !l.hidden)).toHaveLength(1);
    for (const l of lists) expect(l.className).not.toMatch(/(^|\s)(flex|grid|block)(\s|$)/);
    await user.click(learn);
    expect(learn).toHaveAttribute("aria-expanded", "false");
    expect(lists.every((l) => l.hidden)).toBe(true);
    await user.click(learn);
    expect(learn).toHaveAttribute("aria-expanded", "true");
    act(() => { learn.focus(); });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("navigation", { name: "Mobile" })).toBeNull();
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });
});
