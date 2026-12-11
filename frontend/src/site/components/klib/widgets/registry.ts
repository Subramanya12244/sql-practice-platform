/**
 * Knowledge Library widget registry (D2): WidgetId → lazy module. Each widget is its own chunk (dynamic import), loaded only by
 * WidgetMount on the client (click or scroll into view). Never import a widget module statically from a page or the sheet.
 * Content may reference only ids registered here (contract §3); `registeredWidgetIds()` is what tests check notes against.
 */
import type { ComponentType } from "react";
import type { WidgetId } from "../../../lib/klib/types";
import type { WidgetProps } from "./WidgetShell";

export type WidgetModule = { default: ComponentType<WidgetProps> };

export const WIDGET_LOADERS: Partial<Record<WidgetId, () => Promise<WidgetModule>>> = {
  // SQL
  "sql-logical-order": () => import("./SqlLogicalOrderWidget"),
  "sql-join": () => import("./SqlJoinWidget"),
  "sql-group-by": () => import("./SqlGroupByWidget"),
  "sql-window-frame": () => import("./SqlWindowFrameWidget"),
  // APIs
  "api-request-lifecycle": () => import("./ApiRequestLifecycleWidget"),
  "api-auth-flow": () => import("./ApiAuthFlowWidget"),
  "api-retry-backoff": () => import("./ApiRetryBackoffWidget"),
  "api-pagination": () => import("./ApiPaginationWidget"),
  // Data engineering
  "de-etl-stages": () => import("./DeEtlStagesWidget"),
  "de-batch-vs-stream": () => import("./DeBatchVsStreamWidget"),
  "de-kafka-flow": () => import("./DeKafkaFlowWidget"),
  "de-airflow-dag": () => import("./DeAirflowDagWidget"),
  "de-data-quality": () => import("./DeDataQualityWidget"),
  // Python
  "py-references": () => import("./PyReferencesWidget"),
  "py-call-stack": () => import("./PyCallStackWidget"),
  "py-generator": () => import("./PyGeneratorWidget"),
  "py-decorator": () => import("./PyDecoratorWidget"),
};

export const registeredWidgetIds = (): WidgetId[] => Object.keys(WIDGET_LOADERS) as WidgetId[];
export const isWidgetRegistered = (id: string): id is WidgetId => id in WIDGET_LOADERS;
