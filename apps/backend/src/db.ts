import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { config } from "./config.js";

export const pool = new Pool({
  connectionString: config.postgresUrl
});

export async function initDatabase(): Promise<void> {
  const schemaPath = resolve(process.cwd(), "../../ops/schema.sql");
  const schemaSql = await readFile(schemaPath, "utf-8");
  await pool.query(schemaSql);
}

export async function pingDatabase(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
