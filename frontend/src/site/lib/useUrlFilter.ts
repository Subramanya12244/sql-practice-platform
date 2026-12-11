import { useEffect, useRef, useState } from "react";

/**
 * Text typed into a search field before the app hydrated (F3-02). React attaches its listeners at hydrateRoot, so those input
 * events were never seen and state still holds the prerendered value; the first controlled re-render would then write that
 * value back over what the visitor typed. The field the visitor typed into is still focused, and its `value` differs from the
 * prerendered `defaultValue` (React keeps the two equal for every input it renders), so it can be recognised without knowing
 * the page. Returns `[param, text]` (param = the input's `name`, else `q`) or null. Exported for tests.
 */
export function typedBeforeHydration(doc: Document | undefined = typeof document === "undefined" ? undefined : document): [string, string] | null {
  const el = doc?.activeElement;
  if (!el || el.tagName !== "INPUT") return null;
  const input = el as HTMLInputElement;
  if (input.type !== "search" && input.type !== "text") return null;
  if (!input.value || input.value === input.defaultValue) return null;
  if (input.closest("[role=dialog]")) return null;
  return [input.name || "q", input.value.slice(0, 200)];
}

/**
 * Filter state that lives in the address (`?q=...`). The first render always uses `initial`, so the prerendered HTML and the
 * first client render match; the address is applied after mount and kept in step afterwards (with replaceState, so the
 * back button is not filled with one entry per keystroke). The address is parsed once and held in a ref, so a second run of the
 * mount effect (React StrictMode in development) can never read an address this hook has already rewritten.
 *
 * Text typed into the focused search field before hydration wins over the address for its parameter (see typedBeforeHydration):
 * it is merged into the parsed address, so a filter whose parser ignores that parameter is unaffected.
 */
export function useUrlFilter<T>(initial: T, parse: (search: string) => T, serialize: (value: T) => string): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  const [applied, setApplied] = useState(false);
  const first = useRef<T | null>(null);
  useEffect(() => {
    if (first.current === null) {
      const typed = typedBeforeHydration();
      let search = window.location.search;
      if (typed) {
        const p = new URLSearchParams(search);
        p.set(typed[0], typed[1]);
        search = `?${p.toString()}`;
      }
      first.current = parse(search);
    }
    setValue(first.current);
    setApplied(true);
    // parse is a stable module function; it must not retrigger the one-time read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!applied) return;
    const next = `${window.location.pathname}${serialize(value)}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, "", next);
  }, [value, applied, serialize]);
  return [value, setValue];
}
