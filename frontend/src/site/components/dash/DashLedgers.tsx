import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { HeatBar, HeatGlyph, RowCount, Rule, SchemaEyebrow } from "../ledger";
import { SKILL_STATUS_LABEL, type SkillRow } from "../../lib/skills";
import type { NextAction, ProjectActivity, RevisionSummary } from "../../lib/dashboardModel";
import { skillStep, SKILL_STEPS, type ConceptRow } from "./dashModel";
import "./dash.css";

/** A section of the sheet: a heavy rule, a heading line, an optional note, then ruled rows. No box. */
export function Sheet({ id, title, aside, note, help, children, className = "" }: { id: string; title: string; aside?: ReactNode; note?: ReactNode; help?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} data-help={help} className={`df-sheet ${className}`}>
      <Rule weight="heavy" />
      <div className="df-sheet__head">
        <h2 id={id} className="df-sheet__title">{title}</h2>
        {aside}
      </div>
      {note && <p className="df-sheet__note">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const asideLink = "font-mono text-xs font-semibold text-ink underline underline-offset-4 hover:text-ink-muted";

// ── Next actions: the first is one wide line, the rest are ruled rows ───────────────────────────────────────────────────
export function NextActions({ actions }: { actions: NextAction[] }) {
  return (
    <Sheet id="next-actions" title="What to do next" help="learn-next" note="From your lessons, revision, mistakes and projects. Each line says which fact it comes from.">
      <ol className="df-rows">
        {actions.map((a, i) => (
          <li key={a.id}>
            {i === 0 ? (
              <Link to={a.to} className="df-nextline focus-visible:outline-offset-4">
                <span className="min-w-0">
                  <span className="df-readout__key block" aria-hidden="true">next.{a.kind}  action</span>
                  <span className="df-nextline__title mt-1 block">{a.title}</span>
                  <span className="mt-1 block text-sm text-ink-muted">{a.detail}</span>
                </span>
                <span className="df-nextline__go chamfer chamfer-sm" aria-hidden="true">Go <ArrowRight className="h-4 w-4" /></span>
              </Link>
            ) : (
              <Link to={a.to} className="df-linkrow focus-visible:outline-offset-4">
                <span className="df-linkrow__title">{a.title}</span>
                <span className="df-linkrow__aside" aria-hidden="true">{a.kind} →</span>
                <span className="df-linkrow__sub">{a.detail}</span>
              </Link>
            )}
          </li>
        ))}
      </ol>
      <RowCount className="mt-2" count={actions.length} noun="action" />
    </Sheet>
  );
}

// ── Skill mastery: a ledger of rows ────────────────────────────────────────────────────────────────────────────────────
export function SkillLedger({ rows }: { rows: SkillRow[] }) {
  return (
    <Sheet id="skill-mastery" title="Skill mastery" help="learn-skills" aside={<SchemaEyebrow table="skills" column="status" type="text" />}
      note="From completed lessons and graded practice. Nothing is shown that you have not done.">
      <ul className="df-rows">
        {rows.map((r) => (
          <li key={r.id} className="df-row df-skill">
            <Link to={r.to} className="font-semibold text-ink underline-offset-4 hover:underline">{r.label}</Link>
            <span className="df-status"><HeatGlyph level={skillStep(r.status)} max={SKILL_STEPS.length - 1} label={`${r.label} mastery step`} /><span>{SKILL_STATUS_LABEL[r.status]}</span></span>
            <HeatBar value={r.done} max={r.total || 1} label={`${r.label}: lessons completed`} showValue valueText={`${r.done}/${r.total}`} />
            <p className="df-detail">
              {r.total > 0 ? `${r.done} of ${r.total} lessons completed${r.done ? ` · ${r.mastered} mastered` : ""}` : "No lessons yet"}
              {r.practice ? ` · ${r.practice.value} of ${r.practice.max} ${r.practice.label}` : ""}
              {r.onlyOnPath ? ` · part of the ${r.onlyOnPath} path` : ""}
            </p>
          </li>
        ))}
      </ul>
      <RowCount className="mt-2" count={rows.length} noun="skill" />
      <p className="mt-3 max-w-3xl text-xs leading-relaxed text-ink-faint">
        {SKILL_STEPS.map((s) => SKILL_STATUS_LABEL[s]).join(" → ")}. The bar is lessons completed and its four ticks are quarters. Completed means every lesson of the skill is done. Mastered also needs a knowledge check of 80% or more, the independent exercises passed and the revision task done.
      </p>
    </Sheet>
  );
}

// ── Revision and mistakes ──────────────────────────────────────────────────────────────────────────────────────────────
function Group({ title, children, count, noun }: { title: string; children: ReactNode; count?: number; noun?: string }) {
  return (
    <div className="min-w-0">
      <p className="df-readout__key">{title}</p>
      <div className="mt-1">{children}</div>
      {count !== undefined && <RowCount className="mt-1" count={count} noun={noun} />}
    </div>
  );
}

export function RevisionLedger({ summary }: { summary: RevisionSummary }) {
  const { pending, repeated, weakTopics, corrected } = summary;
  const nothing = pending.total === 0 && repeated.length === 0 && weakTopics.length === 0 && corrected.length === 0;
  return (
    <Sheet id="revision-mistakes" title="Revision and mistakes" help="learn-revision" aside={<Link to="/mistakes" className={asideLink}>Mistake notebook</Link>}>
      {nothing ? (
        <div>
          <p className="font-semibold text-ink">Nothing to revise yet</p>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">Solved questions, lessons and flashcards come back here on a spaced schedule, and mistakes you make are collected for you.</p>
          <RowCount className="mt-2" count={0} />
        </div>
      ) : (
        <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Group title="revision.pending  count" count={3} noun="queue">
            {pending.total === 0 ? <p className="text-sm text-ink-muted">Nothing due.</p> : (
              <ul className="df-rows">
                {([["Questions", pending.questions, "/review"], ["Flashcards", pending.cards, "/flashcards"], ["Lessons", pending.lessons, "/daily"]] as const).map(([label, n, to]) => (
                  <li key={label}><Link to={to} className="df-linkrow"><span className="df-linkrow__title">{label}</span><span className="df-linkrow__aside text-base text-ink">{n}</span></Link></li>
                ))}
              </ul>
            )}
          </Group>
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Group title="mistakes.repeated  count" count={repeated.length} noun="pattern">
              {repeated.length === 0 ? <p className="text-sm text-ink-muted">No pattern yet.</p> : (
                <ul className="df-rows">{repeated.map((m) => <li key={`${m.kind}-${m.category}`} className="df-linkrow"><span className="df-linkrow__title font-medium">{m.label}</span><span className="df-linkrow__aside">{m.count}× on {m.questions} challenges</span></li>)}</ul>
              )}
            </Group>
            <Group title="topics.open  count" count={weakTopics.length} noun="topic">
              {weakTopics.length === 0 ? <p className="text-sm text-ink-muted">None open.</p> : (
                <ul className="df-rows">{weakTopics.map((t) => <li key={t.topic} className="df-linkrow"><span className="df-linkrow__title font-medium">{t.label}</span><span className="df-linkrow__aside">{t.open} open</span></li>)}</ul>
              )}
            </Group>
            <Group title="mistakes.corrected  recent" count={corrected.length} noun="row">
              {corrected.length === 0 ? <p className="text-sm text-ink-muted">Nothing corrected yet.</p> : (
                <ul className="df-rows">{corrected.map((r) => <li key={r.ref}><Link to={r.path} className="df-linkrow"><span className="df-linkrow__title font-medium">{r.title}</span></Link></li>)}</ul>
              )}
            </Group>
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ── Projects ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export function ProjectsLedger({ activity }: { activity: ProjectActivity }) {
  const rows = activity.current.length + Math.min(2, activity.completed.length) + (activity.current.length === 0 && activity.next ? 1 : 0);
  return (
    <Sheet id="project-activity" title="Projects" help="learn-projects" aside={<Link to="/projects-lab" className={asideLink}>All</Link>} note={`${activity.completed.length} of ${activity.total} completed`}>
      {activity.current.length === 0 && !activity.next && activity.completed.length === 0 ? (
        <p className="text-sm text-ink-muted">Guided projects appear here as you start them.</p>
      ) : (
        <ul className="df-rows">
          {activity.current.slice(0, 2).map((r) => (
            <li key={r.meta.slug}>
              <Link to={`/projects-lab/${r.meta.slug}`} className="df-linkrow">
                <span className="df-linkrow__title">{r.meta.title}</span>
                <span className="df-linkrow__aside">{r.status}</span>
                {r.total > 0 && <span className="df-linkrow__sub"><HeatBar className="my-1" value={r.passed} max={r.total} label={`${r.meta.title}: checks passed`} showValue valueText={`${r.passed}/${r.total}`} />{r.passed} of {r.total} automated checks passed</span>}
              </Link>
            </li>
          ))}
          {activity.current.length === 0 && activity.next && (
            <li>
              <Link to={`/projects-lab/${activity.next.slug}`} className="df-linkrow">
                <span className="df-linkrow__title">{activity.next.title}</span>
                <span className="df-linkrow__aside">suggested next</span>
                <span className="df-linkrow__sub">{activity.next.level} · checked automatically</span>
              </Link>
            </li>
          )}
          {activity.completed.slice(0, 2).map((r) => (
            <li key={r.meta.slug}><Link to={`/projects-lab/${r.meta.slug}`} className="df-linkrow"><span className="df-linkrow__title">{r.meta.title}</span><span className="df-linkrow__aside">completed ✓</span></Link></li>
          ))}
        </ul>
      )}
      <RowCount className="mt-2" count={rows} />
    </Sheet>
  );
}

// ── Plain ruled lists ──────────────────────────────────────────────────────────────────────────────────────────────────
export interface LinkItem { key: string; to: string; title: string; aside?: string; sub?: string }

export function LinkList({ id, title, items, empty, help, aside, className = "", noun = "row" }: { id: string; title: string; items: LinkItem[]; empty: ReactNode; help?: string; aside?: ReactNode; className?: string; noun?: string }) {
  return (
    <Sheet id={id} title={title} help={help} aside={aside} className={className}>
      {items.length ? (
        <ul className="df-rows">
          {items.map((i) => (
            <li key={i.key}>
              <Link to={i.to} className="df-linkrow">
                <span className="df-linkrow__title">{i.title}</span>
                {i.aside && <span className="df-linkrow__aside">{i.aside}</span>}
                {i.sub && <span className="df-linkrow__sub">{i.sub}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-ink-muted">{empty}</p>}
      <RowCount className="mt-2" count={items.length} noun={noun} />
    </Sheet>
  );
}

// ── Missions ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export function MissionLedger({ missions, mounted, note, aside }: { missions: { id: string; label: string; value: number; target: number; xp: number; done: boolean }[]; mounted: boolean; note: string; aside: ReactNode }) {
  return (
    <Sheet id="daily-missions" title="Daily missions" note={note} aside={aside}>
      <ul className="df-rows">
        {missions.map((m) => (
          <li key={m.id} className="df-row">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={m.done ? "font-medium text-success" : "text-ink"}>{m.done ? <><span aria-hidden="true">✓ </span><span className="sr-only">Done: </span></> : null}{m.label}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-muted">{mounted ? m.value : 0}/{m.target} · +{m.xp}</span>
            </div>
            <HeatBar className="mt-2" value={mounted ? m.value : 0} max={m.target} label={m.label} />
          </li>
        ))}
      </ul>
      <RowCount className="mt-2" count={missions.length} noun="mission" />
    </Sheet>
  );
}

// ── Concept progress ───────────────────────────────────────────────────────────────────────────────────────────────────
export function ConceptLedger({ concepts, mounted }: { concepts: ConceptRow[]; mounted: boolean }) {
  return (
    <Sheet id="concept-progress" title="Concept progress" note="Notes read and questions solved per area" aside={<SchemaEyebrow table="notes" column="read" type="int" />}>
      <ul className="df-rows grid gap-x-12 md:grid-cols-2">
        {concepts.map((c) => (
          <li key={c.slug} className="df-row">
            <div className="df-concept">
              <Link to={c.href} className="min-w-0 truncate text-sm font-medium text-ink underline-offset-4 hover:underline">{c.label}</Link>
              <HeatBar value={mounted ? c.read : 0} max={c.notes || 1} label={`${c.label} notes read`} />
              <span className="df-concept__meta">{mounted ? c.read : 0}/{c.notes} notes{c.questions ? ` · ${mounted ? c.solved : 0}/${c.questions} questions` : ""}</span>
            </div>
          </li>
        ))}
      </ul>
      <RowCount className="mt-2" count={concepts.length} noun="area" />
    </Sheet>
  );
}

// ── Study modules: an index, not tiles ─────────────────────────────────────────────────────────────────────────────────
export function ModulesIndex({ modules }: { modules: { to: string; label: string; desc: string }[] }) {
  return (
    <Sheet id="modules" title="Study modules" help="learn-modules">
      <ul className="df-rows grid gap-x-12 md:grid-cols-2">
        {modules.map((m) => (
          <li key={m.to}><Link to={m.to} className="df-linkrow"><span className="df-linkrow__title">{m.label}</span><span className="df-linkrow__aside" aria-hidden="true">→</span><span className="df-linkrow__sub">{m.desc}</span></Link></li>
        ))}
      </ul>
      <RowCount className="mt-2" count={modules.length} noun="module" />
    </Sheet>
  );
}

/** Difficulty as a three-step glyph with its word. */
export const DIFF_STEP: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
export function DiffMark({ level }: { level: string }) {
  return <HeatGlyph level={DIFF_STEP[level] ?? 0} max={3} label={level} showLabel />;
}
