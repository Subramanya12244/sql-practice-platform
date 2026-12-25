// @vitest-environment jsdom
/**
 * F3: a question solved and then failed comes back as due after its interval, through the real writers (recordAttempt) and the
 * one due selector (dueItemsOn), and the dashboard counts (reviewDueCounts) agree.
 *
 * Time zone: every instant is explicit and the learner's day offset is pinned in the progress record (tzOffsetMin = 330, IST),
 * so the day keys are the same whatever TZ the test process runs in (checked with TZ=UTC and TZ=Asia/Kolkata).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProgress, recordAttempt, replaceProgress } from "../site/lib/progress";
import { RULES, addDays, dueItemsOn, reviewDueCounts } from "../site/lib/revision";
import type { DueItem } from "../site/lib/learning/contract";
import type { QuestionSummary } from "../site/types";

const IST = 330;
const Q = 5;
const index = [{ number: Q, slug: "q5-test", title: "Test question", topic: "aggregations", topicLabel: "Aggregations", difficulty: "Easy", concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "" }] as QuestionSummary[];
const at = (iso: string) => vi.setSystemTime(new Date(iso));
const dueOn = (day: string) => dueItemsOn({ progress: getProgress(), index, exercises: [] }, day);
const refs = (due: DueItem[]) => due.map((d) => d.ref);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  localStorage.clear();
  replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"], tzOffsetMin: IST });
});
afterEach(() => vi.useRealTimers());

describe("revision due after solve then fail", () => {
  it("a first solve is due the next learner day (R2), not the same day", () => {
    at("2026-03-02T06:30:00.000Z"); // 12:00 in IST on 2 March
    expect(recordAttempt(Q, "select 1", true)).toBe(true);
    expect(getProgress().revision?.[`sql:${Q}`]?.due).toBe("2026-03-03");
    expect(refs(dueOn("2026-03-02"))).not.toContain(`sql:${Q}`);
    expect(refs(dueOn("2026-03-03"))).toContain(`sql:${Q}`);
  });

  it("a later failed attempt moves it back to the first gap and it appears as due after that interval", () => {
    at("2026-03-02T06:30:00.000Z");
    recordAttempt(Q, "select 1", true);
    at("2026-03-10T06:30:00.000Z"); // 12:00 IST on 10 March: overdue since the 3rd, then answered wrong
    expect(recordAttempt(Q, "select 2", false)).toBe(true);
    const item = getProgress().revision![`sql:${Q}`];
    expect(item.history.map((h) => h.ok)).toEqual([true, false]);
    expect(item.streak).toBe(0);
    expect(item.interval).toBe(RULES.incorrectDays);
    expect(item.due).toBe(addDays("2026-03-10", RULES.incorrectDays));
    // Not due on the day of the miss (it was just rescheduled), due once the interval has passed, and still due later (overdue).
    expect(refs(dueOn("2026-03-10"))).not.toContain(`sql:${Q}`);
    const due = dueOn("2026-03-11");
    expect(refs(due)).toContain(`sql:${Q}`);
    expect(due.find((d) => d.ref === `sql:${Q}`)).toMatchObject({ reason: "missed last time", overdueDays: 0, domain: "sql" });
    expect(dueOn("2026-03-14").find((d) => d.ref === `sql:${Q}`)?.overdueDays).toBe(3);
    expect(reviewDueCounts(due)).toEqual({ questions: 1, lessons: 0, overdue: 0, total: 1 });
  });

  it("uses the learner's day, not the UTC day: a miss at 01:30 IST belongs to the next calendar day", () => {
    at("2026-03-02T06:30:00.000Z");
    recordAttempt(Q, "select 1", true);
    at("2026-03-10T20:00:00.000Z"); // 10 March in UTC, 11 March 01:30 in IST
    recordAttempt(Q, "select 2", false);
    expect(getProgress().revision![`sql:${Q}`].due).toBe("2026-03-12");
    expect(refs(dueOn("2026-03-11"))).not.toContain(`sql:${Q}`);
    expect(refs(dueOn("2026-03-12"))).toContain(`sql:${Q}`);
  });
});

describe("reviewDueCounts", () => {
  const item = (ref: string, overdueDays = 0): DueItem => ({ ref, topic: "sql:aggregations", domain: "sql", difficulty: "Easy", due: "2026-03-10", overdueDays, reason: "", mistakes: 0 });
  it("counts questions, Daily exercises and lesson days apart", () => {
    expect(reviewDueCounts([item("sql:1", 2), item("py:x"), item("daily:d031#e1"), item("day:d031", 1)])).toEqual({ questions: 3, lessons: 1, overdue: 2, total: 4 });
    expect(reviewDueCounts([])).toEqual({ questions: 0, lessons: 0, overdue: 0, total: 0 });
  });
});
