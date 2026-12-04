import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CompletePanel } from "../site/components/daily/LessonUi";

/** The completion list shows done and to-do with decorative icons only; the state must also be text. */
describe("Daily completion requirements", () => {
  it("every requirement row says Done or To do in text, not only with an icon", () => {
    const { container } = render(
      <MemoryRouter><CompletePanel dayId="d003" extras={{ id: "d003", time: {} as never, guided: [], independent: [], checks: [] }} rec={undefined} /></MemoryRouter>,
    );
    const rows = [...container.querySelectorAll('ul[aria-label="Completion requirements"] > li')];
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.querySelector(".sr-only")?.textContent).toMatch(/^(Done|To do): $/);
  });
});
