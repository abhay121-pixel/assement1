import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { jobAPI } from '../../lib/api';

interface LogEntry {
  id: string;
  job_id: string;
  job_title: string;
  worker_id?: string;
  status: string;
  result?: string;
  error?: string;
  created_at: string;
}

export default function AdminLogs() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);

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

  const fetchLogs = async () => {
    try {
      const response = await jobAPI.getAllJobHistory();
      setLogs(response.data);
    } catch (err) {
      console.error('Failed to fetch historical logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchLogs();
    const interval = setInterval(fetchLogs, 5000);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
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
          <Link href="/admin/workers" className="nav-link">Workers</Link>
          <Link href="/admin/logs" className="nav-link active">System Logs</Link>
        </nav>
        <div className="header-user">
          <span className="username">{user.name}</span>
          <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="glass-panel content-panel">
          <div className="panel-header">
            <h2>System Execution Logs</h2>
            <p className="subtitle">Real-time chronicle of all job scheduler occurrences, transitions, completions, and errors.</p>
          </div>

          {loading ? (
            <div className="loading-state">Fetching cluster logs...</div>
          ) : logs.length === 0 ? (
            <div className="empty-state">No execution logs registered in the database yet.</div>
          ) : (
            <div className="table-container">
              <table className="admin-logs-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Job Title & ID</th>
                    <th>Node Assignee</th>
                    <th>Triggered Event</th>
                    <th>Result Details / Error Message</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="log-row">
                      <td className="time-cell">
                        {new Date(log.created_at).toLocaleString([], {
                          dateStyle: 'short',
                          timeStyle: 'medium'
                        })}
                      </td>
                      <td className="job-cell">
                        <Link href={`/jobs/${log.job_id}`} className="job-title-link">
                          {log.job_title}
                        </Link>
                        <span className="id-code">{log.job_id}</span>
                      </td>
                      <td>
                        {log.worker_id ? (
                          <span className="id-code" title={log.worker_id}>
                            {log.worker_id.substring(0, 8)}...
                          </span>
                        ) : (
                          <span className="text-muted">None</span>
                        )}
                      </td>
                      <td>
                        <span className={`status-badge event-${log.status}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="details-cell">
                        {log.error ? (
                          <span className="text-error">{log.error}</span>
                        ) : log.result ? (
                          <pre className="code-result">
                            {typeof log.result === 'string' ? (
                              (() => {
                                try {
                                  return JSON.stringify(JSON.parse(log.result), null, 2);
                                } catch (e) {
                                  return log.result;
                                }
                              })()
                            ) : (
                              JSON.stringify(log.result, null, 2)
                            )}
                          </pre>
                        ) : (
                          <span className="text-muted">No payload result details</span>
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

        .panel-header {
          margin-bottom: 24px;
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

        .admin-logs-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-logs-table th {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .admin-logs-table td {
          padding: 14px 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.88rem;
          vertical-align: top;
        }

        .log-row {
          transition: background-color 0.2s ease;
        }

        .log-row:hover {
          background: rgba(255, 255, 255, 0.02);
        }

        .time-cell {
          white-space: nowrap;
          color: var(--text-secondary);
          font-family: monospace;
          font-size: 0.85rem;
        }

        .job-cell {
          display: flex;
          flex-direction: column;
          max-width: 250px;
        }

        .job-title-link {
          font-weight: 600;
          color: var(--text-primary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .job-title-link:hover {
          color: var(--secondary);
        }

        .id-code {
          font-size: 0.75rem;
          color: var(--text-muted);
          font-family: monospace;
          background: rgba(255, 255, 255, 0.03);
          padding: 2px 6px;
          border-radius: 4px;
          display: inline-block;
          margin-top: 2px;
          width: fit-content;
        }

        .status-badge {
          display: inline-block;
          padding: 3px 8px;
          border-radius: 20px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
        }

        .event-pending {
          background: rgba(251, 191, 36, 0.15);
          color: var(--status-pending);
          border: 1px solid rgba(251, 191, 36, 0.3);
        }

        .event-assigned {
          background: rgba(59, 130, 246, 0.15);
          color: #93c5fd;
          border: 1px solid rgba(59, 130, 246, 0.3);
        }

        .event-processing {
          background: rgba(59, 130, 246, 0.25);
          color: #60a5fa;
          border: 1px solid var(--status-running);
        }

        .event-completed {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .event-failed {
          background: rgba(244, 63, 94, 0.15);
          color: var(--status-failed);
          border: 1px solid rgba(244, 63, 94, 0.3);
        }

        .event-abandoned {
          background: rgba(255, 255, 255, 0.05);
          color: var(--status-offline);
          border: 1px solid var(--border-color);
        }

        .details-cell {
          max-width: 400px;
        }

        .text-error {
          color: var(--status-failed);
          font-size: 0.85rem;
          font-family: monospace;
          word-break: break-all;
        }

        .code-result {
          font-family: monospace;
          font-size: 0.8rem;
          color: #a5b4fc;
          background: rgba(0, 0, 0, 0.2);
          padding: 8px 12px;
          border-radius: 6px;
          overflow-x: auto;
          max-height: 120px;
        }
      `}</style>
    </div>
  );
}
