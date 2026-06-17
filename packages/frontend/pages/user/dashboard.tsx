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
  created_at: string;
  completed_at?: string;
}

export default function UserDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  
  // Create job form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(1);
  const [payload, setPayload] = useState('{\n  "task": "process_image",\n  "quality": "high"\n}');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Authenticate user session on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userJson = localStorage.getItem('user');

    if (!token || !userJson) {
      router.push('/login');
      return;
    }

    const parsedUser = JSON.parse(userJson);
    if (parsedUser.role !== 'USER') {
      router.push('/');
      return;
    }

    setUser(parsedUser);
  }, [router]);

  // Fetch only user's jobs
  const fetchJobs = useCallback(async () => {
    try {
      const response = await jobAPI.listJobs(statusFilter || undefined);
      setJobs(response.data);
    } catch (err) {
      console.error('Failed to fetch jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!user) return;
    fetchJobs();
    const interval = setInterval(fetchJobs, 3000);
    return () => clearInterval(interval);
  }, [user, fetchJobs]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) {
      setFormError('Job title is required');
      return;
    }

    let parsedPayload = null;
    if (payload.trim()) {
      try {
        parsedPayload = JSON.parse(payload);
      } catch (err) {
        setFormError('Payload must be valid JSON');
        return;
      }
    }

    try {
      setFormError('');
      setFormSuccess('');
      setSubmitting(true);
      await jobAPI.createJob(title, description, parsedPayload, priority);
      setFormSuccess('Job created and queued successfully!');
      
      // Reset form
      setTitle('');
      setDescription('');
      setPriority(1);
      setPayload('{\n  "task": "process_image",\n  "quality": "high"\n}');
      
      fetchJobs();
    } catch (err: any) {
      setFormError(err.response?.data?.error || 'Failed to create job');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="dashboard-container animate-fade-in">
      <header className="dashboard-header glass-panel">
        <div className="header-brand">
          <span className="logo-glow">JEP</span>
          <span className="badge-role">User Dashboard</span>
        </div>
        <div className="header-user">
          <span className="username">Hello, {user.name}</span>
          <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-grid">
          {/* Left Side: Create Job */}
          <section className="glass-panel form-section">
            <h2>Create New Job</h2>
            <p className="subtitle">Submit a task to the distributed processing queue</p>

            {formError && <div className="error-banner">{formError}</div>}
            {formSuccess && <div className="success-banner">{formSuccess}</div>}

            <form onSubmit={handleCreateJob} className="job-form">
              <div className="form-group">
                <label>Job Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Render 3D Video Frame"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  placeholder="Describe the job specifications..."
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label>Priority level (1 - 5, higher runs first)</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(parseInt(e.target.value) || 1)}
                  disabled={submitting}
                >
                  <option value={1}>1 (Lowest)</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                  <option value={5}>5 (Highest)</option>
                </select>
              </div>

              <div className="form-group">
                <label>JSON Payload</label>
                <textarea
                  className="code-textarea"
                  rows={5}
                  value={payload}
                  onChange={(e) => setPayload(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <button type="submit" className="submit-btn" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Queue Job'}
              </button>
            </form>
          </section>

          {/* Right Side: My Jobs list */}
          <section className="glass-panel list-section">
            <div className="section-header">
              <h2>My Submitted Jobs</h2>
              <div className="filter-controls">
                <select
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

            {loading ? (
              <div className="loading-state">Fetching your jobs...</div>
            ) : jobs.length === 0 ? (
              <div className="empty-state">
                <p>No jobs found. Queue your first job on the left!</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="jobs-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => (
                      <tr key={job.id} className="job-row">
                        <td className="job-title-cell">
                          <span className="job-title">{job.title}</span>
                        </td>
                        <td>
                          <span className="priority-tag">{job.priority}</span>
                        </td>
                        <td>
                          <span className={`status-badge status-${job.status}`}>
                            {job.status}
                          </span>
                        </td>
                        <td>
                          {new Date(job.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td>
                          <Link href={`/jobs/${job.id}`} className="view-details-link">
                            View Status &rarr;
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
          background: rgba(99, 102, 241, 0.15);
          border: 1px solid rgba(99, 102, 241, 0.3);
          color: #a5b4fc;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: uppercase;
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

        .dashboard-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }

        @media (min-width: 1024px) {
          .dashboard-grid {
            grid-template-columns: 420px 1fr;
          }
        }

        h2 {
          font-size: 1.4rem;
          font-weight: 700;
          color: var(--text-primary);
          margin-bottom: 4px;
        }

        .subtitle {
          color: var(--text-secondary);
          font-size: 0.9rem;
          margin-bottom: 24px;
        }

        .form-section, .list-section {
          padding: 28px;
          display: flex;
          flex-direction: column;
        }

        .job-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        label {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        input[type="text"], input[type="number"], textarea, select {
          background: var(--bg-input);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          color: var(--text-primary);
          padding: 10px 14px;
          font-size: 0.9rem;
          transition: all 0.2s ease;
        }

        input[type="text"]:focus, input[type="number"]:focus, textarea:focus, select:focus {
          border-color: var(--primary);
          background: rgba(31, 41, 55, 0.8);
        }

        .code-textarea {
          font-family: monospace;
          font-size: 0.85rem;
          color: var(--secondary);
          background: #090d16;
        }

        .submit-btn {
          margin-top: 10px;
          background: var(--primary);
          color: white;
          font-weight: 600;
          padding: 12px;
          border-radius: 8px;
          box-shadow: 0 4px 10px rgba(99, 102, 241, 0.2);
          transition: all 0.2s ease;
        }

        .submit-btn:hover:not(:disabled) {
          background: var(--primary-hover);
          transform: translateY(-1px);
        }

        .submit-btn:disabled {
          opacity: 0.5;
        }

        .error-banner {
          background: rgba(244, 63, 94, 0.1);
          border: 1px solid var(--status-failed);
          color: #f43f5e;
          padding: 12px;
          border-radius: 8px;
          font-size: 0.85rem;
          margin-bottom: 16px;
        }

        .success-banner {
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid var(--status-completed);
          color: #10b981;
          padding: 12px;
          border-radius: 8px;
          font-size: 0.85rem;
          margin-bottom: 16px;
        }

        .section-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          gap: 16px;
          flex-wrap: wrap;
        }

        .loading-state, .empty-state {
          padding: 60px 20px;
          text-align: center;
          color: var(--text-secondary);
          border: 1px dashed var(--border-color);
          border-radius: 12px;
        }

        .table-container {
          overflow-x: auto;
          flex: 1;
        }

        .jobs-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .jobs-table th {
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .jobs-table td {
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

        .job-title-cell {
          display: flex;
          flex-direction: column;
        }

        .job-title {
          font-weight: 600;
          color: var(--text-primary);
        }

        .job-id-hint {
          font-size: 0.75rem;
          color: var(--text-muted);
          font-family: monospace;
          margin-top: 2px;
        }

        .priority-tag {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 3px 8px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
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
          animation: pulse-glow 2s infinite;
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

        .view-details-link {
          color: var(--secondary);
          font-weight: 600;
          font-size: 0.85rem;
        }

        .view-details-link:hover {
          color: white;
        }
      `}</style>
    </div>
  );
}
