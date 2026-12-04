import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { HeatBar, HeatGlyph, RowCount, Rule, SchemaEyebrow } from "../ledger";
import { SKILL_STATUS_LABEL, type SkillRow } from "../../lib/skills";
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

// ── Skill mastery: a ledger of rows ────────────────────────────────────────────────────────────────────────────────────
export function SkillLedger({ rows }: { rows: SkillRow[] }) {
  return (
    <Sheet id="skill-mastery" title="Skill mastery" help="learn-skills" aside={<SchemaEyebrow table="skills" column="status" type="text" />}
      note="Daily Learning lesson progress by skill. Topic mastery, from graded attempts, is under What you have learned.">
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
// ── Group: a captioned block inside a sheet ──
export function Group({ title, children, count, noun }: { title: string; children: ReactNode; count?: number; noun?: string }) {
  return (
    <div className="min-w-0">
      <p className="df-readout__key">{title}</p>
      <div className="mt-1">{children}</div>
      {count !== undefined && <RowCount className="mt-1" count={count} noun={noun} />}
    </div>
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

/** What a learner-model sheet shows until the browser has computed the model: a fixed-height ruled body (screen readers hear one line). */
export function Waiting({ kind }: { kind: "learned" | "struggling" | "next" }) {
  return (
    <div className={`df-ph df-ph--${kind}`} aria-busy="true">
      <p className="sr-only">Reading your progress.</p>
      {[0, 1, 2].map((i) => <div key={i} className="df-ph__row" aria-hidden="true" />)}
    </div>
  );
}
