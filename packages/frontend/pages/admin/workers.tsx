import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { workerAPI } from '../../lib/api';

interface Worker {
  id: string;
  name: string;
  status: 'idle' | 'busy' | 'offline' | 'pending';
  capacity: number;
  current_jobs: number;
  last_heartbeat: string;
  created_at: string;
}

export default function AdminWorkers() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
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

  const fetchWorkers = useCallback(async () => {
    try {
      const response = await workerAPI.listWorkers(statusFilter || undefined);
      setWorkers(response.data);
    } catch (err) {
      console.error('Failed to fetch workers list:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!user) return;
    fetchWorkers();
    const interval = setInterval(fetchWorkers, 4000);
    return () => clearInterval(interval);
  }, [user, fetchWorkers]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const handleMarkOffline = async (workerId: string) => {
    try {
      setActionLoading(workerId);
      setActionMessage({ type: '', text: '' });
      await workerAPI.markWorkerOffline(workerId);
      setActionMessage({ type: 'success', text: `Worker ${workerId.substring(0, 8)}... successfully marked offline. Recovery scheduler triggered.` });
      fetchWorkers();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.error || 'Failed to mark worker offline' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveWorker = async (workerId: string) => {
    try {
      setActionLoading(workerId);
      setActionMessage({ type: '', text: '' });
      await workerAPI.approveWorker(workerId);
      setActionMessage({ type: 'success', text: `Worker node successfully accepted and approved.` });
      fetchWorkers();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.error || 'Failed to approve worker node' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteWorker = async (workerId: string) => {
    try {
      setActionLoading(workerId);
      setActionMessage({ type: '', text: '' });
      await workerAPI.deleteWorker(workerId);
      setActionMessage({ type: 'success', text: `Worker node successfully rejected and deleted.` });
      fetchWorkers();
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.response?.data?.error || 'Failed to reject worker node' });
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
          <Link href="/admin/jobs" className="nav-link">Jobs</Link>
          <Link href="/admin/workers" className="nav-link active">Workers</Link>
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
              <h2>Worker Node Monitoring</h2>
              <p className="subtitle">Track system processing nodes, verify last heartbeats, and simulate nodes failure.</p>
            </div>
            
            <div className="filter-controls">
              <label htmlFor="admin-worker-filter">Filter Status:</label>
              <select
                id="admin-worker-filter"
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                }}
              >
                <option value="">All Statuses</option>
                <option value="idle">Idle</option>
                <option value="busy">Busy</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          {actionMessage.text && (
            <div className={`action-banner ${actionMessage.type}-banner`}>
              {actionMessage.text}
            </div>
          )}

          {loading ? (
            <div className="loading-state">Fetching worker nodes data...</div>
          ) : workers.length === 0 ? (
            <div className="empty-state">No workers registered. Start your background worker daemons.</div>
          ) : (
            <div className="table-container">
              <table className="admin-workers-table">
                <thead>
                  <tr>
                    <th>Worker Name & ID</th>
                    <th>Status</th>
                    <th>Job Capacity</th>
                    <th>Current Load</th>
                    <th>Registered At</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {workers.map((worker) => (
                    <tr key={worker.id} className="worker-row">
                      <td className="worker-info-cell">
                        <span className="worker-title">{worker.name}</span>
                        <span className="worker-id-code">{worker.id}</span>
                      </td>
                      <td>
                        <span className={`status-badge status-${worker.status}`}>
                          {worker.status}
                        </span>
                      </td>
                      <td>
                        <span className="capacity-badge">{worker.capacity} Jobs</span>
                      </td>
                      <td>
                        <div className="load-bar-container">
                          <div 
                            className="load-bar-fill" 
                            style={{ width: `${Math.min((worker.current_jobs / worker.capacity) * 100, 100)}%` }}
                          />
                          <span className="load-text">{worker.current_jobs} / {worker.capacity}</span>
                        </div>
                      </td>

                      <td>
                        {new Date(worker.created_at).toLocaleDateString([], { dateStyle: 'short' })}
                      </td>
                      <td>
                        {worker.status === 'pending' ? (
                          <div className="action-buttons-group">
                            <button
                              className="btn-action approve-btn"
                              onClick={() => handleApproveWorker(worker.id)}
                              disabled={actionLoading === worker.id}
                            >
                              {actionLoading === worker.id ? 'Accepting...' : 'Accept'}
                            </button>
                            <button
                              className="btn-action reject-btn"
                              onClick={() => handleDeleteWorker(worker.id)}
                              disabled={actionLoading === worker.id}
                            >
                              {actionLoading === worker.id ? 'Rejecting...' : 'Reject'}
                            </button>
                          </div>
                        ) : worker.status !== 'offline' ? (
                          <button
                            className="btn-action offline-btn"
                            onClick={() => handleMarkOffline(worker.id)}
                            disabled={actionLoading === worker.id}
                          >
                            {actionLoading === worker.id ? 'Marking Offline...' : 'Force Offline'}
                          </button>
                        ) : (
                          <span className="inactive-label">Offline</span>
                        )}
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

        .admin-workers-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-workers-table th {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .admin-workers-table td {
          padding: 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.9rem;
        }

        .worker-row {
          transition: background-color 0.2s ease;
        }

        .worker-row:hover {
          background: rgba(255, 255, 255, 0.02);
        }

        .worker-info-cell {
          display: flex;
          flex-direction: column;
        }

        .worker-title {
          font-weight: 600;
          color: var(--text-primary);
        }

        .worker-id-code {
          font-size: 0.75rem;
          color: var(--text-muted);
          font-family: monospace;
          margin-top: 2px;
        }

        .capacity-badge {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
        }

        .load-bar-container {
          width: 120px;
          background: rgba(255, 255, 255, 0.05);
          height: 8px;
          border-radius: 4px;
          position: relative;
          overflow: visible;
        }

        .load-bar-fill {
          height: 100%;
          background: linear-gradient(90deg, var(--primary) 0%, var(--secondary) 100%);
          border-radius: 4px;
        }

        .load-text {
          position: absolute;
          left: 130px;
          top: -6px;
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          white-space: nowrap;
        }

        .heartbeat-timestamp {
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

        .status-idle {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .status-busy, .status-pending {
          background: rgba(251, 191, 36, 0.15);
          color: var(--status-pending);
          border: 1px solid rgba(251, 191, 36, 0.3);
        }

        .status-offline {
          background: rgba(255, 255, 255, 0.05);
          color: var(--status-offline);
          border: 1px solid var(--border-color);
        }

        .btn-action {
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
          transition: all 0.2s ease;
        }

        .offline-btn {
          background: rgba(244, 63, 94, 0.15);
          color: #fca5a5;
          border: 1px solid rgba(244, 63, 94, 0.3);
        }

        .offline-btn:hover:not(:disabled) {
          background: var(--status-failed);
          color: white;
          border-color: var(--status-failed);
        }

        .inactive-label {
          color: var(--text-muted);
          font-style: italic;
        }

        .btn-action:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .action-buttons-group {
          display: flex;
          gap: 10px;
        }

        .approve-btn {
          background: rgba(16, 185, 129, 0.15);
          color: #a7f3d0;
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .approve-btn:hover:not(:disabled) {
          background: var(--status-completed);
          color: white;
          border-color: var(--status-completed);
        }

        .reject-btn {
          background: rgba(244, 63, 94, 0.15);
          color: #fca5a5;
          border: 1px solid rgba(244, 63, 94, 0.3);
        }

        .reject-btn:hover:not(:disabled) {
          background: var(--status-failed);
          color: white;
          border-color: var(--status-failed);
        }
      `}</style>
    </div>
  );
}
