import { Check } from "lucide-react";
import type { ThemeDefinition } from "../../lib/theme/types";
import { originalDefinition } from "../../lib/theme/presets";
import type { PresetDefinition } from "../../lib/theme/presets";
import { MiniPreview } from "./MiniPreview";

interface Props {
  presets: readonly PresetDefinition[];
  customThemes: readonly ThemeDefinition[];
  activeId: string;
  /** Mode Original is showing now (its card previews that variant). */
  originalMode: "dark" | "light";
  onSelect: (id: string) => void;
}

function Card({ def, active, kind, description, onSelect }: { def: ThemeDefinition; active: boolean; kind: "Built-in" | "Custom"; description?: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={`theme-card-${def.id}`}
      data-theme-id={def.id}
      onClick={onSelect}
      className={`group flex flex-col gap-2 rounded-card border p-2.5 text-left transition-[border-color,box-shadow,background-color] duration-fast ease-out hover:border-ink-faint ${active ? "border-ink bg-surface-raised ring-1 ring-ink" : "border-surface-border bg-surface"}`}
    >
      <MiniPreview def={def} />
      <span className="flex flex-col items-start gap-1">
        <span className="block text-sm font-semibold leading-tight text-ink">{def.name}</span>
        <span className="block text-[11px] text-ink-muted">{kind} · {def.mode === "dark" ? "Dark" : "Light"}</span>
        {active && (
          <span className="inline-flex items-center gap-1 border border-ink px-2 py-0.5 text-[11px] font-semibold text-ink">
            <Check aria-hidden className="h-3 w-3" />Selected
          </span>
        )}
      </span>
      {description && <span className="text-[11px] leading-snug text-ink-muted">{description}</span>}
    </button>
  );
}

/** Preset gallery: Original, the built-ins, then the learner's custom themes. One radio group; arrow keys are left to Tab here (cards are plain buttons with aria-checked). */
export function ThemeGallery({ presets, customThemes, activeId, originalMode, onSelect }: Props) {
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Built-in themes" className="grid grid-cols-2 gap-2.5">
        {presets.map((p) => (
          <Card
            key={p.id}
            def={p.id === "original" ? originalDefinition(originalMode) : p}
            active={activeId === p.id}
            kind="Built-in"
            description={p.id === "original" ? `${p.description} Follows your dark / light / system choice.` : p.description}
            onSelect={() => onSelect(p.id)}
          />
        ))}
      </div>
      {customThemes.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-ink">Your themes</h3>
          <div role="radiogroup" aria-label="Your custom themes" className="grid grid-cols-2 gap-2.5">
            {customThemes.map((t) => (
              <Card key={t.id} def={t} active={activeId === t.id} kind="Custom" onSelect={() => onSelect(t.id)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
