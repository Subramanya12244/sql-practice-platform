// HL2 helper: run SQL files/statements against the site's Northwind in PGlite.
// usage: node nw.mjs "<sql>" [more sql...]   (each arg runs in its own rolled-back transaction; prints rows of the last statement as TSV)
import { PGlite } from "/Users/subramanyaacharya/Downloads/project/sql-practice-platform-dualformat/frontend/node_modules/@electric-sql/pglite/dist/index.js";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(readFileSync("/Users/subramanyaacharya/Downloads/project/sql-practice-platform-dualformat/frontend/public/data/northwind.sql", "utf8"));
for (const q of process.argv.slice(2)) {
  console.log("### " + q.replace(/\s+/g, " ").slice(0, 120));
  try {
    await db.exec("BEGIN");
    let res;
    try { res = await db.exec(q); } finally { await db.exec("ROLLBACK"); }
    const r = res[res.length - 1];
    if (r.fields.length) console.log(r.fields.map((f) => f.name).join("\t"));
    for (const row of r.rows.slice(0, 40)) console.log(Object.values(row).map((v) => v instanceof Date ? v.toISOString() : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)).join("\t"));
    console.log(`(${r.rows.length} rows${r.affectedRows ? ", affected " + r.affectedRows : ""})`);
  } catch (e) { console.log("ERROR: " + e.message); }
}
