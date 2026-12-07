// Builds the registry object: the file counts of contentCounts.ts plus the Visual Notes total from the Visual Notes registry
// itself (every provider's list()), so that count follows the notes agent D adds without a second rule here.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { setJsonFetcher } from "../src/site/lib/data";
import { listNotes } from "../src/site/lib/vnotes/registry";
import { FRONTEND, REGISTRY_VERSION, countContent } from "./contentCounts";

export async function buildRegistry(): Promise<Record<string, number>> {
  // The SQL and dataset providers read /data/*.json through getJSON; serve them from public/.
  setJsonFetcher(async (p) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
  const visualNotes = (await listNotes()).length;
  return { v: REGISTRY_VERSION, ...countContent(), visualNotes };
}

export const registryText = (r: Record<string, number>) => `${JSON.stringify(r, null, 2)}\n`;
