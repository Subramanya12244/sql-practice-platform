/**
 * Shared pieces of the Python widgets (D2): a box-and-pointer diagram of names → objects (with optional object → object
 * references, e.g. a wrapper's closure), a drawn call stack and a stdout panel. Pure props in, SVG/HTML out.
 */
export interface HeapObject { id: string; title: string; body: string }
export interface HeapLink { from: string; to: string; label: string }

const NAME_X = 16, NAME_W = 170, OBJ_X = 300, OBJ_W = 250, ROW = 50, TOP = 34, BOX_H = 34;

/**
 * Names on the left (a frame), objects on the right, one arrow per binding. `changed` lists names/object ids touched by the
 * current step (drawn emphasised). Objects nobody refers to are drawn faded with "(no names)".
 */
export function HeapDiagram({ names, objects, links = [], changed, label, frameTitle = "Names (global frame)", heapTitle = "Objects" }: {
  names: { name: string; obj: string }[]; objects: HeapObject[]; links?: HeapLink[]; changed: string[]; label: string; frameTitle?: string; heapTitle?: string;
}) {
  const rows = Math.max(1, names.length, objects.length);
  const W = OBJ_X + OBJ_W + (links.length ? 110 : 16);
  const H = TOP + rows * ROW + 6;
  const ny = (i: number) => TOP + i * ROW;
  const oy = (id: string) => TOP + objects.findIndex((o) => o.id === id) * ROW;
  const referenced = new Set([...names.map((n) => n.obj), ...links.map((l) => l.to)]);
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <text x={NAME_X} y={18} fontSize={12} fontWeight={650} className="muted">{frameTitle}</text>
      <text x={OBJ_X} y={18} fontSize={12} fontWeight={650} className="muted">{heapTitle}</text>
      {names.map((n, i) => {
        const on = changed.includes(n.name);
        const y = ny(i) + BOX_H / 2;
        const ty = oy(n.obj) + BOX_H / 2;
        const x1 = NAME_X + NAME_W, x2 = OBJ_X - 8;
        return (
          <g key={n.name}>
            <rect className="box" data-tone={on ? "info" : undefined} x={NAME_X} y={ny(i)} width={NAME_W} height={BOX_H} rx={6} />
            <text x={NAME_X + 10} y={y + 4} fontSize={n.name.length > 14 ? 11 : 13} className={`klw-mono-svg${on ? " is-on-text" : ""}`}>{n.name}</text>
            <circle cx={x1 - 10} cy={y} r={3.5} className={`head${on ? " is-on" : ""}`} />
            <path className={`arrow${on ? " is-on" : ""}`} d={`M${x1 - 10} ${y} C${x1 + 40} ${y}, ${x2 - 50} ${ty}, ${x2} ${ty}`} />
            <path className={`head${on ? " is-on" : ""}`} d={`M${OBJ_X} ${ty} l-9 -5 v10 z`} />
          </g>
        );
      })}
      {objects.map((o) => {
        const on = changed.includes(o.id);
        const orphan = !referenced.has(o.id);
        const y = oy(o.id);
        return (
          <g key={o.id} className={orphan ? "ghost-soft" : undefined}>
            <rect className="box" data-tone={on ? "info" : undefined} x={OBJ_X} y={y} width={OBJ_W} height={BOX_H} rx={4} />
            <text x={OBJ_X + 8} y={y + 13} fontSize={10} className="muted">{o.title}{orphan ? " (no names)" : ""}</text>
            <text x={OBJ_X + 8} y={y + 28} fontSize={13} className={`klw-mono-svg${on ? " is-on-text" : ""}`}>{o.body}</text>
          </g>
        );
      })}
      {links.map((l, i) => {
        const y1 = oy(l.from) + BOX_H / 2, y2 = oy(l.to) + BOX_H / 2, x = OBJ_X + OBJ_W;
        const bend = x + 40 + i * 14;
        const on = changed.includes(l.from) || changed.includes(l.to);
        return (
          <g key={`${l.from}-${l.to}`}>
            <path className={`arrow${on ? " is-on" : ""}`} d={`M${x} ${y1} C${bend} ${y1}, ${bend} ${y2}, ${x + 9} ${y2}`} />
            <path className={`head${on ? " is-on" : ""}`} d={`M${x} ${y2} l9 -5 v10 z`} />
            <text x={bend - 4} y={(y1 + y2) / 2 + 4} fontSize={10} className="muted">{l.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export interface DrawnFrame { title: string; detail?: string; tone?: "info" | "ok" | "bad" }

/** Frames drawn as a stack: the newest frame on top. `frames` is bottom-first (index 0 is the oldest). */
export function StackDiagram({ frames, label, note }: { frames: DrawnFrame[]; label: string; note?: string }) {
  const W = 560, FH = 44, GAP = 6, TOP = 26;
  const H = TOP + Math.max(1, frames.length) * (FH + GAP) + (note ? 26 : 8);
  const top = [...frames].reverse();
  return (
    <svg className="klw-svg klw-stack-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <text x={16} y={17} fontSize={12} fontWeight={650} className="muted">Call stack (newest frame on top)</text>
      {top.map((f, i) => {
        const y = TOP + i * (FH + GAP);
        return (
          <g key={`${frames.length - i}-${f.title}`} data-tone={f.tone}>
            <rect className="box" x={16 + i * 0} y={y} width={W - 32} height={FH} rx={6} strokeWidth={i === 0 ? 2 : 1} />
            <text x={28} y={y + 18} fontSize={13} fontWeight={i === 0 ? 700 : 500} className="klw-mono-svg">{f.title}</text>
            {f.detail ? <text x={28} y={y + 35} fontSize={11} className="muted">{f.detail}</text> : null}
            {i === 0 ? <text x={W - 28} y={y + 18} fontSize={11} textAnchor="end" className="muted">top: running</text> : null}
          </g>
        );
      })}
      {frames.length === 0 ? <text x={16} y={TOP + 20} fontSize={12} className="muted">(empty)</text> : null}
      {note ? <text x={16} y={H - 10} fontSize={12} className="is-on-text">{note}</text> : null}
    </svg>
  );
}

export function Stdout({ text }: { text: string }) {
  return (
    <div className="klw-card">
      <h4>Printed output (stdout)</h4>
      <pre className="klw-pre" aria-label="Printed output so far">{text.trimEnd() || "(nothing printed yet)"}</pre>
    </div>
  );
}

/** Small CSS additions for the Python diagrams (rendered by the widget through `extraCss`). */
export const PY_CSS = `.klw-svg .klw-mono-svg{font-family:var(--font-code,ui-monospace,monospace)}.klw-svg .ghost-soft{opacity:.55}.klw-svg .ghost-soft .box{stroke-dasharray:4 3}
.klw-py{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}@media (min-width:900px){.klw-py{grid-template-columns:minmax(0,5fr) minmax(0,7fr)}}
.klw-py .klw-svg{min-width:420px}.klw-stage .klw-py>*{min-width:0}`;
