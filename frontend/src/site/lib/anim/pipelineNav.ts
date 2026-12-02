/**
 * Keyboard navigation for a flow of nodes (data pipelines, milestones): the keyboard equivalent of pointing at a node.
 * Pure, so it can be tested without a DOM. Used by `PipelineNode` containers: call it from `onKeyDown` on the group.
 */
export type PipelineKey = "ArrowRight" | "ArrowDown" | "ArrowLeft" | "ArrowUp" | "Home" | "End";

export const isPipelineKey = (k: string): k is PipelineKey => k === "ArrowRight" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowUp" || k === "Home" || k === "End";

/** The id to move to from `current` given a key, over `ids` in flow order. Does not wrap. Unknown current starts at the first. */
export function nextPipelineId(ids: readonly string[], current: string | null, key: PipelineKey): string | null {
  if (!ids.length) return null;
  const i = current == null ? -1 : ids.indexOf(current);
  if (key === "Home") return ids[0];
  if (key === "End") return ids[ids.length - 1];
  if (i < 0) return ids[0];
  if (key === "ArrowRight" || key === "ArrowDown") return ids[Math.min(ids.length - 1, i + 1)];
  return ids[Math.max(0, i - 1)];
}
