// Applies migrations/*.sql in name order, once each (tracked in schema_migrations). Runs at container start.
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
for (let i = 0; ; i++) {
  try {
    await client.connect();
    break;
  } catch (e) {
    if (i > 40) throw e;
    await new Promise((r) => setTimeout(r, 1000));
  }
}
await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)");
for (const name of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
  const done = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
  if (done.rowCount) continue;
  await client.query("BEGIN");
  try {
    await client.query(readFileSync(`migrations/${name}`, "utf8"));
    await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [name]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}
await client.end();
