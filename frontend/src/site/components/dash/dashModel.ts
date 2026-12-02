/**
 * Pure helpers for the dashboard's topic and skill bubbles. They only arrange numbers the app already computes: skill rows come
 * from lib/skills.ts (`skillRows`, which uses lib/dailyProgress.ts mastery), concept rows count notes read and questions solved
 * with the same rule the Concept progress card has always used (`progress.read`, `progress.questions[n].solvedAt`).
 */
import { NOTE_CATEGORIES, type NoteMeta } from "../../lib/learning";
import type { SkillRow, SkillStatus } from "../../lib/skills";
import type { BubbleKind } from "../anim";

export interface ConceptRow { slug: string; label: string; group: "sql" | "de"; read: number; notes: number; solved: number; questions: number; href: string }

type ProgressLike = { read?: Record<string, unknown>; questions: Record<string | number, { solvedAt?: string } | undefined> };

export function conceptRows(notes: Pick<NoteMeta, "slug" | "category" | "questions">[], progress: ProgressLike): ConceptRow[] {
  return NOTE_CATEGORIES.map((c) => {
    const group = notes.filter((n) => n.category === c.slug);
    const qs = [...new Set(group.flatMap((n) => n.questions))];
    return {
      slug: c.slug, label: c.label, group: c.group,
      read: group.filter((n) => progress.read?.[n.slug]).length, notes: group.length,
      solved: qs.filter((q) => progress.questions[q]?.solvedAt).length, questions: qs.length,
      href: c.group === "de" ? `/data-engineering#${c.slug}` : `/notes#cat-${c.slug}`,
    };
  });
}

const SKILL_KIND: Record<string, BubbleKind> = {
  sql: "sql", python: "python", pandas: "python", statistics: "python",
  analysis: "neutral", engineering: "data-engineering", etl: "data-engineering", warehousing: "data-engineering", airflow: "data-engineering", spark: "data-engineering",
};
export const skillKind = (id: string): BubbleKind => SKILL_KIND[id] ?? "neutral";
export const conceptKind = (group: "sql" | "de"): BubbleKind => (group === "de" ? "data-engineering" : "sql");

/** A bubble is bigger the further along the skill is: mastered or completed large, in progress medium, not started small. */
export function skillBubbleSize(status: SkillStatus): "sm" | "md" | "lg" {
  return status === "mastered" || status === "completed" ? "lg" : status === "practicing" || status === "started" ? "md" : "sm";
}
export function conceptBubbleSize(row: Pick<ConceptRow, "read" | "notes">): "sm" | "md" | "lg" {
  if (row.notes === 0 || row.read === 0) return "sm";
  return row.read >= row.notes ? "lg" : "md";
}

/** The short text on the pill itself, so the state is readable without hover, focus or tap. */
export const skillPill = (r: Pick<SkillRow, "label" | "done" | "total">): string => (r.total > 0 ? `${r.label} · ${r.done}/${r.total}` : r.label);
export const conceptPill = (r: Pick<ConceptRow, "label" | "read" | "notes">): string => (r.notes > 0 ? `${r.label} · ${r.read}/${r.notes}` : r.label);
