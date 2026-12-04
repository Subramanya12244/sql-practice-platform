import { useEffect, useMemo, useSyncExternalStore } from "react";
import { editorThemeFor, type EditorThemeSelection } from "../monacoTheme";
import { startThemeRuntime } from "./runtime";
import { getFont, isOriginalFonts } from "./fonts";
import { whenFontReady } from "./fontLoader";
import { getServerThemeState, getThemeState, resolveActive, subscribeTheme, type ResolvedTheme, type StudioState } from "./store";
import { PRESETS } from "./presets";
import type { ThemeDefinition } from "./types";

/** Live Theme Studio state. Re-renders on every change (including legacy Original dark/light/system changes). */
export function useThemeStudio(): { state: StudioState; theme: ResolvedTheme; presets: readonly ThemeDefinition[]; customThemes: readonly ThemeDefinition[] } {
  const state = useSyncExternalStore(subscribeTheme, getThemeState, getServerThemeState);
  const theme = useMemo(() => resolveActive(state.prefs), [state]);
  return { state, theme, presets: PRESETS, customThemes: state.prefs.customThemes };
}

/** Starts the theme runtime once (idempotent). Used by the theme provider. */
export function useThemeRuntime(): void {
  useEffect(() => startThemeRuntime(), []);
}

export interface EditorAppearance {
  theme: EditorThemeSelection;
  /** Undefined when nothing was customised: the editor keeps the font and size it has always had. */
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
}

/** Monaco theme, font, size and weight for the active theme. */
export function useEditorAppearance(): EditorAppearance {
  const { theme } = useThemeStudio();
  const pristine = theme.isOriginal && isOriginalFonts(theme.fonts);
  const { isOriginal, mode, colors, fonts } = theme;
  const selection = useMemo(() => editorThemeFor(isOriginal, mode, colors), [isOriginal, mode, colors]);
  const stack = pristine ? undefined : getFont(fonts.code)?.stack;
  const weight = fonts.codeWeight;
  return {
    theme: selection,
    ...(pristine ? {} : { fontFamily: stack, fontSize: fonts.codeSizePx, fontWeight: String(weight) }),
  };
}

/**
 * Monaco measures glyphs when it mounts. If the web font arrives later the cursor drifts, so ask it to re-measure once the
 * code font is ready. Safe to call any time; does nothing when the editor keeps its default font.
 */
export function remeasureWhenReady(monaco: { editor: { remeasureFonts: () => void } } | null | undefined, appearance: EditorAppearance): void {
  if (!monaco || !appearance.fontFamily) return;
  void whenFontReady(appearance.fontFamily, Number(appearance.fontWeight) || 400).then(() => {
    try {
      monaco.editor.remeasureFonts();
    } catch {
      /* editor disposed */
    }
  });
}
