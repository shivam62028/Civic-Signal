import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
const client = connectionString ? postgres(connectionString, { max: 1, prepare: false }) : null;
let schemaReady: Promise<unknown> | undefined;

export async function getDb() {
  if (!client) throw new Error("DATABASE_URL is not configured.");

  schemaReady ??= (async () => {
  await client`
    CREATE TABLE IF NOT EXISTS complaints (
      id text PRIMARY KEY,
      title text NOT NULL,
      description text NOT NULL,
      address text NOT NULL,
      borough text NOT NULL,
      latitude double precision,
      longitude double precision,
      location_status text,
      category text NOT NULL,
      suggested_category text NOT NULL,
      confidence integer NOT NULL,
      model_version text NOT NULL DEFAULT 'keyword-rules',
      status text NOT NULL DEFAULT 'new',
      duplicate_of text,
      created_at text NOT NULL,
      updated_at text NOT NULL
    )
  `;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS latitude double precision`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS longitude double precision`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS location_status text`;
  })();
  await schemaReady;
  return drizzle(client, { schema });
}
