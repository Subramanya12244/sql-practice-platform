// @vitest-environment node
// Phase 5 hint quality: the rules (fixtures, one passing and one failing case each) and the gate over the real content.
// The gate compares today's violations with fixtures/hint-quality-baseline.json: a violation outside it fails the test, and so does an
// entry that no longer occurs (the file only shrinks). Report: docs/DATAFORGE_HINT_QUALITY_REPORT.md (scripts/qa/hint-quality-report.ts).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  QUALITY, analyse, claimsHints, duplicateViolations, emptyBaseline, gate, genericViolations, leakVerdict, leakViolations, missingViolations, orderViolations, shortViolations,
  wordCount, type Baseline, type Item,
} from "../site/lib/learning/hintQuality";
import { loadHintCorpus, type HintCorpus } from "./hintCorpus";
import type { Hint } from "../site/workspace/types";

type Ex = Item["ex"];
const mk = (id: string, hints: [number, string][], o: Partial<Ex> = {}): Ex => ({
  id, domain: "sql", difficulty: "Medium", topic: "t",
  hints: hints.map(([level, body]) => ({ level: level as Hint["level"], title: "", body })),
  solution: { code: "SELECT c.name, COUNT(o.id) AS n FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.name ORDER BY n DESC;", explanation: "Because each customer needs one row." },
  ...o,
});
const SQL_SOL = mk("x", []).solution!.code;

describe("Q.leak: definition", () => {
  it("passes a hint that names the idea in words, even using the solution's own words", () => {
    expect(leakVerdict("Join customers to orders, group by the customer name, count the orders and sort by that count, biggest first.", SQL_SOL, true).leaks).toBe(false);
  });
  it("passes a skeleton with the select list and key condition blanked", () => {
    expect(leakVerdict("```sql\nSELECT ___, ___\nFROM customers c JOIN orders o ON ___\nGROUP BY ___\n```", SQL_SOL, true).leaks).toBe(false);
  });
  it("fails when the whole solution is quoted (case, spacing, backticks and the semicolon ignored)", () => {
    const v = leakVerdict("Try `select c.name, count(o.id) as n  from customers c join orders o on o.customer_id = c.id group by c.name order by n desc`", SQL_SOL, true);
    expect(v).toMatchObject({ leaks: true, by: "whole" });
  });
  it("fails when one long solution statement is quoted (Python: a code line)", () => {
    const sol = "def f(rows):\n    totals = {}\n    for r in rows:\n        totals[r['id']] = totals.get(r['id'], 0) + r['amount']\n    return totals\n";
    expect(leakVerdict("Inside the loop use totals[r['id']] = totals.get(r['id'], 0) + r['amount'].", sol, false)).toMatchObject({ leaks: true, by: "statement" });
  });
  it("fails when two solution lines are quoted, as a last hint such as 'use print(a[0]) and print(len(a))' does", () => {
    expect(leakVerdict("Use print(word[0]), print(word[-1]) and print(len(word)).", "word = input()\nprint(word[0])\nprint(word[-1])\nprint(len(word))\n", false)).toMatchObject({ leaks: true, by: "lines" });
  });
  it("fails when the hint's code repeats most ordered token pairs of the solution, though no whole statement", () => {
    const v = leakVerdict("```sql\nSELECT c.name, COUNT(o.id) AS n FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.name ORDER BY ___\n```", SQL_SOL, true);
    expect(v.leaks).toBe(true);
    expect(v.coverage).toBeGreaterThanOrEqual(QUALITY.leak.coverage);
  });
  it("does not count prose as code, and does not judge a solution with too few token pairs by overlap", () => {
    expect(leakVerdict("select c name count o id as n from customers c join orders o on o customer_id c id", SQL_SOL, true).by).toBe(null);
    expect(leakVerdict("`x = 1`", "x = 1", false).by).toBe(null);
  });
  it("applies to levels 1 to 4 of an item, and ignores the solution level", () => {
    const ex = mk("sql:a", [[1, "Concept."], [2, "Approach words here please."], [4, "Use `SELECT c.name, COUNT(o.id) AS n FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.name ORDER BY n DESC`"]]);
    expect(leakViolations(ex).map((v) => v.key)).toEqual(["sql:a@L4"]);
  });
});

describe("Q.duplicate", () => {
  const a = mk("py:a", [[2, "Use a dictionary keyed by the order id to remember what you have seen."]], { domain: "python" });
  const b = mk("py:b", [[2, "use a dictionary keyed by the order id to remember what you have seen"]], { domain: "python" });
  const c = mk("py:c", [[2, "Walk the list once and keep a running total in a variable."]], { domain: "python" });
  it("passes distinct hints and the same hint on one item twice", () => {
    expect(duplicateViolations([a, c])).toEqual([]);
    expect(duplicateViolations([mk("py:z", [[2, a.hints[0].body], [3, a.hints[0].body]])])).toEqual([]);
  });
  it("fails the same hint on two items (spacing, case and the full stop do not matter)", () => {
    expect(duplicateViolations([a, b, c]).map((v) => v.key).sort()).toEqual(["py:a@L2", "py:b@L2"]);
  });
  it("allows a duplicate only with an explicit allowlist entry", () => {
    expect(duplicateViolations([a, b], [{ text: a.hints[0].body, reason: "same pitfall in sibling questions" }])).toEqual([]);
  });
  it("catches a repeated prose bullet inside a longer hint, but not a repeated code line in a fence", () => {
    const bullet = "- Forgetting COALESCE: SUM returns NULL, not 0, for an empty group.";
    const one = mk("sql:a", [[4, `${bullet}\n- other pitfall one`]]), two = mk("sql:b", [[4, `${bullet}\n- a different second pitfall`]]);
    expect(duplicateViolations([one, two]).map((v) => v.key).sort()).toEqual(["sql:a@L4", "sql:b@L4"]);
    const code = "```sql\nSELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id HAVING COUNT(*) > 5\nORDER BY 2 DESC\n```";
    expect(duplicateViolations([mk("sql:c", [[3, code + " one"]]), mk("sql:d", [[3, code + " two words"]])])).toEqual([]);
  });
  it("leaves the converter's level-1 template to Q.generic", () => {
    const t = "This question practises **joins**, **grouping**.";
    expect(duplicateViolations([mk("sql:a", [[1, t]]), mk("sql:b", [[1, t]])])).toEqual([]);
  });
});

describe("Q.missing", () => {
  const full = mk("sql:ok", [[1, "Concept line."], [2, "Approach in several words."], [3, "Structure in several words."], [4, "Detail in several words."]]);
  it("passes an item with every stage and an explanation", () => {
    expect(missingViolations(full)).toEqual([]);
  });
  it("fails when stage 3, the solution or the explanation is absent", () => {
    const noThree = mk("sql:a", [[1, "c"], [2, "approach words go here"], [4, "detail words go here"]]);
    expect(missingViolations(noThree).map((v) => v.where)).toEqual(["stage3"]);
    const bare = mk("sql:b", [[1, "c"], [2, "approach words go here"], [3, "structure words"]], { solution: undefined });
    expect(missingViolations(bare).map((v) => v.where)).toEqual(["stage4", "explanation"]);
    expect(missingViolations({ ...full, solution: { code: "SELECT 1", explanation: "  " } }).map((v) => v.where)).toEqual(["explanation"]);
  });
  it("judges only items that claim hints (an item with no hint beyond level 1 is not judged)", () => {
    const none = mk("sql:n", [[1, "Concept."]], { solution: undefined });
    expect(claimsHints(none)).toBe(false);
    expect(missingViolations(none)).toEqual([]);
  });
});

describe("Q.order, Q.short, Q.generic", () => {
  it("order: passes when stage 3 is at least half of stage 2, fails when the help shrinks", () => {
    expect(orderViolations(mk("a", [[2, "one two three four five six"], [3, "one two three four five six seven"]]))).toEqual([]);
    const thin = mk("a", [[2, "one two three four five six seven eight nine ten"], [3, "one two three"]]);
    expect(orderViolations(thin).map((v) => v.key)).toEqual(["a@stage3"]);
    expect(orderViolations(mk("a", [[2, "one two three four five six seven eight nine ten"], [3, "one two"], [4, "one two three four five six seven"]]))).toEqual([]);
  });
  it("short: the minimum rises with difficulty", () => {
    const three = "Use a join here";
    expect(wordCount(three)).toBe(4);
    expect(shortViolations(mk("a", [[2, three]], { difficulty: "Medium" }))).toEqual([]);
    expect(shortViolations(mk("a", [[2, three]], { difficulty: "Hard" })).map((v) => v.key)).toEqual(["a@L2"]);
    expect(shortViolations(mk("a", [[1, "Join"]], { difficulty: "Hard" }))).toEqual([]);
  });
  it("generic: the converter's level-1 template and short generic openers fail, an authored concept hint passes", () => {
    expect(genericViolations(mk("a", [[1, "This question practises **joins**."]])).map((v) => v.key)).toEqual(["a@L1"]);
    expect(genericViolations(mk("a", [[2, "Think about the join."]])).map((v) => v.key)).toEqual(["a@L2"]);
    expect(genericViolations(mk("a", [[1, "A LEFT JOIN keeps every row of the left table even when nothing matches on the right."]]))).toEqual([]);
    expect(genericViolations(mk("a", [[2, "Think about the join between the two tables and which side must keep all of its rows when nothing matches."]]))).toEqual([]);
  });
});

describe("baseline gate", () => {
  const v = analyse([mk("sql:a", [[1, "Concept."], [2, "approach words go here"], [4, "x"]])]);
  it("passes violations that are in the baseline and reports stale entries", () => {
    const base: Baseline = { ...emptyBaseline(), missing: ["sql:a@stage3", "sql:gone@stage3"], short: ["sql:a@L4"], order: ["sql:a@stage3"] };
    const g = gate(v, base);
    expect(g.fresh).toEqual([]);
    expect(g.stale).toEqual([{ rule: "missing", entry: "sql:gone@stage3" }]);
  });
  it("fails a violation that is not in the baseline", () => {
    expect(gate(v, emptyBaseline()).fresh.length).toBe(v.length);
  });
  it("supports one wildcard per entry for facts true of a whole source", () => {
    const g = gate([{ rule: "missing", id: "daily:d1#g1", where: "explanation", key: "daily:d1#g1@explanation", detail: "" }], { ...emptyBaseline(), missing: ["daily:*@explanation"] });
    expect(g.fresh).toEqual([]);
    expect(g.stale).toEqual([]);
  });
});

// ── the real content ────────────────────────────────────────────────────────────────────────────────────────────────────
describe("real content", () => {
  let corpus: HintCorpus;
  let base: Baseline;
  beforeAll(async () => {
    corpus = await loadHintCorpus();
    base = { ...emptyBaseline(), ...JSON.parse(readFileSync(resolve(__dirname, "fixtures/hint-quality-baseline.json"), "utf8")) } as Baseline;
  }, 60_000);

  it("loads the whole corpus", () => {
    expect(corpus.sql.length).toBe(150);
    expect(corpus.python.length).toBe(170);
    expect(corpus.daily.length).toBeGreaterThan(900);
  });

  it("has no violation outside the baseline and no stale baseline entry (the allowlist only shrinks)", () => {
    const g = gate(analyse(corpus.all, base.duplicateAllow), base);
    const show = (xs: { rule?: string; key?: string; detail?: string; entry?: string }[]) => xs.slice(0, 25).map((x) => `${x.rule} ${x.key ?? x.entry}${x.detail ? `: ${x.detail}` : ""}`);
    expect(show(g.fresh), `${g.fresh.length} new violation(s): fix the content, do not add to the baseline`).toEqual([]);
    expect(show(g.stale), `${g.stale.length} baseline entr(ies) no longer occur: delete them (scripts/qa/hint-quality-report.ts --shrink-baseline)`).toEqual([]);
  });

  it("fails when a new violation appears: a hint that is the whole solution, a duplicate, and a missing stage", () => {
    const first = corpus.sql[0], second = corpus.sql[1];
    const leaky = { ...first, hints: first.hints.map((h) => (h.level === 2 ? { ...h, body: `Run ${first.solution!.code}` } : h)) };
    const dup = { ...second, hints: second.hints.map((h) => (h.level === 2 ? { ...h, body: "A brand new hint that two unrelated questions now share." } : h)) };
    const dup2 = { ...corpus.sql[2], hints: corpus.sql[2].hints.map((h) => (h.level === 2 ? { ...h, body: "A brand new hint that two unrelated questions now share." } : h)) };
    const noExplanation = { ...corpus.sql[3], solution: { ...corpus.sql[3].solution!, explanation: "" } };
    const g = gate(analyse([leaky, dup, dup2, noExplanation, ...corpus.all.slice(4)], base.duplicateAllow), base);
    const keys = g.fresh.map((v) => `${v.rule} ${v.key}`);
    expect(keys).toContain(`leak ${first.id}@L2`);
    expect(keys).toContain(`duplicate ${second.id}@L2`);
    expect(keys).toContain(`duplicate ${corpus.sql[2].id}@L2`);
    expect(keys).toContain(`missing ${corpus.sql[3].id}@explanation`);
  });

  it("never lets a stage 1 to 3 hint hold the whole solution (hard rule, no allowlist)", () => {
    const whole = corpus.all.flatMap((ex) => leakViolations(ex).filter((v) => v.detail.includes("whole")).map((v) => v.key));
    expect(whole).toEqual([]);
  });

  it("every duplicateAllow entry states a reason", () => {
    for (const a of base.duplicateAllow) {
      expect(a.text.trim().length).toBeGreaterThan(QUALITY.duplicate.minChars - 1);
      expect(a.reason.trim().length).toBeGreaterThan(10);
    }
  });

  it("keeps the reference solutions: every SQL and Python item still has a non-empty solution, and Daily guided ones too", () => {
    for (const ex of corpus.all) expect(ex.solution?.code?.trim(), ex.id).toBeTruthy();
  });

  it("gives the learner more than the concept line at stage 4: SQL and Python explanations are non-empty", () => {
    for (const ex of [...corpus.sql, ...corpus.python]) expect(ex.solution?.explanation?.trim(), ex.id).toBeTruthy();
  });
});
