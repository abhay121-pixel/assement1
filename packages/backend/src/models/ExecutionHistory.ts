import { v4 as uuidv4 } from 'uuid';
import { query } from '../database/connection';

export interface ExecutionHistoryEntry {
  id: string;
  job_id: string;
  worker_id?: string;
  status: string;
  result?: unknown;
  error?: string;
  started_at?: Date;
  completed_at?: Date;
  created_at: Date;
}

export async function recordExecutionEvent(
  jobId: string,
  status: string,
  workerId?: string,
  result?: unknown,
  error?: string
): Promise<ExecutionHistoryEntry> {
  const id = uuidv4();
  const now = new Date();
  const isTerminal = status === 'completed' || status === 'failed';
  const isProcessing = status === 'processing';

  const historyResult = await query(
    `INSERT INTO execution_history (id, job_id, worker_id, status, result, error, started_at, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      id,
      jobId,
      workerId || null,
      status,
      result !== undefined ? JSON.stringify(result) : null,
      error || null,
      isProcessing ? now : null,
      isTerminal ? now : null,
    ]
  );

  return historyResult.rows[0];
}

export async function getExecutionHistory(jobId: string): Promise<ExecutionHistoryEntry[]> {
  const result = await query(
    `SELECT * FROM execution_history
     WHERE job_id = $1
     ORDER BY created_at ASC`,
    [jobId]
  );
  return result.rows;
}
