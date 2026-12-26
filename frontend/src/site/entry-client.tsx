import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { SiteApp, type InitialPage } from "./SiteApp";
import { Providers } from "./Providers";
import { loadPage, matchRoute, notFoundRoute, routePreload } from "./routes";
import { loadIndex, loadTopics } from "./lib/data";
import { installChunkRecovery } from "./lib/chunkRecovery";
import { recordDiagnostic } from "./lib/diagnostics";
import { installMotionRootSync } from "./lib/motion-studio/rootSync";
import "../index.css";
import "./site.css";
import "./classic-ui.css";
import "./classic-motion.css";

// A tab left open across a deploy asks for chunks that no longer exist: reload once instead of leaving a feature "not available".
installChunkRecovery(window, {
  reload: () => window.location.reload(),
  storage: (() => { try { return window.sessionStorage; } catch { return null; } })(),
  path: () => window.location.pathname,
  // Two codes, so the diagnostics log tells a one-off failure (one reload) from a file that stays missing after it.
  report: (outcome, payload) => {
    if (outcome === "abandoned") return; // the visitor left before the file arrived: not a fault
    const reloading = outcome === "reloading";
    recordDiagnostic({
      category: "NETWORK_ERROR",
      feature: "navigation",
      code: reloading ? "CHUNK_LOAD_RELOAD" : "CHUNK_LOAD_FAILED",
      severity: reloading ? "warn" : "error",
      userMessage: reloading ? "Part of the page did not download, so it was reloaded." : "Part of the page could not be downloaded.",
      technicalMessage: payload instanceof Error ? payload.message : String(payload ?? "vite:preloadError"),
      recoverable: true,
      suggestedAction: reloading ? "None: the page reloads once by itself." : "Check the connection, then reload the page.",
    });
  },
});

// Motion Studio: mirror the profile, speed and effect switches onto <html> (data-df-*, --motion-scale) and keep them in step.
installMotionRootSync();

const root = document.getElementById("root")!;

function app(initial: InitialPage) {
  return (
    <StrictMode>
      <BrowserRouter>
        <Providers>
          <SiteApp initial={initial} />
        </Providers>
      </BrowserRouter>
    </StrictMode>
  );
}

const pageData = document.getElementById("__PAGE__")?.textContent;
const embedded: InitialPage | undefined = pageData ? JSON.parse(pageData) : undefined;
/** Paths compare without a trailing slash (the host drops it, matchRoute ignores it). */
const samePath = (a: string, b: string) => (a.length > 1 ? a.replace(/\/$/, "") : a) === (b.length > 1 ? b.replace(/\/$/, "") : b);

if (embedded) {
  // Prerendered page. The shared index/topics are left out of the HTML to keep
  // it small; fetch them (browser-cached across pages) so hydration matches.
  // The page's own chunk (lib/lazyPage.tsx) is fetched in parallel, so the first render is the real page (F-01). A failed chunk
  // request is not fatal: the page element then keeps the server HTML, and chunkRecovery reloads once.
  const route = embedded.notFound ? notFoundRoute : matchRoute(embedded.path).route;
  Promise.all([loadIndex(), loadTopics(), routePreload(route).catch(() => undefined)]).then(([index, topics]) => {
    const initial = { ...embedded, data: { ...embedded.data, index, topics } };
    if (samePath(embedded.path, window.location.pathname)) {
      hydrateRoot(root, app(initial));
    } else {
      // The host answered an unknown URL with the prerendered 404 page (rendered for "/404"). The layout reads the real URL
      // (sidebar, breadcrumbs, active nav), so hydrating would not match (React #418/#423, audit D-13): render it fresh instead.
      createRoot(root).render(app({ ...initial, path: window.location.pathname, notFound: true }));
    }
  });
} else {
  // Dev server (no prerender): load data first, then render.
  loadPage(window.location.pathname).then(({ data, notFound }) => {
    createRoot(root).render(app({ path: window.location.pathname, data, notFound }));
  });
}

// Offline support for production builds only; dev keeps fresh modules.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => undefined));
}
