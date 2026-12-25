/**
 * Python editor intelligence (workstream E3): completion, signature help and hover from token-based scope analysis, a curated
 * pandas / NumPy table and recorded runtime columns. One entry so Monaco can load it with a single dynamic import.
 */
export { pyCompletionsAt, entryDoc, type PyCompletion, type PyCompletionResult, type PyItemKind, type IntelOptions } from "./complete";
export { pySignatureAt, type PySignature } from "./signature";
export { pyHoverAt, type PyHover } from "./hover";
export { analyze, namesAt, resolve } from "./scope";
export { setRuntimeColumns, getRuntimeColumns, clearRuntimeColumns, columnsFromVariables, columnsFromProbe, type RuntimeColumnMap } from "./runtimeColumns";
