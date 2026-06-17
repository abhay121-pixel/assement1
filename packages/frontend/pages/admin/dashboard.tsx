import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { jobAPI, workerAPI } from '../../lib/api';

interface Job {
  id: string;
  title: string;
  status: string;
  priority: number;
  worker_id?: string;
  worker_name?: string;
  created_at: string;
}

interface Worker {
  id: string;
  name: string;
  status: string;
  capacity: number;
  current_jobs: number;
  last_heartbeat: string;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
  });
  const [recentJobs, setRecentJobs] = useState<Job[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);

  // Authenticate admin session
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userJson = localStorage.getItem('user');

    if (!token || !userJson) {
      router.push('/login');
      return;
    }

    const parsedUser = JSON.parse(userJson);
    if (parsedUser.role !== 'ADMIN') {
      router.push('/');
      return;
    }

    setUser(parsedUser);
  }, [router]);

  const fetchData = async () => {
    try {
      const [jobsRes, workersRes] = await Promise.all([
        jobAPI.listJobs(undefined, 100),
        workerAPI.listWorkers(),
      ]);

      const jobsData: Job[] = jobsRes.data;
      const workersData: Worker[] = workersRes.data;

      // Compute stats
      const counts = {
        total: jobsData.length,
        pending: jobsData.filter(j => j.status === 'pending').length,
        running: jobsData.filter(j => j.status === 'processing' || j.status === 'assigned').length,
        completed: jobsData.filter(j => j.status === 'completed').length,
        failed: jobsData.filter(j => j.status === 'failed').length,
      };

      setStats(counts);
      setRecentJobs(jobsData.slice(0, 5));
      setWorkers(workersData);
    } catch (err) {
      console.error('Failed to fetch admin dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const handleApproveWorker = async (workerId: string) => {
    try {
      await workerAPI.approveWorker(workerId);
      fetchData();
    } catch (err) {
      console.error('Failed to approve worker', err);
    }
  };

  const handleDeleteWorker = async (workerId: string) => {
    try {
      await workerAPI.deleteWorker(workerId);
      fetchData();
    } catch (err) {
      console.error('Failed to reject worker', err);
    }
  };

  if (!user) return null;

  return (
    <div className="dashboard-container animate-fade-in">
      <header className="dashboard-header glass-panel">
        <div className="header-brand">
          <span className="logo-glow">JEP</span>
          <span className="badge-role">System Admin</span>
        </div>
        <nav className="header-nav">
          <Link href="/admin/dashboard" className="nav-link active">Dashboard</Link>
          <Link href="/admin/jobs" className="nav-link">Jobs</Link>
          <Link href="/admin/workers" className="nav-link">Workers</Link>
        </nav>
        <div className="header-user">
          <span className="username">{user.name}</span>
          <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      {loading ? (
        <div className="loading-state">Loading system overview...</div>
      ) : (
        <main className="dashboard-main">
          {/* Stat Cards Grid */}
          <div className="stats-grid">
            <div className="stat-card glass-panel">
              <span className="stat-title">Total Submitted Jobs</span>
              <span className="stat-value">{stats.total}</span>
            </div>
            <div className="stat-card glass-panel border-pending">
              <span className="stat-title">Pending In Queue</span>
              <span className="stat-value text-pending">{stats.pending}</span>
            </div>
            <div className="stat-card glass-panel border-running">
              <span className="stat-title">Active / Running</span>
              <span className="stat-value text-running">{stats.running}</span>
            </div>
            <div className="stat-card glass-panel border-completed">
              <span className="stat-title">Completed Jobs</span>
              <span className="stat-value text-completed">{stats.completed}</span>
            </div>
            <div className="stat-card glass-panel border-failed">
              <span className="stat-title">Failed Jobs</span>
              <span className="stat-value text-failed">{stats.failed}</span>
            </div>
          </div>

          <div className="content-grid">
            {/* Recent Jobs Panel */}
            <div className="glass-panel main-panel">
              <div className="panel-header">
                <h2>Recent Jobs</h2>
                <Link href="/admin/jobs" className="view-all-link">Manage All Jobs &rarr;</Link>
              </div>

              {recentJobs.length === 0 ? (
                <p className="empty-text">No jobs submitted yet.</p>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Job Info</th>
                      <th>Priority</th>
                      <th>Worker</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentJobs.map(job => (
                      <tr key={job.id}>
                        <td>
                          <Link href={`/jobs/${job.id}`} className="job-name-link">
                            {job.title}
                          </Link>
                        </td>
                        <td>
                          <span className="priority-tag">{job.priority}</span>
                        </td>
                        <td>
                          {job.worker_name ? (
                            <span className="worker-name-label">{job.worker_name}</span>
                          ) : (
                            <span className="text-muted">Unassigned</span>
                          )}
                        </td>
                        <td>
                          <span className={`status-badge status-${job.status}`}>
                            {job.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Workers Panel */}
            <div className="glass-panel side-panel">
              <div className="panel-header">
                <h2>Active Nodes</h2>
                <Link href="/admin/workers" className="view-all-link">View All &rarr;</Link>
              </div>

              {workers.length === 0 ? (
                <p className="empty-text">No worker nodes registered.</p>
              ) : (
                <div className="worker-list">
                  {workers.map(worker => (
                    <div key={worker.id} className="worker-card">
                      <div className="worker-card-header">
                        <span className="worker-name">{worker.name}</span>
                        <span className={`node-badge status-${worker.status}`}>
                          {worker.status}
                        </span>
                      </div>
                      <div className="worker-card-body">
                        <div className="worker-stat">
                          <span>Capacity:</span>
                          <strong>{worker.current_jobs} / {worker.capacity} Jobs</strong>
                        </div>
                        {worker.status === 'pending' && (
                          <div className="worker-actions" style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                            <button 
                              style={{ padding: '6px 12px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer' }}
                              onClick={() => handleApproveWorker(worker.id)}
                            >
                              Accept
                            </button>
                            <button 
                              style={{ padding: '6px 12px', background: 'rgba(244, 63, 94, 0.15)', color: '#f43f5e', border: '1px solid rgba(244, 63, 94, 0.3)', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer' }}
                              onClick={() => handleDeleteWorker(worker.id)}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      <style jsx>{`
        .dashboard-container {
          min-height: 100vh;
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
          max-width: 1400px;
          margin: 0 auto;
        }

        .dashboard-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 28px;
        }

        .header-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .logo-glow {
          font-size: 1.8rem;
          font-weight: 800;
          background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 0 10px rgba(99, 102, 241, 0.4));
        }

        .badge-role {
          background: rgba(244, 63, 94, 0.15);
          border: 1px solid rgba(244, 63, 94, 0.3);
          color: #fca5a5;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: uppercase;
        }

        .header-nav {
          display: flex;
          gap: 24px;
        }

        .nav-link {
          color: var(--text-secondary);
          font-weight: 500;
          padding: 8px 12px;
          border-radius: 8px;
          transition: all 0.2s ease;
        }

        .nav-link:hover, .nav-link.active {
          color: var(--text-primary);
          background: rgba(255, 255, 255, 0.05);
        }

        .header-user {
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .username {
          color: var(--text-secondary);
          font-weight: 500;
        }

        .logout-btn {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-primary);
          border: 1px solid var(--border-color);
          padding: 8px 16px;
          border-radius: 8px;
          font-weight: 500;
          transition: all 0.2s ease;
        }

        .logout-btn:hover {
          background: rgba(244, 63, 94, 0.1);
          border-color: rgba(244, 63, 94, 0.3);
          color: #f43f5e;
        }

        .dashboard-main {
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 20px;
        }

        .stat-card {
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .stat-title {
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .stat-value {
          font-size: 2.2rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        /* Border accents */
        .border-pending { border-left: 4px solid var(--status-pending); }
        .border-running { border-left: 4px solid var(--status-running); }
        .border-completed { border-left: 4px solid var(--status-completed); }
        .border-failed { border-left: 4px solid var(--status-failed); }

        .text-pending { color: var(--status-pending); }
        .text-running { color: var(--status-running); }
        .text-completed { color: var(--status-completed); }
        .text-failed { color: var(--status-failed); }

        .content-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }

        @media (min-width: 1024px) {
          .content-grid {
            grid-template-columns: 1fr 360px;
          }
        }

        .main-panel, .side-panel {
          padding: 28px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .panel-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        h2 {
          font-size: 1.3rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .view-all-link {
          font-size: 0.85rem;
          color: var(--secondary);
          font-weight: 600;
        }

        .empty-text {
          color: var(--text-secondary);
          text-align: center;
          padding: 40px 0;
        }

        .admin-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-table th {
          padding: 10px 14px;
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          border-bottom: 1px solid var(--border-color);
          text-transform: uppercase;
        }

        .admin-table td {
          padding: 14px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.9rem;
        }

        .job-name-link {
          font-weight: 600;
          color: var(--text-primary);
          display: block;
        }

        .job-id {
          font-size: 0.75rem;
          color: var(--text-muted);
          font-family: monospace;
          display: block;
        }

        .priority-tag {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 0.8rem;
          font-weight: 600;
        }

        .worker-id-hint {
          font-family: monospace;
          font-size: 0.85rem;
          color: var(--text-secondary);
        }

        .status-badge, .node-badge {
          display: inline-block;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
        }

        .status-pending {
          background: rgba(251, 191, 36, 0.15);
          color: var(--status-pending);
        }

        .status-assigned {
          background: rgba(59, 130, 246, 0.15);
          color: #93c5fd;
        }

        .status-processing {
          background: rgba(59, 130, 246, 0.2);
          color: #60a5fa;
        }

        .status-completed {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
        }

        .status-failed {
          background: rgba(244, 63, 94, 0.15);
          color: var(--status-failed);
        }

        .node-badge.status-idle {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
        }

        .node-badge.status-busy {
          background: rgba(251, 191, 36, 0.15);
          color: var(--status-pending);
        }

        .node-badge.status-offline {
          background: rgba(255, 255, 255, 0.05);
          color: var(--status-offline);
        }

        .worker-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .worker-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .worker-card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .worker-name {
          font-weight: 600;
          color: var(--text-primary);
        }

        .worker-card-body {
          display: flex;
          flex-direction: column;
          gap: 4px;
          font-size: 0.85rem;
        }

        .worker-stat {
          display: flex;
          justify-content: space-between;
        }

        .worker-stat span {
          color: var(--text-secondary);
        }

        .loading-state {
          padding: 100px 20px;
          text-align: center;
          color: var(--text-secondary);
        }
      `}</style>
    </div>
  );
}
