// Phase 4B: the ledger primitives (components/ledger) and their pure logic.
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChamferBox, HeatBar, HeatGlyph, Null, RowCount, RowGutter, Rule, SchemaEyebrow, SchemaLabels, Tally, chamferClass, heatLevel, percent, rowCountLabel, tallyGroups } from "../site/components/ledger";
import { Badge, Button, Card, ProgressBar, buttonClass } from "../site/components/ui";

describe("heatLevel and percent", () => {
  it("steps by quarter: nothing is 0, anything above 0 is at least 1, the full value is 4", () => {
    expect([0, 1, 25, 26, 50, 51, 75, 76, 100].map((v) => heatLevel(v, 100))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(heatLevel(150, 100)).toBe(4);
    expect(heatLevel(-3, 100)).toBe(0);
  });
  it("is safe on bad input", () => {
    expect(heatLevel(NaN, 100)).toBe(0);
    expect(heatLevel(5, 0)).toBe(0);
    expect(heatLevel(5, Infinity)).toBe(0);
    expect(percent(5, 0)).toBe(0);
    expect(percent(250, 100)).toBe(100);
    expect(percent(-1, 100)).toBe(0);
  });
});

describe("rowCountLabel and RowCount (the psql footer)", () => {
  it("(0 rows), (1 row), (23 rows), thousands grouped", () => {
    expect(rowCountLabel(0)).toBe("(0 rows)");
    expect(rowCountLabel(1)).toBe("(1 row)");
    expect(rowCountLabel(23)).toBe("(23 rows)");
    expect(rowCountLabel(1500)).toBe("(1,500 rows)");
    expect(rowCountLabel(-4)).toBe("(0 rows)");
    expect(rowCountLabel(3, "task")).toBe("(3 tasks)");
    expect(rowCountLabel(1, "task")).toBe("(1 task)");
  });
  it("renders the label in a mono footer", () => {
    render(<RowCount count={23} />);
    expect(screen.getByTestId("row-count").textContent).toBe("(23 rows)");
  });
});

describe("tallyGroups and Tally", () => {
  it("gates of five", () => {
    expect(tallyGroups(0)).toEqual([]);
    expect(tallyGroups(3)).toEqual([3]);
    expect(tallyGroups(5)).toEqual([5]);
    expect(tallyGroups(7)).toEqual([5, 2]);
    expect(tallyGroups(20)).toEqual([5, 5, 5, 5]);
    expect(tallyGroups(21)).toEqual([]); // above 20 the numeral is clearer
  });
  it("draws strokes, a fifth stroke crosses the gate, the count is the accessible name", () => {
    const { container } = render(<Tally count={7} label="Attempts" />);
    expect(screen.getByRole("img", { name: "Attempts: 7" })).toBeInTheDocument();
    expect(container.querySelectorAll("svg")).toHaveLength(2);
    expect(container.querySelectorAll("svg")[0].querySelectorAll("line")).toHaveLength(5); // four strokes and the cross
    expect(container.querySelectorAll("svg")[1].querySelectorAll("line")).toHaveLength(2);
  });
  it("0 and large counts print a glyph or a number, never an empty box", () => {
    const { rerender } = render(<Tally count={0} />);
    expect(screen.getByTestId("tally").textContent).toBe("∅");
    rerender(<Tally count={27} />);
    expect(screen.getByTestId("tally").textContent).toBe("× 27");
    expect(screen.getByRole("img", { name: "27" })).toBeInTheDocument();
  });
});

describe("SchemaEyebrow", () => {
  it("column form renders nothing outside <SchemaLabels> (audit: code-style labels over real headings)", () => {
    render(<SchemaEyebrow table="learner" column="streak" type="days" />);
    expect(document.body.textContent).toBe("");
  });
  it("column form inside <SchemaLabels> (the home page): orders.total  numeric", () => {
    render(<SchemaLabels><SchemaEyebrow table="orders" column="total" type="numeric" /></SchemaLabels>);
    expect(document.body.textContent).toBe("orders.totalnumeric");
    expect(document.querySelector('[data-part="name"]')!.textContent).toBe("orders.total");
    expect(document.querySelector('[data-part="type"]')!.textContent).toBe("numeric");
  });
  it("section form: -- 02  WHERE, padded", () => {
    render(<SchemaEyebrow section={2}>WHERE</SchemaEyebrow>);
    expect(document.querySelector('[data-part="mark"]')!.textContent).toBe("-- 02");
    expect(document.querySelector('[data-part="label"]')!.textContent).toBe("WHERE");
  });
  it("plain form: -- LABEL", () => {
    render(<SchemaEyebrow>Learn</SchemaEyebrow>);
    expect(document.querySelector('[data-part="mark"]')!.textContent).toBe("--");
    expect(document.body.textContent).toBe("--Learn");
  });
});

describe("Null, RowGutter and Rule", () => {
  it("Null is the empty-set glyph, announced as null", () => {
    render(<Null />);
    const n = screen.getByRole("img", { name: "null" });
    expect(n.textContent).toBe("∅");
  });
  it("RowGutter shows the real key and names it when asked", () => {
    const { rerender } = render(<RowGutter value={10248} />);
    expect(screen.getByTestId("row-gutter").textContent).toBe("10248");
    rerender(<RowGutter value={10248} label="Order" width={6} />);
    expect(screen.getByTestId("row-gutter").getAttribute("aria-label")).toBe("Order 10248");
    expect(screen.getByTestId("row-gutter").getAttribute("style")).toContain("--gutter-w: 6ch");
  });
  it("Rule is decorative by default and a real separator when asked", () => {
    const { container, rerender } = render(<Rule weight="heavy" />);
    expect(container.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
    expect(container.firstElementChild!.className).toContain("rule-heavy");
    rerender(<Rule weight="row" separator />);
    expect(container.querySelector("hr")!.className).toContain("rule-row");
    expect(screen.getByRole("separator")).toBeInTheDocument();
  });
});

describe("HeatBar and HeatGlyph carry a non-colour cue", () => {
  it("the bar is a meter whose name states value and level, with length as width and the number printable", () => {
    render(<HeatBar value={72} max={100} label="SQL mastery" showValue />);
    const m = screen.getByRole("meter", { name: "SQL mastery" });
    expect(m.getAttribute("aria-valuenow")).toBe("72");
    expect(m.getAttribute("aria-valuetext")).toBe("72%, heat 3 of 4");
    expect(m.getAttribute("data-level")).toBe("3");
    expect((m.querySelector(".heat-bar__fill") as HTMLElement).style.width).toBe("72%");
    expect(document.body.textContent).toContain("72%");
  });
  it("an empty bar is level 0 and 0% wide", () => {
    render(<HeatBar value={0} label="Python" />);
    const m = screen.getByRole("meter", { name: "Python" });
    expect(m.getAttribute("data-level")).toBe("0");
    expect((m.querySelector(".heat-bar__fill") as HTMLElement).style.width).toBe("0%");
  });
  it("the glyph draws `max` bars and fills `level` of them (shape, not only hue)", () => {
    const { container } = render(<HeatGlyph level={2} max={3} label="Medium" />);
    const bars = container.querySelectorAll("[data-bar]");
    expect([...bars].map((b) => b.getAttribute("data-on"))).toEqual(["true", "true", "false"]);
    expect(screen.getByRole("img", { name: "Medium, 2 of 3" })).toBeInTheDocument();
  });
  it("with showLabel the text is printed and the svg is hidden from assistive tech (no double reading)", () => {
    const { container } = render(<HeatGlyph level={3} max={3} label="Hard" showLabel />);
    expect(container.textContent).toBe("Hard");
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector("svg")!.getAttribute("data-level")).toBe("4");
  });
  it("clamps the glyph level", () => {
    const { container } = render(<HeatGlyph level={9} max={3} label="x" />);
    expect(container.querySelectorAll('[data-on="true"]')).toHaveLength(3);
  });
});

describe("ChamferBox and chamferClass", () => {
  it("builds the class for each corner and size, with the diagonal edge when bordered", () => {
    expect(chamferClass()).toBe("chamfer");
    expect(chamferClass("tl", "sm")).toBe("chamfer-tl chamfer-sm");
    expect(chamferClass("br", "lg", true)).toBe("chamfer-br chamfer-lg chamfer-edge");
  });
  it("is a hairline raised panel with no shadow and no rounding classes", () => {
    const { container } = render(<ChamferBox corner="bl">x</ChamferBox>);
    const el = container.firstElementChild as HTMLElement;
    expect(el.className).toContain("chamfer-bl");
    expect(el.className).toContain("chamfer-edge");
    expect(el.className).toContain("border-surface-border");
    expect(el.className).not.toMatch(/shadow|rounded/);
    expect(el.getAttribute("data-chamfer")).toBe("bl");
  });
  it("can render as another element and without a border", () => {
    const { container } = render(<ChamferBox as="section" bordered={false}>x</ChamferBox>);
    const el = container.firstElementChild as HTMLElement;
    expect(el.tagName).toBe("SECTION");
    expect(el.className).not.toContain("chamfer-edge");
  });
});

describe("ui.tsx variants (Button, Card, Badge, ProgressBar) follow the ledger rules", () => {
  it("the primary button is the call-to-action colour (bg-cta text-on-cta: bone on charcoal until a Studio theme sets its primary), never ember, with no glow", () => {
    // Changed on purpose (Theme Studio): the primary button reads --color-cta so a learner's primary colour reaches it. The default token
    // is the ink colour, so with default prefs the button is unchanged.
    const c = buttonClass("primary");
    expect(c).toContain("bg-cta");
    expect(c).toContain("text-on-cta");
    expect(c).not.toMatch(/bg-accent|shadow-glow/);
    expect(c).toContain("chamfer");
    expect(c).not.toContain("rounded-xl");
  });
  it("every variant is chamfered and none is ember-filled", () => {
    for (const v of ["primary", "secondary", "ghost", "danger"] as const) {
      expect(buttonClass(v), v).toContain("chamfer");
      expect(buttonClass(v), v).not.toMatch(/bg-accent\b/);
    }
  });
  it("Button still renders a button with its label and type", () => {
    render(<Button onClick={() => {}}>Run</Button>);
    expect(screen.getByRole("button", { name: "Run" }).getAttribute("type")).toBe("button");
  });
  it("Card is a chamfered hairline panel by default and opts out of the clip for popovers", () => {
    const on = renderToString(<Card>x</Card>);
    expect(on).toContain("chamfer chamfer-edge");
    expect(on).not.toContain("shadow-panel");
    const off = renderToString(<Card chamfer={false}>x</Card>);
    expect(off).not.toContain("chamfer");
  });
  it("Badge is a small chamfered mono tag, not a pill", () => {
    const html = renderToString(<Badge tone="success">ok</Badge>);
    expect(html).toContain("chamfer-sm");
    expect(html).toContain("font-mono");
    expect(html).not.toContain("rounded-full");
  });
  it("ProgressBar is a flat ember fill on a hairline-height track, no gradient, no rounded ends", () => {
    const html = renderToString(<ProgressBar value={40} label="Done" />);
    expect(html).toContain("bg-accent");
    expect(html).not.toMatch(/gradient|rounded-full/);
    expect(html).toContain('aria-valuenow="40"');
  });
});
