/**
 * Editor settings popover (owner brief §9.2): which editor engine this device uses (automatic / Monaco / CodeMirror, applied when the
 * editor reloads), the touch accessory bar, the inline results strip, and a link to Theme Studio for font and size.
 * Every choice is a device preference (lib/localData.ts kind `preference`).
 *
 * Lazy chunk: loaded on the first open.
 */
import { useState } from "react";
import { Palette, RefreshCw } from "lucide-react";
import { getEnginePreference, setEnginePreference, ENGINE_URL_PARAM, type EditorEngine, type EnginePreference } from "../../lib/editor/engine";
import { ACCESSORY_KEY, INLINE_RESULTS_KEY, usePref, writePref } from "../../lib/editorTools/shortcuts";
import { SwitchRow, buttonClass } from "../ui";

const ENGINE_LABEL: Record<EditorEngine, string> = { monaco: "Monaco", codemirror: "CodeMirror" };
const CHOICES: { value: EnginePreference; label: string; hint: string }[] = [
  { value: "auto", label: "Automatic", hint: "CodeMirror on touch screens, Monaco elsewhere." },
  { value: "monaco", label: "Monaco", hint: "The desktop editor. Large download, not made for phones." },
  { value: "codemirror", label: "CodeMirror", hint: "Light and touch friendly." },
];

export interface EditorSettingsProps {
  /** The engine the editor runs now (null while it loads). */
  currentEngine: EditorEngine | null;
  /** Remount the editor so a new engine preference applies (absent: reload the page after a confirmation). */
  onReloadEditor?: () => void;
  /** Offer the inline results toggle (pages with a results panel). */
  inlineResultsAvailable?: boolean;
  onOpenThemeStudio: () => void;
  /** Called after the engine preference changed, so the workbench can repeat the notice elsewhere. */
  onEngineChanged?: (p: EnginePreference) => void;
}

/** Reload the editor: remount through the host when it can, else a page reload after the learner confirms (drafts are saved). */
export function reloadEditor(onReloadEditor?: () => void) {
  if (onReloadEditor) { onReloadEditor(); return; }
  if (window.confirm("Reload the page to switch the editor? Your code is saved as a draft in this browser first.")) window.location.reload();
}

export default function EditorSettings({ currentEngine, onReloadEditor, inlineResultsAvailable = false, onOpenThemeStudio, onEngineChanged }: EditorSettingsProps) {
  const [pref, setPref] = useState<EnginePreference>(() => getEnginePreference());
  const [pending, setPending] = useState(false);
  const accessory = usePref(ACCESSORY_KEY);
  const inline = usePref(INLINE_RESULTS_KEY);
  const urlForced = typeof window !== "undefined" && new URLSearchParams(window.location.search).has(ENGINE_URL_PARAM);

  const choose = (p: EnginePreference) => {
    setEnginePreference(p);
    setPref(p);
    setPending(true);
    onEngineChanged?.(p);
  };

  return (
    <div className="w-full text-sm" data-testid="editor-settings">
      <fieldset>
        <legend className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Editor engine</legend>
        <p className="mt-1 text-xs text-ink-muted">Now running: <span className="font-medium text-ink">{currentEngine ? ENGINE_LABEL[currentEngine] : "loading…"}</span></p>
        <div role="radiogroup" aria-label="Editor engine" className="mt-2 space-y-1">
          {CHOICES.map((c) => (
            <label key={c.value} className={`flex min-h-[44px] cursor-pointer items-start gap-2 rounded-control border px-2.5 py-2 ${pref === c.value ? "border-accent bg-surface-soft" : "border-surface-border hover:bg-hover/5"}`}>
              <input type="radio" name="df-editor-engine" value={c.value} checked={pref === c.value} onChange={() => choose(c.value)}
                aria-label={c.label} aria-describedby={`df-engine-hint-${c.value}`} className="mt-0.5 accent-[rgb(var(--color-accent))]" />
              <span className="min-w-0">
                <span className="block font-medium text-ink">{c.label}</span>
                <span id={`df-engine-hint-${c.value}`} className="block text-xs text-ink-muted">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {urlForced && <p className="mt-2 text-xs text-ink-muted">This page was opened with <code>?{ENGINE_URL_PARAM}=</code> in its address, which wins over this setting for this visit.</p>}
        <div aria-live="polite" role="status" className="mt-2 text-xs text-ink-muted">
          {pending && (
            <div className="flex flex-wrap items-center gap-2">
              <span>Saved. It applies when the editor reloads.</span>
              <button type="button" className={buttonClass("secondary", "sm", "!min-h-[32px] text-xs [@media(pointer:coarse)]:!min-h-[44px]")} onClick={() => reloadEditor(onReloadEditor)}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Reload editor now
              </button>
            </div>
          )}
        </div>
      </fieldset>

      <div className="mt-3 divide-y divide-surface-border border-t border-surface-border">
        <SwitchRow label="Accessory bar" description="A row of coding keys above the on-screen keyboard (touch screens only)." checked={accessory} onChange={(on) => writePref(ACCESSORY_KEY, on)} />
        {inlineResultsAvailable && (
          <SwitchRow label="Inline results" description="A compact result strip under the editor after each run." checked={inline} onChange={(on) => writePref(INLINE_RESULTS_KEY, on)} />
        )}
      </div>

      <button type="button" onClick={onOpenThemeStudio} className="mt-2 inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-ink-muted hover:text-ink focus-visible:outline-2">
        <Palette className="h-4 w-4" aria-hidden /> Font and size: open Theme Studio
      </button>
    </div>
  );
}
