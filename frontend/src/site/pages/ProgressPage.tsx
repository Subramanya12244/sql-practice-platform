import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, CalendarDays, Download, FileText, Flame, Trophy, Upload } from "lucide-react";
import { usePage } from "../SiteApp";
import { Button, Card, Container, PageHeader, SectionHeader } from "../components/ui";
import { StatCard } from "../components/Figure";
import { ShareButton } from "../components/ShareButton";
import { PracticeNext } from "./ReviewPage";
import { Seo } from "../lib/seo";
import { exportProgress, streak, today as todayKey, useProgress } from "../lib/progress";
import { ImportProgress, ResetProgress } from "../components/ProgressDataControls";
import { personalReportHtml } from "../lib/extras";
import { useLearnerModel } from "../lib/learning/index";
import { STATE_LABEL } from "../lib/dashboardModel";
import type { DomainBlock } from "../lib/learnerView";
import { TopicStrength } from "../components/dash/LearnerLazy";
import { accuracy, overview, readStats, type PyStat } from "../lib/pyPractice";
import { activeMinutes, formatMinutes, summarizeMinutes } from "../lib/activity";
import { useAuth } from "../lib/auth";
import { LearningAnalytics } from "../components/LearningAnalytics";

export function ProgressPage() {
  const { data } = usePage();
  const progress = useProgress();

  const solvedNums = new Set(
    Object.entries(progress.questions).filter(([, q]) => q.solvedAt).map(([n]) => Number(n)),
  );
  const days = streak(progress.activeDays);
  const attempts = Object.values(progress.questions).reduce((s, q) => s + q.attempts, 0);

  function download() {
    const blob = new Blob([exportProgress()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sql-practice-progress.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const { profile } = useAuth();
  const [pyStats, setPyStats] = useState<Record<string, PyStat>>({});
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); setPyStats(readStats()); }, []);
  const exercises = data.exercises ?? [];
  // Topic mastery is the shared learner model (the same states and reasons as the dashboard), not a page-local scorer.
  const model = useLearnerModel();
  const reportRows = (blocks: DomainBlock[], domains: string[]) => blocks.filter((b) => domains.includes(b.domain)).flatMap((b) => b.lines.map((l) => ({ label: b.domain === "sql" || b.domain === "python" ? l.label : `${b.label}: ${l.label}`, solved: l.solved, total: l.items, level: STATE_LABEL[l.state] })));

  /** Self-contained HTML file the learner can open, print or save as PDF. */
  async function downloadReport() {
    // The ledger rows come from the lazy view module (already loaded once the topic ledger is on screen).
    const { domainBlocks } = await import("../lib/learnerView");
    const blocks = model.ready && !model.failed ? domainBlocks(model.models, model.topics) : [];
    const today = todayKey();
    const t = summarizeMinutes(activeMinutes(), today);
    const o = overview(exercises, progress.lessons, pyStats);
    const html = personalReportHtml({
      name: profile?.username ?? "This browser", generated: new Date().toLocaleString(),
      sql: { solved: solvedNums.size, total: data.index.length, independent: Object.values(progress.questions).filter((q) => q.solvedAt && !q.assisted && !q.revealed).length },
      python: { solved: o.solved, total: o.total, accuracy: accuracy({ attempts: Object.values(pyStats).reduce((x, y) => x + y.attempts, 0), passes: Object.values(pyStats).reduce((x, y) => x + y.passes, 0) }) },
      activeTime: { today: formatMinutes(t.todayMin), week: formatMinutes(t.weekMin), total: formatMinutes(t.totalMin) },
      streak: days, sqlTopics: reportRows(blocks, ["sql"]), pyTopics: reportRows(blocks, ["python", "pandas", "numpy"]),
      // The one revision schedule (audit C-03, guest edit by C): the same items as /review, due first.
      revise: (await import("../lib/revisionList")).revisionList({ progress, index: data.index, exercises }, today, 20).map((r) => ({ title: r.title, reason: r.dueNow ? r.reason : `${r.reason}, due ${r.due}` })),
      mocks: [...(progress.mocks ?? [])].reverse().slice(0, 10).map((m) => ({ date: m.date.slice(0, 10), solved: m.solved, total: m.total })),
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    a.download = `dataforge-report-${today}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const stats = [
    { label: "Solved", value: `${solvedNums.size} / ${data.index.length}`, icon: Trophy, hint: "Includes solves imported from your repo" },
    { label: "Day streak", value: String(days), icon: Flame, hint: "One missed day does not break it" },
    { label: "Attempts", value: String(attempts), icon: Activity },
    { label: "Active days", value: String(progress.activeDays.length), icon: CalendarDays },
  ];

  return (
    <Container>
      <Seo title="Your SQL Practice Progress" description="Track solved SQL questions, streaks and revision progress. Stored only in your browser." path="/progress" noindex />
      <PageHeader eyebrow="You" title="Your progress" intro={profile ? "Synced to your account and saved in this browser. You can also export it." : "Saved in this browser — sign in to sync it across devices, or export it."} />

      <div data-help="progress-stats" className="stagger grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} hint={s.hint} />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ShareButton kind="progress" solved={solvedNums.size} total={data.index.length} streak={days} />
        <Link to="/review" className="text-sm font-semibold text-ink hover:underline">Open review queue →</Link>
      </div>

      <LearningAnalytics />

      <PracticeNext />

      {(progress.mocks?.length ?? 0) > 0 && (
        <section className="mt-12" aria-labelledby="mocks">
          <SectionHeader id="mocks" title="Mock interviews" action={<Link to="/mock-interview" className="text-sm font-medium text-ink hover:underline">Start another</Link>} />
          <Card pad="none" className="overflow-hidden">
          <ul className="divide-y divide-surface-border">
            {[...progress.mocks!].reverse().slice(0, 10).map((m) => (
              <li key={m.date} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-ink-muted">{new Date(m.date).toLocaleDateString()}</span>
                <span className="font-semibold text-ink">{m.solved}/{m.total}</span>
                <span className="text-ink-faint">{Math.round(m.usedSec / 60)} of {m.durationMin} min</span>
              </li>
            ))}
          </ul>
          </Card>
        </section>
      )}

      <section data-help="progress-mastery" className="mt-12" aria-labelledby="mastery">
        <SectionHeader id="mastery" title="Topic mastery"
          description="Six states, from not started to mastered, computed from your graded attempts. Reading a lesson never counts, and every row gives the reason for its state. The same model feeds the dashboard."
          action={<Button variant="secondary" onClick={downloadReport} disabled={!mounted || !model.ready || model.failed}><FileText className="h-4 w-4" aria-hidden /> Download report</Button>} />
        <TopicStrength model={model} all />
      </section>

      <section data-help="progress-backup" className="mt-12" aria-labelledby="backup">
      <SectionHeader id="backup" title="Back up your progress" />
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={download}>
          <Download className="h-4 w-4" aria-hidden /> Export
        </Button>
        <ImportProgress>
          <Upload className="h-4 w-4" aria-hidden /> Import
        </ImportProgress>
        <ResetProgress className="rounded px-3 py-2 text-sm font-semibold text-danger hover:bg-danger-dim">Reset</ResetProgress>
      </div>
      </section>
    </Container>
  );
}
