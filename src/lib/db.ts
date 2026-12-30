import { Pool } from "pg";
import { env } from "./env";

/**
 * A single pooled connection, cached across hot reloads in dev and across
 * lambda invocations in production.
 */
const globalForDb = globalThis as unknown as { __foliodeskPool?: Pool };

function createPool(): Pool {
  const connectionString = env.databaseUrl;
  const isLocal =
    connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

  const created = new Pool({
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });

  // FolioDesk owns a dedicated schema so it can share a database with other
  // applications. Pin it on every pooled connection rather than qualifying
  // every table name by hand.
  created.on("connect", (client) => {
    void client.query("set search_path to foliodesk, public");
  });

  return created;
}

export const pool: Pool = globalForDb.__foliodeskPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__foliodeskPool = pool;

export async function query<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function queryOne<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}
