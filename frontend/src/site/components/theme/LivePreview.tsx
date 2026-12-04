import { useId, useState } from "react";
import { Badge, Button } from "../ui";
import { CONTROL_CLASS } from "../studio";

const SQL = [
  [["kw", "SELECT"], ["tx", " c.name, "], ["kw", "COUNT"], ["tx", "(*) "], ["kw", "AS"], ["tx", " orders"]],
  [["kw", "FROM"], ["tx", " customers c"]],
  [["kw", "WHERE"], ["tx", " c.country = "], ["st", "'DE'"], ["tx", " "], ["kw", "AND"], ["tx", " c.id > "], ["nu", "10"]],
  [["cm", "-- top buyers first"]],
] as const;
const TOKEN_CLASS: Record<string, string> = { kw: "font-semibold text-code-keyword", st: "text-code-string", nu: "text-code-number", cm: "italic text-code-comment", tx: "" };

const BARS = [38, 62, 48, 80, 56];

/**
 * In-page preview. Everything here uses the same token classes as the rest of the app, so it is a true preview: it re-themes
 * the moment a colour or font changes (and so does the Studio around it).
 */
export function LivePreview() {
  const uid = useId();
  const [selected, setSelected] = useState("two");
  const [tip, setTip] = useState(false);
  return (
    <div className="space-y-4" data-testid="live-preview">
      <div className="rounded-card border border-surface-border bg-surface-raised p-5 shadow-panel">
        <p className="text-label uppercase text-ink-muted">Preview</p>
        <h2 className="mt-1 font-serif text-h2 font-normal text-ink" data-testid="preview-heading">Joins, without the guesswork</h2>
        <p className="mt-2 max-w-prose text-base leading-relaxed text-ink" data-testid="preview-body">
          Body text sets the reading rhythm of every lesson. <span className="text-ink-muted">Muted text carries hints and captions.</span> A <a href="#preview" onClick={(e) => e.preventDefault()} className="text-accent-muted underline underline-offset-2">link</a> uses the muted accent, the text-safe form of the accent colour.
        </p>
        <p className="mt-2 text-sm text-ink-muted">Inline <code className="rounded bg-code-bg px-1.5 py-0.5 font-mono text-[0.9em] text-code-fg" data-testid="preview-inline-code">GROUP BY</code> sits in a sentence.</p>
      </div>

      <div className="overflow-hidden rounded-card border border-surface-border">
        <div className="flex items-center justify-between border-b border-surface-border bg-surface-raised px-3 py-1.5 text-xs text-ink-muted">
          <span>SQL editor</span><span>Ctrl + Enter to run</span>
        </div>
        <pre data-testid="preview-code" className="overflow-x-auto bg-code-bg p-4 font-mono text-code-fg" style={{ fontSize: "var(--code-size, 14px)", lineHeight: 1.6 }}>
          {SQL.map((line, i) => (
            <div key={i} className="flex gap-4">
              <span aria-hidden className="w-4 select-none text-right text-code-comment">{i + 1}</span>
              <code>{line.map(([k, t], j) => <span key={j} className={TOKEN_CLASS[k]}>{t}</span>)}</code>
            </div>
          ))}
        </pre>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-card border border-surface-border bg-surface-raised p-4">
          <h3 className="text-sm font-semibold text-ink">Buttons and states</h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm">Primary</Button>
            <Button size="sm" variant="secondary">Secondary</Button>
            <Button size="sm" variant="ghost">Ghost</Button>
            <Button size="sm" disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="accent">Accent</Badge><Badge tone="success">Passed</Badge><Badge tone="warn">Check</Badge><Badge tone="danger">Failed</Badge><Badge tone="info">Info</Badge>
          </div>
          <div role="radiogroup" aria-label="Selected state sample" className="space-y-1">
            {[["one", "Hover this row"], ["two", "Selected row"], ["three", "Another row"]].map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={selected === id} onClick={() => setSelected(id)}
                className={`flex w-full items-center justify-between rounded-control border px-3 py-2 text-left text-sm transition-colors duration-fast ease-out hover:bg-hover/5 ${selected === id ? "border-selected/60 bg-selected/15 text-ink" : "border-surface-border text-ink-muted"}`}>
                {label}<span className="text-[11px]">{selected === id ? "Selected" : ""}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-card border border-surface-border bg-surface-raised p-4">
          <h3 className="text-sm font-semibold text-ink">Inputs</h3>
          <div>
            <label htmlFor={`${uid}-a`} className="mb-1.5 block text-xs font-medium text-ink">Normal (click to see focus)</label>
            <input id={`${uid}-a`} className={CONTROL_CLASS} placeholder="Search questions" />
          </div>
          <div>
            <label htmlFor={`${uid}-b`} className="mb-1.5 block text-xs font-medium text-ink">Invalid</label>
            <input id={`${uid}-b`} className={CONTROL_CLASS} aria-invalid="true" defaultValue="not a number" aria-describedby={`${uid}-e`} />
            <p id={`${uid}-e`} className="mt-1 text-xs font-medium text-danger">Enter a number.</p>
          </div>
          <div>
            <label htmlFor={`${uid}-c`} className="mb-1.5 block text-xs font-medium text-ink">Disabled</label>
            <input id={`${uid}-c`} className={CONTROL_CLASS} disabled defaultValue="Locked" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <figure className="rounded-card border border-surface-border bg-surface-raised p-4" data-testid="preview-chart">
          <figcaption className="text-sm font-semibold text-ink">Chart sample</figcaption>
          <svg viewBox="0 0 200 90" role="img" aria-label="Bar chart sample with five bars" className="mt-3 w-full">
            <line x1="0" y1="80" x2="200" y2="80" stroke="var(--chart-grid, currentColor)" strokeOpacity="0.6" />
            {BARS.map((h, i) => (
              <rect key={i} x={8 + i * 38} y={80 - h} width="26" height={h} rx="3" fill={`var(--chart-${(i % 5) + 1})`} />
            ))}
          </svg>
          <p className="mt-2 text-xs text-ink-muted">Series colours follow the theme.</p>
        </figure>
        <div className="rounded-card border border-surface-border bg-surface-raised p-4">
          <h3 className="mb-2 text-sm font-semibold text-ink">Table</h3>
          <div className="overflow-hidden rounded-control border border-surface-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-soft text-xs text-ink-muted"><tr><th scope="col" className="px-3 py-1.5 font-medium">Customer</th><th scope="col" className="px-3 py-1.5 text-right font-medium">Orders</th></tr></thead>
              <tbody className="divide-y divide-surface-border text-ink">
                <tr><td className="px-3 py-1.5">Alfreds</td><td className="px-3 py-1.5 text-right tabular-nums">6</td></tr>
                <tr className="bg-selected/15"><td className="px-3 py-1.5">Bergamo</td><td className="px-3 py-1.5 text-right tabular-nums">11</td></tr>
                <tr><td className="px-3 py-1.5">Chop-suey</td><td className="px-3 py-1.5 text-right tabular-nums">4</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div role="group" aria-label="Dialog sample" className="rounded-card border border-surface-border bg-surface-overlay p-4 shadow-overlay">
          <h3 className="text-sm font-semibold text-ink">Dialog</h3>
          <p className="mt-1 text-sm text-ink-muted">Reset your progress in this browser? This cannot be undone.</p>
          <div className="mt-3 flex gap-2"><Button size="sm" variant="danger">Reset</Button><Button size="sm" variant="secondary">Cancel</Button></div>
        </div>
        <div className="rounded-card border border-surface-border bg-surface-raised p-4">
          <h3 className="text-sm font-semibold text-ink">Tooltip</h3>
          <div className="relative mt-3 inline-block">
            <button type="button" className="rounded-control border border-surface-border px-3 py-1.5 text-sm text-ink hover:bg-hover/5" aria-describedby={`${uid}-tip`}
              onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)} onFocus={() => setTip(true)} onBlur={() => setTip(false)}>Hover or focus me</button>
            <span id={`${uid}-tip`} role="tooltip" className={`absolute bottom-full left-0 mb-2 whitespace-nowrap rounded-control border border-surface-border bg-surface-overlay px-2.5 py-1 text-xs text-ink shadow-overlay ${tip ? "opacity-100" : "opacity-0"}`}>Runs the query</span>
          </div>
        </div>
      </div>
    </div>
  );
}
