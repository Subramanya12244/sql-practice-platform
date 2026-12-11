/** py-call-stack widget (D2): frames pushed and popped for recursion and an exception unwinding the stack. */
import { STACK_SCENARIOS, describeStack, frameTitle } from "../../../lib/klib/widgets/pyCallStack";
import { CodeBlock, Tag } from "./parts";
import { PY_CSS, StackDiagram, Stdout } from "./pyParts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function PyCallStackWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="py-call-stack"
      scenarioLabel="Example"
      scenarios={STACK_SCENARIOS}
      extraCss={PY_CSS}
      render={(step, _i, sc) => {
        const ev = step.event;
        const top = step.stack.length - 1;
        const frames = step.stack.map((f, i) => ({
          title: frameTitle(f),
          detail: [f.note, f.locals.length ? `locals: ${f.locals.map(([k, v]) => `${k} = ${v}`).join(", ")}` : f.fn === "<module>" ? "module-level code" : "no locals"].filter(Boolean).join(" · "),
          tone: i === top ? (step.error ? ("bad" as const) : ("info" as const)) : undefined,
        }));
        const note = ev?.kind === "return" ? `returned ${ev.value} from ${ev.fn}, frame popped` : ev?.kind === "unwind" ? `${step.error}: ${ev.fn} frame unwound` : ev?.kind === "call" ? `pushed ${ev.fn}` : undefined;
        return (
          <div className="klw-py">
            <div className="klw-stage">
              <CodeBlock code={sc.code} active={step.lines} label="Python code" />
              <Stdout text={step.stdout} />
            </div>
            <div className="klw-stage">
              <div className="klw-tags" aria-hidden="true">
                {ev?.kind === "call" ? <Tag tone="info">push: {ev.fn}()</Tag> : null}
                {ev?.kind === "return" ? <Tag tone="ok">pop: {ev.fn} returned {ev.value}</Tag> : null}
                {ev?.kind === "unwind" ? <Tag tone="bad">unwind: {ev.fn}</Tag> : null}
                <Tag tone="muted">depth {step.stack.length}</Tag>
              </div>
              <StackDiagram frames={frames} note={note} label={describeStack(step)} />
              <p className="klw-note">{describeStack(step)}</p>
            </div>
          </div>
        );
      }}
    />
  );
}
