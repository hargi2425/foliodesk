import { readFileSync } from "node:fs";

/**
 * Loads .env.local for the test run. These are integration tests: they talk to
 * the same PostgreSQL database the app uses, because the behaviour worth
 * testing here is the SQL-backed access-control logic itself, not a mock of it.
 */
try {
  const file = readFileSync(".env.local", "utf8");
  for (const line of file.split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
} catch {
  // Fall back to whatever is already in the environment (e.g. CI secrets).
}
