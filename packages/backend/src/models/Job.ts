import { v4 as uuidv4 } from 'uuid';
import { query } from '../database/connection';
import { recordExecutionEvent } from './ExecutionHistory';
import { logger } from '../utils/logger';

export interface Job {
  id: string;
  title: string;
  description?: string;
  status: 'pending' | 'assigned' | 'processing' | 'completed' | 'failed';
  priority: number;
  worker_id?: string;
  worker_name?: string;
  user_id?: string;
  user_name?: string;
  payload?: any;
  result?: any;
  worker_review?: string;
  user_review?: string;
  error_message?: string;
  retry_count: number;
  max_retries: number;
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  updated_at: Date;
}

export async function createJob(
  title: string,
  description?: string,
  payload?: any,
  priority: number = 0,
  userId?: string
): Promise<Job> {
  const id = uuidv4();
  const result = await query(
    `INSERT INTO jobs (id, title, description, payload, priority, status, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [id, title, description, payload, priority, 'pending', userId || null]
  );
  await recordExecutionEvent(id, 'pending');
  logger.info(`Job created: ${id}`);
  return result.rows[0];
}

export async function getJob(id: string): Promise<Job | null> {
  const result = await query(
    `SELECT j.*, u.name as user_name, w.name as worker_name
     FROM jobs j
     LEFT JOIN users u ON j.user_id = u.id
     LEFT JOIN workers w ON j.worker_id = w.id
     WHERE j.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function listJobs(status?: string, limit: number = 50, userId?: string): Promise<Job[]> {
  let sql = `SELECT j.*, u.name as user_name, w.name as worker_name
             FROM jobs j
             LEFT JOIN users u ON j.user_id = u.id
             LEFT JOIN workers w ON j.worker_id = w.id`;
  const params: unknown[] = [];
  const clauses: string[] = [];
  
  if (status) {
    clauses.push(`j.status = $${params.length + 1}`);
    params.push(status);
  }
  
  if (userId) {
    clauses.push(`j.user_id = $${params.length + 1}`);
    params.push(userId);
  }

  if (clauses.length > 0) {
    sql += ' WHERE ' + clauses.join(' AND ');
  }
  
  if (status === 'pending') {
    sql += ' ORDER BY j.priority DESC, j.created_at ASC LIMIT $' + (params.length + 1);
  } else {
    sql += ' ORDER BY j.created_at DESC LIMIT $' + (params.length + 1);
  }
  params.push(limit);
  
  const result = await query(sql, params);
  return result.rows;
}

export async function updateJobStatus(
  id: string,
  status: string,
  workerId?: string,
  result?: any,
  errorMessage?: string,
  workerReview?: string,
  userReview?: string
): Promise<Job | null> {
  const fields: string[] = ['status = $1', 'updated_at = CURRENT_TIMESTAMP'];
  const params: unknown[] = [status];
  let paramIndex = 2;

  if (status === 'pending') {
    fields.push('worker_id = NULL');
  } else if (workerId) {
    fields.push(`worker_id = $${paramIndex}`);
    params.push(workerId);
    paramIndex++;
  }

  if (result !== undefined) {
    fields.push(`result = $${paramIndex}`);
    params.push(JSON.stringify(result));
    paramIndex++;
  }

  if (errorMessage && status === 'failed') {
    fields.push(`error_message = $${paramIndex}`);
    params.push(errorMessage);
    paramIndex++;
  }

  if (workerReview !== undefined) {
    fields.push(`worker_review = $${paramIndex}`);
    params.push(workerReview);
    paramIndex++;
  }

  if (userReview !== undefined) {
    fields.push(`user_review = $${paramIndex}`);
    params.push(userReview);
    paramIndex++;
  }

  if (status === 'processing') {
    fields.push('started_at = CURRENT_TIMESTAMP');
  }

  if (status === 'completed' || status === 'failed') {
    fields.push('completed_at = CURRENT_TIMESTAMP');
  }

  params.push(id);
  const updateSql = `UPDATE jobs SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`;

  const result_query = await query(updateSql, params);
  const updatedJob = result_query.rows[0] || null;

  if (updatedJob) {
    await recordExecutionEvent(
      id,
      status,
      updatedJob.worker_id,
      result,
      errorMessage
    );
  }

  logger.info(`Job ${id} status updated to ${status}`);
  return updatedJob;
}

export async function getPendingJobs(limit: number = 10): Promise<Job[]> {
  const result = await query(
    `SELECT * FROM jobs 
     WHERE status = 'pending' 
     ORDER BY priority DESC, created_at ASC 
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export async function incrementRetryCount(id: string): Promise<void> {
  await query(
    `UPDATE jobs 
     SET retry_count = retry_count + 1, 
         updated_at = CURRENT_TIMESTAMP 
     WHERE id = $1`,
    [id]
  );
}

export async function getJobsByWorkerId(
  workerId: string,
  statuses: string[] = ['assigned', 'processing']
): Promise<Job[]> {
  if (statuses.length === 0) {
    return [];
  }
  const placeholders = statuses.map((_, i) => `$${i + 2}`).join(', ');
  const result = await query(
    `SELECT j.*, u.name as user_name, w.name as worker_name
     FROM jobs j
     LEFT JOIN users u ON j.user_id = u.id
     LEFT JOIN workers w ON j.worker_id = w.id
     WHERE j.worker_id = $1 AND j.status IN (${placeholders})
     ORDER BY j.priority DESC, j.created_at ASC`,
    [workerId, ...statuses]
  );
  return result.rows;
}

export async function getFailedJobsForRetry(limit: number = 50): Promise<Job[]> {
  const result = await query(
    `SELECT * FROM jobs
     WHERE status = 'failed' AND retry_count < max_retries
     ORDER BY priority DESC, created_at ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export async function resetJobForRetry(id: string): Promise<Job | null> {
  await incrementRetryCount(id);
  return updateJobStatus(id, 'pending');
}
