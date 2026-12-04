import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getServerThemeState, getThemeState, resolveActive, subscribeTheme, touchTheme } from "../site/lib/theme/store";
import { startThemeRuntime } from "../site/lib/theme/runtime";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "sqlp.theme";

interface ThemeContextValue {
  preference: ThemePreference;
  /** light | dark actually on screen: the default theme follows `preference`; any other Theme Studio theme brings its own mode. */
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  /** Active Theme Studio theme. "original" (the Forged ledger) unless the learner picked another in /settings/theme. */
  themeId: string;
  themeName: string;
  isOriginal: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredPreference(fallback: ThemePreference = "system"): ThemePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore */
  }
  return fallback;
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  return preference === "system" ? getSystemTheme() : preference;
}

export function applyResolvedTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.classList.toggle("light", resolved === "light");
  root.style.colorScheme = resolved;
  root.dataset.theme = resolved;
  // The browser chrome follows the page surface (the values of --bg in site.css).
  // theme-exempt: the ledger page colours for the theme-color meta tag (a meta value cannot read a CSS variable)
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#11100f" : "#f6f2ea");
}

/** `defaultPreference` applies only when nothing is stored; the local app keeps "system". */
export function ThemeProvider({ children, defaultPreference = "system" }: { children: ReactNode; defaultPreference?: ThemePreference }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredPreference(defaultPreference));
  const [legacyResolved, setResolved] = useState<ResolvedTheme>(() =>
    resolveTheme(readStoredPreference(defaultPreference)),
  );
  const studio = useSyncExternalStore(subscribeTheme, getThemeState, getServerThemeState);
  const active = useMemo(() => resolveActive(studio.prefs, legacyResolved), [studio, legacyResolved]);
  const resolved: ResolvedTheme = active.isOriginal ? legacyResolved : active.def.mode;

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    touchTheme();
  }, []);

  // Theme Studio: applies a non-default theme (and font choices) and keeps the pre-paint cache current.
  useEffect(() => startThemeRuntime(), []);

  useEffect(() => {
    const next = resolveTheme(preference);
    setResolved(next);
    // A non-default Studio theme owns the classes and colour-scheme (lib/theme/apply.ts); only the Forged ledger follows this setting.
    // Read the store directly: on the first hydration pass the hook value is still the server snapshot.
    if (resolveActive(getThemeState().prefs, next).isOriginal) applyResolvedTheme(next);

    if (preference !== "system") return;

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const system = resolveTheme("system");
      setResolved(system);
      if (resolveActive(getThemeState().prefs, system).isOriginal) applyResolvedTheme(system);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [preference]);

  const value = useMemo(
    () => ({ preference, resolved, setPreference, themeId: active.def.id, themeName: active.def.name, isOriginal: active.isOriginal }),
    [preference, resolved, setPreference, active],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
