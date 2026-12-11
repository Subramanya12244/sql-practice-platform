/** sql-group-by widget (D2): rows drop into region buckets with running aggregates, then collapse to one row per group. */
import { GROUP_SCENARIOS } from "../../../lib/klib/widgets/sqlGroupBy";
import { CodeBlock, DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function SqlGroupByWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="sql-group-by"
      scenarioLabel="Query"
      scenarios={GROUP_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <CodeBlock code={sc.sql} active={step.lines} label="The query" />
          <div className="klw-tables">
            <DataTable caption={step.source.caption} columns={step.source.columns} rows={step.source.rows} />
            <DataTable caption={step.groups.caption} columns={step.groups.columns} rows={step.groups.rows} empty="(no groups yet)" />
          </div>
        </>
      )}
    />
  );
}
