import { createContext, useContext, type ElementType, type ReactNode } from "react";

/**
 * Schema-notation eyebrow. It replaces the tracked-caps label ("THE PATH") and the dot-and-caps eyebrow.
 *   <SchemaEyebrow table="orders" column="total" type="numeric" />    orders.total  numeric
 *   <SchemaEyebrow section="02">WHERE</SchemaEyebrow>                 -- 02  WHERE
 *   <SchemaEyebrow>Learn</SchemaEyebrow>                              -- LEARN
 * Use the column form when the heading is about a real column or concept with a type, the section form for the Nth part of a page
 * that really has numbered parts, and the plain form for a one-off label. Do not invent numbers to decorate a list of one.
 */
/**
 * The column form (`orders.total  numeric`) reads as code to most learners when it sits over a real heading (audit: dashboard and
 * Learn pages). It renders only inside <SchemaLabels on>, which the home page sets for its data-themed art; everywhere else the
 * column form renders nothing. The section and plain forms are unaffected.
 */
const SchemaLabelsContext = createContext(false);
export function SchemaLabels({ on = true, children }: { on?: boolean; children: ReactNode }) {
  return <SchemaLabelsContext.Provider value={on}>{children}</SchemaLabelsContext.Provider>;
}

export function SchemaEyebrow({ table, column, type, section, children, as, className = "" }: { table?: string; column?: string; type?: string; section?: string | number; children?: ReactNode; as?: ElementType; className?: string }) {
  const Tag = as ?? "p";
  const cls = `schema-eyebrow ${className}`;
  const showColumns = useContext(SchemaLabelsContext);
  if (table !== undefined && column !== undefined) {
    if (!showColumns) return null;
    return (
      <Tag className={cls}>
        <span data-part="name">{`${table}.${column}`}</span>
        {type && <span data-part="type">{type}</span>}
      </Tag>
    );
  }
  const n = section === undefined ? "" : ` ${String(section).padStart(2, "0")}`;
  return (
    <Tag className={cls}>
      <span data-part="mark">{`--${n}`}</span>
      <span data-part="label">{children}</span>
    </Tag>
  );
}
