import express, { Router, Response } from 'express';
import jwt from 'jsonwebtoken';
import * as WorkerModel from '../models/Worker';
import { recordHeartbeat, reassignWorkerJobs } from '../services/heartbeatService';
import { logger } from '../utils/logger';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth';

const router: Router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'jep-fallback-secret-key-12345';

// Register a new worker (open endpoint)
router.post('/register', async (req: express.Request, res: Response) => {
  try {
    const { name, capacity } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Worker name is required' });
    }

    const worker = await WorkerModel.registerWorker(name, capacity || 1);

    // Generate JWT token with WORKER role
    const token = jwt.sign(
      { id: worker.id, email: `${name}@jep-worker.local`, role: 'WORKER', name },
      JWT_SECRET
    );

    res.status(201).json({ worker, token });
  } catch (error) {
    logger.error('Error registering worker:', error);
    res.status(500).json({ error: 'Failed to register worker' });
  }
});

// Middleware to authenticate token for all subsequent routes
router.use(authenticateToken as any);

// Get all workers (Admin and Worker roles)
router.get('/', requireRole(['ADMIN', 'WORKER']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status } = req.query;
    const workers = await WorkerModel.listWorkers(status as string);
    res.json(workers);
  } catch (error) {
    logger.error('Error fetching workers:', error);
    res.status(500).json({ error: 'Failed to fetch workers' });
  }
});

// Admin forces a worker offline
router.post('/:id/offline', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const worker = await WorkerModel.getWorker(req.params.id);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    await WorkerModel.markWorkerOffline(worker.id);
    await reassignWorkerJobs(worker.id);

    logger.warn(`Admin manually marked worker ${worker.id} offline`);
    res.json({ status: 'ok', message: `Worker ${worker.id} forced offline and jobs reassigned.` });
  } catch (error) {
    logger.error('Error marking worker offline:', error);
    res.status(500).json({ error: 'Failed to mark worker offline' });
  }
});

// Get worker by ID
router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Workers can check themselves; Admins can check any worker
    // Allow ADMIN and WORKER roles to view worker details (for monitoring on dashboard)
    if (req.user?.role !== 'ADMIN' && req.user?.role !== 'WORKER') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const worker = await WorkerModel.getWorker(req.params.id);

    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    res.json(worker);
  } catch (error) {
    logger.error('Error fetching worker:', error);
    res.status(500).json({ error: 'Failed to fetch worker' });
  }
});

// Worker heartbeat
router.post('/:id/heartbeat', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Check permissions
    if (req.user?.role === 'WORKER' && req.user.id !== req.params.id) {
      return res.status(403).json({ error: 'Access denied: worker id mismatch' });
    }

    await recordHeartbeat(req.params.id);
    const worker = await WorkerModel.getWorker(req.params.id);

    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    res.json({ status: 'ok', worker });
  } catch (error) {
    logger.error('Error recording heartbeat:', error);
    res.status(500).json({ error: 'Failed to record heartbeat' });
  }
});

// Update worker job count
router.put('/:id/jobs', async (req: AuthenticatedRequest, res: Response) => {
  try {
    // Check permissions
    if (req.user?.role === 'WORKER' && req.user.id !== req.params.id) {
      return res.status(403).json({ error: 'Access denied: worker id mismatch' });
    }

    const { increment } = req.body;

    if (increment === undefined) {
      return res.status(400).json({ error: 'Increment is required' });
    }

    await WorkerModel.updateWorkerJobCount(req.params.id, increment);
    const worker = await WorkerModel.getWorker(req.params.id);

    res.json(worker);
  } catch (error) {
    logger.error('Error updating worker job count:', error);
    res.status(500).json({ error: 'Failed to update worker job count' });
  }
});

// Approve a worker (Admin only)
router.post('/:id/approve', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const worker = await WorkerModel.getWorker(req.params.id);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const approvedWorker = await WorkerModel.approveWorker(worker.id);
    res.json(approvedWorker);
  } catch (error) {
    logger.error('Error approving worker:', error);
    res.status(500).json({ error: 'Failed to approve worker' });
  }
});

// Reject/Delete a worker (Admin only)
router.delete('/:id', requireRole(['ADMIN']) as any, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const worker = await WorkerModel.getWorker(req.params.id);
    if (!worker) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    // Reassign any jobs currently processing on this worker node
    await reassignWorkerJobs(worker.id);
    
    // Safely delete the worker node from the DB
    await WorkerModel.deleteWorker(worker.id);
    res.json({ message: 'Worker successfully rejected and deleted.' });
  } catch (error) {
    logger.error('Error deleting worker:', error);
    res.status(500).json({ error: 'Failed to delete worker' });
  }
});

// Update worker status (Worker themselves or Admin)
router.put('/:id/status', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status } = req.body;
    
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    if (!['idle', 'busy', 'offline'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    // Workers can only update their own status; Admins can update any
    if (req.user?.role === 'WORKER') {
      const { query: dbQuery } = require('../database/connection');
      const workerCheck = await dbQuery('SELECT id FROM workers WHERE id = $1 OR name = $2', [req.user.id, req.user.name]);
      const actualWorkerId = workerCheck.rows[0]?.id;
      
      if (!actualWorkerId || actualWorkerId !== req.params.id) {
        return res.status(403).json({ error: 'Access denied: worker id mismatch' });
      }
    }

    const updatedWorker = await WorkerModel.updateWorkerStatus(req.params.id, status);
    
    // If status changed to offline, reassign their active jobs
    if (status === 'offline') {
      await reassignWorkerJobs(req.params.id);
    }

    res.json(updatedWorker);
  } catch (error) {
    logger.error('Error updating worker status:', error);
    res.status(500).json({ error: 'Failed to update worker status' });
  }
});

export default router;
