// A-03: Monaco's runtime (jsDelivr) and its typings (npm devDependency) are the same version, and every main-thread Monaco file the
// page loads carries a pinned sha384 Subresource Integrity value. The hashes are re-computed here from node_modules (the same bytes
// jsDelivr serves for /npm/monaco-editor@<version>/), so a version bump without `node scripts/monaco-sri.mjs` fails this test.
import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MONACO_VS, installMonacoSri, loadMonaco, monacoIntegrity, setMonacoLoaderForTest } from "../site/lib/monacoLoad";
import { MONACO_SRI, MONACO_SRI_VERSION } from "../site/lib/monacoSri";

const root = join(__dirname, "..", "..");
const runtimeVersion = /monaco-editor@([\d.]+)\//.exec(MONACO_VS)![1];

afterEach(() => {
  setMonacoLoaderForTest(null);
  document.head.querySelectorAll("[data-sri-test]").forEach((n) => n.remove());
  document.body.querySelectorAll("script").forEach((n) => n.remove());
});

describe("Monaco version alignment", () => {
  it("the typings package, the SRI manifest and the CDN path name one version", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.devDependencies["monaco-editor"]).toBe(runtimeVersion);
    expect(MONACO_SRI_VERSION).toBe(runtimeVersion);
    const installed = JSON.parse(readFileSync(join(root, "node_modules/monaco-editor/package.json"), "utf8"));
    expect(installed.version).toBe(runtimeVersion);
  });

  it("every pinned hash matches the file in node_modules/monaco-editor/min/vs", () => {
    expect(Object.keys(MONACO_SRI)).toEqual(expect.arrayContaining(["loader.js", "editor/editor.main.js", "editor/editor.main.css", "sql-32GpJSV2.js", "python-Cr0UkIbn.js"]));
    for (const [path, integrity] of Object.entries(MONACO_SRI)) {
      const buf = readFileSync(join(root, "node_modules/monaco-editor/min/vs", path));
      expect(`sha384-${createHash("sha384").update(buf).digest("base64")}`, path).toBe(integrity);
    }
  });
});

describe("Monaco SRI on the page", () => {
  it("monacoIntegrity answers only for pinned files under the pinned path", () => {
    expect(monacoIntegrity(`${MONACO_VS}/loader.js`)).toBe(MONACO_SRI["loader.js"]);
    expect(monacoIntegrity(`${MONACO_VS}/editor/editor.main.css?x=1`)).toBe(MONACO_SRI["editor/editor.main.css"]);
    expect(monacoIntegrity(`${MONACO_VS}/assets/editor.worker-Be8ye1pW.js`)).toBeNull(); // workers: importScripts, no SRI
    expect(monacoIntegrity("https://cdn.jsdelivr.net/npm/monaco-editor@0.54.0/min/vs/loader.js")).toBeNull();
    expect(monacoIntegrity("https://example.org/loader.js")).toBeNull();
  });

  it("the loader script is injected with integrity and crossorigin=anonymous", async () => {
    setMonacoLoaderForTest(null, { timeoutMs: 20 });
    const p = loadMonaco().catch(() => "failed");
    const script = [...document.body.querySelectorAll("script")].find((s) => s.src === `${MONACO_VS}/loader.js`)!;
    expect(script).toBeTruthy();
    expect(script.getAttribute("integrity")).toBe(MONACO_SRI["loader.js"]);
    expect(script.getAttribute("crossorigin")).toBe("anonymous");
    expect(await p).toBe("failed"); // jsdom never loads it: the 20 ms limit ends the attempt (the timeout path is unchanged)
  });

  it("modules and the stylesheet Monaco appends to <head> are stamped; everything else passes through untouched", () => {
    installMonacoSri();
    installMonacoSri(); // idempotent
    const mod = document.createElement("script");
    mod.setAttribute("src", `${MONACO_VS}/sql-32GpJSV2.js`);
    mod.dataset.sriTest = "1";
    document.head.appendChild(mod);
    expect(mod.getAttribute("integrity")).toBe(MONACO_SRI["sql-32GpJSV2.js"]);
    expect(mod.getAttribute("crossorigin")).toBe("anonymous");

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${MONACO_VS}/editor/editor.main.css`;
    css.dataset.sriTest = "1";
    document.head.insertBefore(css, document.head.firstChild);
    expect(css.getAttribute("integrity")).toBe(MONACO_SRI["editor/editor.main.css"]);

    const other = document.createElement("script");
    other.src = "https://static.cloudflareinsights.com/beacon.min.js";
    other.dataset.sriTest = "1";
    document.head.appendChild(other);
    expect(other.hasAttribute("integrity")).toBe(false);
    expect(other.hasAttribute("crossorigin")).toBe(false);

    const style = document.createElement("style");
    style.dataset.sriTest = "1";
    expect(document.head.appendChild(style)).toBe(style); // returns the node, as the DOM method does
  });
});
