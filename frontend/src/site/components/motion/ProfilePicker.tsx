import { useRef, type KeyboardEvent } from "react";
import { Badge } from "../ui";
import { PROFILE_INFO, profileEnables } from "./motionStudioModel";
import type { MotionProfile } from "../../lib/motion-studio/types";

/**
 * The four profiles as a radio group of cards: name, one line on what it is for, and what it switches on. Arrow keys move and
 * select (one tab stop), like the other Studio radio groups. "Custom" appears on the selected card once any effect differs.
 */
export function ProfilePicker({ value, custom, onChange }: { value: MotionProfile; custom: boolean; onChange: (p: MotionProfile) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, step: number) => {
    const next = (from + step + PROFILE_INFO.length) % PROFILE_INFO.length;
    onChange(PROFILE_INFO[next].id);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); move(i, 1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); move(i, -1); }
    else if (e.key === "Home") { e.preventDefault(); move(i, -i); }
    else if (e.key === "End") { e.preventDefault(); move(i, PROFILE_INFO.length - 1 - i); }
  };
  const selected = Math.max(0, PROFILE_INFO.findIndex((p) => p.id === value));
  return (
    <div role="radiogroup" aria-label="Motion profile" className="grid gap-2" data-testid="motion-profiles">
      {PROFILE_INFO.map((p, i) => {
        const checked = p.id === value;
        const enables = profileEnables(p.id);
        return (
          <button key={p.id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={checked} tabIndex={i === selected ? 0 : -1} data-testid={`profile-${p.id}`}
            onClick={() => onChange(p.id)} onKeyDown={(e) => onKey(e, i)}
            className={`border p-3 text-left transition-[background-color,border-color] duration-fast ease-out ${checked ? "border-ink bg-selected/10" : "border-surface-border bg-surface-raised hover:border-[color:var(--color-border-strong)]"}`}>
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{p.label}</span>
              <span className="flex items-center gap-1.5">
                {checked && custom && <Badge tone="accent"><span data-testid="motion-custom">Custom</span></Badge>}
                <span aria-hidden className={`inline-block h-3 w-3 rounded-full border ${checked ? "border-ink bg-ink" : "border-ink-faint"}`} />
              </span>
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{p.summary}</span>
            <span className="mt-1.5 block text-[11px] leading-snug text-ink-faint"><span className="font-medium text-ink-muted">Enables: </span>{enables.length ? enables.join(", ") : "nothing (all motion off)"}</span>
          </button>
        );
      })}
    </div>
  );
}
