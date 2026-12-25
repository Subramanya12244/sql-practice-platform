/**
 * SQL panels of the Debug Studio (owner: workstream E5, docs/editor-debug/briefs/E5_SQL_VISUAL.md). DebugStudio.tsx imports them from
 * here so E5 can replace them without editing the shell. Required props stay compatible with the shell's usage; extra props are
 * optional (StageDetailPanel: error, source, dataset, onRun for the "cannot debug this query" panel).
 */
export { UnitsPanel } from "./UnitsPanel";
export { StageDetailPanel, UnsupportedPanel } from "./StageDetailPanel";
export { PlanPanel } from "./PlanPanel";
