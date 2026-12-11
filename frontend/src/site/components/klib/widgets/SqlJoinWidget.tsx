/** sql-join widget (D2): customers and orders compared row by row; pick the join type to see matched and unmatched rows. */
import { JOIN_SCENARIOS } from "../../../lib/klib/widgets/sqlJoin";
import { CodeBlock, DataTable } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function SqlJoinWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="sql-join"
      scenarioLabel="Join type"
      scenarios={JOIN_SCENARIOS}
      render={(step, _i, sc) => (
        <>
          <CodeBlock code={sc.sql} active={step.lines} label={`${sc.label} join query`} />
          <div className="klw-tables">
            <DataTable caption={step.left.caption} columns={step.left.columns} rows={step.left.rows} />
            <DataTable caption={step.right.caption} columns={step.right.columns} rows={step.right.rows} />
          </div>
          <DataTable caption={step.result.caption} columns={step.result.columns} rows={step.result.rows} empty="(no rows yet)" />
        </>
      )}
    />
  );
}
