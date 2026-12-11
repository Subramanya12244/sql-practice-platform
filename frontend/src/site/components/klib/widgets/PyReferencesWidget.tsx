/** py-references widget (D2): names bound to objects, aliasing, mutation and rebinding, drawn as boxes and arrows. */
import { REFERENCE_SCENARIOS, describeRefs } from "../../../lib/klib/widgets/pyReferences";
import { CodeBlock } from "./parts";
import { HeapDiagram, PY_CSS, Stdout } from "./pyParts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function PyReferencesWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="py-references"
      scenarioLabel="Example"
      scenarios={REFERENCE_SCENARIOS}
      extraCss={PY_CSS}
      render={(step, _i, sc) => {
        const summary = describeRefs(step);
        return (
          <div className="klw-py">
            <div className="klw-stage">
              <CodeBlock code={sc.code} active={step.lines} label="Python code" />
              <Stdout text={step.stdout} />
            </div>
            <div>
              <HeapDiagram
                names={step.names}
                objects={step.objects.map((o) => ({ id: o.id, title: o.type, body: o.repr }))}
                changed={step.changed}
                label={`Names and objects after line ${step.run}: ${summary}`}
              />
              <p className="klw-note">{summary} Small ints inside a list are drawn as values; in CPython they are objects too.</p>
            </div>
          </div>
        );
      }}
    />
  );
}
