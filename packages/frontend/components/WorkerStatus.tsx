import React, { useEffect, useState } from 'react';
import { workerAPI, healthAPI } from '../lib/api';
import styles from '../styles/WorkerStatus.module.css';

interface WorkerInfo {
  id: string;
  name: string;
  status: string;
  capacity: number;
  current_jobs: number;
  created_at: string;
}

interface HealthInfo {
  status: string;
  stats: {
    pendingJobs: number;
    assignedJobs: number;
    processingJobs: number;
    totalWorkers: number;
    idleWorkers: number;
    busyWorkers: number;
    offlineWorkers: number;
  };
}

export const WorkerStatus: React.FC = () => {
  const [workers, setWorkers] = useState<WorkerInfo[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [workersRes, healthRes] = await Promise.all([
        workerAPI.listWorkers(),
        healthAPI.check(),
      ]);
      setWorkers(workersRes.data);
      setHealth(healthRes.data);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className={styles.container}>
      <h2>System Status</h2>

      {error && <div className={styles.error}>{error}</div>}

      {health && (
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Pending Jobs</div>
            <div className={styles.statValue}>{health.stats.pendingJobs}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Assigned Jobs</div>
            <div className={styles.statValue}>{health.stats.assignedJobs}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Processing Jobs</div>
            <div className={styles.statValue}>{health.stats.processingJobs}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Total Workers</div>
            <div className={styles.statValue}>{health.stats.totalWorkers}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Idle Workers</div>
            <div className={styles.statValue} style={{ color: '#4caf50' }}>
              {health.stats.idleWorkers}
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Busy Workers</div>
            <div className={styles.statValue} style={{ color: '#ff9800' }}>
              {health.stats.busyWorkers}
            </div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statLabel}>Offline Workers</div>
            <div className={styles.statValue} style={{ color: '#f44336' }}>
              {health.stats.offlineWorkers}
            </div>
          </div>
        </div>
      )}

      <h3>Workers</h3>
      {loading ? (
        <div className={styles.loading}>Loading...</div>
      ) : workers.length === 0 ? (
        <div className={styles.empty}>No workers registered</div>
      ) : (
        <div className={styles.workersList}>
          {workers.map((worker) => (
            <div key={worker.id} className={styles.workerCard}>
              <div className={styles.workerName}>{worker.name}</div>
              <div className={styles.workerInfo}>
                <span>Status: <strong>{worker.status}</strong></span>
                <span>Jobs: {worker.current_jobs}/{worker.capacity}</span>
                <span>Registered: {new Date(worker.created_at).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default WorkerStatus;
