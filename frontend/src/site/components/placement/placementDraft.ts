/**
 * A placement check in progress, kept in this browser so a reload or a browser restart resumes it (brief Phase E).
 *
 * - One versioned record under PLACEMENT_DRAFT_KEY (learner data, lib/localData.ts): created on start, rewritten on every answer and
 *   every move to the next question, removed when the result is saved.
 * - `attemptId` is the assessment id (`sid`) of the run. Each graded task is stored as an assess event with the id
 *   `${attemptId}:${ref}` (lib/learning/assess.ts recordAssessmentItem), so replaying a task after a resume, or finishing twice,
 *   never adds a second event or a second history row.
 * - A record of another version, of another set of blocks, or one that does not parse is ignored (never throws, never resumed).
 * - The code typed into a task is not copied here: Python tasks keep their own code per exercise (AssessItems `codeKey`), and the SQL
 *   editor opens fresh, as it does in the practice assessment.
 *
 * Loaded only by the placement chunk.
 */
import type { Difficulty, Domain, ItemRef } from "../../lib/learning/contract";
import { PLACEMENT_BLOCKS, PLACEMENT_DRAFT_KEY, PLACEMENT_DRAFT_VERSION, type BlockOutcome } from "../../lib/placement";
import type { PlacementItem } from "../../lib/placementPlan";

/** The set of blocks a draft was made for. A change to the blocks makes older drafts "outdated". */
export const PLACEMENT_ASSESSMENT = `placement-1:${PLACEMENT_BLOCKS.map((b) => b.id).join(",")}`;

export type PathAnswer = "analyst" | "engineer" | "unsure";

/** The open task: graded submissions so far, whether one passed, the first-try verdict, and active time spent on it. */
export interface DraftOpen { attempts: number; passed: boolean; firstTry: boolean | null; spentMs: number }

export interface DraftItem { block: string; ref: string; domain: Domain; topic: string; difficulty: Difficulty }

export interface PlacementDraft {
  v: typeof PLACEMENT_DRAFT_VERSION;
  attemptId: string;
  assessment: string;
  status: "in-progress";
  startedAt: string;
  updatedAt: string;
  /** 0 .. items.length - 1: that graded task is open; items.length: the path question. */
  index: number;
  items: DraftItem[];
  outcomes: Record<string, BlockOutcome>;
  open: DraftOpen | null;
  path: PathAnswer;
}

export type DraftRead =
  | { kind: "none" }
  | { kind: "ok"; draft: PlacementDraft }
  | { kind: "ignored"; reason: "corrupt" | "outdated" };

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const defaultStore = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

const OUTCOMES: readonly BlockOutcome[] = ["passed", "missed", "skipped"];
const DOMAINS: readonly Domain[] = ["sql", "python", "pandas", "numpy"];
const LEVELS: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
const BLOCK_IDS = PLACEMENT_BLOCKS.map((b) => b.id);
const isIso = (x: unknown): x is string => typeof x === "string" && Number.isFinite(Date.parse(x));
const isCount = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;

function validItem(x: unknown): x is DraftItem {
  if (!x || typeof x !== "object") return false;
  const it = x as Partial<DraftItem>;
  return typeof it.block === "string" && BLOCK_IDS.includes(it.block) && typeof it.ref === "string" && /^(sql:\d+|py:[\w-]+)$/.test(it.ref)
    && DOMAINS.includes(it.domain as Domain) && typeof it.topic === "string" && LEVELS.includes(it.difficulty as Difficulty);
}

function validOpen(x: unknown): x is DraftOpen {
  if (!x || typeof x !== "object") return false;
  const o = x as Partial<DraftOpen>;
  return isCount(o.attempts) && typeof o.passed === "boolean" && (o.firstTry === null || typeof o.firstTry === "boolean")
    && typeof o.spentMs === "number" && Number.isFinite(o.spentMs) && o.spentMs >= 0
    // A pass needs a submission, and the first-try verdict exists exactly when something was submitted.
    && (!o.passed || o.attempts > 0) && ((o.attempts === 0) === (o.firstTry === null));
}

/** Parse a stored draft. Pure: never throws. */
export function parseDraft(raw: string | null): DraftRead {
  if (!raw) return { kind: "none" };
  let x: unknown;
  try { x = JSON.parse(raw); } catch { return { kind: "ignored", reason: "corrupt" }; }
  if (!x || typeof x !== "object" || Array.isArray(x)) return { kind: "ignored", reason: "corrupt" };
  const d = x as Partial<PlacementDraft> & { v?: unknown };
  if (typeof d.v === "number" && d.v !== PLACEMENT_DRAFT_VERSION) return { kind: "ignored", reason: "outdated" };
  if (d.v === PLACEMENT_DRAFT_VERSION && typeof d.assessment === "string" && d.assessment !== PLACEMENT_ASSESSMENT) return { kind: "ignored", reason: "outdated" };
  if (d.v !== PLACEMENT_DRAFT_VERSION || d.assessment !== PLACEMENT_ASSESSMENT || d.status !== "in-progress") return { kind: "ignored", reason: "corrupt" };
  if (typeof d.attemptId !== "string" || !/^pl-[0-9a-z]+$/.test(d.attemptId) || !isIso(d.startedAt) || !isIso(d.updatedAt)) return { kind: "ignored", reason: "corrupt" };
  const items = d.items;
  if (!Array.isArray(items) || !items.length || items.length > BLOCK_IDS.length || !items.every(validItem)) return { kind: "ignored", reason: "corrupt" };
  // Curriculum order, each block once, each item once.
  const order = items.map((it) => BLOCK_IDS.indexOf(it.block));
  if (order.some((n, i) => i > 0 && n <= order[i - 1]) || new Set(items.map((it) => it.ref)).size !== items.length) return { kind: "ignored", reason: "corrupt" };
  if (!isCount(d.index) || d.index > items.length) return { kind: "ignored", reason: "corrupt" };
  const outcomes = d.outcomes;
  if (!outcomes || typeof outcomes !== "object" || Array.isArray(outcomes)) return { kind: "ignored", reason: "corrupt" };
  const keys = Object.keys(outcomes);
  if (!keys.every((k) => items.some((it) => it.block === k) && OUTCOMES.includes(outcomes[k]))) return { kind: "ignored", reason: "corrupt" };
  // Every task before the open one has an outcome; none after it does.
  if (items.some((it, i) => (i < d.index! ? !outcomes[it.block] : !!outcomes[it.block]))) return { kind: "ignored", reason: "corrupt" };
  const open = d.index < items.length ? (d.open === null || d.open === undefined ? null : d.open) : null;
  if (open !== null && !validOpen(open)) return { kind: "ignored", reason: "corrupt" };
  const path: PathAnswer = d.path === "analyst" || d.path === "engineer" ? d.path : "unsure";
  return {
    kind: "ok",
    draft: { v: PLACEMENT_DRAFT_VERSION, attemptId: d.attemptId, assessment: PLACEMENT_ASSESSMENT, status: "in-progress", startedAt: d.startedAt, updatedAt: d.updatedAt, index: d.index, items: items.map((it) => ({ ...it })), outcomes: { ...outcomes }, open: open ? { ...open } : null, path },
  };
}

/** The stored draft. Storage that cannot be read counts as no draft. */
export function readDraft(storage: Store | null = defaultStore()): DraftRead {
  let raw: string | null = null;
  try { raw = storage?.getItem(PLACEMENT_DRAFT_KEY) ?? null; } catch { return { kind: "none" }; }
  return parseDraft(raw);
}

/** Store the draft. False when storage is blocked or full: the check goes on for this visit, but a reload starts it again. */
export function writeDraft(d: PlacementDraft, storage: Store | null = defaultStore()): boolean {
  if (!storage) return false;
  try { storage.setItem(PLACEMENT_DRAFT_KEY, JSON.stringify(d)); return true; } catch { return false; }
}

export function removeDraft(storage: Store | null = defaultStore()) {
  try { storage?.removeItem(PLACEMENT_DRAFT_KEY); } catch { /* blocked */ }
}

export const toDraftItems = (items: readonly PlacementItem[]): DraftItem[] =>
  items.map(({ block, item }) => ({ block: block.id, ref: item.ref, domain: item.domain, topic: item.topic, difficulty: item.difficulty }));

/**
 * Turn stored items back into placement items, or null when one no longer exists in the catalogue (a removed question or exercise):
 * such a draft cannot be resumed honestly and is treated as outdated.
 */
export function fromDraftItems(items: readonly DraftItem[], exists: (ref: string) => boolean): PlacementItem[] | null {
  const out: PlacementItem[] = [];
  for (const it of items) {
    const block = PLACEMENT_BLOCKS.find((b) => b.id === it.block);
    if (!block || !exists(it.ref)) return null;
    const item: ItemRef = { ref: it.ref, domain: it.domain, topic: it.topic, difficulty: it.difficulty };
    out.push({ block, item });
  }
  return out;
}
