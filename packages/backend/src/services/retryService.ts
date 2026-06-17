import { logger } from '../utils/logger';
import * as JobModel from '../models/Job';

const RETRY_INTERVAL = parseInt(process.env.RETRY_INTERVAL || '10000', 10);
let retryInterval: NodeJS.Timeout;

export function initializeRetryService(): void {
  logger.info(`Retry service initialized (interval: ${RETRY_INTERVAL}ms)`);

  retryInterval = setInterval(async () => {
    try {
      await retryFailedJobs();
    } catch (error) {
      logger.error('Retry service error:', error);
    }
  }, RETRY_INTERVAL);
}

async function retryFailedJobs(): Promise<void> {
  const failedJobs = await JobModel.getFailedJobsForRetry(50);

  for (const job of failedJobs) {
    await JobModel.resetJobForRetry(job.id);
    logger.info(`Job ${job.id} queued for retry (${job.retry_count + 1}/${job.max_retries})`);
  }
}

export function stopRetryService(): void {
  if (retryInterval) {
    clearInterval(retryInterval);
    logger.info('Retry service stopped');
  }
}
