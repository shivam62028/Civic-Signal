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
      contact_email text,
      due_at text,
      escalated_at text,
      has_evidence integer NOT NULL DEFAULT 0,
      category_reviewed_at text,
      created_at text NOT NULL,
      updated_at text NOT NULL
    )
  `;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS latitude double precision`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS longitude double precision`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS location_status text`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS contact_email text`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS due_at text`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS escalated_at text`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS has_evidence integer NOT NULL DEFAULT 0`;
  await client`ALTER TABLE complaints ADD COLUMN IF NOT EXISTS category_reviewed_at text`;
  await client`CREATE INDEX IF NOT EXISTS complaints_due_idx ON complaints (due_at) WHERE escalated_at IS NULL`;
  await client`CREATE TABLE IF NOT EXISTS complaint_evidence (complaint_id text PRIMARY KEY REFERENCES complaints(id), mime text NOT NULL, bytes bytea NOT NULL, created_at text NOT NULL)`;
  await client`CREATE TABLE IF NOT EXISTS complaint_audit (id bigserial PRIMARY KEY, complaint_id text NOT NULL REFERENCES complaints(id), actor text NOT NULL, action text NOT NULL, details jsonb NOT NULL, created_at text NOT NULL)`;
  await client`CREATE INDEX IF NOT EXISTS complaint_audit_report_idx ON complaint_audit (complaint_id, id DESC)`;
  await client`CREATE TABLE IF NOT EXISTS api_rate_limits (key text PRIMARY KEY, count integer NOT NULL, reset_at timestamptz NOT NULL)`;
  })();
  await schemaReady;
  return drizzle(client, { schema });
}

export async function getSqlClient() {
  await getDb();
  return client!;
}
