/** api-request-lifecycle widget (D2): one HTTPS request hop by hop, as a sequence diagram plus the verbatim message. */
import { LIFECYCLE_SCENARIOS } from "../../../lib/klib/widgets/apiRequestLifecycle";
import { KV, SeqDiagram, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function ApiRequestLifecycleWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="api-request-lifecycle"
      scenarioLabel="Situation"
      scenarios={LIFECYCLE_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <SeqDiagram actors={sc.actors} messages={sc.messages} current={step.msg} title={`${sc.label}: messages between client, DNS resolver, web server, app handler and database`} />
          <div className="klw-grid">
            <div className="klw-card">
              <h4><Tag tone="info">{step.layer}</Tag> {sc.messages[step.msg].label}</h4>
              {step.facts ? <KV items={step.facts} /> : <p className="klw-note">{step.title}.</p>}
            </div>
            {step.raw ? (
              <div className="klw-card">
                <h4>{step.raw.label}</h4>
                <pre className="klw-pre">{step.raw.text}</pre>
              </div>
            ) : null}
          </div>
        </>
      )}
    />
  );
}
