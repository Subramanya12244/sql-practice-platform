/**
 * Placement check (route /daily/placement): a short entry check that suggests where to start Daily Learning.
 *
 * - One graded task per block below, picked from the existing SQL questions and Python exercises by the assessment engine
 *   (lib/placementPlan.ts) and graded in the browser by the practice graders. Nothing new is graded here.
 * - A passed block puts its Daily phase "placed past". That is a separate state: no lesson is marked completed, no XP is given,
 *   and the topic mastery model (lib/learning/masteryModel.ts) is not told anything except the real attempts the graders record.
 * - The recommended day is the first common-core day whose phase was not placed past. Phases with no block (pytest, statistics)
 *   are never placed past, so they stay on the plan.
 * - The result lives only in this browser under PLACEMENT_KEY (registered in lib/localData.ts as learner data). Pages read it
 *   after mount (`usePlacement`), so the prerendered HTML never depends on it.
 *
 * This file is small on purpose: /daily imports it. The item picker and the engine stay in the lazy placement chunk.
 */
import { useEffect, useState } from "react";
import { COMMON_DAYS, PATHS, type BranchId, type DayMeta } from "./daily";
import type { Difficulty, Domain, TopicId } from "./learning/contract";

export const PLACEMENT_KEY = "df.placement.v1";
/**
 * A check in progress (components/placement/placementDraft.ts writes and validates it; learner data in lib/localData.ts). Kept here
 * only so /daily can say "resume" without loading the placement chunk.
 */
export const PLACEMENT_DRAFT_KEY = "df.placement.draft.v1";
export const PLACEMENT_DRAFT_VERSION = 1;

export interface PlacementBlock {
  id: string;
  /** The Daily phase a pass places past. */
  phase: string;
  /** Short name shown to the learner. */
  label: string;
  domains: Domain[];
  topics: TopicId[];
  /** Target difficulty; the engine takes the nearest level the topics have. */
  difficulty: Difficulty;
}

/** Curriculum order (days 1-85 of the common core). Six graded tasks; the path question makes seven. */
export const PLACEMENT_BLOCKS: readonly PlacementBlock[] = [
  { id: "py-basics", phase: "python-fundamentals", label: "Python basics", domains: ["python"], topics: ["python:fundamentals"], difficulty: "Easy" },
  { id: "py-more", phase: "python-intermediate", label: "Intermediate Python", domains: ["python"], topics: ["python:dsa", "python:files", "python:advanced"], difficulty: "Medium" },
  { id: "sql-basics", phase: "sql-fundamentals", label: "SQL basics", domains: ["sql"], topics: ["sql:aggregations", "sql:group-by-having", "sql:left-join"], difficulty: "Easy" },
  { id: "sql-advanced", phase: "sql-advanced", label: "Advanced SQL", domains: ["sql"], topics: ["sql:window-functions", "sql:cte"], difficulty: "Medium" },
  { id: "numpy", phase: "numpy", label: "NumPy", domains: ["numpy"], topics: ["numpy:arrays"], difficulty: "Easy" },
  { id: "pandas", phase: "pandas", label: "pandas", domains: ["pandas"], topics: ["pandas:cleaning", "pandas:grouping"], difficulty: "Easy" },
];

export type BlockOutcome = "passed" | "missed" | "skipped";

export interface PlacementRecord {
  v: 1;
  /** When the check finished (ISO). */
  at: string;
  /** Assessment id of the run (the `sid` of its assess events). */
  sid: string;
  blocks: Record<string, BlockOutcome>;
  /** Daily phases placed past, in curriculum order. */
  placed: string[];
  /** Recommended starting day (a common-core day id, e.g. "d031"). */
  day: string;
  /** The path the learner said they want after day 90, if any. */
  path?: BranchId;
}

/** The first common-core day whose phase is not placed past. */
export function recommendedDay(placed: Iterable<string>): DayMeta {
  const set = new Set(placed);
  return COMMON_DAYS.find((d) => !set.has(d.phase)) ?? COMMON_DAYS[COMMON_DAYS.length - 1];
}

/** Turn the block outcomes into a stored result. Only "passed" places a phase past; a miss or a skip keeps it on the plan. */
export function placementOutcome(blocks: Record<string, BlockOutcome>, opts: { at: string; sid: string; path?: BranchId }): PlacementRecord {
  const placed = PLACEMENT_BLOCKS.filter((b) => blocks[b.id] === "passed").map((b) => b.phase);
  return { v: 1, at: opts.at, sid: opts.sid, blocks: { ...blocks }, placed, day: recommendedDay(placed).id, ...(opts.path ? { path: opts.path } : {}) };
}

/** Ids of the common-core days placed past by a result (empty without one). */
export function placedDayIds(rec: PlacementRecord | null | undefined): ReadonlySet<string> {
  if (!rec?.placed.length) return EMPTY;
  const phases = new Set(rec.placed);
  return new Set(COMMON_DAYS.filter((d) => phases.has(d.phase)).map((d) => d.id));
}
const EMPTY: ReadonlySet<string> = new Set();

export const pathTitle = (p: BranchId | undefined) => (p ? PATHS.find((x) => x.id === p)?.title : undefined);

// ── Storage ──────────────────────────────────────────────────────────────
const isRecord = (x: unknown): x is PlacementRecord => {
  if (!x || typeof x !== "object") return false;
  const r = x as Partial<PlacementRecord>;
  return r.v === 1 && typeof r.at === "string" && typeof r.day === "string" && COMMON_DAYS.some((d) => d.id === r.day)
    && Array.isArray(r.placed) && r.placed.every((p) => typeof p === "string") && !!r.blocks && typeof r.blocks === "object"
    && (r.path === undefined || r.path === "analyst" || r.path === "engineer");
};

/** The saved result, or null (none, unreadable, or storage blocked). Call only after mount. */
export function readPlacement(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): PlacementRecord | null {
  try {
    const raw = storage?.getItem(PLACEMENT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function savePlacement(rec: PlacementRecord) {
  try { localStorage.setItem(PLACEMENT_KEY, JSON.stringify(rec)); } catch { /* storage blocked: the result shows once and is not kept */ }
  emit();
}

/**
 * Forget the result: the banner goes back to the invitation and no day is shown as placed past. By default a check in progress is
 * dropped too (Reset progress wipes the attempts it rests on); "Ignore result" on /daily passes `{ draft: false }` so a retake in
 * progress is never removed as a side effect.
 */
export function clearPlacement(opts: { draft?: boolean } = {}) {
  try {
    localStorage.removeItem(PLACEMENT_KEY);
    if (opts.draft !== false) localStorage.removeItem(PLACEMENT_DRAFT_KEY);
  } catch { /* blocked */ }
  emit();
}

/**
 * The saved result for components. Null on the server and on the first client render (hydration stays identical); the stored
 * value is read in an effect, and updates when this tab or another tab saves or clears it.
 */
export function usePlacement(): PlacementRecord | null {
  const [rec, setRec] = useState<PlacementRecord | null>(null);
  useEffect(() => {
    const load = () => setRec(readPlacement());
    load();
    listeners.add(load);
    const onStorage = (e: StorageEvent) => { if (e.key === PLACEMENT_KEY || e.key === null) load(); };
    window.addEventListener("storage", onStorage);
    return () => { listeners.delete(load); window.removeEventListener("storage", onStorage); };
  }, []);
  return rec;
}

/** Question number (1-based) of a check in progress, or null. A light look for /daily; the placement page validates the draft fully. */
export function peekPlacementDraft(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): { question: number } | null {
  try {
    const raw = storage?.getItem(PLACEMENT_DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as { v?: unknown; status?: unknown; index?: unknown; attemptId?: unknown };
    if (d?.v !== PLACEMENT_DRAFT_VERSION || d.status !== "in-progress" || typeof d.index !== "number" || !Number.isInteger(d.index) || d.index < 0) return null;
    // A draft whose run was already saved as the result is finished (a reload landed between the two writes).
    if (typeof d.attemptId === "string" && readPlacement(storage)?.sid === d.attemptId) return null;
    return { question: Math.min(d.index, PLACEMENT_BLOCKS.length) + 1 };
  } catch {
    return null;
  }
}

/** `peekPlacementDraft` for components: null on the server and the first client render, read after mount. */
export function usePlacementDraftPeek(): { question: number } | null {
  const [peek, setPeek] = useState<{ question: number } | null>(null);
  useEffect(() => {
    const load = () => setPeek(peekPlacementDraft());
    load();
    listeners.add(load);
    const onStorage = (e: StorageEvent) => { if (e.key === PLACEMENT_DRAFT_KEY || e.key === PLACEMENT_KEY || e.key === null) load(); };
    window.addEventListener("storage", onStorage);
    return () => { listeners.delete(load); window.removeEventListener("storage", onStorage); };
  }, []);
  return peek;
}
