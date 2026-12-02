// @vitest-environment node
// DL-026: the answer key of the Daily knowledge checks must not be guessable from position or length.
// Content was permuted once by scripts/permute-daily-answers.mjs (fixed seed); these assertions keep it that way.
import { describe, expect, it } from "vitest";
import curriculumJson from "../site/content/daily/curriculum.json";
import type { Curriculum, DayExtras } from "../site/lib/daily";

const curriculum = curriculumJson as unknown as Curriculum;
const files = import.meta.glob<DayExtras>("../site/content/daily/days/*.json", { eager: true, import: "default" });
const pathOf = new Map(curriculum.days.map((d) => [d.id, d.path as string]));

type Row = { day: string; path: string; id: string; question: string; options: string[]; answer: number; explanation: string };
const rows: Row[] = [];
for (const [file, extras] of Object.entries(files)) {
  const day = file.split("/").pop()!.replace(/\.json$/, "");
  for (const c of extras.checks ?? []) {
    rows.push({ day, path: pathOf.get(day) ?? "?", id: c.id, question: c.question, options: c.options, answer: c.answer, explanation: c.explanation });
  }
}
const paths = ["common", "analyst", "engineer"];
const byPath = (p: string) => rows.filter((r) => r.path === p);
const isLongest = (r: Row) => r.options.every((o, i) => i === r.answer || o.length < r.options[r.answer].length);

describe("Daily knowledge-check answer key (DL-026)", () => {
  it("reads every authored day", () => {
    expect(rows.length).toBeGreaterThan(1000);
    for (const p of paths) expect(byPath(p).length).toBeGreaterThan(100);
  });

  it("puts no answer index above 40% on any path (and none below 15%)", () => {
    for (const p of paths) {
      const rs = byPath(p);
      const counts = [0, 1, 2, 3].map((i) => rs.filter((r) => r.answer === i).length);
      for (const [i, n] of counts.entries()) {
        expect(n / rs.length, `${p}: option ${i} share (${counts.join("/")})`).toBeLessThanOrEqual(0.4);
        expect(n / rs.length, `${p}: option ${i} share (${counts.join("/")})`).toBeGreaterThanOrEqual(0.15);
      }
    }
  });

  it("makes the correct option the strictly longest in under 40% of questions, overall and on every path", () => {
    const share = (rs: Row[]) => rs.filter(isLongest).length / rs.length;
    expect(share(rows), "overall").toBeLessThan(0.4);
    for (const p of paths) expect(share(byPath(p)), p).toBeLessThan(0.4);
  });

  it("never refers to an option by letter, number or position", () => {
    const ref = /\b[Oo]ption\s+(?:\(?[A-D]\)?|[1-4])\b|\b[Aa]nswer\s+(?:\(?[A-D]\)?|[1-4])\b|\b(?:[Ff]irst|[Ss]econd|[Tt]hird|[Ff]ourth|[Ll]ast)\s+(?:option|answer|choice)\b|all of the above|none of the above|^\s*\(?[A-D][).:]\s/;
    const bad: string[] = [];
    for (const r of rows) {
      for (const [k, t] of [["question", r.question], ["explanation", r.explanation], ...r.options.map((o, i) => [`option ${i}`, o])] as [string, string][]) {
        const m = ref.exec(t);
        if (m) bad.push(`${r.day} ${r.id} ${k}: "${m[0]}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("keeps options that refer to the other options (Both, Neither, Either) after the options they refer to", () => {
    // Reviewed by hand: these options refer to their siblings, so the script keeps the last options in place, in order.
    const tail: Record<string, string[]> = {
      "a129:c2": ["Either,", "An error, because AVERAGE"],
      "a154:c1": ["Both labels", "NULL"],
      "d077:c2": ["Both,", "It raises an error"],
      "d090:c5": ["Both:", "Analyst: ingestion"],
      "e133:c3": ["Both", "Neither"],
      "e142:c2": ["Both read", "Neither;"],
      "e155:c2": ["Either", "None, it needs"],
      "e168:c3": ["Both", "Neither"],
      "e175:c5": ["both reasons"],
      "e176:c1": ["Either;"],
    };
    for (const [key, prefixes] of Object.entries(tail)) {
      const [day, id] = key.split(":");
      const r = rows.find((x) => x.day === day && x.id === id)!;
      expect(r, key).toBeTruthy();
      const last = r.options.slice(-prefixes.length);
      prefixes.forEach((p, i) => expect(last[i].startsWith(p), `${key}: expected the tail option "${p}", got "${last[i]}"`).toBe(true));
    }
  });

  it("keeps the structure siteDaily.test.ts relies on (4 options, answer in range, options unique)", () => {
    for (const r of rows) {
      expect(r.options, `${r.day} ${r.id}`).toHaveLength(4);
      expect(Number.isInteger(r.answer) && r.answer >= 0 && r.answer < 4, `${r.day} ${r.id} answer`).toBe(true);
      expect(new Set(r.options).size, `${r.day} ${r.id} duplicate options`).toBe(4);
    }
  });
});
