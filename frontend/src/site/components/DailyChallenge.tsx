import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CheckCircle2, Code2, Database } from "lucide-react";
import { usePage } from "../SiteApp";
import { dayKey, today, useProgress } from "../lib/progress";
import { dailyChallenge } from "../lib/extras";
import { Card, Difficulty } from "./ui";

/** Today's SQL question and Python problem (the learner's local day; the same for every learner on the same date). */
export function DailyChallenge() {
  const { data } = usePage();
  const progress = useProgress();
  // The day is read after hydration so the prerendered HTML never disagrees with the browser.
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setDay(today()), []);
  if (!day) return <Card pad="md" className="h-[148px]"><span className="sr-only">Loading today's challenges</span></Card>;
  const c = dailyChallenge(day, data.index, data.exercises ?? []);
  const sqlDone = c.sql ? dayKey(progress.questions[c.sql.number]?.solvedAt ?? "") === day : false;
  const sqlEver = c.sql ? Boolean(progress.questions[c.sql.number]?.solvedAt) : false;
  const pyAt = c.python ? progress.lessons?.[`py:${c.python.slug}`] : undefined;
  const pyDone = dayKey(pyAt ?? "") === day;
  const rows = [
    c.sql && { icon: Database, kind: "SQL", title: `Q${c.sql.number} ${c.sql.title}`, path: `/questions/${c.sql.slug}`, level: c.sql.difficulty, done: sqlDone, ever: sqlEver },
    c.python && { icon: Code2, kind: "Python", title: `${c.python.code} ${c.python.title}`, path: `/practice/python/${c.python.slug}`, level: c.python.difficulty, done: pyDone, ever: Boolean(pyAt) },
  ].filter((r) => !!r);
  return (
    <Card as="section" pad="md" className="min-w-0" aria-labelledby="daily">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 id="daily" className="flex items-center gap-2 font-display text-lg font-bold text-ink"><CalendarCheck className="h-5 w-5 text-accent" aria-hidden /> Today's challenges</h2>
        <span className="text-xs text-ink-faint">{day} · {c.level} day · new at your midnight</span>
      </div>
      <ul className="mt-3 space-y-2">
        {rows.map((r) => (
          <li key={r.kind}>
            <Link to={r.path} className="flex items-center gap-3 rounded-lg border border-surface-border px-3 py-2 hover:border-accent/40">
              <r.icon className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
              <span className="hidden w-12 shrink-0 text-xs font-semibold uppercase tracking-wider text-ink-faint sm:inline">{r.kind}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{r.title}</span>
              <Difficulty level={r.level} />
              {r.done ? <span className="inline-flex items-center gap-1 text-xs text-success"><CheckCircle2 className="h-4 w-4" aria-hidden /> done today</span>
                : r.ever ? <span className="text-xs text-ink-faint">solved before</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
