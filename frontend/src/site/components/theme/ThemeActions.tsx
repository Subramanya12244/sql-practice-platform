import { useEffect, useRef, useState } from "react";
import { Copy, Pencil, Save, Trash2 } from "lucide-react";
import { Button } from "../ui";
import { CONTROL_CLASS, Field, Notice, Segmented } from "../studio";
import { deleteCustomTheme, duplicateTheme, MAX_NAME_LENGTH, renameCustomTheme, saveAsCustomTheme, saveCustomChanges, setCustomMode, validateThemeName, type ResolvedTheme, type StudioState } from "../../lib/theme/store";

type Panel = null | "save" | "rename" | "delete";

/** Save as custom, rename, duplicate, delete (with confirmation) and the light/dark base of a custom theme. */
export function ThemeActions({ state, theme, panel, setPanel }: { state: StudioState; theme: ResolvedTheme; panel: Panel; setPanel: (p: Panel) => void }) {
  const custom = state.prefs.customThemes.find((t) => t.id === state.prefs.activeId);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (panel === "save") setName("");
    if (panel === "rename") setName(custom?.name ?? "");
    setError(null);
    if (panel === "save" || panel === "rename") requestAnimationFrame(() => input.current?.focus());
  }, [panel, custom?.name]);

  const submit = () => {
    const check = validateThemeName(name, state.prefs.customThemes, panel === "rename" ? custom?.id : undefined);
    if (!check.ok) return setError(check.message);
    const res = panel === "rename" && custom ? renameCustomTheme(custom.id, name) : saveAsCustomTheme(name);
    if (!res.ok) return setError(res.message);
    setNotice(panel === "rename" ? `Renamed to "${check.name}".` : `Saved "${check.name}" and switched to it.`);
    setPanel(null);
  };

  const dup = () => {
    const res = duplicateTheme(state.prefs.activeId);
    setNotice(res.ok ? "Duplicated. You are editing the copy." : res.message);
  };

  return (
    <div className="space-y-3" data-testid="theme-actions">
      <div className="flex flex-wrap gap-2">
        {custom && theme.modified && (
          <Button size="sm" onClick={() => { const r = saveCustomChanges(); setNotice(r.ok ? `Saved changes to "${custom.name}".` : r.message); }} data-testid="save-changes">
            <Save aria-hidden className="h-4 w-4" />Save changes
          </Button>
        )}
        <Button size="sm" variant={custom && theme.modified ? "secondary" : "primary"} onClick={() => setPanel("save")} data-testid="save-as-custom">
          <Save aria-hidden className="h-4 w-4" />Save as custom theme
        </Button>
        <Button size="sm" variant="secondary" onClick={dup} data-testid="duplicate-theme">
          <Copy aria-hidden className="h-4 w-4" />Duplicate
        </Button>
        {custom && (
          <>
            <Button size="sm" variant="secondary" onClick={() => setPanel("rename")} data-testid="rename-theme">
              <Pencil aria-hidden className="h-4 w-4" />Rename
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel("delete")} data-testid="delete-theme" className="text-danger">
              <Trash2 aria-hidden className="h-4 w-4" />Delete
            </Button>
          </>
        )}
      </div>

      {(panel === "save" || panel === "rename") && (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-2.5 rounded-card border border-surface-border bg-surface-raised p-3" data-testid="name-form">
          <Field label={panel === "rename" ? "New name" : "Name for your theme"} error={error} hint={`Up to ${MAX_NAME_LENGTH} characters.`}>
            {(a) => <input {...a} ref={input} type="text" maxLength={MAX_NAME_LENGTH + 10} value={name} onChange={(e) => { setName(e.currentTarget.value); setError(null); }} className={CONTROL_CLASS} data-testid="theme-name-input" />}
          </Field>
          <div className="flex gap-2">
            <Button size="sm" type="submit" data-testid="name-submit">{panel === "rename" ? "Rename" : "Save theme"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Cancel</Button>
          </div>
        </form>
      )}

      {panel === "delete" && custom && (
        <div role="alertdialog" aria-label={`Delete ${custom.name}`} className="space-y-2.5 rounded-card border border-danger/40 bg-danger-dim p-3" data-testid="delete-confirm">
          <p className="text-sm text-ink">Delete <strong>{custom.name}</strong>? This cannot be undone. Forged ledger will be applied.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" onClick={() => { deleteCustomTheme(custom.id); setNotice(`Deleted "${custom.name}".`); setPanel(null); }} data-testid="delete-confirm-yes">Delete theme</Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Keep it</Button>
          </div>
        </div>
      )}

      {custom && (
        <Segmented
          label="Base mode of this theme"
          size="sm"
          value={custom.mode}
          options={[{ value: "dark", label: "Dark", description: "Dark browser controls and scrollbars" }, { value: "light", label: "Light", description: "Light browser controls and scrollbars" }]}
          onChange={(m) => setCustomMode(m)}
          data-testid="custom-mode"
        />
      )}
      {notice && <p role="status" className="text-xs text-ink-muted" data-testid="theme-notice">{notice}</p>}
      {!custom && <Notice tone="info">Changes to a built-in theme are live edits. Use Save as custom theme to keep them under your own name.</Notice>}
    </div>
  );
}
