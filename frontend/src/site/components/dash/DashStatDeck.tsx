import type { ComponentType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Flame, Repeat, Sparkles } from "lucide-react";
import { DepthCard, DepthLayer } from "../anim";
import { DashCount, DashFill } from "./DashMotion";

const CARD = "df-deck-card rounded-card border border-surface-border bg-surface-raised p-3.5 shadow-panel";

function Head({ label, icon: Icon }: { label: string; icon: ComponentType<{ className?: string }> }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">{label}</p>
      <DepthLayer z={16} shift={3}><span className="df-deck-card__chip"><Icon className="h-4 w-4" aria-hidden /></span></DepthLayer>
    </div>
  );
}

function Value({ children }: { children: ReactNode }) {
  return <DepthLayer z={10} shift={2}><p className="mt-2 font-display text-2xl font-bold tabular-nums text-ink">{children}</p></DepthLayer>;
}

/**
 * The four headline cards of the dashboard (streak, level and XP, due for review, SQL solved): the same facts, strings and link
 * as the plain `StatCard` row they replace, with pointer depth (flat at rest, tilt and raised layers under a mouse, a lift for
 * keyboard focus) and numbers and the level fill that run once, the first time they scroll into view. Every number comes from
 * the caller, which gets it from lib/progress, lib/useGamification and lib/dashboardModel, so there is one definition of each.
 */
export function DashStatDeck({ mounted, streakDays, longest, xp, level, due, sqlSolved, sqlTotal }: {
  mounted: boolean;
  streakDays: number;
  longest: number;
  xp: number;
  level: { name: string; share: number; toNext: number; next?: { name: string } | null };
  due: { value: number; hint: string };
  sqlSolved: number;
  sqlTotal: number;
}) {
  return (
    <div data-help="learn-stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <DepthCard className={CARD}>
        <Head label="Streak" icon={Flame} />
        <Value>{mounted ? <><DashCount value={streakDays} /> {streakDays === 1 ? "day" : "days"}</> : "—"}</Value>
        <p className="mt-0.5 text-xs text-ink-muted">{mounted ? `Longest ${longest} · one missed day is forgiven` : "Days in a row with activity"}</p>
      </DepthCard>

      <DepthCard className={CARD}>
        <Link to="/achievements" className="block rounded-card focus-visible:outline-offset-4">
          <Head label={level.name} icon={Sparkles} />
          <Value>{mounted ? <><DashCount value={xp} /> XP</> : "—"}</Value>
          <DashFill className="mt-2" value={mounted ? Math.round(level.share * 100) : 0} max={100} label="Progress to next level" enabled={mounted} />
          <p className="mt-1 text-xs text-ink-muted">{level.next ? `${mounted ? level.toNext : "—"} XP to ${level.next.name}` : "Top level"}</p>
        </Link>
      </DepthCard>

      <DepthCard className={CARD}>
        <Head label="Due for review" icon={Repeat} />
        <Value>{mounted ? <DashCount value={due.value} /> : "—"}</Value>
        <p className="mt-0.5 text-xs text-ink-muted">{mounted ? due.hint : "Questions, flashcards and lessons"}</p>
      </DepthCard>

      <DepthCard className={CARD}>
        <Head label="SQL solved" icon={CheckCircle2} />
        <Value>{mounted ? <><DashCount value={sqlSolved} />/{sqlTotal}</> : "—"}</Value>
        <p className="mt-0.5 text-xs text-ink-muted">Includes solves imported from your repo</p>
      </DepthCard>
    </div>
  );
}
