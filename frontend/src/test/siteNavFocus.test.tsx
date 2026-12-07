import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SiteLayout } from "../site/components/SiteLayout";
import { AuthProvider } from "../site/lib/auth";
import { ThemeProvider } from "../contexts/ThemeContext";
import { AppSidebar } from "../site/components/AppSidebar";
import { NAV_GROUPS, activeItem } from "../site/lib/navigation";
import { nextRovingIndex } from "../site/lib/navFocus";
import { matchRoute } from "../site/routes";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;

describe("roving focus logic", () => {
  it("moves one row at a time, stops at the ends, and ignores other keys", () => {
    expect(nextRovingIndex(2, 5, "ArrowDown")).toBe(3);
    expect(nextRovingIndex(4, 5, "ArrowDown")).toBe(4);
    expect(nextRovingIndex(0, 5, "ArrowUp")).toBe(0);
    expect(nextRovingIndex(2, 5, "Home")).toBe(0);
    expect(nextRovingIndex(2, 5, "End")).toBe(4);
    expect(nextRovingIndex(2, 5, "Tab")).toBeNull();
    expect(nextRovingIndex(0, 0, "ArrowDown")).toBeNull();
  });
});

describe("activeItem", () => {
  it("picks the exact item, else the longest section that covers the path", () => {
    expect(activeItem("/")?.item.to).toBe("/");
    expect(activeItem("/notes/left-join")?.item.to).toBe("/notes");
    expect(activeItem("/daily/day/12")?.item.to).toBe("/daily");
    expect(activeItem("/daily/day/1")?.item.to).toBe("/daily");
    expect(activeItem("/practice/python")?.item.to).toBe("/practice/python");
    expect(activeItem("/lab/cases/x")?.item.to).toBe("/lab/cases");
    expect(activeItem("/nowhere")).toBeNull();
  });
  it("every item path is a route", () => {
    for (const g of NAV_GROUPS) for (const i of g.items!) expect(matchRoute(i.to.split(/[?#]/)[0]).route.path, i.to).not.toBe("*");
  });
});

describe("sidebar keyboard", () => {
  const mount = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppSidebar pathname={path} /></MemoryRouter>);

  it("is one tab stop after hydration, arrows move between visible rows, and the focused row becomes the stop", async () => {
    mount("/notes/left-join");
    await act(async () => { await Promise.resolve(); });
    const rows = [...document.querySelectorAll<HTMLElement>("[data-nav-row]")].filter((r) => !r.closest("[hidden]"));
    const stops = rows.filter((r) => r.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0].getAttribute("href")).toBe("/notes");
    act(() => { stops[0].focus(); });
    act(() => { fireEvent.keyDown(stops[0], { key: "ArrowDown" }); });
    const next = rows[rows.indexOf(stops[0]) + 1];
    expect(document.activeElement).toBe(next);
    expect(next.tabIndex).toBe(0);
    expect(stops[0].tabIndex).toBe(-1);
    act(() => { fireEvent.keyDown(next, { key: "Home" }); });
    expect(document.activeElement).toBe(rows[0]);
    act(() => { fireEvent.keyDown(rows[0], { key: "End" }); });
    expect(document.activeElement).toBe(rows[rows.length - 1]);
  });

  it("the rows of a collapsed group are not reachable and never hold the tab stop", async () => {
    mount("/notes/left-join");
    await act(async () => { await Promise.resolve(); });
    const hidden = [...document.querySelectorAll<HTMLElement>("[data-nav-row]")].filter((r) => r.closest("[hidden]"));
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((r) => r.tabIndex === -1)).toBe(true);
  });
});

const reduceMotion = () => {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: /prefers-reduced-motion/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
};

describe("mobile drawer", () => {
  it("opens with focus inside, keeps Tab inside, closes with its Close button and gives focus back to the menu button", async () => {
    reduceMotion();
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/notes/left-join"]}>
        <ThemeProvider><AuthProvider><SiteLayout loading={false} error={null}><p>x</p></SiteLayout></AuthProvider></ThemeProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const nav = await screen.findByRole("navigation", { name: "Mobile" });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(nav.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 60; i++) { await user.tab(); expect(nav.contains(document.activeElement), `tab ${i}`).toBe(true); }
    await user.click(within(nav).getByRole("button", { name: /Close/ }));
    expect(screen.queryByRole("navigation", { name: "Mobile" })).toBeNull();
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });
});
