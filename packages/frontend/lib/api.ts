import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001/api';

const client = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach bearer token
client.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Auth API calls
export const authAPI = {
  login: (email: string, password: string) =>
    client.post('/auth/login', { email, password }),
  register: (name: string, email: string, password: string, role?: string) =>
    client.post('/auth/register', { name, email, password, role }),
  me: () => client.get('/auth/me'),
};

// Job API calls
export const jobAPI = {
  createJob: (title: string, description?: string, payload?: any, priority?: number) =>
    client.post('/jobs', { title, description, payload, priority }),
  listJobs: (status?: string, limit?: number, workerId?: string) =>
    client.get('/jobs', { params: { status, limit, worker_id: workerId } }),
  getJob: (id: string) => client.get(`/jobs/${id}`),
  getJobHistory: (id: string) => client.get(`/jobs/${id}/history`),
  updateJobStatus: (id: string, status: string, result?: any, workerReview?: string) =>
    client.put(`/jobs/${id}/status`, { status, result, worker_review: workerReview }),
  submitUserReview: (id: string, userReview: string) =>
    client.put(`/jobs/${id}/review`, { user_review: userReview }),
  retryJob: (id: string) => client.post(`/jobs/${id}/retry`),
  assignJob: (id: string, workerId: string) =>
    client.post(`/jobs/${id}/assign`, { worker_id: workerId }),
  getAllJobHistory: () => client.get('/jobs/history/all'),
};

// Worker API calls
export const workerAPI = {
  listWorkers: (status?: string) =>
    client.get('/workers', { params: { status } }),
  getWorker: (id: string) => client.get(`/workers/${id}`),
  markWorkerOffline: (id: string) => client.post(`/workers/${id}/offline`),
  approveWorker: (id: string) => client.post(`/workers/${id}/approve`),
  deleteWorker: (id: string) => client.delete(`/workers/${id}`),
  updateWorkerStatus: (id: string, status: string) =>
    client.put(`/workers/${id}/status`, { status }),
};

// Health API calls
export const healthAPI = {
  check: () => client.get('/health'),
};

export default client;

