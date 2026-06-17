import { v4 as uuidv4 } from 'uuid';
import { query } from '../database/connection';
import { logger } from '../utils/logger';

export interface Worker {
  id: string;
  name: string;
  status: 'idle' | 'busy' | 'offline';
  capacity: number;
  current_jobs: number;
  last_heartbeat: Date;
  created_at: Date;
  updated_at: Date;
}

export async function registerWorker(
  name: string,
  capacity: number = 1
): Promise<Worker> {
  // Check if worker with this name already exists to allow re-registration/upsert
  const existing = await query('SELECT * FROM workers WHERE name = $1', [name]);
  if (existing.rows.length > 0) {
    const worker = existing.rows[0];
    // Keep 'pending' if already pending, otherwise default to 'idle'
    const newStatus = worker.status === 'pending' ? 'pending' : 'idle';
    const result = await query(
      `UPDATE workers
       SET capacity = $1,
           status = $2,
           last_heartbeat = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [capacity, newStatus, worker.id]
    );
    logger.info(`Worker re-registered: ${worker.id} - ${name} with status ${newStatus}`);
    return result.rows[0];
  }

  const id = uuidv4();
  const result = await query(
    `INSERT INTO workers (id, name, capacity, status, last_heartbeat)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     RETURNING *`,
    [id, name, capacity, 'pending']
  );
  logger.info(`Worker registered (Pending Approval): ${id} - ${name}`);
  return result.rows[0];
}

export async function getWorker(id: string): Promise<Worker | null> {
  const result = await query('SELECT * FROM workers WHERE id = $1', [id]);
  return result.rows[0] || null;
}

export async function listWorkers(status?: string): Promise<Worker[]> {
  let sql = 'SELECT * FROM workers';
  const params = [];
  
  if (status) {
    sql += ' WHERE status = $1';
    params.push(status);
  }
  
  sql += ' ORDER BY current_jobs ASC';
  
  const result = await query(sql, params);
  return result.rows;
}

export async function updateWorkerHeartbeat(id: string): Promise<Worker | null> {
  const result = await query(
    `UPDATE workers
     SET last_heartbeat = CURRENT_TIMESTAMP,
         status = CASE
           WHEN status = 'pending' THEN 'pending'
           WHEN status = 'offline' THEN 'offline'
           WHEN status = 'busy' AND current_jobs < capacity THEN 'idle'
           WHEN current_jobs >= capacity THEN 'busy'
           ELSE status
         END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [id]
  );
  return result.rows[0] || null;
}

export async function updateWorkerStatus(
  id: string,
  status: string
): Promise<Worker | null> {
  const result = await query(
    `UPDATE workers 
     SET status = $1,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 
     RETURNING *`,
    [status, id]
  );
  return result.rows[0] || null;
}

export async function updateWorkerJobCount(id: string, increment: number): Promise<void> {
  await query(
    `UPDATE workers 
     SET current_jobs = current_jobs + $1,
         status = CASE 
           WHEN current_jobs + $1 >= capacity THEN 'busy'
           ELSE 'idle'
         END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [increment, id]
  );
}

export async function getAvailableWorkers(): Promise<Worker[]> {
  const result = await query(
    `SELECT * FROM workers 
     WHERE status = 'idle' AND current_jobs < capacity
     ORDER BY current_jobs ASC`
  );
  return result.rows;
}

export async function markWorkerOffline(id: string): Promise<void> {
  await query(
    `UPDATE workers 
     SET status = 'offline',
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [id]
  );
  logger.warn(`Worker marked offline: ${id}`);
}

export async function resetWorkerJobCount(id: string): Promise<void> {
  await query(
    `UPDATE workers
     SET current_jobs = 0,
         status = 'offline',
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [id]
  );
}

export async function approveWorker(id: string): Promise<Worker | null> {
  const result = await query(
    `UPDATE workers
     SET status = 'idle',
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [id]
  );
  logger.info(`Worker approved by Admin: ${id}`);
  return result.rows[0] || null;
}

export async function deleteWorker(id: string): Promise<void> {
  // Clear worker_id foreign key references in referencing tables
  await query('UPDATE jobs SET worker_id = NULL WHERE worker_id = $1', [id]);
  await query('UPDATE execution_history SET worker_id = NULL WHERE worker_id = $1', [id]);
  await query('UPDATE job_assignments SET worker_id = NULL WHERE worker_id = $1', [id]);

  // Safely delete the worker node
  await query('DELETE FROM workers WHERE id = $1', [id]);
  logger.info(`Worker node deleted from database: ${id}`);
}

export async function getStaleWorkers(timeoutMinutes: number = 5): Promise<Worker[]> {
  const dbUrl = process.env.DATABASE_URL;
  const isSQLite = !dbUrl || dbUrl === 'memory://' || dbUrl.startsWith('sqlite://');

  if (isSQLite) {
    const result = await query(
      `SELECT * FROM workers 
       WHERE last_heartbeat < datetime('now', '-' || $1 || ' minutes')
       AND status != 'offline'`,
      [timeoutMinutes]
    );
    return result.rows;
  } else {
    const result = await query(
      `SELECT * FROM workers 
       WHERE last_heartbeat < NOW()::timestamp - ($1 || ' minutes')::interval
       AND status != 'offline'`,
      [timeoutMinutes]
    );
    return result.rows;
  }
}
