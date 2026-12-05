// The dashboard's view of the learner model (lib/learnerView.ts, Phase 5): which rows the three questions show and in what
// order, for a new, a mid, an advanced learner and for data saved before events existed. Pure functions over fixtures.
import { describe, expect, it } from "vitest";
import { TOPICS } from "../site/lib/learning/topics";
import { assessmentHistory } from "../site/lib/learning/assess";
import { WEAK_RULE, isWeak } from "../site/lib/learning/weak";
import { IMPROVE, STATE_LABEL, STRUGGLE, dueHint, pathActions, programmeLength, type NextAction } from "../site/lib/dashboardModel";
import {
  DOMAINS, STATE_ORDER, assessmentRows, assessmentRuns, countsLine, domainBlocks, dueView, hasNoEvidence, improvements, readPyAssessHistory,
  recKey, refTarget, repeatedMistakes, topicHref, weakTopics,
} from "../site/lib/learnerView";
import { EXERCISES, INDEX, advancedLearner, due, legacyLearner, mastery, midLearner, newLearner, rec } from "./siteDashLearnerFixtures";

describe("learned: mastery by domain", () => {
  it("a new learner has four domains, every topic not started, and no evidence", () => {
    const m = newLearner();
    expect(hasNoEvidence(m)).toBe(true);
    const blocks = domainBlocks(m, TOPICS);
    expect(blocks.map((b) => b.domain)).toEqual(["sql", "python", "pandas", "numpy"]);
    expect(blocks.map((b) => b.total)).toEqual([19, 7, 4, 1]); // Phase 6 stage 5: +3 SQL and +1 Python lab topics (intended)
    for (const b of blocks) {
      expect(b.started).toBe(0);
      expect(b.counts["not-started"]).toBe(b.total);
      expect(countsLine(b.counts)).toBe(`${b.total} not started`);
    }
    expect(weakTopics(m, TOPICS)).toEqual([]);
    expect(improvements(m, TOPICS)).toEqual({ rows: [], comparable: 0 });
    expect(repeatedMistakes(m, TOPICS)).toEqual([]);
  });

  it("a mid learner: counts per state, started topics first, each row carries the engine's own reason", () => {
    const blocks = domainBlocks(midLearner(), TOPICS);
    const sql = blocks[0];
    expect(sql.counts.proficient).toBe(1);
    expect(sql.counts.practising).toBe(1);
    expect(sql.counts.learning).toBe(1);
    expect(sql.started).toBe(3);
    expect(sql.lines.slice(0, 3).map((l) => l.state)).toEqual(["proficient", "practising", "learning"]);
    expect(sql.lines[0]).toMatchObject({ topic: "sql:aggregations", label: "Aggregations", reason: "Solved 6 of 10 with 4 independent.", to: "/topics/aggregations" });
    expect(sql.lines.slice(3).every((l) => l.state === "not-started")).toBe(true);
    expect(countsLine(sql.counts)).toBe("1 proficient · 1 practising · 1 learning · 16 not started");
    expect(hasNoEvidence(midLearner())).toBe(false);
  });

  it("an advanced learner has no struggling rows and counts proficient and mastered separately", () => {
    const m = advancedLearner();
    const sql = domainBlocks(m, TOPICS)[0];
    expect(sql.counts.mastered).toBe(1);
    expect(sql.counts.proficient).toBe(18); // Phase 6 stage 5: the fixture covers every SQL topic, now 19 (intended)
    expect(weakTopics(m, TOPICS)).toEqual([]);
  });

  it("saved data without events: no recent success, no trend, and the page says there is not enough history", () => {
    const m = legacyLearner();
    expect(hasNoEvidence(m)).toBe(false);
    const imp = improvements(m, TOPICS);
    expect(imp.rows).toEqual([]);
    expect(imp.comparable).toBe(0);
    // Without events there is no recent success, so the weak rule has no evidence and never guesses; nothing else applies either.
    expect(weakTopics(m, TOPICS)).toEqual([]);
  });

  it("a topic id the taxonomy does not list still gets a readable label", () => {
    const blocks = domainBlocks([mastery("sql:made-up-topic", "learning", { attempts: 1 })], TOPICS);
    expect(blocks[0].lines[0].label).toBe("Made up topic");
    expect(blocks[0].lines[0].to).toBe("/learn");
  });

  it("state labels follow the ladder order and are the ones the mastery model uses", () => {
    expect(STATE_ORDER).toEqual(["not-started", "learning", "practising", "improving", "proficient", "mastered"]);
    expect(DOMAINS.map((d) => d.id)).toEqual(["sql", "python", "pandas", "numpy"]);
    expect(Object.keys(STATE_LABEL).sort()).toEqual([...STATE_ORDER].sort());
  });

  it("topic links go to routes that exist", () => {
    const by = (id: string) => TOPICS.find((t) => t.id === id);
    expect(topicHref(by("sql:cte"))).toBe("/topics/cte");
    expect(topicHref(by("python:dsa"))).toBe("/practice/python");
    expect(topicHref(by("pandas:merging"))).toBe("/daily");
    expect(topicHref(undefined)).toBe("/learn");
  });
});

describe("struggling: weakest topics, repeated mistakes", () => {
  it("lists the topics isWeak() flags and the repeated or revision cases, worst recent success first, with the evidence behind each", () => {
    const weak = weakTopics(midLearner(), TOPICS);
    // sql:cte has 2 failed of 2 but only 2 attempts and no recent success: not enough evidence. sql:left-join is weak (30% recent over 10).
    expect(weak.map((w) => w.topic)).toEqual(["sql:left-join", "pandas:cleaning"]);
    expect(weak[0].rules).toEqual(["struggle.failing", "struggle.repeated"]);
    expect(weak[0].evidence).toEqual(["30% of recent attempts passed (10 graded attempts)", "repeated: JOIN ×4", "3 hints used"]);
    expect(weak[1].rules).toEqual(["struggle.revision"]);
    expect(weak[1].evidence[0]).toBe("2 revisions due");
  });

  it("one weak definition: a topic is on the failing rule exactly when isWeak() says so", () => {
    for (const [attempts, recentSuccess, trend] of [[5, 0.4, null], [5, 0.41, null], [4, 0.1, null], [10, 0.2, 0.2], [10, 0.2, 0.19], [10, null, null]] as const) {
      const m = mastery("sql:cte", "practising", { attempts, incorrect: attempts, recentSuccess, trend });
      expect(weakTopics([m], TOPICS).some((r) => r.rules.includes("struggle.failing"))).toBe(isWeak(m.signals));
    }
  });

  it("the failing rule sits at the WEAK_RULE boundaries; the repeated and revision rules at their own", () => {
    const at = (attempts: number, recentSuccess: number | null, trend: number | null = null) => weakTopics([mastery("sql:cte", "practising", { attempts, incorrect: attempts, recentSuccess, trend })], TOPICS).length;
    expect(at(WEAK_RULE.minAttempts, WEAK_RULE.maxRecent)).toBe(1); // exactly the limits
    expect(at(WEAK_RULE.minAttempts - 1, 0.1)).toBe(0); // too few attempts
    expect(at(WEAK_RULE.minAttempts, WEAK_RULE.maxRecent + 0.01)).toBe(0); // just above the recent-success limit
    expect(at(10, 0.2, WEAK_RULE.improvingTrend)).toBe(0); // already improving
    expect(at(10, null)).toBe(0); // no recent success: never a guess
    const rep = (n: number) => weakTopics([mastery("sql:cte", "practising", { attempts: 5, incorrect: 0, repeatedMistakes: n ? [{ kind: "cte", count: n }] : [] })], TOPICS).length;
    expect(rep(3)).toBe(1);
    expect(rep(0)).toBe(0);
    const rev = (n: number) => weakTopics([mastery("sql:cte", "practising", { attempts: 5, incorrect: 0, revision: { reviews: 0, remembered: 0, dueNow: n, mastered: 0 } })], TOPICS).length;
    expect(rev(1)).toBe(1);
    expect(rev(0)).toBe(0);
    const few = weakTopics([mastery("sql:cte", "practising", { attempts: STRUGGLE.minAttempts - 1, revision: { reviews: 0, remembered: 0, dueNow: 2, mastered: 0 } })], TOPICS).length;
    expect(few).toBe(0); // revision and repeated rules need minAttempts
  });

  it("ranks by recent success, lowest first", () => {
    const m = [
      mastery("sql:cte", "practising", { attempts: 6, incorrect: 3, recentSuccess: 0.4 }),
      mastery("sql:left-join", "practising", { attempts: 6, incorrect: 5, recentSuccess: 0.1 }),
      mastery("sql:window-functions", "practising", { attempts: 6, incorrect: 4, recentSuccess: 0.3 }),
    ];
    expect(weakTopics(m, TOPICS).map((r) => r.topic)).toEqual(["sql:left-join", "sql:window-functions", "sql:cte"]);
  });

  it("repeated and revision rules skip proficient, mastered and not-started topics; a failing recent run is listed in any state", () => {
    const quiet = (["proficient", "mastered", "not-started"] as const).map((s) => mastery("sql:cte", s, { attempts: 10, incorrect: 9, repeatedMistakes: [{ kind: "cte", count: 4 }], revision: { reviews: 0, remembered: 0, dueNow: 3, mastered: 0 } }));
    expect(weakTopics(quiet, TOPICS)).toEqual([]);
    const failing = mastery("sql:cte", "proficient", { attempts: 10, incorrect: 9, recentSuccess: 0.1 });
    expect(weakTopics([failing], TOPICS).map((r) => r.rules)).toEqual([["struggle.failing"]]);
  });

  it("respects the limit", () => {
    const many = TOPICS.slice(0, 8).map((t) => mastery(t.id, "practising", { attempts: 5, incorrect: 5, recentSuccess: 0 }));
    expect(weakTopics(many, TOPICS)).toHaveLength(STRUGGLE.limit);
    expect(weakTopics(many, TOPICS, 2)).toHaveLength(2);
  });

  it("sums repeated mistakes across topics and uses the SQL or Python label by domain", () => {
    const m = [
      mastery("sql:left-join", "practising", { repeatedMistakes: [{ kind: "join", count: 4 }] }),
      mastery("sql:self-join", "practising", { repeatedMistakes: [{ kind: "join", count: 3 }] }),
      mastery("python:dsa", "practising", { repeatedMistakes: [{ kind: "types", count: 3 }] }),
      mastery("sql:cte", "practising", { repeatedMistakes: [{ kind: "types", count: 5 }] }),
    ];
    const rows = repeatedMistakes(m, TOPICS);
    expect(rows.map((r) => [r.label, r.count])).toEqual([["JOIN", 7], ["Types and casting", 5], ["Types and conversion", 3]]);
    expect(rows[0].topics).toEqual(["LEFT JOIN", "SELF JOIN"]);
  });
});

describe("recent improvement", () => {
  it("shows topics whose recent success beats earlier success by the threshold, biggest first, with the real figures", () => {
    const imp = improvements(midLearner(), TOPICS);
    expect(imp.comparable).toBe(1);
    expect(imp.rows).toHaveLength(1);
    expect(imp.rows[0]).toMatchObject({ topic: "python:fundamentals", points: 30 });
    expect(imp.rows[0].recent).toBe(0.8);
  });

  it("threshold boundary and 'comparable but none improved'", () => {
    const at = (trend: number) => improvements([mastery("sql:cte", "improving", { recentSuccess: 0.9, trend })], TOPICS);
    expect(at(IMPROVE.minTrend).rows).toHaveLength(1);
    expect(at(IMPROVE.minTrend - 0.01).rows).toHaveLength(0);
    expect(at(IMPROVE.minTrend - 0.01).comparable).toBe(1);
    expect(at(-0.3).rows).toHaveLength(0);
  });
});

describe("revision due", () => {
  it("counts by domain, flags overdue, and resolves each ref to a title and an existing route", () => {
    const items = [due("sql:12", { overdueDays: 2, reason: "wrong yesterday" }), due("py:sum-list", { domain: "python" }), due("daily:a120#ex1", { domain: "sql" })];
    const s = dueView(items, INDEX, EXERCISES);
    expect(s.total).toBe(3);
    expect(s.overdue).toBe(1);
    expect(dueHint(items)).toBe("2 SQL · 1 Python");
    expect(s.rows[0]).toMatchObject({ title: "Q12 Orders per customer", to: "/questions/q12-left-join-orders", reason: "wrong yesterday", overdueDays: 2 });
    expect(s.rows[1]).toMatchObject({ title: "PY-001 Sum a list", to: "/practice/python/sum-list" });
    expect(s.rows[2].to).toBe("/daily/analyst/day/120");
    expect(s.rows[2].title).toMatch(/^Day 120: /);
  });

  it("nothing due says so, and refs it cannot resolve fall back to a real list page", () => {
    expect(dueHint([])).toBe("Nothing due");
    expect(refTarget("sql:999", INDEX, EXERCISES).to).toBe("/questions");
    expect(refTarget("py:nope", INDEX, EXERCISES).to).toBe("/practice/python");
    expect(refTarget("day:d007", INDEX, EXERCISES).to).toBe("/daily/day/7");
    expect(refTarget("day:d777", INDEX, EXERCISES).to).toBe("/daily/day/777"); // not in the curriculum: parsed from the id
    expect(refTarget("day:e100", INDEX, EXERCISES).to).toBe("/daily/engineer/day/100");
    expect(refTarget("project:sales#t1", INDEX, EXERCISES).to).toBe("/projects-lab/sales");
  });

  it("limits the rows but not the total", () => {
    const many = Array.from({ length: 9 }, (_, i) => due(`sql:${i + 1}`));
    const s = dueView(many, INDEX, EXERCISES, 5);
    expect(s.total).toBe(9);
    expect(s.rows).toHaveLength(5);
  });
});

describe("next: recommendations and the path actions", () => {
  it("prints the kind and the rule id as the key", () => {
    expect(recKey(rec())).toBe("next.revise  weak.recent-failure");
  });

  it("keeps only the Daily lesson and the project from nextActions", () => {
    const a = (kind: NextAction["kind"]): NextAction => ({ id: kind, kind, title: kind, detail: "", to: "/" });
    expect(pathActions([a("daily"), a("revision"), a("mistakes"), a("project"), a("practice")]).map((x) => x.kind)).toEqual(["daily", "project"]);
  });
});

const ev = (sid: string, ref: string, ok: boolean, at: string, kind?: string) => ({ id: `${sid}:${ref}`, at, ref, t: "assess" as const, ok, sid, ...(kind ? { kind } : {}) });
const ITEMS = [
  { ref: "sql:1", domain: "sql" as const, topic: "sql:aggregations", difficulty: "Easy" as const },
  { ref: "sql:2", domain: "sql" as const, topic: "sql:left-join", difficulty: "Easy" as const },
  { ref: "sql:3", domain: "sql" as const, topic: "sql:left-join", difficulty: "Medium" as const },
  { ref: "py:a", domain: "python" as const, topic: "python:dsa", difficulty: "Easy" as const },
  { ref: "py:b", domain: "python" as const, topic: "python:dsa", difficulty: "Medium" as const },
];
const RUN_EVENTS = [
  ev("as-1", "sql:1", true, "2026-12-01T10:00:00.000Z"), ev("as-1", "sql:2", false, "2026-12-01T10:05:00.000Z"), ev("as-1", "sql:3", false, "2026-12-01T10:09:00.000Z"),
  ev("as-1", "py:a", true, "2026-12-01T10:12:00.000Z"), ev("as-1", "py:b", true, "2026-12-01T10:15:00.000Z"),
  { id: "x", at: "2026-12-01T10:00:00.000Z", ref: "sql:1", t: "attempt" as const, ok: true }, // not an assess event
];

describe("topic assessment runs from assess events", () => {
  it("groups events by run, scores them, names the domains and the weakest topic", () => {
    const [r] = assessmentRuns(RUN_EVENTS, ITEMS, TOPICS);
    expect(r).toMatchObject({ sid: "as-1", correct: 3, passed: 3, total: 5, domains: ["sql", "python"], weakest: { label: "LEFT JOIN", correct: 0, total: 2 } });
    expect(r.at).toBe("2026-12-01T10:15:00.000Z");
  });
  it("a run with no miss has no weakest topic; refs missing from the catalogue still score; events without a run id are ignored", () => {
    const perfect = [ev("as-2", "sql:1", true, "2026-12-02T10:00:00.000Z"), ev("as-2", "sql:99", true, "2026-12-02T10:01:00.000Z"), { ...ev("", "sql:1", true, "2026-12-02T10:02:00.000Z"), sid: undefined }];
    expect(assessmentRuns(perfect, ITEMS, TOPICS)).toEqual([{ sid: "as-2", at: "2026-12-02T10:01:00.000Z", correct: 2, passed: 2, total: 2, domains: ["sql"], weakest: null }]);
    expect(assessmentRuns(undefined, ITEMS, TOPICS)).toEqual([]);
  });
  it("is assessmentHistory: the same runs, totals and order (one derivation), plus the retry-pass count", () => {
    const events = [...RUN_EVENTS, ev("as-3", "sql:1", true, "2026-12-03T10:00:00.000Z"), ev("as-3", "sql:2", false, "2026-12-03T10:01:00.000Z", "retry-pass"), ev("as-3", "sql:3", false, "2026-12-03T10:02:00.000Z")];
    const runs = assessmentRuns(events, ITEMS, TOPICS);
    const hist = assessmentHistory(events as never, 5);
    expect(runs.map((r) => [r.sid, r.at, r.correct, r.passed, r.total])).toEqual(hist.map((h) => [h.sid, h.at, h.correct, h.passed, h.total]));
    expect(runs[0]).toMatchObject({ sid: "as-3", correct: 1, passed: 2, total: 3, weakest: { label: "LEFT JOIN", correct: 0, total: 2 } });
  });
  it("newest run first, limited", () => {
    const many = Array.from({ length: 7 }, (_, i) => ev(`as-${i}`, "sql:1", true, `2026-12-0${i + 1}T10:00:00.000Z`));
    const runs = assessmentRuns(many, ITEMS, TOPICS, 3);
    expect(runs.map((r) => r.sid)).toEqual(["as-6", "as-5", "as-4"]);
  });
});

describe("assessment results", () => {
  it("merges SQL mocks, Python assessments and topic assessments, newest first, and limits", () => {
    const rows = assessmentRows({
      mocks: [{ date: "2026-11-01T10:00:00.000Z", solved: 3, total: 5, usedSec: 1500, durationMin: 30 }],
      python: [{ at: "2026-11-20T10:00:00.000Z", solved: 2, total: 3, usedSec: 900, durationMin: 45 }],
      topic: assessmentRuns(RUN_EVENTS, ITEMS, TOPICS),
    });
    expect(rows.map((r) => [r.label, r.score])).toEqual([["Topic assessment", "3/5"], ["Python timed assessment", "2/3"], ["SQL mock interview", "3/5"]]);
    expect(rows[0].detail).toBe("SQL, Python · 3 first try · weakest: LEFT JOIN (0/2 first try)");
    expect(rows[2].detail).toBe("25 min of 30 min");
    expect(assessmentRows({ mocks: Array.from({ length: 9 }, (_, i) => ({ date: `2026-10-0${i + 1}`, solved: 1, total: 5, usedSec: 60, durationMin: 10 })) }, 3)).toHaveLength(3);
    expect(assessmentRows({})).toEqual([]);
  });

  it("names a pass after a retry apart from a first-try pass, never folded into the score", () => {
    const events = [ev("as-9", "sql:1", true, "2026-12-03T10:00:00.000Z"), ev("as-9", "sql:2", false, "2026-12-03T10:01:00.000Z", "retry-pass"), ev("as-9", "sql:3", false, "2026-12-03T10:02:00.000Z")];
    const [row] = assessmentRows({ topic: assessmentRuns(events, ITEMS, TOPICS) });
    expect(row.score).toBe("1/3");
    expect(row.detail).toBe("SQL · 1 first try · 2 passed eventually · weakest: LEFT JOIN (0/2 first try)");
  });

  it("reads the Python assessment history defensively", () => {
    localStorage.clear();
    expect(readPyAssessHistory()).toEqual([]);
    localStorage.setItem("sqlp.pyassess.history", "not json");
    expect(readPyAssessHistory()).toEqual([]);
    localStorage.setItem("sqlp.pyassess.history", JSON.stringify([{ at: "2026-11-20", solved: 1, total: 3, usedSec: 60, durationMin: 45 }, { junk: true }, null]));
    expect(readPyAssessHistory()).toHaveLength(1);
    localStorage.clear();
  });
});

describe("programme length placeholder", () => {
  it("is the common days plus one branch, from the bundled curriculum, and null when the branches differ", () => {
    expect(programmeLength()).toBe(180);
    const days = [{ path: "common" }, { path: "common" }, { path: "analyst" }, { path: "engineer" }];
    expect(programmeLength(days)).toBe(3);
    expect(programmeLength([...days, { path: "engineer" }])).toBeNull();
  });
});
