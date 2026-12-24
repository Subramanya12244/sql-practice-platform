// A saved multi-file Python workspace must not break hydration. The prerendered page has no localStorage, so it shows the default
// files. The first client render used to read the saved files, which differed from the server HTML, and React threw #418/#423/#425
// (seen in e2e/editor-pymark.spec.ts). The saved files now load in an effect after mount.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

vi.mock("../site/lib/pyRunner", () => ({
  PY_TIMEOUT_MS: 10000, isPythonWarmed: () => false, stopPython: () => undefined, resetPython: () => undefined, runPython: vi.fn(),
}));
vi.mock("../site/components/CodeEditor", () => ({
  default: ({ value, label }: { value: string; label: string }) => <textarea aria-label={label} value={value} readOnly />,
}));

import { PythonWorkspace } from "../site/components/PythonWorkspace";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
Element.prototype.scrollIntoView ??= () => undefined;

const SLUG = "py-hydrate";
const TASK = { id: "t", title: "T", type: "python" as const, instructions: "", starter: "def f():\n    raise NotImplementedError\n", solution: "", tests: "assert f() == 1\n" };
const view = () => (
  <MemoryRouter>
    <PythonWorkspace slug={SLUG} title="T" task={TASK} defaultFiles={[{ name: "solution.py", content: TASK.starter }, { name: "main.py", content: "print(1)\n" }]} />
  </MemoryRouter>
);

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  localStorage.clear();
});

async function hydrateWith(saved: Record<string, string> | null) {
  const host = document.createElement("div");
  host.innerHTML = renderToString(view()); // the prerender: no saved files yet
  document.body.appendChild(host);
  if (saved) localStorage.setItem(`sqlp.py.workspace.${SLUG}`, JSON.stringify(saved));
  const errors: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(host, view(), { onRecoverableError: (e) => errors.push(e) });
  });
  return { host, errors };
}

describe("PythonWorkspace hydration with a saved workspace", () => {
  it("hydrates without a mismatch, then shows the saved files", async () => {
    const { host, errors } = await hydrateWith({
      "solution.py": "def f():\n    return 1\n",
      "main.py": "import helpers\n",
      "helpers.py": "def first(xs):\n    return xs[0]\n",
    });
    expect(errors).toEqual([]);
    expect(host.textContent).toContain("helpers.py");
    const editor = host.querySelector("textarea") as HTMLTextAreaElement | null;
    expect(editor?.value).toBe("def f():\n    return 1\n");
  });

  it("hydrates without a mismatch and keeps the defaults when nothing is saved", async () => {
    const { host, errors } = await hydrateWith(null);
    expect(errors).toEqual([]);
    expect(host.textContent).not.toContain("helpers.py");
  });

  it("ignores a saved value that is not a file map", async () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(view());
    document.body.appendChild(host);
    localStorage.setItem(`sqlp.py.workspace.${SLUG}`, JSON.stringify(["not", "files"]));
    await act(async () => { root = hydrateRoot(host, view()); });
    expect(host.textContent).toContain("solution.py");
  });
});
