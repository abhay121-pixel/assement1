import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { jobAPI } from '../lib/api';
import styles from '../styles/JobList.module.css';

interface Job {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: number;
  created_at: string;
  completed_at?: string;
  error_message?: string;
}

interface JobListProps {
  refreshTrigger?: number;
}

export const JobList: React.FC<JobListProps> = ({ refreshTrigger = 0 }) => {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const response = await jobAPI.listJobs(filter || undefined, 100);
      setJobs(response.data);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to fetch jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [filter, refreshTrigger]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return '#4caf50';
      case 'failed':
        return '#f44336';
      case 'processing':
        return '#ff9800';
      case 'assigned':
        return '#2196f3';
      default:
        return '#757575';
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2>Jobs</h2>
        <div className={styles.filterGroup}>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All Jobs</option>
            <option value="pending">Pending</option>
            <option value="assigned">Assigned</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
          <button onClick={fetchJobs} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {loading ? (
        <div className={styles.loading}>Loading jobs...</div>
      ) : jobs.length === 0 ? (
        <div className={styles.empty}>No jobs found</div>
      ) : (
        <div className={styles.jobsList}>
          {jobs.map((job) => (
            <div key={job.id} className={styles.jobCard}>
              <div className={styles.jobHeader}>
                <h3>
                  <Link href={`/jobs/${job.id}`}>{job.title}</Link>
                </h3>
                <span
                  className={styles.status}
                  style={{ backgroundColor: getStatusColor(job.status) }}
                >
                  {job.status}
                </span>
              </div>
              {job.description && (
                <p className={styles.description}>{job.description}</p>
              )}
              <div className={styles.jobMeta}>
                <span>Priority: {job.priority}</span>
                <span>Created: {new Date(job.created_at).toLocaleString()}</span>
                {job.completed_at && (
                  <span>Completed: {new Date(job.completed_at).toLocaleString()}</span>
                )}
              </div>
              {job.error_message && (
                <div className={styles.error}>{job.error_message}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default JobList;
