/**
 * Share links in the editors (lib/shareLink.ts holds the format).
 *   - ShareButton: builds the link, copies it, and announces the result; when the clipboard refuses it shows the link in a
 *     read-only field, already selected, to copy by hand.
 *   - useShareIntake: reads a `#share=` link after hydration (prerendered pages have no hash) and on later hash changes.
 *   - SharedCodeBanner: the "Open shared code" / "Keep mine" choice, shown when the learner's own draft would be replaced.
 * Shared code is never run here, and it is only ever passed to an editor as text.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Link2, X } from "lucide-react";
import { buildShareUrl, clearShareHash, decodeShare, readShareHash, type ShareLanguage, type SharePayload } from "../lib/shareLink";

const btn = "inline-flex min-h-[32px] items-center gap-1.5 rounded-control px-2.5 text-xs font-medium transition-colors duration-fast";

export function ShareButton({ build, url, className = "", labelClass = "hidden md:inline" }: {
  /** The code to share, read at click time. */
  build: () => SharePayload;
  /** The address the link opens (defaults to this page with its query). */
  url?: () => string;
  className?: string;
  /** Classes of the visible "Share" text (screen readers always get the label). */
  labelClass?: string;
}) {
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (manual) field.current?.select(); }, [manual]);

  const share = async () => {
    clearTimeout(timer.current);
    setManual(null);
    const res = await buildShareUrl(build(), url?.());
    if (!res.ok) {
      setStatus({ kind: "error", text: res.error });
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(res.value);
      setStatus({ kind: "ok", text: "Share link copied. Anyone with it can open this code." });
      timer.current = setTimeout(() => setStatus(null), 4000);
    } catch {
      setManual(res.value);
      setStatus({ kind: "ok", text: "Copy the share link below." });
    }
  };

  return (
    <span className={`relative inline-flex ${className}`}>
      <button type="button" onClick={() => void share()} title="Copy a link to this code" aria-label="Share code as a link" data-testid="share-code"
        className={`${btn} min-h-[40px] text-ink-muted hover:bg-hover/5 hover:text-ink`}>
        {status?.kind === "ok" && !manual ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
        <span className={labelClass} aria-hidden>Share</span>
      </button>
      {/* One polite live region: the result of every click is read out, and stays readable on screen. */}
      <span aria-live="polite" role="status" className={status ? "absolute right-0 top-full z-30 mt-1 w-72 border border-surface-border bg-surface-raised p-2 text-xs text-ink shadow-lg" : "sr-only"}>
        {status && (
          <span className="flex items-start gap-2">
            <span className={`min-w-0 flex-1 ${status.kind === "error" ? "text-danger" : ""}`}>{status.text}</span>
            <button type="button" aria-label="Close share message" className="shrink-0 text-ink-faint hover:text-ink" onClick={() => { setStatus(null); setManual(null); }}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        )}
        {status && manual && (
          <input ref={field} readOnly value={manual} aria-label="Share link" onFocus={(e) => e.currentTarget.select()}
            className="mt-1.5 w-full border border-surface-border bg-surface px-1.5 py-1 font-mono text-[11px] text-ink" />
        )}
      </span>
    </span>
  );
}

export interface ShareIntake {
  /** A decoded link for this language, waiting for the page to place it. */
  incoming: SharePayload | null;
  /** Why a link could not be opened (damaged, newer version, other language). */
  error: string | null;
  /** Ends the intake: drops the link from the address bar and from state. */
  finish: () => void;
}

/** Reads `#share=` links for one language. `lang` null turns it off (pages that do not take shared code). */
export function useShareIntake(lang: ShareLanguage | null): ShareIntake {
  const [incoming, setIncoming] = useState<SharePayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!lang) return;
    let alive = true;
    const read = () => {
      const token = readShareHash(window.location.hash);
      if (token === null) return;
      void decodeShare(token).then((res) => {
        if (!alive) return;
        if (!res.ok) { setIncoming(null); setError(res.error); return; }
        if (res.value.lang !== lang) {
          setIncoming(null);
          setError(`This link holds ${res.value.lang === "sql" ? "SQL" : "Python"} code, so it does not open in this ${lang === "sql" ? "SQL" : "Python"} editor.`);
          return;
        }
        setError(null);
        setIncoming(res.value);
      });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => { alive = false; window.removeEventListener("hashchange", read); };
  }, [lang]);
  const finish = useCallback(() => {
    clearShareHash();
    setIncoming(null);
    setError(null);
  }, []);
  return { incoming, error, finish };
}

const firstLines = (code: string) => {
  const lines = code.split("\n");
  return lines.length > 12 ? `${lines.slice(0, 12).join("\n")}\n…` : code;
};

/** The choice when a link would replace the learner's own draft, or the reason a link could not open. */
export function SharedCodeBanner({ incoming, error, note, onOpen, onKeep }: {
  incoming: SharePayload | null;
  error?: string | null;
  /** Extra line, e.g. "It was shared from another question." */
  note?: string;
  onOpen: () => void;
  onKeep: () => void;
}) {
  if (!incoming && !error) return null;
  if (!incoming) {
    return (
      <div role="alert" className="flex shrink-0 items-start gap-2 border-b border-surface-border bg-warn-dim px-3 py-2 text-xs text-ink">
        <span className="min-w-0 flex-1">{error}</span>
        <button type="button" onClick={onKeep} className={`${btn} border border-surface-border text-ink hover:bg-hover/10`}>Dismiss</button>
      </div>
    );
  }
  return (
    <section aria-label="Shared code" data-testid="shared-code-banner" className="shrink-0 border-b border-surface-border bg-accent-dim px-3 py-2 text-xs text-ink">
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="min-w-0 flex-[1_1_16rem]">
          <strong>Someone shared {incoming.lang === "sql" ? "a query" : "Python code"} with you.</strong>{" "}
          Your own draft is different. Opening the shared code replaces it in the editor; nothing runs until you press Run.{note ? ` ${note}` : ""}
        </p>
        <span className="flex shrink-0 gap-1.5">
          <button type="button" onClick={onOpen} className={`${btn} bg-ink text-surface hover:opacity-90`}>Open shared code</button>
          <button type="button" onClick={onKeep} className={`${btn} border border-surface-border text-ink hover:bg-hover/10`}>Keep mine</button>
        </span>
      </div>
      <details className="mt-1.5">
        <summary className="cursor-pointer text-ink-muted">Preview the shared code</summary>
        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words border border-surface-border bg-surface p-2 font-mono text-[11px] text-ink">{firstLines(incoming.code)}</pre>
      </details>
    </section>
  );
}

/** One-line confirmation after a link opened without a choice (there was no draft to protect). */
export function SharedCodeNotice({ text, onClose }: { text: string | null; onClose: () => void }) {
  if (!text) return null;
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-b border-surface-border bg-surface-overlay px-3 py-1.5 text-xs text-ink">
      <Link2 className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
      <span className="min-w-0 flex-1">{text}</span>
      <button type="button" aria-label="Close message" onClick={onClose} className="text-ink-faint hover:text-ink"><X className="h-3.5 w-3.5" aria-hidden /></button>
    </div>
  );
}
