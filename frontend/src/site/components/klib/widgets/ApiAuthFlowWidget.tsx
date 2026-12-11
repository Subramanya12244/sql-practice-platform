/** api-auth-flow widget (D2): OAuth 2.0 authorization code + PKCE as a sequence diagram, with the verbatim HTTP messages. */
import { AUTH_SCENARIOS } from "../../../lib/klib/widgets/apiAuthFlow";
import { KV, SeqDiagram, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const CHANNEL = { front: "Front channel (through the browser)", back: "Back channel (server to server)", local: "Local check" } as const;

export default function ApiAuthFlowWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="api-auth-flow"
      scenarioLabel="Case"
      scenarios={AUTH_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <SeqDiagram actors={sc.actors} messages={sc.messages} current={step.msg} title={`${sc.label}: messages between browser, client app, authorization server and API`} />
          <div className="klw-grid">
            <div className="klw-card">
              <h4><Tag tone={step.channel === "front" ? "warn" : "info"}>{CHANNEL[step.channel]}</Tag> {step.outcome ? <Tag tone={step.outcome.tone}>{step.outcome.label}</Tag> : null}</h4>
              <p className="klw-note">Client app holds:</p>
              {step.clientHolds.length ? <KV items={step.clientHolds} /> : <p className="klw-note">nothing for this sign-in</p>}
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
