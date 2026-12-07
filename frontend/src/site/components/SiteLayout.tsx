import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronDown, Github, LogOut, Menu, Moon, Palette, Search, Settings, Shield, Sun, UserRound, X } from "lucide-react";
import { BrandLogo } from "../../components/BrandMark";
import { BRAND } from "../../brand";
import { APPEARANCE_LINKS, NAV_GROUPS, activeGroup, activeItem, isNavItemCurrent, mergedTrail, splitItems, type NavCrumb, type NavItem } from "../lib/navigation";
import { AppSidebar } from "./AppSidebar";
import { prefersReducedMotion } from "./Motion";
import { SearchDialog } from "./SearchDialog";
import { useTheme } from "../../contexts/ThemeContext";
import { SITE_NAME } from "../lib/seo";
import { useMyReviews } from "../lib/reviews";
import { SyncNotices, SyncStatusLine } from "./SyncNotices";
import { useSyncStatus } from "../lib/syncQueue";
import { BreadcrumbTrail, Container, CrumbTrailContext, buttonClass } from "./ui";
import { chamferClass } from "./ledger";
import { useAuth } from "../lib/auth";
import { NAV_MOTION } from "../lib/navMotion";
import { useDisclosureMotion } from "./nav/useDisclosureMotion";
import { useModalFocus } from "./nav/useModalFocus";
import { usePageTransition } from "./nav/usePageTransition";
import { usePresence } from "./nav/usePresence";
import "../styles/nav.css";
import { HelpProvider } from "../help/HelpProvider";
import { HelpButton } from "../help/HelpButton";
import { HomeFooter } from "./home/HomeFooter";

/** Focused pages without the sidebar. */
const AUTH_PATHS = ["/login", "/signup", "/reset-password"];

const REPO_URL = "https://github.com/Subramanya12244/northwind-sql-practice";

/**
 * True when keystrokes belong to a text field. Monaco (Chrome) focuses a plain div with the
 * `native-edit-context` class that is neither an input nor `contentEditable`, so it needs its own check.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return /^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable
    || !!el.closest(".monaco-editor, .native-edit-context, [role=textbox]");
}

/** Close a popover on outside click or Escape, returning focus to its trigger. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement>) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      ref.current?.querySelector<HTMLElement>("button")?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref]);
}

/**
 * Light/dark switch. The prerendered HTML can't know the visitor's theme, so both icons are
 * rendered and CSS (`dark:`) picks one; markup is identical on server and client.
 */
function ThemeButton() {
  const { resolved, setPreference, isOriginal, themeName } = useTheme();
  // A saved Theme Studio theme brings its own light or dark, so a quick flip would do nothing: open the Studio instead.
  if (!isOriginal) {
    return (
      <Link to="/settings/theme" aria-label={`Theme: ${themeName}. Open Theme Studio`} title={`Theme: ${themeName}. Open Theme Studio`}
        className="p-2 text-ink-muted transition-colors duration-fast hover:bg-hover/5 hover:text-ink"><Palette className="h-4 w-4" aria-hidden /></Link>
    );
  }
  const toggle = () => {
    const root = document.documentElement;
    if (!prefersReducedMotion()) {
      root.classList.add("theme-transition");
      window.setTimeout(() => root.classList.remove("theme-transition"), 200);
    }
    setPreference(resolved === "dark" ? "light" : "dark");
  };
  return (
    <button type="button" onClick={toggle} aria-label="Toggle light or dark theme" title="Toggle theme"
      className="p-2 text-ink-muted transition-colors duration-fast hover:bg-hover/5 hover:text-ink">
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden />
      <Moon className="h-4 w-4 dark:hidden" aria-hidden />
    </button>
  );
}

function AccountMenu({ unseen }: { unseen: number }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const sync = useSyncStatus();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useDismiss(open, () => setOpen(false), ref);
  const name = profile?.username ?? "Account";
  const item = "flex items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-hover/5";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true" aria-label={`Account menu for ${name}${sync.state === "failed" ? ", not syncing" : ""}`}
        className={`${chamferClass("tr", "sm", true)} relative inline-flex min-h-[36px] items-center gap-2 border border-[color:var(--color-border-strong)] py-1 pl-1 pr-2.5 text-sm font-medium text-ink [--edge:var(--color-border-strong)] hover:bg-hover/5`}>
        {sync.state === "failed" && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-warn" aria-hidden />}
        <span className="flex h-7 w-7 items-center justify-center bg-ink font-mono text-xs font-bold text-surface" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden max-w-[8rem] truncate sm:inline">{name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-ink-faint" aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label="Account" className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right animate-scale-in rounded-card border border-surface-border bg-surface-raised p-1.5 shadow-soft">
          <p className="truncate px-3 py-2 text-xs text-ink-faint">Signed in as <span className="font-semibold text-ink">{name}</span></p>
          <SyncStatusLine className="px-3 pb-2" />
          <Link role="menuitem" to="/account" className={item}><UserRound className="h-4 w-4 text-ink-faint" aria-hidden /> Account{unseen > 0 && <span className="ml-auto bg-accent px-1.5 font-mono text-[10px] font-bold text-on-accent">{unseen}</span>}</Link>
          <Link role="menuitem" to="/progress" className={item}>Progress</Link>
          <Link role="menuitem" to="/portfolio" className={item}>Portfolio</Link>
          {profile?.role === "admin" && <Link role="menuitem" to="/admin" className={item}><Shield className="h-4 w-4 text-ink-faint" aria-hidden /> Admin</Link>}
          <Link role="menuitem" to="/settings" className={item}><Settings className="h-4 w-4 text-ink-faint" aria-hidden /> Settings</Link>
          <div className="my-1 h-px bg-surface-border" />
          <button role="menuitem" type="button" className={`${item} w-full`} onClick={() => void signOut().then((r) => { if (r.signedOut) navigate("/"); })}><LogOut className="h-4 w-4 text-ink-faint" aria-hidden /> Sign out</button>
        </div>
      )}
    </div>
  );
}

/**
 * `contentKey` identifies the page whose content is on screen (SiteApp passes the path of the page that has finished loading).
 * The route transition plays when it changes, which is when the new content arrives, not when the URL changes. Without it the
 * location is used.
 */
export function SiteLayout({ children, loading, error, contentKey }: { children: ReactNode; loading: boolean; error: string | null; contentKey?: string }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileGroup, setMobileGroup] = useState<string | null>(null);
  const [mobileMore, setMobileMore] = useState<string | null>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const drawer = usePresence(open, NAV_MOTION.panelExit);
  const closeMenu = useCallback(() => setOpen(false), []);
  // Modal behaviour for the drawer: Tab stays inside, Escape closes it, and focus goes back to the button that opened it.
  useModalFocus(open, drawerRef, closeMenu);
  useEffect(() => {
    if (!open) return;
    const t = window.requestAnimationFrame(() => drawerRef.current?.querySelector<HTMLElement>("[data-drawer-close]")?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(t);
  }, [open]);
  // Safari and some touch browsers do not focus a button on click, so the hook has no opener to return to: do it explicitly.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open && (!document.activeElement || document.activeElement === document.body)) menuToggle.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  const groupMotion = useDisclosureMotion(drawerRef, mobileGroup);
  const toggleMobileGroup = (id: string, list: HTMLElement | null) => {
    groupMotion(list, mobileGroup !== id);
    setMobileGroup((v) => (v === id ? null : id));
  };
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);
  const current = activeGroup(location.pathname);
  const here = activeItem(location.pathname);
  // B-04: one trail. A page that names its own crumbs hands them over (CrumbTrailContext); they are merged under the nav group.
  const [pageCrumbs, setPageCrumbs] = useState<NavCrumb[] | null>(null);
  const crumbs = mergedTrail(location.pathname, pageCrumbs);
  // The drawer opens on the group that holds the current page, so the first thing a phone user sees is where they are.
  useEffect(() => {
    if (open) { setMobileGroup(current); setMobileMore(null); }
  }, [open, current]);
  const showSidebar = !AUTH_PATHS.includes(location.pathname);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Route transition: the new content settles in when it arrives (see usePageTransition). Never on first load or reduced motion.
  const mainRef = useRef<HTMLElement>(null);
  usePageTransition(mainRef, contentKey ?? location.pathname);
  const { enabled, session, profile } = useAuth();
  const { unseen } = useMyReviews(session?.user.id);
  const navigate = useNavigate();
  // A seeded account must pick its own password before using the site.
  useEffect(() => {
    if (profile?.must_change_password && location.pathname !== "/account") navigate("/account", { replace: true });
  }, [profile, location.pathname, navigate]);

  const searchButton = (
    <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search (Ctrl+K)"
      className={`${chamferClass("tr", "sm", true)} inline-flex min-h-[36px] items-center gap-2 border border-[color:var(--color-border-strong)] px-2.5 text-sm text-ink-muted transition-colors duration-fast [--edge:var(--color-border-strong)] hover:bg-hover/5 hover:text-ink`}>
      <Search className="h-4 w-4" aria-hidden /> <span className="hidden 2xl:inline">Search</span>
      <kbd className="hidden border border-surface-border px-1 font-mono text-[10px] text-ink-faint 2xl:inline">⌘K</kbd>
    </button>
  );
  const bell = enabled && session ? (
    <Link to="/account#acc-reviews" aria-label={unseen ? `${unseen} new project review${unseen > 1 ? "s" : ""}` : "Notifications: no new reviews"} title="Project reviews"
      className="relative p-2 text-ink-muted transition-colors duration-fast hover:bg-hover/5 hover:text-ink">
      <Bell className="h-4 w-4" aria-hidden />
      {unseen > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center bg-accent px-1 font-mono text-[10px] font-bold text-on-accent" aria-hidden>{unseen}</span>}
    </Link>
  ) : null;
  const account = !enabled ? null : session ? <AccountMenu unseen={unseen} /> : (
    <Link to={["/", "/login", "/signup", "/reset-password"].includes(location.pathname) ? "/login" : `/login?next=${encodeURIComponent(location.pathname)}`}
      className={buttonClass("primary", "sm")}>Sign in</Link>
  );

  return (
    <HelpProvider>
    <div className="flex min-h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-surface">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-surface-border bg-surface">
        <Container wide className="flex h-16 items-center gap-3">
          <Link to="/" className="flex shrink-0 items-center" aria-label={`${SITE_NAME} home`}>
            <BrandLogo height={34} compact />
          </Link>
          {crumbs.length > 0 && <BreadcrumbTrail items={crumbs} className="ml-2 hidden min-w-0 border-l border-surface-border pl-4 md:block" />}
          <div className="ml-auto hidden items-center gap-1.5 lg:flex">
            {searchButton}
            <HelpButton />
            <ThemeButton />
            {bell}
            {account}
          </div>
          <div className="ml-auto flex items-center gap-1 lg:hidden">
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search" className="p-2.5 text-ink-muted hover:bg-hover/5">
              <Search className="h-5 w-5" />
            </button>
            <HelpButton compact />
            {bell}
            <button ref={menuToggle} type="button" className="p-2.5 text-ink-muted hover:bg-hover/5" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </Container>
        <div className={`h-0.5 bg-ink transition-opacity duration-base ${loading ? "animate-pulse opacity-100" : "opacity-0"}`} aria-hidden />
      </header>

      {drawer.mounted && (
        <>
          <div className="nav-backdrop lg:hidden" data-state={drawer.shown ? "open" : "closed"} onClick={closeMenu} aria-hidden />
          <nav id="mobile-nav" ref={drawerRef} data-state={drawer.shown ? "open" : "closed"} {...(open ? {} : { inert: "" })} className="nav-drawer border-l border-surface-border bg-surface lg:hidden" aria-label="Mobile">
            <Container className="flex flex-col gap-1 py-3">
              <div className="flex items-center justify-between pb-1">
                <span className="text-label uppercase text-ink-faint">Menu</span>
                <button type="button" data-drawer-close onClick={closeMenu} className="inline-flex min-h-[40px] items-center gap-1.5 px-2.5 text-sm font-medium text-ink-muted hover:bg-hover/5 hover:text-ink"><X className="h-4 w-4" aria-hidden /> Close</button>
              </div>
              {NAV_GROUPS.map((g, gi) => {
                const isOpen = mobileGroup === g.id;
                const { main, more } = splitItems(g);
                const moreOpen = mobileMore === g.id || (!!here?.item.more && here.group === g.id);
                const link = (n: NavItem) => {
                  const isHere = isNavItemCurrent(n, location.pathname, location.search);
                  return (
                    <Link key={n.to} to={n.to} onClick={() => setOpen(false)} aria-current={isHere ? "page" : undefined}
                      className={`-ml-px flex min-h-[40px] items-center border-l-2 px-3 text-sm transition-colors duration-fast hover:bg-hover/5 hover:text-ink ${isHere ? `${chamferClass("tl", "sm")} border-ink font-bold text-ink` : "border-transparent text-ink-muted"}`}>
                      {n.label}
                    </Link>
                  );
                };
                return (
                  <div key={g.id} data-flip className="relative">
                    <span aria-hidden className="nav-num nav-num--drawer" data-lit={current === g.id || isOpen ? "true" : "false"}>{String(gi + 1).padStart(2, "0")}</span>
                    <button type="button" onClick={(e) => toggleMobileGroup(g.id, e.currentTarget.parentElement?.querySelector<HTMLElement>("[data-group-list]") ?? null)} aria-expanded={isOpen}
                      className={`nav-group-num flex min-h-[44px] w-full items-center gap-3 border-b border-surface-border pl-11 pr-3 text-sm transition-colors duration-fast hover:bg-hover/5 ${current === g.id ? "font-bold text-ink" : "font-medium text-ink-muted"}`}>
                      <span className="flex-1 text-left">{g.label}</span> <ChevronDown className={`h-4 w-4 transition-transform duration-fast ease-out ${isOpen ? "rotate-180 text-ink" : "text-ink-faint"}`} aria-hidden />
                    </button>
                    {/* B-01: no display class on the list itself, so the `hidden` attribute really hides a closed group. */}
                    <div data-group-list hidden={!isOpen} className="ml-3 border-l border-surface-border py-0.5">
                      {main.map(link)}
                      {more.length > 0 && (
                        <>
                          <button type="button" onClick={() => setMobileMore((v) => (v === g.id ? null : g.id))} aria-expanded={moreOpen} aria-controls={`mnav-${g.id}-more`}
                            className="-ml-px flex min-h-[40px] w-full items-center gap-2 border-l-2 border-transparent px-3 text-left font-mono text-xs text-ink-faint hover:bg-hover/5 hover:text-ink">
                            <span className="flex-1">{moreOpen ? "Less" : `More (${more.length})`}</span>
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-fast ease-out ${moreOpen ? "rotate-180" : ""}`} aria-hidden />
                          </button>
                          <div id={`mnav-${g.id}-more`} hidden={!moreOpen}>{more.map(link)}</div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div data-flip className="mt-2 flex items-center justify-between gap-2 border-t border-surface-border pt-3">
                {account}
                <span className="flex items-center gap-1">
                  {APPEARANCE_LINKS.map((a) => <NavLink key={a.id} to={a.to} onClick={() => setOpen(false)} className="px-2 py-2.5 font-mono text-xs text-ink-muted hover:bg-hover/5 hover:text-ink">{a.label}</NavLink>)}
                  <NavLink to="/settings" onClick={() => setOpen(false)} aria-label="Settings" className="p-2.5 text-ink-muted hover:bg-hover/5"><Settings className="h-4 w-4" /></NavLink>
                  <ThemeButton />
                </span>
              </div>
            </Container>
          </nav>
        </>
      )}

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <SyncNotices />
      <div className="flex flex-1">
      {showSidebar && <AppSidebar pathname={location.pathname} />}
      <div className="flex min-w-0 flex-1 flex-col">
      <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 outline-none">
        {error && (
          <Container className="pt-6">
            <p role="alert" className="border border-danger/50 bg-danger-dim px-4 py-3 text-sm text-danger">
              Could not load this page: {error}. Check your connection and try again.
            </p>
          </Container>
        )}
        {crumbs.length > 0 && <Container wide className="pt-3 md:hidden"><BreadcrumbTrail items={crumbs} testId="breadcrumbs-phone" /></Container>}
        <CrumbTrailContext.Provider value={setPageCrumbs}>{children}</CrumbTrailContext.Provider>
      </main>

      {location.pathname === "/" ? <HomeFooter /> : <footer className="rule-heavy mt-16 py-10 text-sm text-ink-muted">
        <Container className="grid gap-8 sm:grid-cols-2 lg:grid-cols-7">
          <div className="lg:col-span-2">
            <p><BrandLogo height={30} label="DataForge" /></p>
            <p className="mt-3 max-w-sm">
              {BRAND.tagline} SQL, Python and data engineering practice with real PostgreSQL and Python in your browser. Sign-up is optional.
            </p>
            <a className="mt-4 inline-flex items-center gap-1.5 underline underline-offset-2 hover:text-ink" href={REPO_URL} rel="noopener">
              <Github className="h-4 w-4" aria-hidden /> Questions on GitHub
            </a>
          </div>
          {/* B-07: the footer columns are the navigation's own groups (main entries), so the two never drift apart. */}
          {NAV_GROUPS.filter((g) => g.id !== "home").map((g) => ({ title: g.label, links: splitItems(g).main.map((i) => [i.to, i.label] as const) })).map((col, ci) => (
            <div key={col.title}>
              <p className="schema-eyebrow min-h-[2.75rem] items-start border-b border-surface-border pb-2"><span data-part="mark">-- {String(ci + 1).padStart(2, "0")}</span> <span data-part="label">{col.title}</span></p>
              <ul className="mt-3 space-y-1.5">
                {col.links.map(([to, label]) => <li key={to}><Link className="hover:text-ink hover:underline hover:underline-offset-2" to={to}>{label}</Link></li>)}
              </ul>
            </div>
          ))}
        </Container>
        <Container className="mt-10 border-t border-surface-border pt-6 font-mono text-xs text-ink-faint">
          © {SITE_NAME}. Free to use. Your practice runs in your browser.
        </Container>
      </footer>}
      </div>
      </div>
    </div>
    </HelpProvider>
  );
}
