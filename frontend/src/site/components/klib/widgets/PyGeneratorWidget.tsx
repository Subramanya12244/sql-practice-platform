/** py-generator widget (D2): a generator's frame paused at yield and resumed by next()/send(), with its state and locals. */
import { GENERATOR_SCENARIOS, describeGen, type GenStep } from "../../../lib/klib/widgets/pyGenerator";
import { CodeBlock } from "./parts";
import { PY_CSS, Stdout } from "./pyParts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const STATE_WORD: Record<string, string> = { GEN_CREATED: "created, not started", GEN_RUNNING: "running", GEN_SUSPENDED: "suspended at yield", GEN_CLOSED: "closed (finished)" };

/** Caller on the left, generator frame on the right, the hand-off arrow between them. */
function HandoffDiagram({ step }: { step: GenStep }) {
  const W = 600, H = 190, BW = 210, BH = 150, LX = 16, RX = W - BW - 16, TOP = 24;
  const g = step.gen;
  const lines = g ? (g.locals.length ? g.locals.map(([k, v]) => `${k} = ${v}`) : ["(no locals)"]) : ["(does not exist yet)"];
  const h = step.handoff;
  const y = TOP + BH / 2;
  return (
    <svg className="klw-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${describeGen(step)}${h ? ` Control handed ${h.dir === "in" ? "to the generator" : "back to the caller"}: ${h.label}.` : ""}`}>
      <g data-tone={step.where === "caller" ? "info" : undefined}>
        <rect className="box" x={LX} y={TOP} width={BW} height={BH} rx={8} strokeWidth={step.where === "caller" ? 2.5 : 1} />
        <text x={LX + 12} y={TOP + 22} fontSize={13} fontWeight={700}>Caller (&lt;module&gt;)</text>
        <text x={LX + 12} y={TOP + 42} fontSize={11} className="muted">{step.where === "caller" ? "running" : "waiting inside next()/send()"}</text>
      </g>
      <g data-tone={g?.state === "GEN_CLOSED" ? "muted" : step.where === "generator" ? "info" : undefined} className={g ? undefined : "ghost-soft"}>
        <rect className="box" x={RX} y={TOP} width={BW} height={BH} rx={8} strokeWidth={step.where === "generator" ? 2.5 : 1} strokeDasharray={g?.state === "GEN_CLOSED" || !g ? "5 4" : undefined} />
        <text x={RX + 12} y={TOP + 22} fontSize={13} fontWeight={700}>Generator g</text>
        <text x={RX + 12} y={TOP + 40} fontSize={11} className="klw-mono-svg">{g?.state ?? "—"}</text>
        <text x={RX + 12} y={TOP + 56} fontSize={11} className="muted">{g ? STATE_WORD[g.state] + (g.at ? `, line ${g.at}` : "") : "no generator yet"}</text>
        {lines.slice(0, 5).map((l, i) => <text key={l} x={RX + 12} y={TOP + 80 + i * 16} fontSize={12} className="klw-mono-svg">{l}</text>)}
      </g>
      {h ? (
        <g>
          {h.dir === "in"
            ? <><path className="arrow is-on" d={`M${LX + BW + 4} ${y} H${RX - 12}`} /><path className="head is-on" d={`M${RX - 2} ${y} l-11 -6 v12 z`} /></>
            : <><path className="arrow is-on" d={`M${RX - 4} ${y} H${LX + BW + 12}`} /><path className="head is-on" d={`M${LX + BW + 2} ${y} l11 -6 v12 z`} /></>}
          <text x={W / 2} y={y - 10} textAnchor="middle" fontSize={13} className="klw-mono-svg is-on-text">{h.label}</text>
          <text x={W / 2} y={y + 22} textAnchor="middle" fontSize={11} className="muted">{h.dir === "in" ? "control goes in" : "control comes back"}</text>
        </g>
      ) : null}
    </svg>
  );
}

export default function PyGeneratorWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="py-generator"
      scenarioLabel="Example"
      scenarios={GENERATOR_SCENARIOS}
      extraCss={PY_CSS}
      render={(step, _i, sc) => (
        <div className="klw-py">
          <div className="klw-stage">
            <CodeBlock code={sc.code} active={step.lines} label="Python code" />
            <Stdout text={step.stdout} />
          </div>
          <div>
            <HandoffDiagram step={step} />
            <p className="klw-note">{describeGen(step)}</p>
          </div>
        </div>
      )}
    />
  );
}
