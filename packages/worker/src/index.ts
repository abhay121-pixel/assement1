// Worker daemon script (v2)
import axios from 'axios';
import dotenv from 'dotenv';
import { logger } from './utils/logger';

dotenv.config();

const API_URL = process.env.API_URL || 'http://127.0.0.1:3003';
const WORKER_NAME = process.env.WORKER_NAME || `worker-${Math.random().toString(36).substr(2, 9)}`;
const HEARTBEAT_INTERVAL = parseInt(process.env.HEARTBEAT_INTERVAL || '30000');

import http from 'http';
import path from 'path';

const sockPath = path.join(__dirname, '../../../jep.sock');
const apiClient = axios.create({
  baseURL: 'http://localhost/api',
  socketPath: sockPath,
});

let workerId: string;
let workerToken: string = '';
let isRunning = true;

interface AssignedJob {
  id: string;
  status: string;
  payload?: any;
}

const authHeaders = () => ({
  headers: {
    Authorization: `Bearer ${workerToken}`
  }
});

async function registerWorker(): Promise<void> {
  try {
    const response = await apiClient.post('/workers/register', {
      name: WORKER_NAME,
      capacity: 5,
    });
    workerId = response.data.worker.id;
    workerToken = response.data.token;
    logger.info(`Worker registered: ${workerId}`);
  } catch (error) {
    logger.error('Failed to register worker:', error);
    throw error;
  }
}

async function sendHeartbeat(): Promise<void> {
  try {
    await apiClient.post(`/workers/${workerId}/heartbeat`, {}, authHeaders());
    logger.debug('Heartbeat sent');
  } catch (error) {
    logger.error('Failed to send heartbeat:', error);
  }
}

async function pollForJobs(): Promise<void> {
  try {
    const response = await apiClient.get('/jobs?status=assigned', authHeaders());
    const assignedJobs = response.data.filter((job: any) => job.worker_id === workerId);

    for (const job of assignedJobs) {
      if (job.status === 'assigned') {
        await executeJob(job);
      }
    }
  } catch (error) {
    logger.error('Error polling for jobs:', error);
  }
}

async function executeJob(job: AssignedJob): Promise<void> {
  try {
    logger.info(`Executing job: ${job.id}`);

    // Update job status to processing
    await apiClient.put(`/jobs/${job.id}/status`, {
      status: 'processing',
    }, authHeaders());

    // Simulate job execution with payload
    const result = await simulateJobExecution(job.payload);

    // Save simulation result while keeping status as processing (awaiting worker completion)
    await apiClient.put(`/jobs/${job.id}/status`, {
      status: 'processing',
      result,
    }, authHeaders());

    logger.info(`Job execution simulated successfully: ${job.id}. Awaiting manual worker completion.`);
  } catch (error) {
    logger.error(`Error executing job ${job.id}:`, error);

    try {
      // Update job status to failed
      await apiClient.put(`/jobs/${job.id}/status`, {
        status: 'failed',
        error_message: (error as any).message,
      }, authHeaders());
    } catch (updateError) {
      logger.error('Failed to update job status:', updateError);
    }
  }
}

async function simulateJobExecution(payload?: any): Promise<any> {
  // Simulate processing time based on payload or random
  const processingTime = (payload?.processingTime || Math.random() * 5000) + 1000;
  
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        message: 'Job completed successfully',
        processedAt: new Date(),
        payload,
      });
    }, processingTime);
  });
}

async function main(): Promise<void> {
  logger.info('Starting worker...');
  
  let registered = false;
  while (!registered) {
    try {
      await registerWorker();
      registered = true;
    } catch (error) {
      logger.warn('Failed to register worker, retrying in 5 seconds...');
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }

  // Start heartbeat interval
  setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);

  // Start job polling
  setInterval(pollForJobs, 5000);

  logger.info('Worker started successfully');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  logger.info('Shutting down worker...');
  isRunning = false;
  process.exit(0);
});

main();
