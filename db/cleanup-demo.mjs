// Removes documents created during QA so the demo workspace looks intentional.
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("set search_path to foliodesk, public");
const { rowCount } = await c.query(
  `delete from documents where title in ('Untitled document', 'sample', 'Access control fixture')`,
);
await c.query(`delete from users where email like '%@example.test'`);
const { rows } = await c.query(
  `select d.title, u.name as owner from documents d join users u on u.id = d.owner_id order by d.updated_at desc`,
);
console.log(`removed ${rowCount} scratch documents. remaining:`);
console.table(rows);
await c.end();
