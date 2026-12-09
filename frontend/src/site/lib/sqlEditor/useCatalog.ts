/**
 * React hooks that give an editor its catalog (decision S13: suggest only real names).
 * - `useStaticCatalog`: Northwind's schema.json, available before the database starts (warm start).
 * - `useLiveCatalog`: the running database's own catalog (tables, columns, PK/FK), once `ready`.
 */
import { useEffect, useState } from "react";
import { loadSchema } from "../data";
import type { SchemaTable } from "../../types";
import { catalogFromSchemaTables, type EditorCatalog } from "./catalog";

let staticNorthwind: Promise<EditorCatalog> | null = null;

export function useStaticCatalog(dataset: string | undefined, preset?: SchemaTable[] | null): EditorCatalog | null {
  const [cat, setCat] = useState<EditorCatalog | null>(() => (preset?.length ? catalogFromSchemaTables(preset, "static:preset", "static") : null));
  useEffect(() => {
    if (preset?.length) { setCat(catalogFromSchemaTables(preset, "static:preset", "static")); return; }
    if ((dataset ?? "northwind") !== "northwind") { setCat(null); return; }
    let live = true;
    staticNorthwind ??= loadSchema().then((s) => catalogFromSchemaTables(s, "static:northwind", "static"));
    staticNorthwind.then((c) => { if (live) setCat(c); }, () => { staticNorthwind = null; });
    return () => { live = false; };
  }, [dataset, preset]);
  return cat;
}

/** `describe` reads the live catalog (lib/datasets `describeDataset`); passed in so this module does not import the database. */
export function useLiveCatalog(dataset: string, ready: boolean, describe: (dataset: string) => Promise<SchemaTable[]>): EditorCatalog | null {
  const [cat, setCat] = useState<EditorCatalog | null>(null);
  useEffect(() => {
    setCat(null);
    if (!ready) return;
    let live = true;
    describe(dataset).then((s) => { if (live) setCat(catalogFromSchemaTables(s, `live:${dataset}:${s.length}`, "live")); }, () => undefined);
    return () => { live = false; };
  }, [dataset, ready, describe]);
  return cat;
}
