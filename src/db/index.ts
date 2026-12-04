import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const buildPoolConfig = () => {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const isLocalHost =
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      process.env.DATABASE_SSL === 'false';

    return {
      connectionString: databaseUrl,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      max: 10,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 10,
    connectionTimeoutMillis: 15000,
  };
};

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

/**
 * Automatically bootstraps all 8 multi-tenant PostgreSQL tables on external
 * hosts (such as Roar AI managed PostgreSQL) when DATABASE_URL is configured.
 * Leaves AI Studio Cloud SQL schema management completely untouched.
 */
export async function ensureExternalPostgresSchema(): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) return;

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        uid TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        display_name TEXT,
        photo_url TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS holdings (
        id TEXT PRIMARY KEY,
        tenant_code TEXT UNIQUE,
        isolation_mode TEXT NOT NULL DEFAULT 'ISOLATED_TENANT',
        subscription_plan TEXT NOT NULL DEFAULT 'TRIAL_14D',
        owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
        name TEXT NOT NULL,
        name_ku TEXT,
        name_ar TEXT,
        chairman_name TEXT,
        chairman_email TEXT,
        legal_reg_no TEXT,
        currency TEXT NOT NULL DEFAULT 'USD',
        total_revenue_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        total_expenses_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        logo_url TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS tenant_members (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        user_uid TEXT REFERENCES users(uid) ON DELETE SET NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'MEMBER',
        invited_by_uid TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS companies (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        name_ku TEXT,
        name_ar TEXT,
        sector TEXT,
        general_manager TEXT,
        gm_phone TEXT,
        annual_budget_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        spent_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        employee_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        name_ku TEXT,
        name_ar TEXT,
        location TEXT,
        manager TEXT,
        budget_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        spent_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS purchase_orders (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
        po_number TEXT NOT NULL,
        supplier_name TEXT NOT NULL,
        purpose TEXT,
        total_amount_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'USD',
        requested_by TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING_OWNER_APPROVAL',
        owner_decision_note TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        owner_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
        actor_email TEXT NOT NULL,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS holding_module_records (
        id TEXT PRIMARY KEY,
        holding_id TEXT NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
        module_key TEXT NOT NULL,
        record_count INTEGER NOT NULL DEFAULT 0,
        payload_json JSONB NOT NULL,
        updated_by_uid TEXT REFERENCES users(uid) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);
    console.log('[SAS4ERP DB] External PostgreSQL schema verified (8 multi-tenant tables ready).');
  } finally {
    client.release();
  }
}
