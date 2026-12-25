/**
 * Items of a placement check: one per PLACEMENT_BLOCKS entry, chosen by the assessment engine's own picker (`pickNextItem`, the
 * same selection the practice assessment uses) from the existing catalogue. Loaded only by the placement page chunk.
 */
import type { AssessmentSpec, ItemRef } from "./learning/contract";
import { pickNextItem, poolFor } from "./learning/assess";
import { catalogue } from "./learning/topics";
import { PLACEMENT_BLOCKS, type PlacementBlock } from "./placement";

export interface PlacementItem { block: PlacementBlock; item: ItemRef }

type IndexLike = Parameters<typeof catalogue>[0];
type ExerciseLike = Parameters<typeof catalogue>[1];

export const blockSpec = (b: PlacementBlock): AssessmentSpec => ({ domains: b.domains, topics: b.topics, count: 1, minutes: null, progression: "fixed" });

/**
 * One item per block, in curriculum order. The same seed gives the same items; a retake passes a new seed. Items the learner has
 * already solved are avoided when the pool has others. A block whose topics have no item is left out (never filled with a fake).
 */
export function planPlacement(index: IndexLike, exercises: ExerciseLike, seed: string, solved?: ReadonlySet<string>): PlacementItem[] {
  const cat = catalogue(index, exercises);
  const out: PlacementItem[] = [];
  for (const block of PLACEMENT_BLOCKS) {
    const spec = blockSpec(block);
    const item = pickNextItem(spec, [], poolFor(spec, cat), out.map((o) => o.item.ref), block.difficulty, `${seed}:${block.id}`, { solved });
    if (item) out.push({ block, item });
  }
  return out;
}
