import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Monitor, Moon, Palette, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "../contexts/ThemeContext";

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { preference, setPreference, isOriginal, themeName } = useTheme();
  // The prerendered page cannot know the stored preference; marking one before mount would leave the wrong button pressed after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Another Theme Studio theme is active: dark or light is part of that theme, so the three-way switch would do nothing. Open the Studio instead.
  if (!isOriginal) {
    return (
      <Link
        to="/settings/theme"
        title={`Theme: ${themeName}. Open Theme Studio`}
        aria-label={`Theme: ${themeName}. Open Theme Studio`}
        className="inline-flex items-center gap-1.5 rounded border border-[color:var(--color-border-strong)] bg-surface-overlay/70 px-2.5 py-1.5 text-[11px] font-medium text-ink transition duration-fast hover:bg-surface-raised"
        data-testid="theme-toggle-studio-link"
      >
        <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {!compact && <span className="hidden max-w-[9rem] truncate sm:inline">{themeName}</span>}
      </Link>
    );
  }

  return (
    <div
      className="inline-flex items-center rounded border border-[color:var(--color-border-strong)] bg-surface-overlay/70 p-0.5"
      role="group"
      aria-label="Color theme"
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = mounted && preference === value;
        return (
          <button
            key={value}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => setPreference(value)}
            className={`inline-flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-[11px] font-medium transition duration-fast ${
              active
                ? "bg-surface-raised font-bold text-ink ring-1 ring-ink"
                : "text-ink-faint hover:text-ink"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {!compact && <span className="hidden sm:inline">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
