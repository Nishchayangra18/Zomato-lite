// node --env-file=.env scripts/db.mjs inspect   → read-only look at the database
// node --env-file=.env scripts/db.mjs migrate   → apply db/schema.sql in one transaction
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env first.");
  process.exit(1);
}
const sql = neon(url);

async function inspect() {
  const columns = await sql.query(
    `SELECT table_name, column_name, data_type, is_nullable, column_default
       FROM information_schema.columns WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position`,
  );
  if (columns.length === 0) return console.log("The public schema has no tables.");
  for (const table of [...new Set(columns.map((c) => c.table_name))]) {
    const [{ n }] = await sql.query(`SELECT count(*)::int AS n FROM "${table.replaceAll('"', '""')}"`);
    console.log(`\n${table} (${n} rows)`);
    for (const c of columns.filter((c) => c.table_name === table))
      console.log(`  ${c.column_name}  ${c.data_type}${c.is_nullable === "NO" ? "  not null" : ""}  ${c.column_default ?? ""}`);
  }
}

async function migrate() {
  const file = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
  const statements = file.replace(/--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
  await sql.transaction(statements.map((s) => sql.query(s)));
  console.log(`Applied ${statements.length} statements.`);
}

const command = { inspect, migrate }[process.argv[2]];
if (!command) {
  console.error("Use: inspect | migrate");
  process.exit(1);
}
await command();
