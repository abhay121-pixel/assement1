export interface Job {
  id: string;
  title: string;
  description?: string;
  status: 'pending' | 'assigned' | 'processing' | 'completed' | 'failed';
  priority: number;
  worker_id?: string;
  user_id?: string;
  payload?: any;
  result?: any;
  worker_review?: string;
  user_review?: string;
  error_message?: string;
  retry_count: number;
  max_retries: number;
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  updated_at: Date;
}

export interface Worker {
  id: string;
  name: string;
  status: 'idle' | 'busy' | 'offline' | 'pending';
  capacity: number;
  current_jobs: number;
  last_heartbeat: Date;
  created_at: Date;
  updated_at: Date;
}

export interface ExecutionHistory {
  id: string;
  job_id: string;
  worker_id: string;
  status: string;
  progress: number;
  message?: string;
  created_at: Date;
}

export interface APIResponse<T> {
  status: 'success' | 'error';
  data?: T;
  error?: string;
}
