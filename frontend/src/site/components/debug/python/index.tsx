/**
 * Python panels of the Debug Studio (owner: workstream E6, docs/editor-debug/briefs/E6_PY_VISUAL.md). DebugStudio.tsx imports them
 * from here. They live in the lazy debug chunk with the shell.
 */
export { FramesPanel, recursionLevels } from "./FramesPanel";
export { VariablesPanel } from "./VariablesPanel";
export { DataPanel, DataTable, dataVariables, DATA_VISUALIZER_PATH } from "./DataInspector";
export { ExceptionPanel, parseTraceback } from "./ExceptionPanel";
