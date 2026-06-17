export interface Job {
  id: string;
  type: string;
  payload: any;
  priority: 'HIGH' | 'NORMAL' | 'LOW';
  status: 'PENDING' | 'ASSIGNED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'ABANDONED';
  maxRetries: number;
  retryCount: number;
  timeoutMs: number;
  assignedWorkerId?: string;
  user_id?: string;
  userId?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  updatedAt: Date;
  version: number;
}

export interface Worker {
  id: string;
  name: string;
  status: 'CONNECTED' | 'DISCONNECTED' | 'UNHEALTHY' | 'DEAD';
  supportedJobTypes: string[];
  currentTaskCount: number;
  lastHeartbeat?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExecutionHistory {
  id: string;
  jobId: string;
  workerId?: string;
  status: string;
  result?: any;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
}

export interface HeartbeatPayload {
  workerId: string;
  timestamp: number;
  currentTaskCount: number;
  resourceUtilization?: {
    cpu: number;
    memory: number;
  };
}

export interface JobAssignment {
  id: string;
  jobId: string;
  workerId: string;
  attemptNumber: number;
  assignedAt: Date;
  completedAt?: Date;
  status: string;
}
