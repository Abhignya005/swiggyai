import fs from "node:fs";
import path from "node:path";
import type { Pool as PgPool, PoolClient } from "pg";

export type SqlParam = string | number | boolean | null | undefined;

export interface DbClient {
  dialect: "postgres" | "sqlite";
  all<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
}

const DEFAULT_SQLITE_PATH = path.resolve(
  process.cwd(),
  process.env.SQLITE_DB_PATH || "./data/twiggy_genie.db"
);

function normalizeParams(params: SqlParam[]): Array<string | number | null> {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });
}

function toPgPlaceholders(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

interface SqliteStatement {
  all(...params: Array<string | number | null>): unknown[];
  get(...params: Array<string | number | null>): unknown;
  run(...params: Array<string | number | null>): { changes: number | bigint };
}

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

const globalForDb = globalThis as unknown as {
  __twiggyPgPool?: PgPool;
  __twiggySqliteDb?: SqliteDb;
  __twiggySchemaInitialized?: Promise<void>;
};

function getDialect(): "postgres" | "sqlite" {
  const url = process.env.DATABASE_URL?.trim();
  if (url && url.length > 0) return "postgres";

  if (process.env.REQUIRE_POSTGRES === "true") {
    throw new Error(
      "REQUIRE_POSTGRES=true is set, but DATABASE_URL is missing. Configure a Neon/Supabase Postgres connection string."
    );
  }
  return "sqlite";
}

function getSqliteDb(): SqliteDb {
  if (!globalForDb.__twiggySqliteDb) {
    const dir = path.dirname(DEFAULT_SQLITE_PATH);
    fs.mkdirSync(dir, { recursive: true });
    // Load built-in node:sqlite via runtime require so bundlers leave it external
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite = require("node:sqlite") as {
      DatabaseSync: new (filename: string) => SqliteDb;
    };
    const db = new sqlite.DatabaseSync(DEFAULT_SQLITE_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec("PRAGMA busy_timeout = 5000;");
    globalForDb.__twiggySqliteDb = db;
  }
  return globalForDb.__twiggySqliteDb;
}

async function getPgPool(): Promise<PgPool> {
  if (!globalForDb.__twiggyPgPool) {
    const { Pool } = await import("pg");
    const url = process.env.DATABASE_URL || "";
    const disableSsl =
      url.includes("localhost") ||
      url.includes("127.0.0.1") ||
      url.includes("sslmode=disable");
    globalForDb.__twiggyPgPool = new Pool({
      connectionString: url,
      max: 10,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      ssl: disableSsl ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalForDb.__twiggyPgPool;
}

function createSqliteClient(db: SqliteDb): DbClient {
  return {
    dialect: "sqlite",
    async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.prepare(sql).all(...normalizeParams(params)) as T[];
    },
    async get<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const row = db.prepare(sql).get(...normalizeParams(params));
      return (row as T | undefined) ?? null;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const res = db.prepare(sql).run(...normalizeParams(params));
      return { changes: Number(res.changes ?? 0) };
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },
  };
}

function createPgClient(executor: PgPool | PoolClient): DbClient {
  return {
    dialect: "postgres",
    async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const res = await executor.query(toPgPlaceholders(sql), normalizeParams(params));
      return res.rows as T[];
    },
    async get<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const res = await executor.query(toPgPlaceholders(sql), normalizeParams(params));
      return (res.rows[0] as T | undefined) ?? null;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
      const res = await executor.query(toPgPlaceholders(sql), normalizeParams(params));
      return { changes: Number(res.rowCount ?? 0) };
    },
    async exec(sql: string): Promise<void> {
      await executor.query(sql);
    },
  };
}

export async function getDb(): Promise<DbClient> {
  if (getDialect() === "postgres") {
    const pool = await getPgPool();
    return createPgClient(pool);
  }
  return createSqliteClient(getSqliteDb());
}

export async function withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  if (getDialect() === "postgres") {
    const pool = await getPgPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(createPgClient(client));
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  const sqlite = getSqliteDb();
  const txClient = createSqliteClient(sqlite);
  sqlite.exec("BEGIN IMMEDIATE;");
  try {
    const result = await fn(txClient);
    sqlite.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      sqlite.exec("ROLLBACK;");
    } catch {
      // Ignore rollback error if transaction already closed
    }
    throw err;
  }
}

export async function ensureSchema(db?: DbClient): Promise<void> {
  const client = db ?? (await getDb());
  const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");
  await client.exec(sql);

  // Safe additive migrations for existing DBs (preserves all v1 rows)
  const addColumnIfMissing = async (table: string, col: string, ddlPg: string, ddlSqlite: string) => {
    try {
      if (client.dialect === "postgres") {
        await client.exec(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${ddlPg};`);
      } else {
        const cols = await client.all<{ name: string }>(`PRAGMA table_info(${table})`);
        if (!cols.some((c) => c.name === col)) {
          await client.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddlSqlite};`);
        }
      }
    } catch {
      // Column already present
    }
  };

  await addColumnIfMissing("orders", "next_transition_at", "TEXT", "TEXT");
  await addColumnIfMissing("orders", "payment_method", "TEXT NOT NULL DEFAULT 'COD'", "TEXT NOT NULL DEFAULT 'COD'");
  await addColumnIfMissing("orders", "payment_status", "TEXT NOT NULL DEFAULT 'PAY_ON_DELIVERY'", "TEXT NOT NULL DEFAULT 'PAY_ON_DELIVERY'");
  await addColumnIfMissing("orders", "payment_upi_id", "TEXT", "TEXT");
  await addColumnIfMissing("orders", "delivery_address", "TEXT", "TEXT");
  await addColumnIfMissing("orders", "discount_inr", "INTEGER NOT NULL DEFAULT 0", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("orders", "coupon_code", "TEXT", "TEXT");
  await addColumnIfMissing("carts", "applied_coupon_code", "TEXT", "TEXT");
  await addColumnIfMissing("users", "role", "TEXT NOT NULL DEFAULT 'CUSTOMER'", "TEXT NOT NULL DEFAULT 'CUSTOMER'");
  await addColumnIfMissing("users", "merchant_restaurant_id", "TEXT", "TEXT");
  await addColumnIfMissing("users", "strict_allergy_mode", "INTEGER NOT NULL DEFAULT 0", "INTEGER NOT NULL DEFAULT 0");
  await addColumnIfMissing("users", "monthly_budget_inr", "INTEGER NOT NULL DEFAULT 6000", "INTEGER NOT NULL DEFAULT 6000");
  await addColumnIfMissing("users", "delivery_address", "TEXT", "TEXT");
  await addColumnIfMissing("users", "password_hash", "TEXT", "TEXT");

  try {
    await client.exec(
      `CREATE INDEX IF NOT EXISTS idx_orders_next_transition ON orders(next_transition_at);`
    );
  } catch {
    // Index already present
  }

  // Additive tables for server-verified brain-game challenges & reasonable coupons
  await client.exec(`
    CREATE TABLE IF NOT EXISTS brain_game_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      game_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      answer_hash TEXT NOT NULL,
      reward_kind TEXT NOT NULL,
      solved_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value INTEGER NOT NULL,
      max_discount_inr INTEGER NOT NULL,
      min_order_inr INTEGER NOT NULL,
      source_game TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      order_id TEXT,
      created_at TEXT NOT NULL
    );
  `);
  try {
    await client.exec(`CREATE INDEX IF NOT EXISTS idx_coupons_user_id ON coupons(user_id);`);
    await client.exec(`CREATE INDEX IF NOT EXISTS idx_games_user_id ON brain_game_challenges(user_id);`);
  } catch {
    // Indexes already present
  }

  // Run Twiggy Genie 2.0 additive migration (001_v2_schema.sql)
  const migrationPath = path.resolve(process.cwd(), "db", "migrations", "001_v2_schema.sql");
  if (fs.existsSync(migrationPath)) {
    const migSql = fs.readFileSync(migrationPath, "utf8");
    await client.exec(migSql);
  }

  // Run Twiggy Genie 3.0 additive cognitive migration (002_v3_cognitive.sql)
  const v3MigrationPath = path.resolve(process.cwd(), "db", "migrations", "002_v3_cognitive.sql");
  if (fs.existsSync(v3MigrationPath)) {
    const v3Sql = fs.readFileSync(v3MigrationPath, "utf8");
    await client.exec(v3Sql);
  }

  // Run Twiggy Genie 4.0–5.0 additive Cognitive Food OS migration (003_v4_v5_cognitive_os.sql)
  const v4MigrationPath = path.resolve(process.cwd(), "db", "migrations", "003_v4_v5_cognitive_os.sql");
  if (fs.existsSync(v4MigrationPath)) {
    const v4Sql = fs.readFileSync(v4MigrationPath, "utf8");
    await client.exec(v4Sql);
  }

  // Enable pgvector extension opportunistically on Postgres when available
  if (client.dialect === "postgres") {
    try {
      await client.exec(`CREATE EXTENSION IF NOT EXISTS vector;`);
    } catch {
      // Non-fatal: JSON vector cosine fallback remains active
    }
  }
}

export function getDbDialect(): "postgres" | "sqlite" {
  return getDialect();
}

export async function ensureDatabaseReady(): Promise<DbClient> {
  if (!globalForDb.__twiggySchemaInitialized) {
    globalForDb.__twiggySchemaInitialized = (async () => {
      const db = await getDb();
      await ensureSchema(db);
      const countRow = await db.get<{ cnt: number | string }>(
        "SELECT COUNT(*) AS cnt FROM restaurants"
      );
      if (Number(countRow?.cnt ?? 0) === 0) {
        const { seedDatabase } = await import("./seed");
        await seedDatabase(db);
      }
    })().catch((err) => {
      // Never poison the serverless instance with a cached rejected init promise
      globalForDb.__twiggySchemaInitialized = undefined;
      throw err;
    });
  }
  await globalForDb.__twiggySchemaInitialized;
  return getDb();
}

