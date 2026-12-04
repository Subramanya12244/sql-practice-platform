import { lazy, Suspense, useEffect, useState } from "react";
import { Container } from "../ui";
import { Seo } from "../../lib/seo";
import { BRAND } from "../../../brand";

const Page = lazy(() => import("../../pages/ThemeStudioPage").then((m) => ({ default: m.ThemeStudioPage })));

/**
 * Route element for /settings/theme. The Studio and its colour tools load only when the page is opened, so the entry bundle does
 * not grow. The prerendered HTML carries the title, the h1 and the meta tags; the controls arrive with the chunk.
 */
export function LazyThemeStudioPage() {
  // A lazy component that suspends during prerender leaves a failed Suspense marker (React error #419 on hydrate; scripts/check-prerender.mjs
  // fails the build). So the server and the first client render show only the fallback, and the chunk is requested after mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // min-h-screen: the footer must stay below the fold while the chunk loads, otherwise it jumps down when the Studio mounts (CLS 0.6).
  const fallback = <Container wide className="min-h-screen"><h1 className="pt-10 font-display text-h1 text-ink">Theme Studio</h1><p className="mt-3 text-ink-muted">Loading the theme controls...</p></Container>;
  return (
    <>
      <Seo title="Theme Studio" description={`Choose, tune and save a ${BRAND.name} colour theme and fonts.`} path="/settings/theme" noindex />
      {mounted ? <Suspense fallback={fallback}><Page /></Suspense> : fallback}
    </>
  );
}
