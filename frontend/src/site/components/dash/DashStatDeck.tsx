import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { DashCount, DashFill } from "./DashMotion";
import "./dash.css";

function Readout({ keyText, label, figure, note, children }: { keyText: string; label: string; figure: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="df-readout">
      <div className="min-w-0">
        <p className="df-readout__key">{keyText}</p>
        <p className="df-readout__label">{label}</p>
      </div>
      <p className="df-readout__fig">{figure}</p>
      {children}
      {note && <p className="df-readout__note">{note}</p>}
    </div>
  );
}

/**
 * The readings of the dashboard (streak, level and XP, due for review, SQL solved, and the programme): each is a caption and a
 * mono figure on a rule, the same facts, strings and link as the stat cards they replace. Every number comes from the caller,
 * which gets it from lib/progress, lib/useGamification and lib/dashboardModel, so there is one definition of each. The figures
 * count up once, the first time they scroll into view (DashCount); the server HTML holds the real placeholders.
 */
export function DashStatDeck({ mounted, streakDays, longest, xp, level, due, sqlSolved, sqlTotal, programme }: {
  mounted: boolean;
  streakDays: number;
  longest: number;
  xp: number;
  level: { name: string; share: number; toNext: number; next?: { name: string } | null };
  due: { value: number; hint: string };
  sqlSolved: number;
  sqlTotal: number;
  programme?: { done: number; total: number } | null;
}) {
  return (
    <div data-help="learn-stats" role="group" aria-label="Your readings">
      <Readout keyText="learner.streak  days" label="Streak" figure={mounted ? <><DashCount value={streakDays} /> {streakDays === 1 ? "day" : "days"}</> : "—"}
        note={mounted ? `Longest ${longest} · one missed day is forgiven` : "Days in a row with activity"} />

      <Link to="/achievements" className="df-readout-link focus-visible:outline-offset-4">
        <Readout keyText="learner.xp  int" label={level.name} figure={mounted ? <><DashCount value={xp} /> XP</> : "—"}
          note={<>{level.next ? `${mounted ? level.toNext : "—"} XP to ${level.next.name}` : "Top level"}</>}>
          <div className="col-span-2 mt-2"><DashFill value={mounted ? Math.round(level.share * 100) : 0} max={100} label="Progress to next level" enabled={mounted} /></div>
        </Readout>
      </Link>

      <Readout keyText="review.due  count" label="Due for review" figure={mounted ? <DashCount value={due.value} /> : "—"}
        note={mounted ? due.hint : "Questions, flashcards and lessons"} />

      <Readout keyText="questions.solved  int" label="SQL solved" figure={mounted ? <><DashCount value={sqlSolved} />/{sqlTotal}</> : "—"}
        note="Includes solves imported from your repo" />

      {programme && programme.total > 0 && (
        <Readout keyText="daily.completed  int" label="Daily Learning" figure={mounted ? <>{programme.done}/{programme.total}</> : "—"}
          note={mounted ? `${Math.round((100 * programme.done) / programme.total)}% of the programme days completed` : "Days completed in the 180-day programme"} />
      )}
    </div>
  );
}
