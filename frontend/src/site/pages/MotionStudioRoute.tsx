import { lazy, Suspense, useEffect, useState } from "react";
import { BRAND } from "../../brand";
import { Container } from "../components/ui";
import { Seo } from "../lib/seo";

/**
 * Route wrapper for /settings/motion. The Studio itself (profile cards, effect switches, the live preview and the animation
 * primitives it exercises) loads as its own chunk, so none of it is in the entry bundle. The title and meta are set here, outside
 * the lazy part, so the prerendered HTML has them. The lazy part is only requested after mount: a lazy component that suspends
 * during server rendering makes React log error #419 and discard the server HTML, so the server (and the hydration render)
 * show the heading and a short line, and the client then loads the chunk.
 */
const MotionStudioPage = lazy(() => import("./MotionStudioPage").then((m) => ({ default: m.MotionStudioPage })));

export function MotionStudioRoute() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // min-h-screen: the footer must stay below the fold while the chunk loads, otherwise it jumps down when the Studio mounts (CLS 0.6).
  const fallback = <Container wide className="min-h-screen"><h1 className="pt-10 font-display text-h1 text-ink">Motion Studio</h1><p className="mt-3 text-ink-muted">Loading the motion controls...</p></Container>;
  return (
    <>
      <Seo title="Motion Studio" description={`Choose how much ${BRAND.name} moves: profiles, speed and effects, with a live preview.`} path="/settings/motion" noindex />
      {mounted ? <Suspense fallback={fallback}><MotionStudioPage /></Suspense> : fallback}
    </>
  );
}
