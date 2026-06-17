import express, { Router, Response } from 'express';
import * as JobModel from '../models/Job';
import * as ExecutionHistoryModel from '../models/ExecutionHistory';
import * as JobAssignmentModel from '../models/JobAssignment';
import { logger } from '../utils/logger';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth';

const router: Router = express.Router();

// Apply authenticateToken to all endpoints in this router
router.use(authenticateToken as any);

// Create a new job
router.post('/', requireRole(['USER', 'ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, description, payload, priority } = req.body;

    if (!title) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const userId = req.user?.id;
    const job = await JobModel.createJob(title, description, payload, priority || 0, userId);
    res.status(201).json(job);
  } catch (error) {
    logger.error('Error creating job:', error);
    res.status(500).json({ error: 'Failed to create job' });
  }
});

// Get all jobs (filtered by role)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, limit, worker_id } = req.query;
    const limitNum = parseInt(limit as string) || 50;
    
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    let jobs;
    if (req.user.role === 'ADMIN') {
      // Admins see all jobs (can filter by worker_id if passed)
      if (worker_id) {
        jobs = await JobModel.getJobsByWorkerId(worker_id as string, status ? [status as string] : undefined);
      } else {
        jobs = await JobModel.listJobs(status as string, limitNum);
      }
    } else if (req.user.role === 'USER') {
      // Users see only their own jobs
      jobs = await JobModel.listJobs(status as string, limitNum, req.user.id);
    } else if (req.user.role === 'WORKER') {
      const { query: dbQuery } = require('../database/connection');
      const workerCheck = await dbQuery('SELECT id FROM workers WHERE id = $1 OR name = $2', [req.user.id, req.user.name]);
      const actualWorkerId = workerCheck.rows[0]?.id;

      if (!actualWorkerId) {
        return res.status(403).json({ error: 'Access denied: no matching worker node' });
      }

      if (status === 'pending') {
        // Workers can see all pending jobs in the queue to accept them
        jobs = await JobModel.listJobs('pending', limitNum);
      } else {
        // Force list only jobs assigned to their own worker node
        jobs = await JobModel.getJobsByWorkerId(actualWorkerId, status ? [status as string] : ['assigned', 'processing', 'completed', 'failed']);
      }
    } else {
      return res.status(403).json({ error: 'Access denied: invalid role' });
    }

    res.json(jobs);
  } catch (error) {
    logger.error('Error fetching jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

// Manual Retry a failed job (Admin only)
router.post('/:id/retry', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const job = await JobModel.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.status !== 'failed') {
      return res.status(400).json({ error: 'Only failed jobs can be retried' });
    }

    // Reset status to pending and reset retry count so scheduler processes it again
    const updatedJob = await JobModel.updateJobStatus(job.id, 'pending');
    await JobModel.incrementRetryCount(job.id); // increment retry count as manual retry attempt

    logger.info(`Admin manually retried job: ${job.id}`);
    res.json(updatedJob);
  } catch (error) {
    logger.error('Error retrying job:', error);
    res.status(500).json({ error: 'Failed to retry job' });
  }
});

// Manual Assign/Accept a pending job (Admin and Worker roles)
router.post('/:id/assign', requireRole(['ADMIN', 'WORKER']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { worker_id } = req.body;
    if (!worker_id) {
      return res.status(400).json({ error: 'Worker ID is required' });
    }

    const job = await JobModel.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending jobs can be assigned' });
    }

    const WorkerModel = require('../models/Worker');
    const worker = await WorkerModel.getWorker(worker_id);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    if (worker.status === 'offline') {
      return res.status(400).json({ error: 'Cannot assign job to an offline worker node' });
    }

    const attemptNumber = job.retry_count + 1;

    // Update job status to assigned with worker ID
    const updatedJob = await JobModel.updateJobStatus(job.id, 'assigned', worker.id);

    // Create job assignment record
    await JobAssignmentModel.createJobAssignment(job.id, worker.id, attemptNumber);

    // Increment worker job count
    await WorkerModel.updateWorkerJobCount(worker.id, 1);

    // Record event history
    await ExecutionHistoryModel.recordExecutionEvent(job.id, 'assigned', worker.id);

    logger.info(`Job ${job.id} manually assigned to worker ${worker.id} by user role ${req.user?.role}`);
    res.json(updatedJob);
  } catch (error) {
    logger.error('Error assigning job:', error);
    res.status(500).json({ error: 'Failed to assign job' });
  }
});

// Get all execution history events (Admin only)
router.get('/history/all', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { query } = require('../database/connection');
    const result = await query(
      `SELECT h.*, j.title as job_title 
       FROM execution_history h
       JOIN jobs j ON h.job_id = j.id
       ORDER BY h.created_at DESC
       LIMIT 100`
    );
    res.json(result.rows);
  } catch (error) {
    logger.error('Error fetching all execution history:', error);
    res.status(500).json({ error: 'Failed to fetch execution history' });
  }
});

// Get job execution history
router.get('/:id/history', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const job = await JobModel.getJob(req.params.id);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Check permissions: USER can only see history of their own jobs
    if (req.user.role === 'USER' && job.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: cannot view history of this job' });
    }
    if (req.user.role === 'WORKER') {
      const { query: dbQuery } = require('../database/connection');
      const workerCheck = await dbQuery('SELECT id FROM workers WHERE id = $1 OR name = $2', [req.user.id, req.user.name]);
      const actualWorkerId = workerCheck.rows[0]?.id;
      if (!actualWorkerId || job.worker_id !== actualWorkerId) {
        return res.status(403).json({ error: 'Access denied: job not assigned to your worker node' });
      }
    }

    const [history, assignments] = await Promise.all([
      ExecutionHistoryModel.getExecutionHistory(req.params.id),
      JobAssignmentModel.getJobAssignments(req.params.id),
    ]);

    res.json({ history, assignments });
  } catch (error) {
    logger.error('Error fetching job history:', error);
    res.status(500).json({ error: 'Failed to fetch job history' });
  }
});

// Get job by ID
router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const job = await JobModel.getJob(req.params.id);
    
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Check permissions
    if (req.user.role === 'USER' && job.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: cannot access this job' });
    }
    if (req.user.role === 'WORKER') {
      const { query: dbQuery } = require('../database/connection');
      const workerCheck = await dbQuery('SELECT id FROM workers WHERE id = $1 OR name = $2', [req.user.id, req.user.name]);
      const actualWorkerId = workerCheck.rows[0]?.id;
      if (!actualWorkerId || job.worker_id !== actualWorkerId) {
        return res.status(403).json({ error: 'Access denied: job not assigned to your worker node' });
      }
    }

    res.json(job);
  } catch (error) {
    logger.error('Error fetching job:', error);
    res.status(500).json({ error: 'Failed to fetch job' });
  }
});

// Update job status (Worker and Admin)
router.put('/:id/status', requireRole(['WORKER', 'ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, result, error_message, worker_review } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const job = await JobModel.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Workers can only update jobs assigned to them.
    // Daemon validation ensures that actual worker nodes can only update their own jobs.
    if (req.user?.role === 'WORKER') {
      const { query: dbQuery } = require('../database/connection');
      const workerCheck = await dbQuery('SELECT id FROM workers WHERE id = $1 OR name = $2', [req.user.id, req.user.name]);
      const actualWorkerId = workerCheck.rows[0]?.id;
      if (!actualWorkerId || job.worker_id !== actualWorkerId) {
        return res.status(403).json({ error: 'Access denied: job is not assigned to your worker node' });
      }
    }

    const updatedJob = await JobModel.updateJobStatus(
      req.params.id,
      status,
      undefined,
      result,
      error_message,
      worker_review
    );

    if (updatedJob && updatedJob.worker_id && (status === 'completed' || status === 'failed')) {
      await JobAssignmentModel.completeJobAssignment(updatedJob.id, updatedJob.worker_id, status);
      try {
        const WorkerModel = require('../models/Worker');
        await WorkerModel.updateWorkerJobCount(updatedJob.worker_id, -1);
      } catch (workerErr) {
        logger.error(`Failed to decrement worker load:`, workerErr);
      }
    }

    res.json(updatedJob);
  } catch (error) {
    logger.error('Error updating job status:', error);
    res.status(500).json({ error: 'Failed to update job status' });
  }
});

// Submit user review / feedback (User only)
router.put('/:id/review', requireRole(['USER']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { user_review } = req.body;

    if (!user_review) {
      return res.status(400).json({ error: 'Review text is required' });
    }

    const job = await JobModel.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Only the job owner can review it
    if (job.user_id !== req.user?.id) {
      return res.status(403).json({ error: 'Access denied: cannot review this job' });
    }

    if (job.status !== 'completed') {
      return res.status(400).json({ error: 'Only completed jobs can be reviewed' });
    }

    const updatedJob = await JobModel.updateJobStatus(
      req.params.id,
      job.status,
      undefined,
      undefined,
      undefined,
      undefined,
      user_review
    );

    logger.info(`User submitted review for job: ${job.id}`);
    res.json(updatedJob);
  } catch (error) {
    logger.error('Error submitting user review:', error);
    res.status(500).json({ error: 'Failed to submit user review' });
  }
});

// Update job / Assign job (Admin only)
router.put('/:id', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { worker_id, status } = req.body;
    
    const job = await JobModel.updateJobStatus(
      req.params.id,
      status || 'assigned',
      worker_id
    );

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    res.json(job);
  } catch (error) {
    logger.error('Error updating job:', error);
    res.status(500).json({ error: 'Failed to update job' });
  }
});

export default router;
