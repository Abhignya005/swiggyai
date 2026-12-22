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

  // Safe additive migration for existing DBs created before next_transition_at existed
  try {
    if (client.dialect === "postgres") {
      await client.exec(
        `ALTER TABLE orders ADD COLUMN IF NOT EXISTS next_transition_at TEXT;`
      );
    } else {
      const cols = await client.all<{ name: string }>(`PRAGMA table_info(orders)`);
      if (!cols.some((c) => c.name === "next_transition_at")) {
        await client.exec(`ALTER TABLE orders ADD COLUMN next_transition_at TEXT;`);
      }
    }
    await client.exec(
      `CREATE INDEX IF NOT EXISTS idx_orders_next_transition ON orders(next_transition_at);`
    );
  } catch {
    // Column/index already present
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

