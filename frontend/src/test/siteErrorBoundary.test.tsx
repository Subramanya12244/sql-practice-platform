// Error boundaries (audit F-06): a page error keeps the layout, says something useful, can be retried, resets on navigation, and a
// chunk-load failure is handed to lib/chunkRecovery.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { ErrorBoundary, RouteErrorBoundary, errorCopy, isChunkLoadError } from "../components/ErrorBoundary";

let shouldThrow: Error | null = null;
function Boom() {
  if (shouldThrow) throw shouldThrow;
  return <p>page content</p>;
}

function Layout({ path }: { path: string }) {
  return (
    <div>
      <nav>site navigation</nav>
      <RouteErrorBoundary resetKey={path}><Boom /></RouteErrorBoundary>
    </div>
  );
}

afterEach(() => { cleanup(); shouldThrow = null; vi.restoreAllMocks(); });

describe("RouteErrorBoundary", () => {
  it("keeps the navigation, shows plain language (raw text only under details), and Try again re-renders the page", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    shouldThrow = new Error("Cannot read properties of undefined (reading 'x')");
    render(<Layout path="/a" />);
    expect(screen.getByText("site navigation")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Something went wrong on this page" })).toBeTruthy();
    expect(screen.getByText("Technical details")).toBeTruthy();
    shouldThrow = null;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("page content")).toBeTruthy();
  });

  it("resets when the learner navigates to another page", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    shouldThrow = new Error("broken page");
    function Nav() {
      const [path, setPath] = useState("/a");
      return <><button type="button" onClick={() => { shouldThrow = null; setPath("/b"); }}>go</button><Layout path={path} /></>;
    }
    render(<Nav />);
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "go" }));
    expect(screen.getByText("page content")).toBeTruthy();
  });

  it("a chunk-load error asks chunkRecovery for its reload and offers Reload, not Try again", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const seen: Event[] = [];
    const onPreload = (e: Event) => { seen.push(e); };
    window.addEventListener("vite:preloadError", onPreload);
    shouldThrow = new TypeError("Failed to fetch dynamically imported module: https://example.test/assets/Page-abc.js");
    render(<Layout path="/a" />);
    window.removeEventListener("vite:preloadError", onPreload);
    expect(seen).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "This page could not be loaded" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
  });
});

describe("ErrorBoundary (app level)", () => {
  it("shows the full-page fallback with Reload page and a home link", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    shouldThrow = new Error("layout failed");
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
  });
});

describe("error classification", () => {
  it("recognises chunk-load failures in Chrome, Firefox and Safari wording", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: /assets/x.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module: /assets/x.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("x is undefined"))).toBe(false);
    expect(errorCopy(new Error("x")).title).toBe("Something went wrong on this page");
  });
});
