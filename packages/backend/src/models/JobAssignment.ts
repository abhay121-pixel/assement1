import { v4 as uuidv4 } from 'uuid';
import { query } from '../database/connection';

export interface JobAssignment {
  id: string;
  job_id: string;
  worker_id: string;
  attempt_number: number;
  assigned_at: Date;
  completed_at?: Date;
  status: string;
}

export async function createJobAssignment(
  jobId: string,
  workerId: string,
  attemptNumber: number
): Promise<JobAssignment> {
  const id = uuidv4();
  const result = await query(
    `INSERT INTO job_assignments (id, job_id, worker_id, attempt_number, status)
     VALUES ($1, $2, $3, $4, 'assigned')
     RETURNING *`,
    [id, jobId, workerId, attemptNumber]
  );
  return result.rows[0];
}

export async function completeJobAssignment(
  jobId: string,
  workerId: string,
  status: string
): Promise<void> {
  await query(
    `UPDATE job_assignments
     SET status = $1, completed_at = CURRENT_TIMESTAMP
     WHERE job_id = $2 AND worker_id = $3 AND completed_at IS NULL`,
    [status, jobId, workerId]
  );
}

export async function getJobAssignments(jobId: string): Promise<JobAssignment[]> {
  const result = await query(
    `SELECT * FROM job_assignments
     WHERE job_id = $1
     ORDER BY assigned_at ASC`,
    [jobId]
  );
  return result.rows;
}
