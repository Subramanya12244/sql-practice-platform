import type { CSSProperties } from "react";
import { deriveFullTokens } from "../../lib/theme/derive";
import { fontStackResolver } from "../../lib/theme/fonts";
import type { ThemeDefinition } from "../../lib/theme/types";

/** Tokens of `def` as a style object, so a card can show a theme BEFORE it is applied. */
export function scopedTokens(def: ThemeDefinition): CSSProperties {
  return deriveFullTokens(def, undefined, undefined, fontStackResolver) as CSSProperties;
}

/** A real, tiny rendering of a theme: page, card, heading, text, button, code. Uses the same token classes as the app. */
export function MiniPreview({ def }: { def: ThemeDefinition }) {
  return (
    <div aria-hidden style={scopedTokens(def)} className="pointer-events-none select-none rounded-control border border-surface-border bg-surface p-2">
      <div className="rounded-[calc(var(--radius-control)-2px)] border border-surface-border bg-surface-raised p-2">
        <div className="h-1.5 w-2/3 bg-ink" />
        <div className="mt-1.5 h-1 w-full bg-ink-muted" />
        <div className="mt-1 h-1 w-4/5 bg-ink-muted" />
        <div className="mt-2 flex items-center gap-1.5">
          <span className="rounded bg-cta px-1.5 py-0.5 text-[8px] font-bold leading-none text-on-cta">Run</span>
          <span className="rounded border border-surface-border px-1.5 py-0.5 text-[8px] font-semibold leading-none text-accent">Link</span>
        </div>
      </div>
      <div className="mt-1.5 rounded bg-code-bg px-1.5 py-1 font-mono text-[8px] leading-tight text-code-fg">
        <span className="text-code-keyword">SELECT</span> <span className="text-code-number">1</span>, <span className="text-code-string">'a'</span>
      </div>
    </div>
  );
}
