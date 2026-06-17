import { Pool, QueryResult } from 'pg';
import sqlite3 from 'sqlite3';
import path from 'path';
import { logger } from '../utils/logger';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

let pool: Pool | null = null;
let sqliteDb: sqlite3.Database | null = null;
export let isSQLite = false;

// Helper to parse SQLite rows and deserialize JSON strings into objects
function parseSqliteRow(row: any): any {
  if (!row) return row;
  const newRow = { ...row };
  if (typeof newRow.payload === 'string') {
    try {
      newRow.payload = JSON.parse(newRow.payload);
    } catch {
      // Keep as string if parsing fails
    }
  }
  if (typeof newRow.result === 'string') {
    try {
      newRow.result = JSON.parse(newRow.result);
    } catch {
      // Keep as string if parsing fails
    }
  }
  return newRow;
}

export async function query(
  text: string,
  params?: unknown[]
): Promise<QueryResult> {
  if (isSQLite && sqliteDb) {
    return new Promise((resolve, reject) => {
      // Convert Postgres placeholders ($1, $2, ...) to SQLite placeholders (?)
      const sqliteSql = text.replace(/\$\d+/g, '?');
      
      // Serialize objects (like payload, result) to JSON strings for SQLite
      const mappedParams = (params || []).map((param) => {
        if (param !== null && typeof param === 'object') {
          return JSON.stringify(param);
        }
        return param;
      });

      // SQLite requires using `db.all` for queries returning rows (including RETURNING clauses)
      const isSelectOrReturning = 
        sqliteSql.trim().toLowerCase().startsWith('select') || 
        sqliteSql.toLowerCase().includes('returning');

      if (isSelectOrReturning) {
        sqliteDb!.all(sqliteSql, mappedParams, (err, rows) => {
          if (err) {
            logger.error(`SQLite query error: ${sqliteSql}`, err);
            return reject(err);
          }
          const parsedRows = (rows || []).map(parseSqliteRow);
          resolve({
            rows: parsedRows,
            rowCount: parsedRows.length,
            command: '',
            oid: 0,
            fields: [],
          });
        });
      } else {
        sqliteDb!.run(sqliteSql, mappedParams, function (err) {
          if (err) {
            logger.error(`SQLite execute error: ${sqliteSql}`, err);
            return reject(err);
          }
          resolve({
            rows: [],
            rowCount: this.changes,
            command: '',
            oid: 0,
            fields: [],
          });
        });
      }
    });
  } else if (pool) {
    return pool.query(text, params);
  } else {
    throw new Error('Database not initialized');
  }
}

export async function initializeDatabase() {
  const dbUrl = process.env.DATABASE_URL;

  if (!dbUrl || dbUrl === 'memory://' || dbUrl.startsWith('sqlite://')) {
    isSQLite = true;
    let dbPath = '';

    if (!dbUrl || dbUrl === 'memory://') {
      // Default to jep.db in the project root directory for persistence and visibility
      const projectRoot = path.resolve(__dirname, '../../..');
      dbPath = path.join(projectRoot, 'jep.db');
    } else {
      const relativePath = dbUrl.replace('sqlite://', '');
      dbPath = path.resolve(process.cwd(), relativePath);
    }

    logger.info(`Using SQLite database at ${dbPath}`);

    await new Promise<void>((resolve, reject) => {
      sqliteDb = new sqlite3.Database(dbPath, (err) => {
        if (err) {
          logger.error('Failed to connect to SQLite database', err);
          return reject(err);
        }
        resolve();
      });
    });
  } else {
    isSQLite = false;
    pool = new Pool({
      connectionString: dbUrl,
      max: 20,
    });

    pool.on('error', (err) => {
      logger.error('Unexpected error on idle client', err);
    });

    const client = await pool.connect();
    try {
      await client.query('SELECT NOW()');
      logger.info('Database connection successful');
    } finally {
      client.release();
    }
  }

  await runMigrations();
}

export function getPool() {
  return pool;
}

async function runMigrations() {
  const schema = [
    `CREATE TABLE IF NOT EXISTS workers (
      id UUID PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      status VARCHAR(50) DEFAULT 'idle',
      capacity INTEGER DEFAULT 1,
      current_jobs INTEGER DEFAULT 0,
      last_heartbeat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(name)
    );`,
    `CREATE INDEX IF NOT EXISTS idx_workers_status ON workers(status);`,
    `CREATE INDEX IF NOT EXISTS idx_workers_heartbeat ON workers(last_heartbeat);`,
    
    `CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL CHECK (role IN ('ADMIN', 'USER', 'WORKER')),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`,
    
    `CREATE TABLE IF NOT EXISTS jobs (
      id UUID PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      payload TEXT, -- Stored as TEXT (JSON string) in SQLite, mapped to JSONB in Postgres migration below
      priority INTEGER DEFAULT 0,
      status VARCHAR(50) DEFAULT 'pending',
      worker_id UUID REFERENCES workers(id),
      result TEXT, -- Stored as TEXT (JSON string) in SQLite, mapped to JSONB in Postgres migration below
      worker_review TEXT,
      user_review TEXT,
      error_message TEXT,
      retry_count INTEGER DEFAULT 0,
      max_retries INTEGER DEFAULT 3,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      started_at TIMESTAMP,
      completed_at TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);`,
    `CREATE INDEX IF NOT EXISTS idx_jobs_priority ON jobs(priority);`,
    `CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);`,
    `CREATE INDEX IF NOT EXISTS idx_jobs_worker_id ON jobs(worker_id);`,
    
    `CREATE TABLE IF NOT EXISTS execution_history (
      id UUID PRIMARY KEY,
      job_id UUID NOT NULL REFERENCES jobs(id),
      worker_id UUID REFERENCES workers(id),
      status VARCHAR(50) NOT NULL,
      result TEXT,
      error TEXT,
      started_at TIMESTAMP,
      completed_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );`,
    `CREATE INDEX IF NOT EXISTS idx_history_job_id ON execution_history(job_id);`,
    `CREATE INDEX IF NOT EXISTS idx_history_worker_id ON execution_history(worker_id);`,
    
    `CREATE TABLE IF NOT EXISTS job_assignments (
      id UUID PRIMARY KEY,
      job_id UUID NOT NULL REFERENCES jobs(id),
      worker_id UUID NOT NULL REFERENCES workers(id),
      attempt_number INTEGER DEFAULT 1,
      assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP,
      status VARCHAR(50) DEFAULT 'pending'
    );`,
    `CREATE INDEX IF NOT EXISTS idx_assignments_job ON job_assignments(job_id);`,
    `CREATE INDEX IF NOT EXISTS idx_assignments_worker ON job_assignments(worker_id);`
  ];

  if (isSQLite && sqliteDb) {
    for (const sql of schema) {
      await new Promise<void>((resolve, reject) => {
        sqliteDb!.run(sql, (err) => {
          if (err) {
            logger.error(`SQLite migration failed: ${sql}`, err);
            return reject(err);
          }
          resolve();
        });
      });
    }

    // Attempt to add user_id column to existing jobs table in SQLite
    try {
      await query('ALTER TABLE jobs ADD COLUMN user_id UUID REFERENCES users(id)');
      logger.info('SQLite: added user_id column to jobs table');
    } catch (err: any) {
      // Ignore if column already exists
      if (!err.message.includes('duplicate column name')) {
        logger.debug(`SQLite: user_id column alter statement status: ${err.message}`);
      }
    }

    // Attempt to add worker_review column to existing jobs table in SQLite
    try {
      await query('ALTER TABLE jobs ADD COLUMN worker_review TEXT');
      logger.info('SQLite: added worker_review column to jobs table');
    } catch (err: any) {
      if (!err.message.includes('duplicate column name')) {
        logger.debug(`SQLite: worker_review column alter statement status: ${err.message}`);
      }
    }

    // Attempt to add user_review column to existing jobs table in SQLite
    try {
      await query('ALTER TABLE jobs ADD COLUMN user_review TEXT');
      logger.info('SQLite: added user_review column to jobs table');
    } catch (err: any) {
      if (!err.message.includes('duplicate column name')) {
        logger.debug(`SQLite: user_review column alter statement status: ${err.message}`);
      }
    }
    logger.info('Database migrations completed successfully (SQLite)');
  } else if (pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const sql of schema) {
        let pgSql = sql;
        // Use JSONB instead of TEXT for payload and result columns on PostgreSQL
        if (sql.includes('payload TEXT') || sql.includes('result TEXT')) {
          pgSql = sql.replace(/TEXT/g, 'JSONB');
        }
        await client.query(pgSql);
      }
      // Attempt to add user_id column to existing jobs table in PostgreSQL
      await client.query('ALTER TABLE jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id)');
      await client.query('ALTER TABLE jobs ADD COLUMN IF NOT EXISTS worker_review TEXT');
      await client.query('ALTER TABLE jobs ADD COLUMN IF NOT EXISTS user_review TEXT');
      await client.query('COMMIT');
      logger.info('Database migrations completed successfully (Postgres)');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // Seed default Admin user if not exists
  try {
    const adminCheck = await query('SELECT * FROM users WHERE email = $1', ['admin@jep.com']);
    if (adminCheck.rows.length === 0) {
      const adminId = uuidv4();
      const adminEmail = 'admin@jep.com';
      const adminPasswordHash = bcrypt.hashSync('adminpassword', 10);
      await query(
        `INSERT INTO users (id, name, email, password, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [adminId, 'System Admin', adminEmail, adminPasswordHash, 'ADMIN']
      );
      logger.info(`Default admin user seeded: ${adminEmail}`);
    }
  } catch (err) {
    logger.error('Failed to seed default admin user', err);
  }

  // Seed default User if not exists
  try {
    const userCheck = await query('SELECT * FROM users WHERE email = $1', ['user@jep.com']);
    if (userCheck.rows.length === 0) {
      const userId = uuidv4();
      const userEmail = 'user@jep.com';
      const userPasswordHash = bcrypt.hashSync('userpassword', 10);
      await query(
        `INSERT INTO users (id, name, email, password, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, 'Demo User', userEmail, userPasswordHash, 'USER']
      );
      logger.info(`Default user seeded: ${userEmail}`);
    }
  } catch (err) {
    logger.error('Failed to seed default user', err);
  }

  // Seed default Worker if not exists
  try {
    const workerCheck = await query('SELECT * FROM users WHERE email = $1', ['worker@jep.com']);
    if (workerCheck.rows.length === 0) {
      const workerId = uuidv4();
      const workerEmail = 'worker@jep.com';
      const workerPasswordHash = bcrypt.hashSync('workerpassword', 10);
      await query(
        `INSERT INTO users (id, name, email, password, role)
         VALUES ($1, $2, $3, $4, $5)`,
        [workerId, 'Demo Worker', workerEmail, workerPasswordHash, 'WORKER']
      );
      logger.info(`Default worker user seeded: ${workerEmail}`);
    }
  } catch (err) {
    logger.error('Failed to seed default worker user', err);
  }

  // Ensure all registered WORKER users have a corresponding worker node in the database
  try {
    const workerUsers = await query("SELECT name FROM users WHERE role = 'WORKER'");
    const WorkerModel = require('../models/Worker');
    for (const u of workerUsers.rows) {
      const existingNode = await query('SELECT * FROM workers WHERE name = $1', [u.name]);
      if (existingNode.rows.length === 0) {
        await WorkerModel.registerWorker(u.name, 1);
        logger.info(`Automatically restored/created missing worker node for user: ${u.name}`);
      }
    }
  } catch (err) {
    logger.error('Failed to restore missing worker nodes:', err);
  }
}

export async function closeDatabase() {
  if (pool) {
    await pool.end();
  }
  if (sqliteDb) {
    await new Promise<void>((resolve, reject) => {
      sqliteDb!.close((err) => {
        if (err) {
          logger.error('Failed to close SQLite database', err);
          return reject(err);
        }
        resolve();
      });
    });
  }
}
