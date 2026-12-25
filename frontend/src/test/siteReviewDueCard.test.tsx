/**
 * F3: the dashboard card "N questions due for review" and the daily-goal nudge. Both render from the learner model's due items
 * and show nothing guessed before the model is ready (server render and first client render).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import type { DueItem } from "../site/lib/learning/contract";
import { REVIEW_SESSION_HREF, ReviewDueCard, ReviewNudge } from "../site/components/dash/ReviewDue";

const item = (ref: string, overdueDays = 0): DueItem => ({ ref, topic: "sql:aggregations", domain: "sql", difficulty: "Easy", due: "2026-03-10", overdueDays, reason: "missed last time", mistakes: 0 });
const three = [item("sql:1", 2), item("sql:2"), item("py:clean-list")];
afterEach(cleanup);

describe("ReviewDueCard", () => {
  it("before the model is ready (and in the prerender) shows no count", () => {
    const html = renderToString(<MemoryRouter><ReviewDueCard due={three} ready={false} /></MemoryRouter>);
    expect(html).toContain("Due for review");
    expect(html).not.toMatch(/\d+ questions? due/);
    expect(html).not.toContain("Start review session");
  });

  it("shows N questions due and links to a review session", () => {
    render(<MemoryRouter><ReviewDueCard due={[...three, item("day:d031")]} ready /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "3 questions due for review" })).toBeInTheDocument();
    expect(screen.getByText(/1 overdue · 1 lesson review/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start review session" })).toHaveAttribute("href", REVIEW_SESSION_HREF);
    expect(REVIEW_SESSION_HREF).toBe("/review?start=due");
  });

  it("singular, and an empty state that points to the queue", () => {
    const { unmount } = render(<MemoryRouter><ReviewDueCard due={[item("sql:1")]} ready /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "1 question due for review" })).toBeInTheDocument();
    unmount();
    render(<MemoryRouter><ReviewDueCard due={[]} ready /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Nothing due for review" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the review queue" })).toHaveAttribute("href", "/review");
  });

  it("only lesson days due: points to the Daily revision schedule", () => {
    render(<MemoryRouter><ReviewDueCard due={[item("day:d031")]} ready /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Nothing due for review" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the revision schedule" })).toHaveAttribute("href", "/daily#revision");
  });
});

describe("ReviewNudge", () => {
  it("shows when questions are due and today's goal is not met", () => {
    render(<MemoryRouter><ReviewNudge due={three} ready goalMet={false} /></MemoryRouter>);
    expect(screen.getByTestId("review-nudge")).toHaveTextContent("3 questions due for review.");
    expect(screen.getByRole("link", { name: "Review now" })).toHaveAttribute("href", REVIEW_SESSION_HREF);
  });

  it("stays quiet when nothing is due, the goal is met, or before the model is ready", () => {
    for (const props of [{ due: [], ready: true, goalMet: false }, { due: three, ready: true, goalMet: true }, { due: three, ready: false, goalMet: false }]) {
      const { container, unmount } = render(<MemoryRouter><ReviewNudge {...props} /></MemoryRouter>);
      expect(container.textContent).toBe("");
      unmount();
    }
  });
});
