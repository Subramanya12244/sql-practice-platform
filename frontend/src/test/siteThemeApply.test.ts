// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, clearTheme, THEME_STYLE_ID } from "../site/lib/theme/apply";
import { PRESETS, originalDefinition } from "../site/lib/theme/presets";

const style = () => document.getElementById(THEME_STYLE_ID);
afterEach(() => {
  clearTheme();
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-theme");
});

describe("applyTheme", () => {
  it("themed preset: one style element, classes, color-scheme and ids", () => {
    const ember = PRESETS.find((p) => p.id === "forge-ember")!;
    const { css } = applyTheme(ember);
    expect(document.querySelectorAll(`#${THEME_STYLE_ID}`).length).toBe(1);
    expect(style()!.textContent).toBe(css);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(document.documentElement.getAttribute("data-df-theme-id")).toBe("forge-ember");
  });

  it("re-applying updates the same element, never adds one", () => {
    applyTheme(PRESETS.find((p) => p.id === "midnight")!);
    applyTheme(PRESETS.find((p) => p.id === "arctic-light")!);
    expect(document.querySelectorAll(`#${THEME_STYLE_ID}`).length).toBe(1);
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(style()!.textContent).toContain("--color-ink:21 60 74");
  });

  it("Original removes the style element and keeps the variant class", () => {
    applyTheme(PRESETS.find((p) => p.id === "midnight")!);
    applyTheme(originalDefinition("light"));
    expect(style()).toBeNull();
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.getAttribute("data-df-theme-id")).toBe("original");
  });

  it("clearTheme removes the element and the id", () => {
    applyTheme(PRESETS[1]);
    clearTheme();
    expect(style()).toBeNull();
    expect(document.documentElement.hasAttribute("data-df-theme-id")).toBe(false);
  });

  it("never writes per-element inline custom properties", () => {
    applyTheme(PRESETS[2], { accent: "#ff0000" });
    expect(document.documentElement.style.getPropertyValue("--color-accent")).toBe("");
    expect(style()!.textContent).toContain("--color-accent:255 0 0");
  });
});
