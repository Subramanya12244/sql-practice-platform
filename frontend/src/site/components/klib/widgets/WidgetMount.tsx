/**
 * Mount point for one Knowledge Library widget inside a concept note (D2). `ConceptNoteView` renders one per `note.interactive[]`.
 *
 * Server render and the first client render show a static, meaningful fallback: the caption, a short text summary of what the
 * widget teaches, the "Conceptual simulation" label and a "Start interactive explanation" button. The widget module is
 * imported only on the client (useEffect): when the learner presses the button, or when the fallback scrolls near the
 * viewport. No React.lazy/Suspense (prerendered pages), nothing from the widget reaches the entry bundle.
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { WidgetId } from "../../../lib/klib/types";
import { WIDGET_META } from "../../../lib/klib/widgets/meta";
import { WIDGET_LOADERS } from "./registry";
import type { WidgetProps } from "./WidgetShell";

/** Fallback styles only (the widget brings its own); tiny, rendered inline so SSR output is styled without touching entry CSS. */
const MOUNT_CSS = `.klw-mount{border:1px dashed var(--color-border-strong,var(--color-border));border-radius:10px;padding:14px;display:grid;gap:8px;background:rgb(var(--color-surface-raised));color:rgb(var(--color-ink));min-height:9rem;margin:0}
.klw-mount-t{margin:0;font-weight:650;font-size:1.0625rem;font-family:var(--font-heading,inherit)}.klw-mount p{margin:0}.klw-mount-s{color:rgb(var(--color-ink-muted))}
.klw-mount-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}.klw-mount-b{min-height:44px;min-width:44px;padding:0 16px;border-radius:8px;border:1px solid rgb(var(--color-ink));background:rgb(var(--color-ink));color:rgb(var(--color-surface-raised));font:inherit;font-weight:600;cursor:pointer}
.klw-mount-b:focus-visible{outline:2px solid rgb(var(--color-focus,var(--color-ink)));outline-offset:2px}.klw-mount-b:disabled{opacity:.6;cursor:progress}
.klw-mount-badge{border-radius:4px;background:rgb(var(--color-surface-soft));padding:2px 8px;font-size:.6875rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:rgb(var(--color-ink-muted))}`;

/** Inline `code` spans in a caption (captions are short Md strings). */
function Caption({ text }: { text: string }) {
  const parts = text.split("`");
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>;
}

type LoadState = "idle" | "loading" | "ready" | "error";

export function WidgetMount({ id, caption }: { id: WidgetId; caption: string }) {
  const meta = WIDGET_META[id];
  const loader = WIDGET_LOADERS[id];
  const [state, setState] = useState<LoadState>("idle");
  const [Comp, setComp] = useState<ComponentType<WidgetProps> | null>(null);
  const [focusOnMount, setFocusOnMount] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const started = useRef(false);

  const load = useCallback((byUser: boolean) => {
    if (!loader) return;
    if (byUser) setFocusOnMount(true);
    if (started.current) return;
    started.current = true;
    setState("loading");
    loader().then(
      (m) => { setComp(() => m.default); setState("ready"); },
      () => { started.current = false; setState("error"); },
    );
  }, [loader]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !loader || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(false); } }, { rootMargin: "300px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loader, load]);

  if (state === "ready" && Comp) return <div data-widget-mount={id}><Comp caption={caption} autoFocus={focusOnMount} /></div>;

  const title = meta?.title ?? id;
  return (
    <figure ref={ref} className="klw-mount" data-widget-mount={id} data-state={state} aria-label={`Interactive explanation: ${title}`}>
      <style dangerouslySetInnerHTML={{ __html: MOUNT_CSS }} />
      <div className="klw-mount-row">
        <p className="klw-mount-t">{title}</p>
        <span className="klw-mount-badge">Conceptual simulation</span>
      </div>
      <figcaption><Caption text={caption} /></figcaption>
      {meta ? <p className="klw-mount-s">{meta.summary}</p> : null}
      <div className="klw-mount-row">
        {loader ? (
          <button type="button" className="klw-mount-b" onClick={() => load(true)} disabled={state === "loading"}>
            {state === "loading" ? "Loading interactive explanation…" : state === "error" ? "Retry interactive explanation" : "Start interactive explanation"}
          </button>
        ) : <p className="klw-mount-s">The interactive version of this explanation is not available yet.</p>}
        {state === "error" ? <p role="alert">The interactive explanation could not be loaded. Check your connection and try again.</p> : null}
      </div>
    </figure>
  );
}

export default WidgetMount;
