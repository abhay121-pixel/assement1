import { logger } from '../utils/logger';
import * as WorkerModel from '../models/Worker';
import * as JobModel from '../models/Job';
import * as JobAssignmentModel from '../models/JobAssignment';

const HEARTBEAT_TIMEOUT_MINUTES = parseInt(
  process.env.WORKER_HEARTBEAT_TIMEOUT_MINUTES || '5',
  10
);
const HEARTBEAT_CHECK_INTERVAL = parseInt(
  process.env.HEARTBEAT_CHECK_INTERVAL || '30000',
  10
);
let heartbeatInterval: NodeJS.Timeout;

export function initializeHeartbeatMonitor(): void {
  logger.info(
    `Heartbeat monitor initialized (timeout: ${HEARTBEAT_TIMEOUT_MINUTES}m, check: ${HEARTBEAT_CHECK_INTERVAL}ms)`
  );

  heartbeatInterval = setInterval(async () => {
    try {
      await checkWorkerHeartbeats();
    } catch (error) {
      logger.error('Heartbeat monitor error:', error);
    }
  }, HEARTBEAT_CHECK_INTERVAL);
}

async function checkWorkerHeartbeats(): Promise<void> {
  const staleWorkers = await WorkerModel.getStaleWorkers(HEARTBEAT_TIMEOUT_MINUTES);

  for (const worker of staleWorkers) {
    logger.warn(`Worker ${worker.id} heartbeat timeout, but keeping status unchanged per manual control requirement`);
    // await WorkerModel.markWorkerOffline(worker.id);
    // await reassignWorkerJobs(worker.id);
  }
}

export async function reassignWorkerJobs(workerId: string): Promise<void> {
  const jobs = await JobModel.getJobsByWorkerId(workerId);

  for (const job of jobs) {
    await JobAssignmentModel.completeJobAssignment(job.id, workerId, 'abandoned');

    if (job.retry_count < job.max_retries) {
      await JobModel.resetJobForRetry(job.id);
      logger.info(`Job ${job.id} reset to pending after worker ${workerId} went offline`);
    } else {
      await JobModel.updateJobStatus(
        job.id,
        'failed',
        undefined,
        undefined,
        'Worker crashed and max retries exceeded'
      );
      logger.error(`Job ${job.id} failed after max retries`);
    }
  }

  if (jobs.length > 0) {
    await WorkerModel.resetWorkerJobCount(workerId);
  }
}

export function stopHeartbeatMonitor(): void {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    logger.info('Heartbeat monitor stopped');
  }
}

export async function recordHeartbeat(workerId: string): Promise<void> {
  await WorkerModel.updateWorkerHeartbeat(workerId);
}
