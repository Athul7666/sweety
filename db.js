import "dotenv/config";
import pg from "pg";
import { readFileSync } from "node:fs";
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export async function migrate() {
  await db.query(
    readFileSync(new URL("./schema.sql", import.meta.url), "utf8"),
  );
}
