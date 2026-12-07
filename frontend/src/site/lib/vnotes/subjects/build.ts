/**
 * Subject notes (Agent B): one overview note per subject (sql, python, pandas, numpy, data-engineering), built from the real
 * catalogue. Pure: the provider injects the catalogue; every count is computed here from it, never typed.
 */
import type { BulletsBlock, MindmapBlock, NoteBlock, NoteSection, NoteSubject, RelatedLink, StepsBlock, TableBlock, Tone, VisualNote } from "../types";
import { noteId } from "../types";

export interface SubjectQuestion { number: number; slug: string; title: string; topic: string; topicLabel: string; difficulty: string; concepts: string[] }
export interface SubjectTopic { slug: string; label: string; folder: string; questions: number[] }
export interface SubjectExercise { slug: string; title: string; difficulty: string; category: string; topic: string; skill: string; concepts: string[]; code: string; stage: number }
export interface SubjectGuide { slug: string; title: string; questions: number[] }
export interface SubjectTheoryNote { slug: string; title: string; category: string; questions: number[] }
export interface SubjectPhase { id: string; title: string; firstDay: number; lastDay: number; summary: string }
export interface SubjectPath { id: string; title: string; subject: string; phases: SubjectPhase[]; noteCategories: string[]; practice: { label: string; to: string; desc: string }[] }

export interface SubjectCatalog {
  questions: SubjectQuestion[];
  topics: SubjectTopic[];
  /** All Python exercises with their visual-notes subject (C's pySubjectOf) already applied. */
  exercises: (SubjectExercise & { subject: NoteSubject })[];
  guides: SubjectGuide[];
  notes: SubjectTheoryNote[];
  paths: SubjectPath[];
  /** Python stage names (PY_STAGES), keyed by stage number. */
  stages: Record<number, string>;
  /** Python practice categories (PY_CATEGORIES). */
  categories: { slug: string; label: string; short: string }[];
  /** Python skill labels (PY_SKILLS). */
  skills: Record<string, string>;
  /** Theory-note category labels (NOTE_CATEGORIES). */
  noteCategoryLabels: Record<string, string>;
}

export const SUBJECT_IDS: NoteSubject[] = ["sql", "python", "pandas", "numpy", "data-engineering"];
export const SUBJECT_TITLE: Record<NoteSubject, string> = { sql: "SQL", python: "Python", pandas: "Pandas", numpy: "NumPy", "data-engineering": "Data engineering" };

const DIFFS = ["Easy", "Medium", "Hard"] as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pad = (n: number) => String(n).padStart(2, "0");

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) m.set(key(it), (m.get(key(it)) ?? 0) + 1);
  return m;
}
const topN = (m: Map<string, number>, n: number) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
/**
 * Mind-map branch colour follows the ink meaning (ink.ts), never the branch position: SQL joins are definition blue, CTEs,
 * subqueries, window functions and set operators are advanced purple, everything else stays graphite.
 */
const sqlTopicTone = (slug: string): Tone | undefined =>
  /join/.test(slug) ? "definition" : /(window|cte|subquer|set-operator|recursive)/.test(slug) ? "advanced" : undefined;

function diffTable(groups: { label: string; items: { difficulty: string }[] }[], first: string): TableBlock {
  return {
    type: "table",
    columns: [first, "problems", ...DIFFS],
    rows: groups.map((g) => [g.label, g.items.length, ...DIFFS.map((d) => g.items.filter((x) => x.difficulty === d).length)]),
    caption: `Counted from the catalogue: ${plural(groups.reduce((a, g) => a + g.items.length, 0), "problem")}.`,
  };
}

function pathSteps(path: SubjectPath | undefined, phaseIds?: string[]): StepsBlock | null {
  if (!path) return null;
  const phases = phaseIds ? path.phases.filter((p) => phaseIds.includes(p.id)) : path.phases;
  if (!phases.length) return null;
  return { type: "steps", items: phases.map((p) => ({ title: `${p.title} (days ${p.firstDay}–${p.lastDay})`, md: p.summary })) };
}

interface Draft {
  subject: NoteSubject;
  summary: string;
  mindmap: MindmapBlock;
  practise: NoteBlock[];
  concepts: NoteBlock[];
  order: NoteBlock[];
  problems: NoteBlock[];
  pages: NoteBlock[];
  extra?: NoteSection[];
  related: RelatedLink[];
  checks: string[];
  tags: string[];
  pathId?: string;
}

const probLink = (kind: "sql" | "python", slug: string, label: string): RelatedLink => ({ kind: "problem", id: noteId(kind, slug), href: `/visual-notes/${kind}/${slug}`, label });
const qLabel = (q: SubjectQuestion) => `Q${pad(q.number)} ${q.title}`;
const exLabel = (e: SubjectExercise) => `${e.code ? `${e.code} ` : ""}${e.title}`;

function sqlDraft(c: SubjectCatalog): Draft {
  const qs = [...c.questions].sort((a, b) => a.number - b.number);
  const byTopic = c.topics.map((t) => ({ topic: t, items: qs.filter((q) => q.topic === t.slug) })).filter((g) => g.items.length);
  const conceptCounts = countBy(qs.flatMap((q) => q.concepts), (x) => x);
  const path = c.paths.find((p) => p.id === "sql-developer");
  const guideHits = c.guides
    .map((g) => ({ g, hits: g.questions.filter((n) => qs.some((q) => q.number === n)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.g.title.localeCompare(b.g.title));
  const sqlNotes = c.notes.filter((n) => (path?.noteCategories ?? []).includes(n.category));
  const related: RelatedLink[] = [
    { kind: "dataset", id: noteId("dataset", "northwind"), href: "/visual-notes/dataset/northwind", label: "Northwind dataset note" },
    ...qs.map((q) => probLink("sql", q.slug, qLabel(q))),
    ...guideHits.map(({ g }): RelatedLink => ({ kind: "concept", href: `/concepts/${g.slug}`, label: g.title })),
  ];
  if (path) related.push({ kind: "lesson", href: `/learn/path/${path.id}`, label: `${path.title} learning path` });
  return {
    subject: "sql",
    summary: `${plural(qs.length, "SQL practice question")} in ${plural(byTopic.length, "topic")} on the Northwind database, with their visual notes and concept guides.`,
    mindmap: {
      type: "mindmap", center: "SQL",
      branches: byTopic.map((g) => ({
        label: `${g.topic.label} (${g.items.length})`,
        tone: sqlTopicTone(g.topic.slug),
        children: topN(countBy(g.items.flatMap((q) => q.concepts), (x) => x), 3).map(([k]) => k),
      })),
      caption: "Every practice topic with its question count; under each, the concepts its questions use most.",
    },
    practise: [
      { type: "prose", md: `All ${qs.length} questions run on the Northwind database in your browser and are graded on the real result. [Northwind dataset note](/visual-notes/dataset/northwind)` },
      diffTable(byTopic.map((g) => ({ label: g.topic.label, items: g.items })), "topic"),
    ],
    concepts: [{
      type: "bullets", style: "dot", tone: "definition",
      items: topN(conceptCounts, 12).map(([k, n]) => `**${k}**: used in ${plural(n, "question")}`),
    }],
    order: [
      { type: "prose", md: "The practice topics are numbered in this order (from the question bank's folders):" },
      { type: "steps", items: [...byTopic].sort((a, b) => a.topic.folder.localeCompare(b.topic.folder)).map((g) => ({ title: g.topic.label, md: plural(g.items.length, "question") })) },
      ...(pathSteps(path) ? [{ type: "prose", md: `In the [${path!.title} path](/learn/path/${path!.id}) the daily lessons come in this order:` } as NoteBlock, pathSteps(path)!] : []),
    ],
    problems: byTopic.map((g): BulletsBlock => ({
      type: "bullets", style: "arrow",
      items: [`**${g.topic.label}** (${g.items.length})`, ...g.items.map((q) => `[${qLabel(q)}](/visual-notes/sql/${q.slug}) · ${q.difficulty}`)],
    })),
    pages: [
      { type: "bullets", style: "arrow", items: guideHits.map(({ g, hits }) => `[${g.title}](/concepts/${g.slug}): linked from ${plural(hits, "question")}`) },
      ...(sqlNotes.length ? [{ type: "bullets", style: "dot", items: topN(countBy(sqlNotes, (n) => n.category), 20).map(([cat, n]) => `${c.noteCategoryLabels[cat] ?? cat}: ${plural(n, "theory note")}`) } as NoteBlock] : []),
    ],
    related,
    checks: [
      `question and topic counts computed from public/data/index.json and topics.json (${qs.length} questions)`,
      `concept guides selected by the question numbers in their front matter (${guideHits.length} guides)`,
    ],
    tags: ["sql", ...byTopic.map((g) => g.topic.label)],
    pathId: path?.id,
  };
}

function pyLikeDraft(c: SubjectCatalog, subject: Exclude<NoteSubject, "sql">): Draft {
  const ex = c.exercises.filter((e) => e.subject === subject).sort((a, b) => a.stage - b.stage || DIFFS.indexOf(a.difficulty as never) - DIFFS.indexOf(b.difficulty as never) || a.title.localeCompare(b.title));
  const title = SUBJECT_TITLE[subject];
  const theory = (slug: string) => c.notes.find((n) => n.slug === slug);
  const related: RelatedLink[] = ex.map((e) => probLink("python", e.slug, exLabel(e)));
  const checks = [`${plural(ex.length, "exercise")} from src/site/content/python/*.md front matter, subject by pySubjectOf (slug prefix, then category)`];
  const pathFor = c.paths.find((p) => p.id === (subject === "data-engineering" ? "data-engineer" : "python-for-data"));
  const skillGroups = topN(countBy(ex, (e) => e.skill || "other"), 20);
  const sk = (s: string) => c.skills[s] ?? s;
  const conceptCounts = countBy(ex.flatMap((e) => e.concepts), (x) => x);
  const problemsBy = (groups: [string, SubjectExercise[]][]): NoteBlock[] =>
    groups.map(([label, items]) => ({ type: "bullets", style: "arrow", items: [`**${label}** (${items.length})`, ...items.map((e) => `[${exLabel(e)}](/visual-notes/python/${e.slug}) · ${e.difficulty}`)] }));

  let mindmap: MindmapBlock;
  let practiseGroups: { label: string; items: SubjectExercise[] }[];
  let problems: NoteBlock[];
  const pageSlugs = new Set<string>();
  let extraPages: NoteBlock[] = [];
  const order: NoteBlock[] = [];

  if (subject === "python") {
    const cats = c.categories.map((k) => ({ k, items: ex.filter((e) => e.category === k.slug) })).filter((g) => g.items.length);
    mindmap = {
      type: "mindmap", center: title,
      branches: cats.map((g) => ({
        label: `${g.k.short} (${g.items.length})`,
        children: topN(countBy(g.items, (e) => e.topic), 3).map(([t]) => theory(t)?.title ?? t),
      })),
      caption: "Practice categories with their exercise counts; under each, the topics it covers most.",
    };
    practiseGroups = cats.map((g) => ({ label: g.k.label, items: g.items }));
    problems = problemsBy(cats.map((g) => [g.k.short, g.items]));
    for (const e of ex) pageSlugs.add(e.topic);
    const stages = topN(countBy(ex, (e) => String(e.stage)), 99).sort((a, b) => Number(a[0]) - Number(b[0]));
    order.push({ type: "prose", md: "Exercises follow the 14-stage order used by Previous/Next on the practice pages:" });
    order.push({ type: "steps", items: stages.map(([s, n]) => ({ title: `Stage ${s}: ${c.stages[Number(s)] ?? ""}`.trim(), md: plural(n, "exercise") })) });
    const steps = pathSteps(pathFor, ["python-fundamentals", "python-intermediate", "python-testing"]);
    if (steps && pathFor) order.push({ type: "prose", md: `Daily lessons in the [${pathFor.title} path](/learn/path/${pathFor.id}):` }, steps);
  } else if (subject === "data-engineering") {
    mindmap = {
      type: "mindmap", center: title,
      branches: [
        ...skillGroups.map(([skill, n]) => ({ label: `${sk(skill)} (${n})`, children: ex.filter((e) => (e.skill || "other") === skill).slice(0, 3).map((e) => e.title) })),
      ],
      caption: "ETL exercises grouped by the data-engineering skill they practise.",
    };
    practiseGroups = skillGroups.map(([skill]) => ({ label: sk(skill), items: ex.filter((e) => (e.skill || "other") === skill) }));
    problems = problemsBy(skillGroups.map(([skill]) => [sk(skill), ex.filter((e) => (e.skill || "other") === skill)]));
    const cats = pathFor?.noteCategories ?? [];
    const deNotes = c.notes.filter((n) => cats.includes(n.category));
    extraPages = [{
      type: "bullets", style: "dot",
      items: cats.map((cat) => [cat, deNotes.filter((n) => n.category === cat)] as const).filter(([, l]) => l.length).map(([cat, l]) => `**${c.noteCategoryLabels[cat] ?? cat}**: ${l.map((n) => `[${n.title}](/notes/${n.slug})`).join(", ")}`),
    }];
    for (const e of ex) pageSlugs.add(e.topic);
    const steps = pathSteps(pathFor);
    if (steps && pathFor) order.push({ type: "prose", md: `The [${pathFor.title} path](/learn/path/${pathFor.id}) runs through these phases:` }, steps);
    const related2 = c.exercises.filter((e) => e.subject === "python" && (e.category === "files" || e.category === "processing"));
    order.push({ type: "callout", tone: "tip", md: `Python practice also trains pipeline skills: ${plural(related2.filter((e) => e.category === "files").length, "file-handling exercise")} and ${plural(related2.filter((e) => e.category === "processing").length, "processing exercise")} are in the [Python subject note](/visual-notes/subject/python).` });
    checks.push(`theory notes counted from the data-engineer path note categories (${deNotes.length} notes)`);
    for (const p of pathFor?.practice ?? []) related.push({ kind: "lesson", href: p.to, label: p.label });
  } else {
    // pandas / numpy
    mindmap = {
      type: "mindmap", center: title,
      branches: skillGroups.map(([skill, n]) => ({ label: `${sk(skill)} (${n})`, children: ex.filter((e) => (e.skill || "other") === skill).map((e) => e.title) })),
      caption: `${title} exercises grouped by the skill they practise.`,
    };
    practiseGroups = skillGroups.map(([skill]) => ({ label: sk(skill), items: ex.filter((e) => (e.skill || "other") === skill) }));
    problems = problemsBy([[title, ex]]);
    pageSlugs.add(subject === "pandas" ? "python-pandas" : "python-numpy");
    const steps = pathSteps(pathFor, [subject]);
    if (steps && pathFor) order.push({ type: "prose", md: `${title} is a phase of the [${pathFor.title} path](/learn/path/${pathFor.id}):` }, steps);
    order.push({ type: "prose", md: "Exercises in the practice order (stage, then difficulty):" });
    order.push({ type: "steps", items: ex.map((e) => ({ title: exLabel(e), md: `${e.difficulty} · stage ${e.stage}` })) });
  }

  const pages = [...pageSlugs].map((s) => theory(s)).filter((n): n is SubjectTheoryNote => !!n).sort((a, b) => a.title.localeCompare(b.title));
  for (const n of pages) related.push({ kind: "concept", href: `/notes/${n.slug}`, label: n.title });
  if (subject === "pandas" && c.guides.some((g) => g.slug === "sql-vs-pandas")) related.push({ kind: "concept", href: "/concepts/sql-vs-pandas", label: "SQL vs pandas" });
  if (pathFor) related.push({ kind: "lesson", href: `/learn/path/${pathFor.id}`, label: `${pathFor.title} learning path` });

  return {
    subject,
    // A-08: the Python subject holds only part of the Python exercises; say so instead of implying it is all of them.
    summary: subject === "python"
      ? `${ex.length} of the ${c.exercises.length} Python exercises (the rest are under Pandas, NumPy and Data engineering) with visual notes, in ${plural(practiseGroups.length, "category", "categories")}, their concepts and the order to learn them.`
      : `${plural(ex.length, `${title} exercise`)} with visual notes, their concepts and the order to learn them.`,
    mindmap,
    practise: [diffTable(practiseGroups, subject === "python" ? "category" : "skill")],
    concepts: [{ type: "bullets", style: "dot", tone: "definition", items: topN(conceptCounts, 12).map(([k, n]) => `**${k}**: ${plural(n, "exercise")}`) }],
    order,
    problems,
    pages: [
      ...(pages.length ? [{ type: "bullets", style: "arrow", items: pages.map((n) => `[${n.title}](/notes/${n.slug})`) } as NoteBlock] : []),
      ...(subject === "pandas" && c.guides.some((g) => g.slug === "sql-vs-pandas") ? [{ type: "callout", tone: "tip", md: "Coming from SQL? [SQL vs pandas](/concepts/sql-vs-pandas) maps each clause to its pandas call." } as NoteBlock] : []),
      ...extraPages,
    ],
    related,
    checks,
    tags: [subject, ...topN(conceptCounts, 6).map(([k]) => k)],
    pathId: pathFor?.id,
  };
}

export function buildSubjectNote(subject: NoteSubject, catalog: SubjectCatalog): VisualNote {
  const d = subject === "sql" ? sqlDraft(catalog) : pyLikeDraft(catalog, subject);
  const missing: string[] = [];
  const has = (blocks: NoteBlock[]) => blocks.some((b) => (b.type === "bullets" ? b.items.length > 0 : b.type === "steps" ? b.items.length > 0 : true));
  if (!d.mindmap.branches.length) missing.push("overview mind map (no topics found)");
  if (!has(d.practise)) missing.push("what you practise");
  if (!d.order.some((b) => b.type === "steps" && b.items.length)) missing.push("learning order");
  if (!d.related.some((r) => r.kind === "problem")) missing.push("problem note links");
  if (!d.related.some((r) => r.kind === "concept")) missing.push("concept page links");
  let k = 0;
  const kick = () => String(++k);
  const sections: NoteSection[] = [
    { id: "overview", heading: `${SUBJECT_TITLE[subject]} at a glance`, kicker: kick(), layout: "wide", blocks: [d.mindmap] },
    { id: "practise", heading: "What you practise", kicker: kick(), blocks: d.practise },
    { id: "concepts", heading: "Concepts that come up most", kicker: kick(), blocks: d.concepts },
    ...(d.order.length ? [{ id: "learning-order", heading: "Learning order", kicker: kick(), blocks: d.order }] : []),
    { id: "problems", heading: "Problem notes", kicker: kick(), blocks: d.problems },
    ...(has(d.pages) ? [{ id: "concept-pages", heading: "Concept pages", kicker: kick(), blocks: d.pages }] : []),
  ];
  return {
    version: 1,
    id: noteId("subject", subject),
    kind: "subject",
    subject,
    title: `${SUBJECT_TITLE[subject]}: subject map`,
    summary: d.summary,
    topic: "Subjects",
    source: { topicId: subject, pathId: d.pathId },
    tags: [...new Set(d.tags)],
    related: d.related,
    sections,
    validation: { status: missing.length ? "partial" : "complete", checks: d.checks, missing },
  };
}
