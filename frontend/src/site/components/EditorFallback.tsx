import { forwardRef, type KeyboardEvent, type SyntheticEvent } from "react";
import { MONACO_LOAD_MESSAGE } from "../lib/monacoLoad";
import { shortcutFor } from "../lib/sqlEditor/shortcuts";

/** Shown in place of the code editor while Monaco loads. */
export function EditorLoading({ height = "100%" }: { height?: number | string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center text-sm text-ink-muted" style={{ height }}>
      Loading the code editor…
    </div>
  );
}

/**
 * The degraded editor: a plain, accessible textarea with the same value and Run shortcut, and a plain-language notice with Retry.
 * The question and the rest of the page stay usable; only the rich editor is missing.
 */
export const EditorFallback = forwardRef<HTMLTextAreaElement, {
  value: string;
  onChange: (v: string) => void;
  onRun?: () => void;
  /** Ctrl/Cmd+Shift+Enter (SQL editor: run the selected text). */
  onRunSelection?: () => void;
  onRetry: () => void;
  label: string;
  /** Height in px, or "100%" to fill the parent. */
  height?: number | string;
  onSelect?: (e: SyntheticEvent<HTMLTextAreaElement>) => void;
  /** What still works, appended to the notice (for example that SQL can still be run). */
  note?: string;
}>(function EditorFallback({ value, onChange, onRun, onRunSelection, onRetry, label, height = 220, onSelect, note }, ref) {
  // Shortcuts only from this textarea (decision S15), never from a window-level listener.
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const s = shortcutFor(e);
    if (s === "run-all" && onRun) { e.preventDefault(); onRun(); }
    else if (s === "run-selection" && onRunSelection) { e.preventDefault(); onRunSelection(); }
  };
  return (
    <div className="flex flex-col" style={{ height }} data-testid="editor-fallback">
      <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-surface-border bg-warn-dim px-3 py-2 text-xs text-ink">
        <span className="min-w-0 flex-1">{MONACO_LOAD_MESSAGE}{note ? ` ${note}` : ""}</span>
        <button type="button" onClick={onRetry} className="btn-secondary shrink-0">Retry</button>
      </div>
      <textarea
        ref={ref}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        onSelect={onSelect}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="min-h-0 w-full flex-1 resize-none bg-surface p-3 font-mono text-[13px] leading-relaxed text-ink focus-visible:outline-2"
      />
    </div>
  );
});
