/**
 * Authored dataset notes (Agent B). Each entry loads lazily: the narrative (`<id>.ts`) plus its generated, test-verified data
 * (`generated/<id>.json`: row counts, DDL schema, sample rows, example query results, Northwind question links).
 * Regenerate after changing a query or sample: `VN_UPDATE=1 npx vitest run src/test/vnotesDatasets` (then review the diff).
 */
import type { DatasetContent, DatasetGenerated } from "../../../lib/vnotes/datasets/types";

export interface AuthoredDataset { content: DatasetContent; generated: DatasetGenerated }

const pair = (c: Promise<DatasetContent>, g: Promise<{ default: unknown }>): Promise<AuthoredDataset> =>
  Promise.all([c, g]).then(([content, gen]) => ({ content, generated: gen.default as DatasetGenerated }));

export const AUTHORED_DATASETS: Record<string, () => Promise<AuthoredDataset>> = {
  northwind: () => pair(import("./northwind").then((m) => m.NORTHWIND_CONTENT), import("./generated/northwind.json")),
  hr: () => pair(import("./hr").then((m) => m.HR_CONTENT), import("./generated/hr.json")),
  sales: () => pair(import("./sales").then((m) => m.SALES_CONTENT), import("./generated/sales.json")),
  ecommerce: () => pair(import("./ecommerce").then((m) => m.ECOMMERCE_CONTENT), import("./generated/ecommerce.json")),
  banking: () => pair(import("./banking").then((m) => m.BANKING_CONTENT), import("./generated/banking.json")),
  inventory: () => pair(import("./inventory").then((m) => m.INVENTORY_CONTENT), import("./generated/inventory.json")),
};
