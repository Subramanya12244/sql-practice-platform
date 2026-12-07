import { Component, type ErrorInfo, type ReactNode } from "react";
import { classifyError } from "../site/lib/diagnostics";

/**
 * Error boundaries (audit F-06).
 *  - `RouteErrorBoundary` wraps the page inside the layout (SiteApp.tsx), so a page that throws keeps the header, navigation and
 *    footer usable. It resets when the learner navigates (`resetKey` is the page path).
 *  - `ErrorBoundary` is the last resort around the whole app (Providers.tsx), for errors in the layout itself.
 * Both show plain language; the raw message goes to the diagnostics log and a collapsed "Technical details" line only.
 * A chunk that cannot be fetched (a tab left open across a deploy) is handed to lib/chunkRecovery.ts, which reloads once.
 */

/** "Failed to fetch dynamically imported module" (Chrome), "error loading dynamically imported module" (Firefox), "Importing a module script failed" (Safari). */
export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk [\w-]+ failed|Unable to preload CSS/i.test(msg);
}

/** Ask chunkRecovery for its one reload. True when it took it (the page is going away). */
function requestChunkReload(): boolean {
  if (typeof window === "undefined") return false;
  const event = new Event("vite:preloadError", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

export function errorCopy(error: unknown): { title: string; body: string } {
  if (isChunkLoadError(error)) {
    return {
      title: "This page could not be loaded",
      body: "Part of the page did not download, usually because the site was just updated or the connection dropped. Reload to get the latest version. Your progress is saved in this browser.",
    };
  }
  return {
    title: "Something went wrong on this page",
    body: "The rest of the site still works. Try again, or reload the page. Your progress is saved in this browser.",
  };
}

interface FallbackProps {
  error: unknown;
  onRetry?: () => void;
  fullPage?: boolean;
}

function Fallback({ error, onRetry, fullPage }: FallbackProps) {
  const { title, body } = errorCopy(error);
  const detail = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className={fullPage ? "flex min-h-screen flex-col items-center justify-center gap-3 bg-surface p-8 text-center" : "mx-auto flex max-w-xl flex-col items-start gap-3 px-4 py-16"}>
      <h1 className="font-display text-2xl text-ink">{title}</h1>
      <p className="max-w-md text-ink-muted">{body}</p>
      <div className="flex flex-wrap gap-2">
        {onRetry && !isChunkLoadError(error) && (
          <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
        )}
        <button type="button" className={onRetry && !isChunkLoadError(error) ? "btn-secondary" : "btn-primary"} onClick={() => window.location.reload()}>Reload page</button>
        <a className="btn-secondary" href="/">Go to the home page</a>
      </div>
      {detail && (
        <details className="text-xs text-ink-faint">
          <summary className="cursor-pointer">Technical details</summary>
          <p className="mt-1 break-all font-mono">{detail}</p>
        </details>
      )}
    </div>
  );
}

interface State {
  error: unknown;
  key?: string;
}

/** Page-level boundary: resets on navigation, keeps the layout. */
export class RouteErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error("Unknown error") };
  }

  static getDerivedStateFromProps(props: { resetKey: string }, state: State): Partial<State> | null {
    // A different page: forget the old page's error.
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page error:", error, info);
    classifyError(error, "APPLICATION_ERROR", "navigation", { code: isChunkLoadError(error) ? "CHUNK_LOAD_ERROR" : "REACT_RENDER_ERROR" });
    if (isChunkLoadError(error)) requestChunkReload();
  }

  render() {
    if (this.state.error) return <Fallback error={this.state.error} onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

/** App-level boundary: the last resort when the layout itself fails. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error("Unknown error") };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI error:", error, info);
    classifyError(error, "APPLICATION_ERROR", "navigation", { code: isChunkLoadError(error) ? "CHUNK_LOAD_ERROR" : "REACT_RENDER_ERROR" });
    if (isChunkLoadError(error)) requestChunkReload();
  }

  render() {
    if (this.state.error) return <Fallback error={this.state.error} fullPage />;
    return this.props.children;
  }
}
