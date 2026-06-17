import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { jobAPI } from '../../lib/api';

interface Job {
  id: string;
  title: string;
  description?: string;
  status: 'pending' | 'assigned' | 'processing' | 'completed' | 'failed';
  priority: number;
  worker_id?: string;
  worker_name?: string;
  user_id?: string;
  user_name?: string;
  retry_count: number;
  max_retries: number;
  created_at: string;
}

export default function AdminJobs() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Authenticate admin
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

  const fetchJobs = useCallback(async () => {
    try {
      const response = await jobAPI.listJobs(statusFilter || undefined);
      setJobs(response.data);
    } catch (err) {
      console.error('Failed to fetch jobs list:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!user) return;
    fetchJobs();
    const interval = setInterval(fetchJobs, 4000);
    return () => clearInterval(interval);
  }, [user, fetchJobs]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const handleRetryJob = async (jobId: string) => {
    try {
      setActionLoading(jobId);
      setActionMessage({ type: '', text: '' });
      await jobAPI.retryJob(jobId);
      setActionMessage({ type: 'success', text: `Job ${jobId.substring(0, 8)}... successfully re-queued for retry.` });
      fetchJobs();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.error || 'Failed to retry job' });
    } finally {
      setActionLoading(null);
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
          <Link href="/admin/dashboard" className="nav-link">Dashboard</Link>
          <Link href="/admin/jobs" className="nav-link active">Jobs</Link>
          <Link href="/admin/workers" className="nav-link">Workers</Link>
        </nav>
        <div className="header-user">
          <span className="username">{user.name}</span>
          <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="glass-panel content-panel">
          <div className="panel-header-controls">
            <div className="panel-title-group">
              <h2>Job Monitoring & Control</h2>
              <p className="subtitle">View all platform tasks, retry failed operations, and inspect execution logs.</p>
            </div>
            
            <div className="filter-controls">
              <label htmlFor="admin-status-filter">Filter Status:</label>
              <select
                id="admin-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                }}
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="assigned">Assigned</option>
                <option value="processing">Processing</option>
                <option value="completed">Completed</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>

          {actionMessage.text && (
            <div className={`action-banner ${actionMessage.type}-banner`}>
              {actionMessage.text}
            </div>
          )}

          {loading ? (
            <div className="loading-state">Fetching tasks data...</div>
          ) : jobs.length === 0 ? (
            <div className="empty-state">No jobs found matching the status filter.</div>
          ) : (
            <div className="table-container">
              <table className="admin-jobs-table">
                <thead>
                  <tr>
                    <th>Job Title & ID</th>
                    <th>User ID</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th>Retries</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id} className="job-row">
                      <td className="job-info-cell">
                        <Link href={`/jobs/${job.id}`} className="job-title-link">
                          {job.title}
                        </Link>
                      </td>
                      <td>
                        <span className="user-name-badge">
                          {job.user_name || 'System'}
                        </span>
                      </td>
                      <td>
                        <span className="priority-tag">{job.priority}</span>
                      </td>
                      <td>
                        {job.worker_name ? (
                          <span className="worker-name-badge">
                            {job.worker_name}
                          </span>
                        ) : (
                          <span className="unassigned-label">None</span>
                        )}
                      </td>
                      <td>
                        <span className="retry-count">
                          {job.retry_count} / {job.max_retries}
                        </span>
                      </td>
                      <td>
                        <span className={`status-badge status-${job.status}`}>
                          {job.status}
                        </span>
                      </td>
                      <td>
                        {new Date(job.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td>
                        <div className="action-buttons">
                          {job.status === 'failed' && (
                            <button
                              className="btn-action retry-btn"
                              onClick={() => handleRetryJob(job.id)}
                              disabled={actionLoading === job.id}
                            >
                              {actionLoading === job.id ? 'Requeuing...' : 'Retry'}
                            </button>
                          )}
                          <Link href={`/jobs/${job.id}`} className="btn-action view-btn">
                            Inspect
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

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
          gap: 20px;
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
          flex: 1;
        }

        .content-panel {
          padding: 28px;
          display: flex;
          flex-direction: column;
        }

        .panel-header-controls {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 24px;
          margin-bottom: 24px;
          flex-wrap: wrap;
        }

        h2 {
          font-size: 1.4rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .subtitle {
          color: var(--text-secondary);
          font-size: 0.9rem;
          margin-top: 4px;
        }

        .filter-controls {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .filter-controls label {
          font-size: 0.85rem;
          color: var(--text-secondary);
          font-weight: 600;
          text-transform: uppercase;
        }

        select {
          background: var(--bg-input);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          color: var(--text-primary);
          padding: 8px 14px;
          font-size: 0.9rem;
        }

        .action-banner {
          padding: 12px 18px;
          border-radius: 8px;
          margin-bottom: 20px;
          font-size: 0.9rem;
        }

        .success-banner {
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid var(--status-completed);
          color: #10b981;
        }

        .error-banner {
          background: rgba(244, 63, 94, 0.1);
          border: 1px solid var(--status-failed);
          color: #f43f5e;
        }

        .loading-state, .empty-state {
          padding: 80px 20px;
          text-align: center;
          color: var(--text-secondary);
          border: 1px dashed var(--border-color);
          border-radius: 12px;
        }

        .table-container {
          overflow-x: auto;
        }

        .admin-jobs-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-jobs-table th {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .admin-jobs-table td {
          padding: 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.9rem;
        }

        .job-row {
          transition: background-color 0.2s ease;
        }

        .job-row:hover {
          background: rgba(255, 255, 255, 0.02);
        }

        .job-info-cell {
          display: flex;
          flex-direction: column;
        }

        .job-title-link {
          font-weight: 600;
          color: var(--text-primary);
        }

        .job-title-link:hover {
          color: var(--secondary);
        }

        .job-id-code {
          font-size: 0.75rem;
          color: var(--text-muted);
          font-family: monospace;
          margin-top: 2px;
        }

        .id-code {
          font-family: monospace;
          font-size: 0.85rem;
          color: var(--text-secondary);
          background: rgba(255, 255, 255, 0.03);
          padding: 2px 6px;
          border-radius: 4px;
        }

        .priority-tag {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
        }

        .unassigned-label {
          color: var(--text-muted);
          font-style: italic;
        }

        .retry-count {
          font-weight: 500;
          color: var(--text-secondary);
        }

        .status-badge {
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
          border: 1px solid rgba(251, 191, 36, 0.3);
        }

        .status-assigned {
          background: rgba(59, 130, 246, 0.15);
          color: #93c5fd;
          border: 1px solid rgba(59, 130, 246, 0.3);
        }

        .status-processing {
          background: rgba(59, 130, 246, 0.2);
          color: #60a5fa;
          border: 1px solid var(--status-running);
        }

        .status-completed {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .status-failed {
          background: rgba(244, 63, 94, 0.15);
          color: var(--status-failed);
          border: 1px solid rgba(244, 63, 94, 0.3);
        }

        .action-buttons {
          display: flex;
          gap: 10px;
        }

        .btn-action {
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
          transition: all 0.2s ease;
        }

        .retry-btn {
          background: rgba(99, 102, 241, 0.15);
          color: #a5b4fc;
          border: 1px solid rgba(99, 102, 241, 0.3);
        }

        .retry-btn:hover:not(:disabled) {
          background: var(--primary);
          color: white;
          border-color: var(--primary);
        }

        .view-btn {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-primary);
          border: 1px solid var(--border-color);
        }

        .view-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: var(--text-primary);
        }

        .btn-action:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
