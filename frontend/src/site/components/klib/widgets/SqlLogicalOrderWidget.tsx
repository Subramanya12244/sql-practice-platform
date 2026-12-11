/** sql-logical-order widget (D2): a query's clauses evaluated in logical order, with the surviving rows after each. */
import { CLAUSES, LOGICAL_SCENARIOS } from "../../../lib/klib/widgets/sqlLogicalOrder";
import { CodeBlock, DataTable, Strip } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

export default function SqlLogicalOrderWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="sql-logical-order"
      scenarioLabel="Query"
      scenarios={LOGICAL_SCENARIOS}
      render={(step, _i, sc) => {
        const used = CLAUSES.filter((c) => sc.uses.includes(c));
        const on = step.clause < 0 ? -1 : used.indexOf(CLAUSES[step.clause]);
        return (
          <>
            <Strip items={used} on={on} label="Logical evaluation order of this query" />
            <div className="klw-tables">
              <CodeBlock code={sc.sql} active={step.lines} label="The query" />
              {step.table ? <DataTable caption={step.table.caption} columns={step.table.columns} rows={step.table.rows} /> : null}
            </div>
          </>
        );
      }}
    />
  );
}
