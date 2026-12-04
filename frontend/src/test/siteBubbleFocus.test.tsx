import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Link } from "react-router-dom";
import { Bubble } from "../site/components/anim";

/** BL-6: on the dashboard, Tab from a skill bubble went to the page body every second stop, because the bubble closed its detail (and its link) on blur. */
describe("Bubble keyboard focus", () => {
  it("Tab goes from the bubble to the link in its detail, then on to the next control", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ul>
          <li><Bubble label="SQL · 3/12" detail={<span><Link to="/sql">Open SQL</Link></span>} /></li>
          <li><Bubble label="Python · 1/9" detail={<span><Link to="/python">Open Python</Link></span>} /></li>
        </ul>
      </MemoryRouter>,
    );
    const first = screen.getByRole("button", { name: /SQL · 3\/12/ });
    await user.tab();
    expect(first).toHaveFocus();
    expect(first.closest(".df-bubble")).toHaveAttribute("data-open", "true");
    await user.tab();
    expect(screen.getByRole("link", { name: "Open SQL" })).toHaveFocus();
    expect(first.closest(".df-bubble")).toHaveAttribute("data-open", "true");
    await user.tab();
    expect(screen.getByRole("button", { name: /Python · 1\/9/ })).toHaveFocus();
    expect(first.closest(".df-bubble")).toHaveAttribute("data-open", "false");
    expect(document.body).not.toHaveFocus();
  });

  it("Escape closes the detail", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Bubble label="ETL · 0/12" detail={<Link to="/etl">Open ETL</Link>} /></MemoryRouter>);
    await user.tab();
    const root = screen.getByRole("button", { name: /ETL/ }).closest(".df-bubble")!;
    expect(root).toHaveAttribute("data-open", "true");
    await user.keyboard("{Escape}");
    expect(root).toHaveAttribute("data-open", "false");
  });
});
