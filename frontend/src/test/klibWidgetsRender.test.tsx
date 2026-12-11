/**
 * Knowledge Library widgets (D2): the server/first render of WidgetMount is a static, meaningful fallback, and every
 * registered widget renders on the client, steps with buttons and keys, announces each step, lists every step as text and is
 * labelled "Conceptual simulation".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WidgetMount } from "../site/components/klib/widgets/WidgetMount";
import { WIDGET_LOADERS, registeredWidgetIds } from "../site/components/klib/widgets/registry";
import { WIDGET_META, WIDGET_IDS } from "../site/lib/klib/widgets/meta";
import type { WidgetId } from "../site/lib/klib/types";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
afterEach(cleanup);

const ALL: WidgetId[] = ["sql-logical-order", "sql-join", "sql-group-by", "sql-window-frame", "py-references", "py-call-stack", "py-generator", "py-decorator",
  "api-request-lifecycle", "api-auth-flow", "api-pagination", "api-retry-backoff", "de-etl-stages", "de-batch-vs-stream", "de-kafka-flow", "de-airflow-dag", "de-data-quality"];

describe("widget metadata", () => {
  it("has a title and summary for every WidgetId", () => {
    expect([...WIDGET_IDS].sort()).toEqual([...ALL].sort());
    for (const id of ALL) { expect(WIDGET_META[id].title.length).toBeGreaterThan(5); expect(WIDGET_META[id].summary.length).toBeGreaterThan(40); }
  });
  it("registers only known ids", () => { for (const id of registeredWidgetIds()) expect(ALL).toContain(id); });
});

describe("WidgetMount server render", () => {
  for (const id of ALL) {
    it(`${id}: static fallback with caption, summary and label`, () => {
      const html = renderToString(<WidgetMount id={id} caption="Caption with `code` text" />);
      const box = document.createElement("div");
      box.innerHTML = html;
      expect(box.querySelector("figcaption")!.innerHTML).toBe("<span>Caption with </span><code>code</code><span> text</span>");
      expect(box.textContent).toContain(WIDGET_META[id].summary);
      expect(html).toContain("Conceptual simulation");
      if (WIDGET_LOADERS[id]) expect(html).toContain("Start interactive explanation");
      expect(html).not.toContain("klw-ctrls");
      expect(html).not.toMatch(/<style>[^<]*&(gt|lt|amp|quot|#x27);/); // CSS is raw text, so server and client markup match

    });
  }
});

describe("hydration", () => {
  it("WidgetMount hydrates the server markup without a mismatch", async () => {
    const ui = <WidgetMount id="sql-logical-order" caption="Caption > with `code`" />;
    const el = document.createElement("div");
    el.innerHTML = renderToString(ui);
    document.body.appendChild(el);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(el, ui, { onRecoverableError: (e) => console.error(e) }); });
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
    act(() => root!.unmount());
    el.remove();
  });
});

describe("registered widgets on the client", { timeout: 30_000 }, () => { // first test pays the cold transform; the machine may be busy
  for (const id of registeredWidgetIds()) {
    it(`${id}: loads on click, steps forward/back by buttons and keys, narrates, lists every step`, async () => {
      render(<WidgetMount id={id} caption="Test caption" />);
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Start interactive explanation" })); });
      const region = await screen.findByRole("region", { name: WIDGET_META[id].title }, { timeout: 15_000 }); // cold chunk transform can exceed 1 s under load
      expect(document.activeElement?.textContent).toBe(WIDGET_META[id].title);
      expect(within(region).getByText("Conceptual simulation")).toBeTruthy();
      const live = region.querySelector("[aria-live=polite]")!;
      expect(live.textContent).toMatch(/^Step 1 of \d+/);
      const total = Number(live.textContent!.match(/^Step 1 of (\d+)/)![1]);
      expect(total).toBeGreaterThanOrEqual(3);
      const first = live.textContent;
      fireEvent.click(within(region).getByRole("button", { name: "Next step" }));
      expect(live.textContent).toMatch(/^Step 2 of/);
      expect(live.textContent).not.toBe(first);
      fireEvent.keyDown(region, { key: "ArrowLeft" });
      expect(live.textContent).toBe(first);
      fireEvent.keyDown(region, { key: "End" });
      expect(live.textContent).toMatch(new RegExp(`^Step ${total} of ${total}`));
      // aria-disabled (not disabled) so keyboard focus stays on the button at the last step (QA D-13).
      const next = within(region).getByRole("button", { name: "Next step" }) as HTMLButtonElement;
      expect(next.getAttribute("aria-disabled")).toBe("true");
      expect(next.disabled).toBe(false);
      fireEvent.click(within(region).getByRole("button", { name: "Reset to the first step" }));
      expect(live.textContent).toBe(first);
      const list = region.querySelector(".klw-all ol")!;
      expect(list.children.length).toBe(total);
      // every scenario renders every step without throwing
      const radios = within(region).queryAllByRole("radio");
      for (const r of radios) {
        fireEvent.click(r);
        const n = Number(live.textContent!.match(/^Step 1 of (\d+)/)![1]);
        for (let i = 1; i < n; i++) fireEvent.keyDown(region, { key: "ArrowRight" });
        expect(live.textContent).toMatch(new RegExp(`^Step ${n} of ${n}`));
      }
      // every button is at least labelled
      for (const b of within(region).getAllByRole("button")) expect(b.getAttribute("aria-label") || b.textContent).toBeTruthy();
    });
  }
});
