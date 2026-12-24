/**
 * The SQL visualizer the exercise workspace shows: the one SQL Visualizer (components/SqlVisualizer), which wraps the same engine the
 * question page uses (logical steps for every block, CTE, subquery and set-operation steps, the playback above the
 * rows, How SQL defines it and How PostgreSQL ran it).
 *
 * It is `standalone`: it draws its own player, badge and notes, so the workspace panel adds none of its own and does not put it in
 * the height-limited box. It runs its own read-only queries for the statement the learner ran (always rolled back) and refuses
 * data-changing statements before running anything; it never changes data.
 */
import { SqlVisualizer } from "../../../components/SqlVisualizer";
import { isSqlVisualData } from "../../adapters/sql/model";
import type { VisualizerProps } from "../../types";

export function ClassicSqlVisualizer({ model }: VisualizerProps) {
  if (!isSqlVisualData(model.data)) {
    return <p role="status" className="rounded border border-surface-border bg-surface-overlay px-3 py-2 text-sm text-ink-muted">This visualization has no SQL data to draw.</p>;
  }
  const { sql, dataset } = model.data;
  return <SqlVisualizer key={`${dataset}:${sql}`} sql={sql} dataset={dataset} defaultView="logical" />;
}
