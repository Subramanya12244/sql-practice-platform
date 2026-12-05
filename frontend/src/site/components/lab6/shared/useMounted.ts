import { useEffect, useState } from "react";

/** False on the server and on the hydration render, true after mount: learner-specific state (the event log) renders only then, so
 * the prerendered HTML and the first client render stay identical. */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
