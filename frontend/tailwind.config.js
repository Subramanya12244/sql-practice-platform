/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./site.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "rgb(var(--color-surface) / <alpha-value>)",
          raised: "rgb(var(--color-surface-raised) / <alpha-value>)",
          overlay: "rgb(var(--color-surface-overlay) / <alpha-value>)",
          soft: "rgb(var(--color-surface-soft) / <alpha-value>)",
          border: "var(--color-border)",
        },
        brand: {
          DEFAULT: "rgb(var(--color-brand) / <alpha-value>)",
          fg: "rgb(var(--color-brand-fg) / <alpha-value>)",
          ember: "rgb(var(--color-brand-ember) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          muted: "rgb(var(--color-accent-muted) / <alpha-value>)",
          dim: "rgb(var(--color-accent) / 0.10)",
          glow: "rgb(var(--color-accent) / 0.35)",
        },
        secondary: {
          DEFAULT: "rgb(var(--color-secondary, 139 92 246) / <alpha-value>)",
          dim: "rgb(var(--color-secondary, 139 92 246) / 0.10)",
        },
        success: {
          DEFAULT: "rgb(var(--color-success) / <alpha-value>)",
          dim: "rgb(var(--color-success) / 0.10)",
        },
        danger: {
          DEFAULT: "rgb(var(--color-danger) / <alpha-value>)",
          dim: "rgb(var(--color-danger) / 0.10)",
        },
        warn: {
          DEFAULT: "rgb(var(--color-warn) / <alpha-value>)",
          dim: "rgb(var(--color-warn) / 0.10)",
        },
        info: {
          DEFAULT: "rgb(var(--color-info, 29 78 216) / <alpha-value>)",
          dim: "rgb(var(--color-info, 29 78 216) / 0.10)",
        },
        ink: {
          DEFAULT: "rgb(var(--color-ink) / <alpha-value>)",
          muted: "rgb(var(--color-ink-muted) / <alpha-value>)",
          faint: "rgb(var(--color-ink-faint) / <alpha-value>)",
        },
        hover: {
          DEFAULT: "rgb(var(--color-hover) / <alpha-value>)",
        },
        // Text on filled accent/status surfaces (charcoal on ember in dark, white on ember in light).
        "on-accent": "rgb(var(--color-on-accent, 255 255 255) / <alpha-value>)",
        // Phase 4B forged-ledger palette. Fallbacks equal the dark values, so the local workspace (which does not define these) is unaffected.
        steel: "rgb(var(--color-steel, 132 156 172) / <alpha-value>)", // the cold end of the heat ramp; secondary data series
        hot: "rgb(var(--color-hot, 255 190 120) / <alpha-value>)", // the white-hot end of the ramp. Not text-safe on paper: use accent-muted for text
        // The heat ramp, cold to hot. heat-0 is "nothing yet". Always pair with a non-colour cue (HeatGlyph, HeatBar's length and number).
        heat: {
          0: "rgb(var(--heat-0, 46 42 37) / <alpha-value>)",
          1: "rgb(var(--heat-1, 82 98 110) / <alpha-value>)",
          2: "rgb(var(--heat-2, 132 156 172) / <alpha-value>)",
          3: "rgb(var(--heat-3, 255 111 49) / <alpha-value>)",
          4: "rgb(var(--heat-4, 255 190 120) / <alpha-value>)",
        },
        // Studio tokens (styles/tokens.css): the action fill, selection, the code palette. Defaults reproduce the ledger look; a saved theme overrides them.
        cta: "rgb(var(--color-cta, 28 25 22) / <alpha-value>)",
        "on-cta": "rgb(var(--color-on-cta, 246 242 234) / <alpha-value>)",
        primary: "rgb(var(--color-primary, 28 25 22) / <alpha-value>)",
        focus: "rgb(var(--color-focus, 28 25 22) / <alpha-value>)",
        selected: "rgb(var(--color-selected, 62 88 104) / <alpha-value>)",
        code: {
          bg: "rgb(var(--color-code-bg, 17 16 15) / <alpha-value>)",
          fg: "rgb(var(--color-code-fg, 238 232 220) / <alpha-value>)",
          keyword: "rgb(var(--color-code-keyword, 132 156 172) / <alpha-value>)",
          string: "rgb(var(--color-code-string, 228 178 76) / <alpha-value>)",
          number: "rgb(var(--color-code-number, 112 196 142) / <alpha-value>)",
          comment: "rgb(var(--color-code-comment, 176 168 154) / <alpha-value>)",
        },
        // The logo mark (see BrandMark.tsx). One-line revert to the old blue mark is in site.css.
        mark: {
          DEFAULT: "rgb(var(--color-mark, var(--color-brand)) / <alpha-value>)",
          ember: "rgb(var(--color-mark-ember, var(--color-brand-ember)) / <alpha-value>)",
        },
      },
      fontFamily: {
        // Self-hosted on the public site (src/site/styles/fonts.css). The "... Fallback" faces are size-adjusted local fonts, so the swap moves nothing.
        // Each reads the Studio variable (styles/tokens.css) and falls back to the same stack, so the local workspace, which never loads site.css, is unchanged.
        sans: ['var(--font-body, "Inter", "Inter Fallback", system-ui, -apple-system, sans-serif)'],
        mono: ['var(--font-code, "JetBrains Mono", "JetBrains Mono Fallback", ui-monospace, SFMono-Regular, monospace)'],
        // font-display stays the UI heading face (Inter, bold card and section titles). The serif is font-serif, and text-display / text-h1 pick it up in site.css.
        display: ['var(--font-body, "Inter", "Inter Fallback", system-ui, sans-serif)'],
        serif: ['var(--font-heading, "Instrument Serif", "Instrument Serif Fallback", Georgia, serif)'],
      },
      // Type scale: one place for size, leading, tracking and weight. Use text-display, text-h1 ... text-label instead of ad-hoc sizes.
      fontSize: {
        display: ["clamp(2.25rem, 1.4rem + 3.4vw, 3.75rem)", { lineHeight: "1.04", letterSpacing: "-0.03em", fontWeight: "700" }],
        h1: ["clamp(1.75rem, 1.3rem + 1.6vw, 2.5rem)", { lineHeight: "1.12", letterSpacing: "-0.02em", fontWeight: "700" }],
        h2: ["clamp(1.25rem, 1.1rem + 0.7vw, 1.625rem)", { lineHeight: "1.2", letterSpacing: "-0.015em", fontWeight: "700" }],
        h3: ["1.0625rem", { lineHeight: "1.35", letterSpacing: "-0.005em", fontWeight: "600" }],
        lead: ["clamp(1rem, 0.95rem + 0.3vw, 1.1875rem)", { lineHeight: "1.65" }],
        label: ["0.6875rem", { lineHeight: "1.2", letterSpacing: "0.14em", fontWeight: "600" }],
        // A measurement shown large (a count, a percentage, a figure on a rule). Use with font-mono and tabular-nums.
        figure: ["clamp(2rem, 1.4rem + 2.4vw, 3.25rem)", { lineHeight: "1", letterSpacing: "-0.02em", fontWeight: "500" }],
      },
      boxShadow: {
        panel: "var(--shadow-panel)",
        soft: "var(--shadow-soft)",
        glow: "var(--shadow-glow)",
        overlay: "var(--shadow-overlay, var(--shadow-soft))",
      },
      // Radii read CSS variables. site.css sets every one to 0 to 2 px (Phase 4B: the chamfer, not the curve, is the shape language);
      // the fallbacks are Tailwind's own sizes, so the local workspace, which never loads site.css, keeps its look.
      // rounded-full stays a true circle (status dots, radio buttons).
      borderRadius: {
        sm: "var(--radius-sm, 0.125rem)",
        DEFAULT: "var(--radius, 0.25rem)",
        md: "var(--radius-md, 0.375rem)",
        lg: "var(--radius-lg, 0.5rem)",
        xl: "var(--radius-xl, 0.75rem)",
        "2xl": "var(--radius-2xl, 1rem)",
        "3xl": "var(--radius-3xl, 1.5rem)",
        card: "var(--radius-card, 14px)",
        control: "var(--radius-control, 10px)",
      },
      // Motion system (src/site/lib/motion.ts holds the same numbers; a test keeps them equal). Keep animations to transform/opacity.
      transitionDuration: {
        instant: "var(--motion-instant, 100ms)", // press feedback
        fast: "var(--motion-fast, 140ms)", // hover and focus colour, small toggles
        base: "var(--motion-base, 180ms)", // card lift, dropdowns, accordions, tab indicator
        enter: "var(--motion-enter, 220ms)", // content arriving: lists, reveals, modals
        slow: "var(--motion-slow, 280ms)", // progress fills, complex visual changes
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)", // decelerate: things arriving
        "in-out": "cubic-bezier(0.65, 0, 0.35, 1)", // moving between states
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in": {
          from: { opacity: "0", transform: "translateX(-6px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "toast-in": {
          from: { opacity: "0", transform: "translateY(8px) scale(0.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        pop: {
          "0%": { transform: "scale(0.6)", opacity: "0" },
          "60%": { transform: "scale(1.08)", opacity: "1" },
          "100%": { transform: "scale(1)" },
        },
        shimmer: {
          from: { transform: "translateX(-100%)" },
          to: { transform: "translateX(100%)" },
        },
        "status-ping": {
          "0%": { transform: "scale(1)", opacity: "0.6" },
          "100%": { transform: "scale(2.4)", opacity: "0" },
        },
      },
      animation: {
        "fade-in": "fade-in 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-up": "fade-up 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-in": "slide-in 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "toast-in": "toast-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "scale-in": "scale-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both",
        pop: "pop 240ms cubic-bezier(0.22, 1, 0.36, 1) both",
        shimmer: "shimmer 1.4s ease-in-out infinite",
        "status-ping": "status-ping 900ms cubic-bezier(0, 0, 0.2, 1) 1",
      },
    },
  },
  plugins: [],
};
