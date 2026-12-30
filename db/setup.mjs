// Applies schema.sql then seed.sql. Safe to re-run.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  process.exit(1);
}

const client = new pg.Client({
  connectionString: url,
  ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query("set search_path to foliodesk, public");
  for (const file of ["schema.sql", "seed.sql"]) {
    process.stdout.write(`applying ${file} ... `);
    await client.query(readFileSync(join(here, file), "utf8"));
    console.log("ok");
  }
  const { rows } = await client.query(
    "select (select count(*) from foliodesk.users) as users, (select count(*) from foliodesk.documents) as documents, (select count(*) from foliodesk.document_shares) as shares",
  );
  console.log("counts:", rows[0]);
} catch (error) {
  console.error("\nsetup failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
