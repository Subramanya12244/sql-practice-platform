import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { APPEARANCE_LINKS, NAV_GROUPS, activeGroup, activeItem, isNavItemCurrent, splitItems, type NavItem } from "../lib/navigation";
import { nextRovingIndex } from "../lib/navFocus";
import { Icon } from "./Icon";
import { chamferClass } from "./ledger";
import { useDisclosureMotion } from "./nav/useDisclosureMotion";

const COLLAPSE_KEY = "df.sidebar.collapsed";

/**
 * Desktop (lg+) left navigation. Phase 4B: no fills and no icons. A group heading is a mono numeral and a label between hairlines;
 * the current page is a 2 px bone rule with a cut top end and bold text (ember is not a navigation colour). The collapsed rail
 * shows the numerals alone.
 *
 * Groups are disclosure sections. Groups are disclosure sections; the group that holds the
 * current page starts open. That is derived from the URL only, so the prerendered HTML and
 * the first client render match. The collapsed (icon-only) preference is read after hydration.
 *
 * Keyboard: after hydration the list is one tab stop (roving tabindex) and Arrow Up/Down, Home and End move between the
 * visible rows; Tab leaves the list. Before hydration every row is tabbable, as plain links are.
 */
export function AppSidebar({ pathname }: { pathname: string }) {
  const current = activeGroup(pathname);
  const here = activeItem(pathname);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(current ? [current] : []));
  // Phase 4B (home): on "/" the rail starts collapsed because the landing page is full-bleed. A stored choice wins everywhere, and the
  // toggle still expands it. `pathname` is known on the server, so the prerendered HTML and the first client render agree.
  const [choice, setChoice] = useState<boolean | null>(null);
  const collapsed = choice ?? pathname === "/";
  const [rove, setRove] = useState<string | null>(null);
  // A group's "More" sub-list starts open when it holds the current page (derived from the URL, so server and client agree).
  const [openMore, setOpenMore] = useState<Set<string>>(() => new Set(here?.item.more ? [here.group] : []));
  // The query (`?lib=pandas`) is not part of the prerendered URL: read it after hydration so the first render matches the server.
  const location = useLocation();
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(location.search), [location.search]);
  useEffect(() => {
    if (here?.item.more) setOpenMore((s) => (s.has(here.group) ? s : new Set(s).add(here.group)));
  }, [here?.item.more, here?.group]);

  useEffect(() => {
    try { const v = localStorage.getItem(COLLAPSE_KEY); if (v === "1" || v === "0") setChoice(v === "1"); } catch { /* storage unavailable */ }
  }, []);
  // Navigating into another group opens it (without closing ones the user opened).
  useEffect(() => {
    if (current) setOpenGroups((s) => (s.has(current) ? s : new Set(s).add(current)));
  }, [current]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setChoice(next);
    try { localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0"); } catch { /* storage unavailable */ }
  };
  // Group expand and collapse: transform and opacity only (FLIP), no height animation. See useDisclosureMotion.
  const navRef = useRef<HTMLElement>(null);
  const groupMotion = useDisclosureMotion(navRef, openGroups);
  const toggleGroup = (id: string, list: HTMLElement | null) => {
    groupMotion(list, !openGroups.has(id));
    setOpenGroups((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // ── Roving focus ────────────────────────────────────────────────────────
  const asideRef = useRef<HTMLElement>(null);
  const rows = (): HTMLElement[] => Array.from(asideRef.current?.querySelectorAll<HTMLElement>("[data-nav-row]") ?? []).filter((el) => !el.closest("[hidden]"));
  const hereTo = here?.item.to;
  useEffect(() => { setRove(hereTo ? `l:${hereTo}` : current ? `g:${current}` : `g:${NAV_GROUPS[0].id}`); }, [hereTo, current]);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const list = rows();
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const to = nextRovingIndex(at, list.length, e.key);
    if (to === null) return;
    e.preventDefault();
    const el = list[to];
    el?.focus();
    setRove(el?.dataset.navKey ?? null);
  };
  // The roving stop must always be a row that is on screen: a collapsed group hides its links.
  const stopValid = (key: string | null) => key !== null && (key.startsWith("g:") || key === "c:toggle"
    || NAV_GROUPS.some((g) => !collapsed && openGroups.has(g.id) && (key === `m:${g.id}` || g.items!.some((n) => `l:${n.to}` === key && (!n.more || openMore.has(g.id))))));
  const stop = stopValid(rove) ? rove : `g:${current ?? NAV_GROUPS[0].id}`;
  const tab = (key: string): { tabIndex?: number; "data-nav-key": string; onFocus: () => void } => ({
    "data-nav-key": key,
    tabIndex: rove === null ? undefined : key === stop ? 0 : -1,
    onFocus: () => setRove(key),
  });

  return (
    <aside
      ref={asideRef}
      onKeyDown={onKeyDown}
      className={`sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-surface-border bg-surface transition-[width] duration-base ease-out lg:flex ${collapsed ? "w-16" : "w-60"}`}
      aria-label="Sidebar"
    >
      <nav ref={navRef} aria-label="Main" className="flex-1 overflow-y-auto overscroll-contain px-2 py-3">
        <ul>
          {NAV_GROUPS.map((g, gi) => {
            const isActive = current === g.id;
            const isOpen = openGroups.has(g.id) && !collapsed;
            const listId = `nav-${g.id}`;
            const { main, more } = splitItems(g);
            const moreOpen = openMore.has(g.id);
            const row = (n: NavItem) => {
              const isHere = isNavItemCurrent(n, pathname, search);
              return (
                <li key={n.to}>
                  <Link
                    to={n.to}
                    title={n.desc}
                    data-nav-row=""
                    aria-current={isHere ? "page" : undefined}
                    {...tab(`l:${n.to}`)}
                    className={`-ml-px block border-l-2 px-3 py-1.5 text-sm transition-colors duration-fast ${isHere ? `${chamferClass("tl", "sm")} border-ink font-bold text-ink` : "border-transparent text-ink-muted hover:bg-hover/5 hover:text-ink"}`}
                  >
                    <span className="block truncate">{n.label}</span>
                  </Link>
                </li>
              );
            };
            return (
              <li key={g.id} data-flip className="relative border-b border-surface-border first:border-t">
                <span aria-hidden className={`nav-num nav-num--rail ${collapsed ? "nav-num--center" : ""}`} data-lit={isActive || isOpen ? "true" : "false"}>{String(gi + 1).padStart(2, "0")}</span>
                <button
                  type="button"
                  data-nav-group={g.id}
                  data-active={isActive ? "true" : "false"}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  data-nav-row=""
                  {...tab(`g:${g.id}`)}
                  title={collapsed ? g.label : undefined}
                  onClick={(e) => (collapsed ? (toggleCollapsed(), setOpenGroups((s) => new Set(s).add(g.id))) : toggleGroup(g.id, e.currentTarget.parentElement?.querySelector<HTMLElement>("[data-group-list]") ?? null))}
                  className={`nav-group-num group flex min-h-[40px] w-full items-center gap-2 ${collapsed ? "px-2" : "pl-9 pr-2"} text-sm transition-colors duration-fast ${isActive ? "font-bold text-ink" : "font-medium text-ink-muted hover:bg-hover/5 hover:text-ink"} ${collapsed ? "justify-center" : ""}`}
                >
                  <span className={collapsed ? "sr-only" : "flex-1 truncate text-left"}>{g.label}</span>
                  {!collapsed && <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform duration-base ease-out ${isOpen ? "rotate-180" : ""}`} aria-hidden />}
                </button>
                <ul id={listId} data-group-list hidden={!isOpen} className="mb-2 ml-[1.1rem] border-l border-surface-border">
                  {main.map(row)}
                  {more.length > 0 && (
                    <li>
                      <button
                        type="button"
                        data-nav-row=""
                        {...tab(`m:${g.id}`)}
                        aria-expanded={moreOpen}
                        aria-controls={`${listId}-more`}
                        onClick={() => setOpenMore((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}
                        className="-ml-px flex w-full items-center gap-1.5 border-l-2 border-transparent px-3 py-1.5 text-left font-mono text-xs text-ink-faint transition-colors duration-fast hover:bg-hover/5 hover:text-ink"
                      >
                        <span className="flex-1">{moreOpen ? "Less" : `More (${more.length})`}</span>
                        <ChevronDown className={`h-3 w-3 shrink-0 transition-transform duration-base ease-out ${moreOpen ? "rotate-180" : ""}`} aria-hidden />
                      </button>
                      <ul id={`${listId}-more`} hidden={!moreOpen} aria-label={`More in ${g.label}`}>
                        {more.map(row)}
                      </ul>
                    </li>
                  )}
                </ul>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="border-t border-surface-border p-2">
        {/* Settings for everyone, signed in or not (the user menu only exists for signed-in visitors). */}
        <NavLink
          to="/settings"
          end
          data-sidebar-settings=""
          aria-label={collapsed ? "Settings" : undefined}
          title={collapsed ? "Settings" : undefined}
          className={({ isActive: here }) => `flex min-h-[36px] items-center gap-2.5 px-2.5 py-2 font-mono text-xs transition-colors duration-fast hover:bg-hover/5 hover:text-ink ${collapsed ? "justify-center" : ""} ${here ? "font-bold text-ink" : "text-ink-faint"}`}
        >
          <Icon icon={Settings} size="nav" />
          {!collapsed && <span>Settings</span>}
        </NavLink>
        {!collapsed && (
          <ul aria-label="Appearance" className="mb-1">
            {APPEARANCE_LINKS.map((a) => (
              <li key={a.id}>
                <NavLink to={a.to} title={a.desc} className={({ isActive: here }) => `block min-h-[36px] px-2.5 py-2 font-mono text-xs transition-colors duration-fast hover:bg-hover/5 hover:text-ink ${here ? "font-bold text-ink" : "text-ink-faint"}`}>{a.label}</NavLink>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          data-nav-row=""
          {...tab("c:toggle")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`flex min-h-[40px] w-full items-center gap-2.5 px-2.5 font-mono text-xs text-ink-faint transition-colors duration-fast hover:bg-hover/5 hover:text-ink ${collapsed ? "justify-center" : ""}`}
        >
          <Icon icon={collapsed ? PanelLeftOpen : PanelLeftClose} size="nav" />
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
