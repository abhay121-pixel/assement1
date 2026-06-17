import express, { Router, Request, Response } from 'express';
import { getSchedulerStats } from '../services/scheduler';
import { logger } from '../utils/logger';

const router: Router = express.Router();

// Health check
router.get('/', async (req: Request, res: Response) => {
  try {
    const stats = await getSchedulerStats();
    res.json({
      status: 'ok',
      timestamp: new Date(),
      stats,
    });
  } catch (error) {
    logger.error('Health check error:', error);
    res.status(500).json({ status: 'error', error: 'Health check failed' });
  }
});

export default router;
