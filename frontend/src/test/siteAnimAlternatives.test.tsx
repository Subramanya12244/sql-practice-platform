// Every pointer-only interaction has a keyboard and touch equivalent with the same information, and 2.5D depth is inert on touch
// and reduced motion.
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Bubble } from "../site/components/anim/Bubble";
import { DepthCard } from "../site/components/anim/DepthCard";
import { PipelineNode, PipelineNodeGroup } from "../site/components/anim/PipelineNode";
import { Sticker } from "../site/components/anim/Sticker";
import { isPipelineKey, nextPipelineId } from "../site/lib/anim/pipelineNav";
import { markHeavyWork, resetHeavyWork } from "../site/lib/anim/heavyWork";
import { drivesDepth, tiltFromPoint } from "../site/lib/anim/usePointerDepth";
import { writeMotionPref } from "../site/lib/visual/motion";

// jsdom has no PointerEvent: give it one that carries pointerType, which is what the primitives read.
class TestPointerEvent extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: MouseEventInit & { pointerType?: string } = {}) { super(type, init); this.pointerType = init.pointerType ?? "mouse"; }
}
beforeAll(() => { (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent; });

beforeEach(() => {
  localStorage.clear();
  resetHeavyWork();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

const pointer = (type: string) => ({ pointerType: type, clientX: 90, clientY: 10 });

describe("Bubble", () => {
  const ui = <Bubble label="CTE" kind="sql" detail="A named subquery you can reuse." />;
  it("keyboard: Tab to it shows the detail (focus = hover), Escape closes it", async () => {
    const user = userEvent.setup();
    render(ui);
    const btn = screen.getByRole("button", { name: /CTE/ });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    await user.tab();
    expect(btn).toHaveFocus();
    expect(btn).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
  it("touch and click: a tap pins it open, another tap closes it; the detail is tied to the button by aria-controls", async () => {
    const user = userEvent.setup();
    render(ui);
    const btn = screen.getByRole("button", { name: /CTE/ });
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(btn.getAttribute("aria-controls")!);
    expect(panel).toHaveTextContent("A named subquery you can reuse.");
    await user.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
  it("mouse hover opens it and leaving closes it; a touch pointer entering does not open it", () => {
    const { container } = render(ui);
    const root = container.querySelector(".df-bubble")!;
    const btn = screen.getByRole("button", { name: /CTE/ });
    fireEvent.pointerEnter(root, pointer("touch"));
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.pointerEnter(root, pointer("mouse"));
    expect(btn).toHaveAttribute("aria-expanded", "true");
    fireEvent.pointerLeave(root, pointer("mouse"));
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });
  it("the detail text is in the DOM in every state (reachable by screen readers)", () => {
    render(ui);
    expect(screen.getByText("A named subquery you can reuse.")).toBeInTheDocument();
  });
});

describe("Sticker", () => {
  it("is a real button for touch and keyboard: Enter and Space activate it like a click", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Sticker title="First CTE" state="earned" onClick={onClick}>Wrote a CTE.</Sticker>);
    const el = screen.getByRole("button", { name: /First CTE/ });
    await user.tab();
    expect(el).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    await user.click(el);
    expect(onClick).toHaveBeenCalledTimes(3);
  });
  it("is a link when given an href, and its state is written in words", () => {
    render(<Sticker title="Streak" state="locked" href="/daily">Seven days.</Sticker>);
    expect(screen.getByRole("link", { name: /Streak/ })).toHaveAttribute("href", "/daily");
    expect(screen.getByText("Locked")).toBeInTheDocument();
  });
});

describe("PipelineNode", () => {
  function Flow({ onPreview }: { onPreview?: (id: string | null) => void }) {
    const [sel, setSel] = useState<string | null>(null);
    const nodes = [["a", "Extract"], ["b", "Transform"], ["c", "Load"]];
    return (
      <svg viewBox="0 0 600 100">
        <PipelineNodeGroup ids={nodes.map((n) => n[0])} label="ETL pipeline">
          {nodes.map(([id, label], i) => <PipelineNode key={id} id={id} x={i * 180} y={10} label={label} detail={`${label} step.`} selected={sel === id} onSelect={setSel} onPreview={onPreview} />)}
        </PipelineNodeGroup>
        <text data-testid="sel">{sel}</text>
      </svg>
    );
  }
  it("every node is a focusable button with its description as the accessible name", () => {
    render(<Flow />);
    const nodes = screen.getAllByRole("button");
    expect(nodes).toHaveLength(3);
    for (const n of nodes) expect(n).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("button", { name: /Transform.*Transform step\./ })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "ETL pipeline" })).toBeInTheDocument();
  });
  it("Enter and Space select; focus previews like hover and blur clears it", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    render(<Flow onPreview={onPreview} />);
    await user.tab();
    expect(onPreview).toHaveBeenLastCalledWith("a");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("sel")).toHaveTextContent("a");
    expect(screen.getByRole("button", { name: /Extract/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(screen.getByRole("button", { name: /Extract/ }), { key: " " });
    await user.tab();
    expect(onPreview).toHaveBeenLastCalledWith("b");
  });
  it("arrow keys, Home and End move focus between nodes in flow order without wrapping", async () => {
    const user = userEvent.setup();
    render(<Flow />);
    const [a, b, c] = screen.getAllByRole("button");
    a.focus();
    await user.keyboard("{ArrowRight}");
    expect(b).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(c).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(c).toHaveFocus();
    await user.keyboard("{Home}");
    expect(a).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(a).toHaveFocus();
    await user.keyboard("{End}");
    expect(c).toHaveFocus();
  });
  it("mouse hover previews; touch does not (tap selects instead)", () => {
    const onPreview = vi.fn();
    render(<Flow onPreview={onPreview} />);
    const a = screen.getByRole("button", { name: /Extract/ });
    fireEvent.pointerEnter(a, pointer("touch"));
    expect(onPreview).not.toHaveBeenCalled();
    fireEvent.pointerEnter(a, pointer("mouse"));
    expect(onPreview).toHaveBeenCalledWith("a");
    fireEvent.click(a);
    expect(screen.getByTestId("sel")).toHaveTextContent("a");
  });
  it("nextPipelineId is pure and total", () => {
    const ids = ["a", "b", "c"];
    expect(nextPipelineId(ids, null, "ArrowRight")).toBe("a");
    expect(nextPipelineId(ids, "zzz", "ArrowLeft")).toBe("a");
    expect(nextPipelineId(ids, "b", "ArrowRight")).toBe("c");
    expect(nextPipelineId(ids, "b", "ArrowUp")).toBe("a");
    expect(nextPipelineId([], "a", "Home")).toBeNull();
    expect(isPipelineKey("Tab")).toBe(false);
    expect(isPipelineKey("End")).toBe(true);
  });
});

describe("pointer depth", () => {
  const card = () => screen.getByTestId("card");
  const renderCard = () => render(<DepthCard><a href="/x" data-testid="link">Open</a></DepthCard>);
  const withCardTestId = () => { const r = renderCard(); r.container.firstElementChild!.setAttribute("data-testid", "card"); return r; };
  const flushFrame = async () => { await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); }); };

  it("tiltFromPoint is clamped, finite and symmetric", () => {
    const rect = { left: 0, top: 0, width: 200, height: 100 };
    expect(tiltFromPoint(100, 50, rect, 8)).toMatchObject({ nx: 0, ny: 0 });
    const tr = tiltFromPoint(200, 0, rect, 8);
    expect(tr.ry).toBe(8);
    expect(tr.rx).toBe(8);
    expect(tiltFromPoint(9999, -9999, rect, 8)).toMatchObject({ nx: 1, ny: -1 });
    expect(Number.isFinite(tiltFromPoint(NaN, NaN, rect, 8).rx)).toBe(true);
    expect(Number.isFinite(tiltFromPoint(5, 5, { left: 0, top: 0, width: 0, height: 0 }, 8).ry)).toBe(true);
  });
  it("only a mouse drives depth", () => {
    expect(drivesDepth("mouse")).toBe(true);
    expect(drivesDepth("touch")).toBe(false);
    expect(drivesDepth("pen")).toBe(false);
  });
  it("mouse move tilts (CSS variables, no React state), leaving resets", async () => {
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    fireEvent.pointerMove(card(), pointer("mouse"));
    expect(card()).toHaveAttribute("data-depth-state", "pointer");
    await flushFrame();
    expect(card().style.getPropertyValue("--df-ry")).toMatch(/deg$/);
    fireEvent.pointerLeave(card(), pointer("mouse"));
    expect(card()).toHaveAttribute("data-depth-state", "idle");
    expect(card().style.getPropertyValue("--df-ry")).toBe("");
  });
  it("touch and pen pointers never tilt", async () => {
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    for (const t of ["touch", "pen"]) fireEvent.pointerMove(card(), pointer(t));
    await flushFrame();
    expect(card()).toHaveAttribute("data-depth-state", "idle");
    expect(card().style.getPropertyValue("--df-ry")).toBe("");
  });
  it("inert under reduced motion (in-app switch), and turning it on mid-hover resets the card", async () => {
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    fireEvent.pointerMove(card(), pointer("mouse"));
    expect(card()).toHaveAttribute("data-depth-state", "pointer");
    act(() => writeMotionPref("reduce"));
    expect(card()).toHaveAttribute("data-depth-state", "idle");
    fireEvent.pointerMove(card(), pointer("mouse"));
    await flushFrame();
    expect(card()).toHaveAttribute("data-depth-state", "idle");
    expect(card().style.getPropertyValue("--df-ry")).toBe("");
  });
  it("inert while a query or Python run is in progress", async () => {
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    act(() => markHeavyWork("py-run", true));
    fireEvent.pointerMove(card(), pointer("mouse"));
    expect(card()).toHaveAttribute("data-depth-state", "idle");
  });
  it("keyboard equivalent: focusing the link by keyboard gives the card the lifted 'focus' pose; leaving ends it", async () => {
    const user = userEvent.setup();
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    await user.tab();
    expect(screen.getByTestId("link")).toHaveFocus();
    expect(card()).toHaveAttribute("data-depth-state", "focus");
    // A pointer move does not override the keyboard pose.
    fireEvent.pointerMove(card(), pointer("mouse"));
    expect(card()).toHaveAttribute("data-depth-state", "focus");
    await user.tab();
    expect(card()).toHaveAttribute("data-depth-state", "idle");
  });
  it("no keyboard pose under reduced motion", async () => {
    writeMotionPref("reduce");
    const user = userEvent.setup();
    withCardTestId();
    await act(async () => { await Promise.resolve(); });
    await user.tab();
    expect(card()).toHaveAttribute("data-depth-state", "idle");
  });
});
