/**
 * Python suggestions for CodeMirror: the same list CodeEditor gives Monaco (keywords, builtins, members after `module.`, names
 * defined in the file), from lib/workspace.
 */
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { PY_BUILTINS, PY_KEYWORDS, PY_MODULES, pyLocalNames } from "../../workspace";

export function pythonOptions(src: string, lineBefore: string): Completion[] {
  const mod = lineBefore.match(/([A-Za-z_]\w*)\.$/)?.[1];
  if (mod) return (PY_MODULES[mod] ?? []).map((m) => ({ label: m, type: "function", detail: `${mod}.${m}` }));
  return [
    ...PY_KEYWORDS.map((k) => ({ label: k, type: "keyword" })),
    ...PY_BUILTINS.map((b) => ({ label: b, type: "function", detail: "built-in" })),
    ...Object.keys(PY_MODULES).map((m) => ({ label: m, type: "namespace", detail: "module" })),
    ...pyLocalNames(src).map((n) => ({ label: n, type: "variable", detail: "in this file" })),
  ];
}

export function pythonCompletionSource(ctx: CompletionContext): CompletionResult | null {
  const word = ctx.matchBefore(/[A-Za-z_]\w*/);
  const from = word ? word.from : ctx.pos;
  const line = ctx.state.doc.lineAt(ctx.pos);
  const before = ctx.state.sliceDoc(line.from, from);
  const afterDot = before.endsWith(".");
  if (!word && !afterDot && !ctx.explicit) return null;
  // No suggestions inside a comment.
  if (/#/.test(before) && !/["']/.test(before)) return null;
  const options = pythonOptions(ctx.state.doc.toString(), before);
  return options.length ? { from, options, validFor: /^\w*$/ } : null;
}
