/** py-decorator widget (D2): definition-time wrapping (names → function objects, closures) and the call order through wrappers. */
import { DECORATOR_SCENARIOS, describeDecorator } from "../../../lib/klib/widgets/pyDecorator";
import { CodeBlock, Tag } from "./parts";
import { HeapDiagram, PY_CSS, StackDiagram, Stdout } from "./pyParts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function PyDecoratorWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="py-decorator"
      scenarioLabel="Example"
      scenarios={DECORATOR_SCENARIOS}
      extraCss={PY_CSS}
      render={(step, _i, sc) => {
        const summary = describeDecorator(step);
        const ev = step.event;
        return (
          <div className="klw-py">
            <div className="klw-stage">
              <CodeBlock code={sc.code} active={step.lines} label="Python code" />
              <Stdout text={step.stdout} />
            </div>
            <div className="klw-stage">
              <HeapDiagram names={step.names} objects={step.objects} links={step.links} changed={step.changed} label={summary} frameTitle="Names" heapTitle="Function objects" />
              <div className="klw-tags" aria-hidden="true">
                {ev?.kind === "call" ? <Tag tone="info">call {ev.fn}</Tag> : null}
                {ev?.kind === "return" ? <Tag tone="ok">{ev.fn} returned {ev.value}</Tag> : null}
              </div>
              <StackDiagram frames={step.stack.map((f, i) => ({ title: f, tone: i === step.stack.length - 1 && step.stack.length > 1 ? ("info" as const) : undefined }))} label={`Call stack from the bottom: ${step.stack.join(", ")}`} />
              <p className="klw-note">{summary}</p>
              <div className="klw-card">
                <h4>What CPython reports after this code runs</h4>
                <dl className="klw-kv">{sc.facts.map((f) => <div key={f.expr} style={{ display: "contents" }}><dt className="klw-mono">{f.expr}</dt><dd>{f.value}</dd></div>)}</dl>
              </div>
            </div>
          </div>
        );
      }}
    />
  );
}
