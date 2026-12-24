import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { NAV_GROUPS } from "../lib/navigation";
import { CURRICULUM, PATHS } from "../lib/daily";
import { GOALS, firstStep, useLearnerGoal } from "../lib/learnerGoal";

/**
 * C-15: pages where the learner works (an editor with its results, a lesson, a lab). The full card would sit over the results or the
 * console, so there the welcome starts as a one-line strip under the header and opens only when asked.
 */
export const WORK_ROUTE = /^\/(questions\/[^/]+|practice\/python\/.+|daily\/(?:[a-z]+\/)?day\/|workspace|playground|lab\/(?:cases|debug)\/|lab\/pipeline|projects-lab\/|assessment|mock-interview|query-visualizer|scenarios\/|etl-builder|dag-simulator|schema-designer|dq-exercises|de-scenarios|debug-lab|data-quality|data-profiler)/;

/**
 * First-visit welcome: five short screens, as a card in the corner that never blocks the page.
 * Skip is always one click. It is shown once; Settings and Help Center can replay it.
 */
export default function Onboarding({ onSkip, onDone }: { onSkip: () => void; onDone: (next: "close" | "tour") => void }) {
  const [i, setI] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(() => !WORK_ROUTE.test(pathname));
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => setSlot(document.getElementById("df-onboarding-slot"));
    find();
    window.addEventListener("df-onboarding-slot", find);
    return () => window.removeEventListener("df-onboarding-slot", find);
  }, [pathname]);
  const [goal, setGoal] = useLearnerGoal();
  const step = firstStep(goal);
  const { totalDays, commonDays } = CURRICULUM.programme;
  const branchDays = totalDays - commonDays;

  const screens: { title: string; body: React.ReactNode }[] = [
    {
      title: "Welcome to DataForge",
      body: <p>Practise SQL, Python and data engineering on real data that runs in your browser. Nothing to install, and signing up is optional. This takes under a minute.</p>,
    },
    {
      title: "The main sections",
      body: (
        <ul className="space-y-1.5">
          {NAV_GROUPS.map((g) => <li key={g.id}><span className="font-semibold text-ink">{g.label}</span>{g.items?.[0]?.desc ? <span className="text-ink-muted"> · {g.items[0].desc}</span> : null}</li>)}
        </ul>
      ),
    },
    {
      title: "Learning paths",
      body: (
        <>
          <p>Daily Learning is a {totalDays}-day plan with one lesson a day. Everyone starts with a {commonDays}-day common core, then picks a path for the last {branchDays} days:</p>
          <ul className="mt-2 space-y-1.5">
            {PATHS.map((p) => <li key={p.id}><span className="font-semibold text-ink">{p.title}</span><span className="text-ink-muted"> · {p.summary}</span></li>)}
          </ul>
        </>
      ),
    },
    {
      title: "Where to start",
      body: (
        <>
          <p>What are you aiming for? It only sets your recommended first step; every page stays open.</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Your goal">
            {GOALS.map((g) => (
              <button key={g.id} type="button" aria-pressed={goal === g.id} onClick={() => setGoal(goal === g.id ? null : g.id)}
                className={`chamfer chamfer-sm chamfer-edge min-h-[36px] border px-2.5 text-xs font-medium [--edge:var(--color-border-strong)] ${goal === g.id ? "border-ink bg-ink text-surface" : "border-[color:var(--color-border-strong)] text-ink hover:bg-hover/5"}`}>
                {g.label}
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-1.5">
            <li><Link className="font-semibold text-ink underline underline-offset-2" to={step.href} onClick={() => onDone("close")}>First step: {step.title}</Link></li>
            <li><Link className="font-semibold text-ink hover:underline" to="/questions" onClick={() => onDone("close")}>SQL practice</Link><span className="text-ink-muted"> · graded questions, filter by Easy</span></li>
            <li><Link className="font-semibold text-ink hover:underline" to="/playground" onClick={() => onDone("close")}>SQL playground</Link><span className="text-ink-muted"> · run any query freely</span></li>
          </ul>
          <p className="mt-2 text-ink-muted">Read the problem, write your answer, run it, then submit.</p>
        </>
      ),
    },
    {
      title: "How progress is tracked",
      body: <p>Solved questions, attempts, daily activity and study time are saved automatically in this browser. Sign in to keep them with an account too. Click <span className="font-semibold text-ink">Help</span> on any page for a guide to that page, or press <kbd className="rounded border border-surface-border px-1 font-mono text-xs">?</kbd>.</p>,
    },
  ];
  const s = screens[i];
  const last = i === screens.length - 1;

  // The card takes focus when it appears and nothing "opened" it, so on dismissal focus would drop to <body> (a keyboard user loses
  // their place). Give it back to whatever had it, else to the page's main region. Does nothing if focus already went elsewhere.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    return () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const target = before?.isConnected ? before : document.querySelector<HTMLElement>("main");
      target?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => { if (expanded) card.current?.focus({ preventScroll: true }); }, [i, expanded]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && card.current?.contains(document.activeElement)) { e.preventDefault(); onSkip(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onSkip]);

  // C-15: on a work page the welcome waits as a one-line strip in the bottom-left corner (over the problem text, never over the
  // results, console or tests on the right and below), and opens only when asked.
  // S12 (A, guest edit): a page that offers an in-flow slot (the SQL IDE, components/sql-ide/OnboardingSlot.tsx) gets the strip there,
  // so it never covers the editor, the visualizer or the problem text; elsewhere it stays in the corner.
  if (!expanded) {
    const strip = (
      <div role="region" aria-label="Welcome" data-onboarding="" data-onboarding-compact=""
        className={`chamfer chamfer-sm chamfer-edge flex items-center gap-2 border border-[color:var(--color-border-strong)] bg-surface-raised py-1.5 pl-3 pr-1.5 text-sm text-ink [--edge:var(--color-border-strong)] ${slot ? "w-fit max-w-full" : "fixed bottom-3 left-3 z-[55] max-w-[calc(100vw-1.5rem)] shadow-soft"}`}>
        <span className="font-mono text-xs text-ink-muted">New here?</span>
        <button type="button" onClick={() => setExpanded(true)} className="min-h-[36px] px-2 font-semibold text-ink underline underline-offset-2">Open the 1-minute welcome</button>
        <button type="button" onClick={onSkip} aria-label="Skip welcome" className="p-2 text-ink-faint hover:text-ink"><X className="h-4 w-4" aria-hidden /></button>
      </div>
    );
    return slot ? createPortal(strip, slot) : strip;
  }

  // R11: on a page with an in-flow slot (the question page's IDE) the opened card goes there too, above the panes, so at laptop
  // widths it never sits over the Visualize tab, the editor's buttons or the results. Elsewhere it is the corner card.
  const placement = slot
    ? "relative mb-2 w-full max-w-xl"
    : "fixed inset-x-3 bottom-3 z-[55] max-h-[80vh] overflow-y-auto shadow-soft sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[380px]";
  const full = (
    <div
      ref={card}
      role="dialog"
      aria-modal="false"
      aria-labelledby="onboarding-title"
      tabIndex={-1}
      data-onboarding=""
      data-onboarding-inflow={slot ? "" : undefined}
      className={`${placement} animate-scale-in border border-surface-border bg-surface-raised p-4 text-sm leading-relaxed text-ink outline-none`}
    >
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold font-mono uppercase tracking-wider text-ink-muted">Welcome · {i + 1} of {screens.length}</p>
        <button type="button" onClick={onSkip} aria-label="Skip welcome" className="ml-auto p-1 text-ink-faint hover:text-ink"><X className="h-4 w-4" aria-hidden /></button>
      </div>
      <h2 id="onboarding-title" className="mt-2 font-display text-lg font-bold text-ink">{s.title}</h2>
      <div className="mt-2 text-ink-muted">{s.body}</div>
      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={onSkip} className="min-h-[36px] px-2 py-1.5 text-xs font-medium text-ink-faint hover:text-ink">Skip</button>
        <span className="ml-auto flex gap-2">
          {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="inline-flex min-h-[36px] items-center gap-1 border border-[color:var(--color-border-strong)] px-3 text-ink-muted hover:text-ink"><ChevronLeft className="h-4 w-4" aria-hidden /> Back</button>}
          {last ? (
            <>
              <button type="button" onClick={() => onDone("close")} className="min-h-[36px] border border-[color:var(--color-border-strong)] px-3 text-ink-muted hover:text-ink">Done</button>
              <button type="button" onClick={() => onDone("tour")} className="min-h-[36px] chamfer chamfer-sm bg-ink px-3 font-semibold text-surface hover:bg-ink/85">Take the tour</button>
            </>
          ) : (
            <button type="button" onClick={() => setI(i + 1)} className="inline-flex min-h-[36px] items-center gap-1 chamfer chamfer-sm bg-ink px-3 font-semibold text-surface hover:bg-ink/85">Next <ChevronRight className="h-4 w-4" aria-hidden /></button>
          )}
        </span>
      </div>
    </div>
  );
  return slot ? createPortal(full, slot) : full;
}
