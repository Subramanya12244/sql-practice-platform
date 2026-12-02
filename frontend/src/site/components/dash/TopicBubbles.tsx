import { useRef } from "react";
import { Link } from "react-router-dom";
import { Bubble } from "../anim";
import { Card, SectionHeader } from "../ui";
import { SKILL_STATUS_LABEL, type SkillRow } from "../../lib/skills";
import { useReducedMotionGate } from "../../lib/anim/motionGate";
import { useFirstView } from "./useFirstView";
import { conceptBubbleSize, conceptKind, conceptPill, skillBubbleSize, skillKind, skillPill, type ConceptRow } from "./dashModel";
import "./dash.css";

function Cloud({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const gate = useReducedMotionGate();
  const phase = useFirstView(ref, gate.canAnimate);
  return <ul ref={ref} className="df-bubbles" aria-label={label} data-fv={phase}>{children}</ul>;
}

/**
 * Skill and topic bubbles. Each pill states its own progress ("SQL · 3/12"); hover, keyboard focus or a tap opens the detail
 * (status, what is done, where to practise next). A bigger bubble means further along. The cards above and below this one carry
 * the same numbers as bars and lists, so nothing here is only reachable by hovering. Rows come from lib/skills.ts and the
 * concept counts in dashModel.ts; no number is made up here.
 */
export function TopicBubbles({ skills, concepts }: { skills: SkillRow[]; concepts: ConceptRow[] }) {
  return (
    <Card as="section" aria-labelledby="topic-bubbles" data-help="learn-bubbles">
      <SectionHeader id="topic-bubbles" title="Skills and topics at a glance" description="Hover, focus or tap a bubble for its detail. A bigger bubble means further along." />
      <p className="mb-2 text-label uppercase text-ink-faint">Skills</p>
      <Cloud label="Skills">
        {skills.map((r, i) => (
          <li key={r.id} className="df-bubble-item" style={{ ["--df-i" as string]: Math.min(i, 12) }}>
            <Bubble kind={skillKind(r.id)} size={skillBubbleSize(r.status)} label={skillPill(r)}
              detail={
                <span className="df-bubble-detail">
                  <strong>{r.label}: {SKILL_STATUS_LABEL[r.status]}</strong>
                  {r.total > 0 ? `${r.done} of ${r.total} lessons completed${r.done ? ` · ${r.mastered} mastered` : ""}` : "No lessons yet"}
                  {r.practice ? ` · ${r.practice.value} of ${r.practice.max} ${r.practice.label}` : ""}
                  {r.onlyOnPath ? ` · part of the ${r.onlyOnPath} path` : ""}
                  {" "}<Link to={r.to}>Open {r.label}</Link>
                </span>
              } />
          </li>
        ))}
      </Cloud>
      <p className="mb-2 mt-5 text-label uppercase text-ink-faint">Concept areas</p>
      <Cloud label="Concept areas">
        {concepts.map((c, i) => (
          <li key={c.slug} className="df-bubble-item" style={{ ["--df-i" as string]: Math.min(i, 12) }}>
            <Bubble kind={conceptKind(c.group)} size={conceptBubbleSize(c)} label={conceptPill(c)}
              detail={
                <span className="df-bubble-detail">
                  <strong>{c.label}</strong>
                  {c.read} of {c.notes} notes read{c.questions ? ` · ${c.solved} of ${c.questions} questions solved` : ""}
                  {" "}<Link to={c.href}>Open {c.label}</Link>
                </span>
              } />
          </li>
        ))}
      </Cloud>
    </Card>
  );
}
