import { useEffect, useId, useRef, useState } from "react";

/** An `R G B` token from the site's CSS variables as `#rrggbb` (mermaid derives its other colours from these). Falls back when the page has no tokens (the legacy app). */
function token(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const parts = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return fallback;
  return `#${parts.slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

const isDark = () => (typeof document === "undefined" ? true : !document.documentElement.classList.contains("light"));

// Mermaid is large and only needed on project pages, so it is loaded on demand. Its colours follow the site's theme tokens (charcoal or paper), so the diagram is not a dark box on the paper theme.
async function loadMermaid() {
  const { default: mermaid } = await import("mermaid");
  const dark = isDark();
  const raised = token("--color-surface-raised", dark ? "#191715" : "#fcfaf5");
  const overlay = token("--color-surface-overlay", dark ? "#221f1c" : "#eee9de");
  const edge = token("--color-ink-faint", dark ? "#9c9486" : "#645d52");
  mermaid.initialize({
    startOnLoad: false,
    // "base" takes every colour from the variables below; the stock light theme paints entities lavender, which is not in the palette.
    theme: "base",
    securityLevel: "strict",
    themeVariables: {
      darkMode: dark,
      background: raised,
      mainBkg: raised,
      primaryColor: overlay,
      secondaryColor: overlay,
      tertiaryColor: raised,
      primaryBorderColor: edge,
      nodeBorder: edge,
      primaryTextColor: token("--color-ink", dark ? "#eee8dc" : "#1c1916"),
      lineColor: token("--color-ink-muted", dark ? "#b0a89a" : "#524c42"),
      attributeBackgroundColorOdd: raised,
      attributeBackgroundColorEven: overlay,
    },
  });
  return mermaid;
}

/** Re-render when the learner switches theme: the class on <html> is the theme. */
function useThemeKey(): string {
  const [key, setKey] = useState(() => (isDark() ? "dark" : "light"));
  useEffect(() => {
    const sync = () => setKey(isDark() ? "dark" : "light");
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return key;
}

export function ErDiagram({ source }: { source: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const rawId = useId();
  const themeKey = useThemeKey();
  const id = `er-${rawId.replace(/[^a-zA-Z0-9]/g, "")}-${themeKey}`;

  useEffect(() => {
    let cancelled = false;
    if (!source.trim()) return;

    loadMermaid()
      .then((mermaid) => mermaid.render(id, source))
      .then(({ svg }) => {
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = svg;
        setError(null);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });

    return () => {
      cancelled = true;
    };
  }, [source, id]);

  if (!source.trim()) {
    return (
      <p className="text-sm text-ink-faint">
        No diagram available for this project.
      </p>
    );
  }

  if (error) {
    return (
      <div>
        <p className="mb-2 text-sm text-warn">Could not render the diagram.</p>
        <pre className="overflow-auto rounded bg-surface-overlay p-3 text-xs text-ink-muted">
          {source}
        </pre>
      </div>
    );
  }

  return <div ref={containerRef} className="overflow-auto [&_svg]:mx-auto" />;
}
