import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HeatBar, RowCount } from "../ledger";
import { hoursLabel, roadmapPhases, type RoadmapPath, type RoadmapPhase } from "../../lib/learnPaths";
import type { DailyState } from "../../lib/dailyProgress";
import { SectionShell } from "./SectionShell";
import "./learn.css";

const TABS: { id: RoadmapPath; label: string; blurb: string }[] = [
  { id: "common", label: "Common core", blurb: "Days 1 to 90. Everyone starts here: Python, SQL, NumPy, pandas and statistics foundations." },
  { id: "analyst", label: "Data Analyst", blurb: "Days 91 to 180. Excel, statistics, EDA, visualisation, Power BI, business analytics and a capstone." },
  { id: "engineer", label: "Data Engineer", blurb: "Days 91 to 180. Ingestion, APIs, ETL, data quality, warehousing, Airflow, Spark and a capstone." },
];

const STATUS: Record<RoadmapPhase["status"], { label: string; glyph: string }> = {
  "not-started": { label: "Not started", glyph: "○" },
  "in-progress": { label: "In progress", glyph: "◐" },
  completed: { label: "Completed", glyph: "●" },
};

/** A phase: its day range (the real key) in the left column, the name and what it covers, then how far you are. */
function PhaseRow({ p }: { p: RoadmapPhase }) {
  const st = STATUS[p.status];
  return (
    <li className="ln-row ln-phase">
      <Link to={p.href}>
        <span className="ln-fig">Days {p.firstDay} to {p.lastDay}</span>
        <span className="min-w-0">
          <span className="ln-row__title block">{p.title}</span>
          <span className="ln-row__sub mt-0.5 block">{p.summary}</span>
          <span className="ln-row__meta mt-1 block">{p.lessons} lessons · {hoursLabel(p.minutes)} planned</span>
        </span>
        <span className="block min-w-0">
          <HeatBar value={p.done} max={p.lessons} label={`${p.title}: ${p.done} of ${p.lessons} lessons completed`} showValue valueText={`${p.done}/${p.lessons}`} />
          <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted"><span aria-hidden="true" className={p.status === "not-started" ? "text-ink-faint" : "text-ink"}>{st.glyph}</span>{st.label}</span>
        </span>
      </Link>
    </li>
  );
}

/** The 270 Daily Learning lessons as one plan: the common core, then the analyst or engineer track. Counts are the authored lessons. */
export function CurriculumRoadmap({ daily }: { daily: DailyState }) {
  const [tab, setTab] = useState<RoadmapPath>("common");
  // Open on the learner's own track once their choice is known (after mount, so the prerendered page is neutral).
  useEffect(() => { if (daily.path) setTab(daily.path); }, [daily.path]);
  const phases = useMemo(() => roadmapPhases(tab, daily), [tab, daily]);
  const total = phases.reduce((s, p) => s + p.lessons, 0);
  const done = phases.reduce((s, p) => s + p.done, 0);
  const minutes = phases.reduce((s, p) => s + p.minutes, 0);
  const current = TABS.find((t) => t.id === tab)!;
  const move = (dir: 1 | -1) => setTab(TABS[(TABS.findIndex((t) => t.id === tab) + dir + TABS.length) % TABS.length].id);

  return (
    <SectionShell id="roadmap-heading" title="Curriculum roadmap" help="hub-roadmap" eyebrow={{ table: "curriculum", column: "day", type: "int" }}
      note="One lesson a day for 180 days: a 90-day common core, then 90 days as an analyst or an engineer."
      aside={<Link to="/daily" className="text-sm font-semibold text-ink underline underline-offset-4 hover:text-ink-muted">Open Daily Learning <span aria-hidden="true">→</span></Link>}>
      <div role="tablist" aria-label="Curriculum track" className="ln-tabs"
        onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); } }}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`roadmap-tab-${t.id}`} aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} className="ln-tab" onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" aria-label={`${current.label} phases`} className="mt-4">
        <p className="text-sm text-ink-muted">{current.blurb}</p>
        <p className="mt-1 font-mono text-xs tabular-nums text-ink-faint">{done} of {total} lessons completed · {hoursLabel(minutes)} planned in {phases.length} phases</p>
        <ol className="ln-rows mt-4">
          {phases.map((p) => <PhaseRow key={p.id} p={p} />)}
        </ol>
        <RowCount className="mt-2" count={phases.length} noun="phase" />
      </div>
    </SectionShell>
  );
}
