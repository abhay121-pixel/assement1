import { logger } from '../utils/logger';
import * as JobModel from '../models/Job';
import * as WorkerModel from '../models/Worker';
import * as JobAssignmentModel from '../models/JobAssignment';

const SCHEDULER_INTERVAL = parseInt(process.env.SCHEDULER_CYCLE_INTERVAL || '5000', 10);
let schedulerInterval: NodeJS.Timeout;

export function initializeScheduler(): void {
  logger.info(`Job scheduler initialized (interval: ${SCHEDULER_INTERVAL}ms)`);

  schedulerInterval = setInterval(async () => {
    try {
      // Automatic scheduling disabled: jobs must be manually accepted by workers
      // await scheduleJobs();
    } catch (error) {
      logger.error('Scheduler error:', error);
    }
  }, SCHEDULER_INTERVAL);
}

async function scheduleJobs(): Promise<void> {
  const pendingJobs = await JobModel.getPendingJobs(100);
  if (pendingJobs.length === 0) {
    return;
  }

  const availableWorkers = await WorkerModel.getAvailableWorkers();
  if (availableWorkers.length === 0) {
    return;
  }

  const workerLoad = new Map(
    availableWorkers.map((worker) => [worker.id, worker.current_jobs])
  );

  for (const job of pendingJobs) {
    const worker = availableWorkers.find((candidate) => {
      const currentLoad = workerLoad.get(candidate.id) ?? candidate.current_jobs;
      return currentLoad < candidate.capacity;
    });

    if (!worker) {
      break;
    }

    const attemptNumber = job.retry_count + 1;
    await JobModel.updateJobStatus(job.id, 'assigned', worker.id);
    await JobAssignmentModel.createJobAssignment(job.id, worker.id, attemptNumber);
    await WorkerModel.updateWorkerJobCount(worker.id, 1);

    const newLoad = (workerLoad.get(worker.id) ?? worker.current_jobs) + 1;
    workerLoad.set(worker.id, newLoad);

    logger.info(`Job ${job.id} assigned to worker ${worker.id} (attempt ${attemptNumber})`);
  }
}

export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    logger.info('Job scheduler stopped');
  }
}

export async function getSchedulerStats(): Promise<any> {
  const pendingJobs = await JobModel.listJobs('pending');
  const assignedJobs = await JobModel.listJobs('assigned');
  const processingJobs = await JobModel.listJobs('processing');
  const workers = await WorkerModel.listWorkers();

  return {
    pendingJobs: pendingJobs.length,
    assignedJobs: assignedJobs.length,
    processingJobs: processingJobs.length,
    totalWorkers: workers.length,
    idleWorkers: workers.filter((w) => w.status === 'idle').length,
    busyWorkers: workers.filter((w) => w.status === 'busy').length,
    offlineWorkers: workers.filter((w) => w.status === 'offline').length,
  };
}
