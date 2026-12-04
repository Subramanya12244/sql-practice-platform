import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { Button } from "../components/ui";
import { ControlGroup, Notice, StudioPage } from "../components/studio";
import { ColorControls } from "../components/theme/ColorControls";
import { ContrastPanel } from "../components/theme/ContrastPanel";
import { FontControls } from "../components/theme/FontControls";
import { LivePreview } from "../components/theme/LivePreview";
import { ThemeActions } from "../components/theme/ThemeActions";
import { ThemeGallery } from "../components/theme/ThemeGallery";
import { useThemeStudio } from "../lib/theme/useTheme";
import { duplicateTheme, originalMode, resetColors, resetFonts, resetTheme, selectTheme } from "../lib/theme/store";
import { PRESETS } from "../lib/theme/presets";
import { applyThemeNow } from "../lib/theme/runtimeApply";

export function ThemeStudioPage() {
  const { state, theme, customThemes } = useThemeStudio();
  const [panel, setPanel] = useState<null | "save" | "rename" | "delete">(null);
  // The Studio always shows the real state of the page (the default is otherwise left to site.css and writes nothing).
  useEffect(() => { applyThemeNow(); }, []);
  const base = theme.def.colors;
  const hasColorEdits = Object.keys(theme.overrides).length > 0;
  const hasFontEdits = !!theme.fontEdits;

  return (
    <>
      <StudioPage
        data-testid="theme-studio"
        eyebrow="Settings"
        title="Theme Studio"
        description={<>Pick a theme, tune its colours and fonts, and watch the whole site change as you go. Active theme: <strong className="text-ink" data-testid="active-theme-name">{theme.def.name}</strong>{theme.modified ? " (with unsaved edits)" : ""}.</>}
        actions={
          <>
            <Link to="/settings" className="rounded-control px-2 py-1 text-sm font-medium text-ink-muted underline-offset-2 hover:text-ink hover:underline">Back to Settings</Link>
            <Button variant="secondary" size="sm" onClick={resetTheme} disabled={!theme.modified} data-testid="reset-theme">
              <RotateCcw aria-hidden className="h-4 w-4" />Reset all changes
            </Button>
          </>
        }
        banner={
          !state.persisted || state.ignored ? (
          <div className="space-y-2">
            {!state.persisted && <Notice tone="warn" title="Settings cannot be saved here">Your browser is blocking storage, so theme changes last only until you close this tab.</Notice>}
            {state.ignored && <Notice tone="info" title="Saved theme settings were not used">{state.ignored === "future-version" ? "They were written by a newer version of DataForge." : "They could not be read."} Forged ledger is applied. A copy of the old data is kept until you change a setting.</Notice>}
          </div>
          ) : undefined
        }
        controlsLabel="Theme controls"
        previewLabel="Live preview"
        controls={
          <>
            <ControlGroup title="Theme" description="Built-in themes and your own. Selecting one applies it to the whole site.">
              <ThemeGallery presets={PRESETS} customThemes={customThemes} activeId={theme.def.id} originalMode={originalMode()} onSelect={(id) => { selectTheme(id); setPanel(null); }} />
              <ThemeActions state={state} theme={theme} panel={panel} setPanel={setPanel} />
            </ControlGroup>
            <ControlGroup
              title="Colours"
              description="Pick with the colour box or type a HEX value of 3 or 6 digits."
              action={hasColorEdits ? <Button size="sm" variant="ghost" onClick={resetColors} data-testid="reset-colors">Reset colours</Button> : undefined}
            >
              <ColorControls base={base} colors={theme.colors} locked={theme.isOriginal} onCustomize={() => { duplicateTheme("original"); }} />
            </ControlGroup>
            <ControlGroup
              title="Readability"
              description="Contrast between the colours you chose. DataForge warns; it never changes your colours."
            >
              <ContrastPanel colors={theme.colors} mode={theme.mode} locked={theme.isOriginal} />
            </ControlGroup>
            <ControlGroup
              title="Typography"
              description="Fonts load only when you select them. If one fails to load, your device's font is used."
              action={hasFontEdits ? <Button size="sm" variant="ghost" onClick={resetFonts} data-testid="reset-fonts">Reset fonts</Button> : undefined}
            >
              <FontControls fonts={theme.fonts} />
            </ControlGroup>
            <Notice tone="info" title="Where your theme is stored">
              Theme settings are saved in this browser only. Signing in does not sync them to other devices yet; the account sync covers learning progress, not appearance.
            </Notice>
          </>
        }
        preview={<LivePreview />}
      />
    </>
  );
}
