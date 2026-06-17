import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { workerAPI, jobAPI } from '../../lib/api';

interface Worker {
  id: string;
  name: string;
  status: 'idle' | 'busy' | 'offline' | 'pending';
  capacity: number;
  current_jobs: number;
  last_heartbeat: string;
  created_at: string;
}

interface Job {
  id: string;
  title: string;
  status: string;
  priority: number;
  updated_at: string;
}

export default function WorkerDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [workersList, setWorkersList] = useState<Worker[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [workerDetails, setWorkerDetails] = useState<Worker | null>(null);
  const [assignedJobs, setAssignedJobs] = useState<Job[]>([]);
  const [pendingJobs, setPendingJobs] = useState<Job[]>([]);
  const [completedJobsCount, setCompletedJobsCount] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [acceptingJobId, setAcceptingJobId] = useState<string | null>(null);
  
  // Modal states for job inspection & completion
  const [selectedJobForDetails, setSelectedJobForDetails] = useState<any | null>(null);
  const [workerReviewText, setWorkerReviewText] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Authenticate session (Admins can view all, Workers can view themselves)
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userJson = localStorage.getItem('user');

    if (!token || !userJson) {
      router.push('/login');
      return;
    }

    const parsedUser = JSON.parse(userJson);
    if (parsedUser.role !== 'ADMIN' && parsedUser.role !== 'WORKER') {
      router.push('/');
      return;
    }

    setUser(parsedUser);
  }, [router]);

  // Fetch list of workers to select
  const fetchWorkers = useCallback(async () => {
    try {
      const response = await workerAPI.listWorkers();
      const allWorkers = response.data;
      const approvedWorkers = allWorkers.filter((w: any) => w.status !== 'pending');
      setWorkersList(approvedWorkers);
      if (user && user.role === 'WORKER') {
        const myWorker = allWorkers.find((w: any) => w.name === user.name);
        if (myWorker) {
          setSelectedWorkerId(myWorker.id);
        }
      } else if (approvedWorkers.length > 0 && !selectedWorkerId) {
        setSelectedWorkerId(approvedWorkers[0].id);
      }
    } catch (err) {
      console.error('Failed to list workers:', err);
    } finally {
      setLoadingList(false);
    }
  }, [selectedWorkerId, user]);

  useEffect(() => {
    if (!user) return;
    fetchWorkers();
  }, [user, fetchWorkers]);

  // Fetch all pending (available) jobs
  const fetchPendingJobs = useCallback(async () => {
    try {
      const response = await jobAPI.listJobs('pending');
      setPendingJobs(response.data);
    } catch (err) {
      console.error('Failed to list pending jobs:', err);
    }
  }, []);

  // Fetch specific worker metrics & jobs
  const fetchWorkerMetrics = useCallback(async () => {
    if (!selectedWorkerId) return;
    try {
      setLoadingDetails(true);
      const [workerRes, jobsRes] = await Promise.all([
        workerAPI.getWorker(selectedWorkerId),
        jobAPI.listJobs(undefined, 100, selectedWorkerId),
      ]);
      
      setWorkerDetails(workerRes.data);
      
      // Filter jobs assigned to this worker
      const allJobs: Job[] = jobsRes.data;
      const workerJobs = allJobs.filter((job: any) => job.worker_id === selectedWorkerId);
      
      // Calculate completed jobs count
      const completedCount = workerJobs.filter((j: any) => j.status === 'completed').length;
      setCompletedJobsCount(completedCount);
      
      // Filter active (assigned or processing) jobs for display
      const activeJobs = workerJobs.filter((job: any) => job.status === 'assigned' || job.status === 'processing');
      setAssignedJobs(activeJobs);
    } catch (err) {
      console.error('Failed to fetch worker details:', err);
    } finally {
      setLoadingDetails(false);
    }
  }, [selectedWorkerId]);

  useEffect(() => {
    if (!selectedWorkerId) return;
    fetchWorkerMetrics();
    fetchPendingJobs();
    const interval = setInterval(() => {
      fetchWorkerMetrics();
      fetchPendingJobs();
    }, 3000);
    return () => clearInterval(interval);
  }, [selectedWorkerId, fetchWorkerMetrics, fetchPendingJobs]);

  const handleAcceptJob = async (jobId: string) => {
    if (!selectedWorkerId) return;
    try {
      setAcceptingJobId(jobId);
      await jobAPI.assignJob(jobId, selectedWorkerId);
      fetchPendingJobs();
      fetchWorkerMetrics();
    } catch (err) {
      console.error('Failed to accept job:', err);
      alert('Failed to accept job: ' + ((err as any).response?.data?.error || 'Unknown error'));
    } finally {
      setAcceptingJobId(null);
    }
  };

  const handleOpenJobModal = async (job: any) => {
    try {
      setModalError('');
      setWorkerReviewText(job.worker_review || '');
      const response = await jobAPI.getJob(job.id);
      setSelectedJobForDetails(response.data);
    } catch (err: any) {
      setSelectedJobForDetails(job);
      setModalError('Failed to fetch latest job specifications');
    }
  };

  const handleCompleteJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobForDetails) return;
    
    try {
      setModalSubmitting(true);
      setModalError('');
      
      const response = await jobAPI.updateJobStatus(
        selectedJobForDetails.id,
        'completed',
        undefined,
        workerReviewText
      );
      
      setSelectedJobForDetails(response.data);
      setWorkerReviewText('');
      
      fetchWorkerMetrics();
      fetchPendingJobs();
    } catch (err: any) {
      setModalError(err.response?.data?.error || 'Failed to mark job as completed');
    } finally {
      setModalSubmitting(false);
    }
  };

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
          <span className="badge-role">Worker Dashboard</span>
        </div>
        {user.role === 'ADMIN' && (
          <nav className="header-nav">
            <Link href="/admin/dashboard" className="nav-link">Dashboard</Link>
            <Link href="/admin/jobs" className="nav-link">Jobs</Link>
            <Link href="/admin/workers" className="nav-link">Workers</Link>
          </nav>
        )}
        <div className="header-user">
          <span className="username">{user.name} ({user.role})</span>
          <button className="logout-btn" onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-grid">
          {/* Left Panel: Selector */}
          {user.role === 'ADMIN' && (
            <section className="glass-panel selection-panel">
              <h2>Select Worker Node</h2>
              <p className="subtitle">Choose a registered system node to inspect its real-time processing metrics.</p>

              {loadingList ? (
                <p>Fetching active nodes...</p>
              ) : workersList.length === 0 ? (
                <p className="empty-text">No active nodes registered. Start a worker daemon first!</p>
              ) : (
                <div className="selector-list">
                  {workersList.map((w) => (
                    <button
                      key={w.id}
                      className={`selector-item ${selectedWorkerId === w.id ? 'active' : ''}`}
                      onClick={() => setSelectedWorkerId(w.id)}
                    >
                      <div className="selector-item-header">
                        <strong>{w.name}</strong>
                        <span className={`status-dot status-${w.status}`} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Right Panel: Metrics & Jobs */}
          <section className="glass-panel metrics-panel" style={user.role === 'WORKER' ? { gridColumn: '1 / -1' } : {}}>
            {selectedWorkerId ? (
              <>
                <div className="details-header">
                  <div>
                    <h2>Node: {workerDetails?.name || 'Loading...'}</h2>
                  </div>
                  {workerDetails && (
                    <div className="status-badge-container">
                      {user.role === 'WORKER' && workerDetails.status !== 'pending' ? (
                        <div className="status-selector-wrapper">
                          <label htmlFor="worker-status-select" className="status-select-label">Status: </label>
                          <select
                            id="worker-status-select"
                            value={workerDetails.status}
                            onChange={async (e) => {
                              try {
                                await workerAPI.updateWorkerStatus(selectedWorkerId, e.target.value);
                                fetchWorkerMetrics();
                              } catch (err) {
                                alert('Failed to update status');
                              }
                            }}
                            className="status-select-input"
                          >
                            <option value="idle">Idle</option>
                            <option value="busy">Busy</option>
                            <option value="offline">Offline</option>
                          </select>
                        </div>
                      ) : (
                        <span className={`status-badge status-${workerDetails.status}`}>
                          {workerDetails.status}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {workerDetails?.status === 'pending' ? (
                  <div className="empty-state pending-state animate-fade-in" style={{ marginTop: '20px', padding: '50px 20px' }}>
                    <div className="pending-icon" style={{ fontSize: '2rem', marginBottom: '10px' }}>⏳</div>
                    <h3>Awaiting Approval</h3>
                    <p style={{ marginTop: '10px', color: 'var(--text-secondary)' }}>
                      Your worker node <strong>{workerDetails.name}</strong> is currently pending approval by the System Administrator.
                    </p>
                    <p style={{ marginTop: '4px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      Please contact your administrator to get approved before you can process jobs.
                    </p>
                  </div>
                ) : (
                  <>
                    {workerDetails && (
                      <div className="stats-cards">
                        <div className="stat-card">
                          <span className="stat-title">Capacity Load</span>
                          <span className="stat-value">{workerDetails.current_jobs} / {workerDetails.capacity}</span>
                        </div>
                        <div className="stat-card">
                          <span className="stat-title">Completed Jobs</span>
                          <span className="stat-value">
                            {completedJobsCount}
                          </span>
                        </div>
                      </div>
                    )}

                <div className="divider" />

                <h3>Available Pending Jobs (Queue)</h3>
                {pendingJobs.length === 0 ? (
                  <p className="empty-text" style={{ marginBottom: '28px' }}>No pending jobs in queue.</p>
                ) : (
                  <div className="table-container" style={{ marginBottom: '28px' }}>
                    <table className="worker-jobs-table">
                      <thead>
                        <tr>
                          <th>Job Name & ID</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingJobs.map((job) => (
                          <tr key={job.id}>
                            <td>
                              <span className="job-title">{job.title}</span>
                              <span className="job-id-code">{job.id}</span>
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
                              <button
                                className="accept-job-btn"
                                onClick={() => handleAcceptJob(job.id)}
                                disabled={acceptingJobId === job.id || workerDetails?.status === 'offline'}
                              >
                                {acceptingJobId === job.id ? 'Accepting...' : 'Accept Job'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="divider" />

                <h3>Assigned & Processing Jobs</h3>
                {assignedJobs.length === 0 ? (
                  <p className="empty-text">No jobs currently assigned to this node.</p>
                ) : (
                  <div className="table-container">
                    <table className="worker-jobs-table">
                      <thead>
                        <tr>
                          <th>Job Name & ID</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Last Updated</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {assignedJobs.map((job) => (
                          <tr 
                            key={job.id} 
                            className="clickable-row"
                            onClick={() => handleOpenJobModal(job)}
                          >
                            <td>
                              <span className="job-title">{job.title}</span>
                              <span className="job-id-code">{job.id}</span>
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
                              {new Date(job.updated_at).toLocaleTimeString()}
                            </td>
                            <td>
                              <button 
                                className="inspect-row-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenJobModal(job);
                                }}
                              >
                                View / Manage
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <div className="empty-state">Select a worker node from the left menu to view status metrics.</div>
        )}
          </section>
        </div>
      </main>

      {/* Details & Review Modal Overlay */}
      {selectedJobForDetails && (
        <div className="modal-overlay" onClick={() => setSelectedJobForDetails(null)}>
          <div className="modal-card glass-panel animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={() => setSelectedJobForDetails(null)}>
              &times;
            </button>
            
            <div className="modal-header">
              <span className="modal-job-id">Job ID: {selectedJobForDetails.id}</span>
              <h2>{selectedJobForDetails.title}</h2>
              <div className="modal-badges">
                <span className={`status-badge status-${selectedJobForDetails.status}`}>
                  {selectedJobForDetails.status}
                </span>
                <span className="priority-label">Priority: {selectedJobForDetails.priority}</span>
              </div>
            </div>

            {modalError && <div className="error-banner">{modalError}</div>}

            <div className="modal-body">
              {selectedJobForDetails.description && (
                <div className="modal-field">
                  <h3>Description</h3>
                  <p className="modal-desc">{selectedJobForDetails.description}</p>
                </div>
              )}

              {selectedJobForDetails.error_message && (
                <div className="modal-field">
                  <h3>Execution Error</h3>
                  <div className="error-text-box">{selectedJobForDetails.error_message}</div>
                </div>
              )}

              {/* Completion Review Form for Ongoing/Assigned/Processing status */}
              {(selectedJobForDetails.status === 'assigned' || selectedJobForDetails.status === 'processing') ? (
                <form onSubmit={handleCompleteJob} className="modal-complete-form">
                  <div className="form-group">
                    <label>Accomplishment Review / Description</label>
                    <p className="field-hint">Describe the work done or quality status before marking the job completed.</p>
                    <textarea
                      placeholder="e.g. Rendered image at 1080p, quality check verified..."
                      rows={4}
                      value={workerReviewText}
                      onChange={(e) => setWorkerReviewText(e.target.value)}
                      disabled={modalSubmitting}
                      required
                    />
                  </div>
                  <button type="submit" className="submit-complete-btn" disabled={modalSubmitting}>
                    {modalSubmitting ? 'Updating...' : 'Mark as Complete'}
                  </button>
                </form>
              ) : (
                <div className="modal-reviews">
                  {selectedJobForDetails.worker_review && (
                    <div className="modal-field">
                      <h3>Worker Accomplishment Review</h3>
                      <div className="modal-review-text font-italic">
                        "{selectedJobForDetails.worker_review}"
                      </div>
                    </div>
                  )}
                  {selectedJobForDetails.user_review && (
                    <div className="modal-field">
                      <h3>User Review & Feedback</h3>
                      <div className="modal-review-text user-review font-italic">
                        "{selectedJobForDetails.user_review}"
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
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
          background: rgba(6, 182, 212, 0.15);
          border: 1px solid rgba(6, 182, 212, 0.3);
          color: #c5f2f7;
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

        .nav-link:hover {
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

        .dashboard-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 24px;
        }

        @media (min-width: 768px) {
          .dashboard-grid {
            grid-template-columns: 300px 1fr;
          }
        }

        h2 {
          font-size: 1.4rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        h3 {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--text-primary);
          margin-bottom: 16px;
        }

        .subtitle {
          color: var(--text-secondary);
          font-size: 0.9rem;
          margin-top: 4px;
          margin-bottom: 20px;
        }

        .code-font {
          font-family: monospace;
          color: var(--secondary);
        }

        .selection-panel, .metrics-panel {
          padding: 28px;
        }

        .selector-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .selector-item {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          padding: 16px;
          border-radius: 10px;
          color: var(--text-primary);
          text-align: left;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 4px;
          transition: all 0.2s ease;
        }

        .selector-item:hover, .selector-item.active {
          background: rgba(99, 102, 241, 0.08);
          border-color: var(--primary);
        }

        .selector-item-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
        }

        .selector-id {
          font-size: 0.75rem;
          font-family: monospace;
          color: var(--text-muted);
        }

        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }

        .status-dot.status-idle { background-color: var(--status-completed); }
        .status-dot.status-busy { background-color: var(--status-pending); }
        .status-dot.status-offline { background-color: var(--status-offline); }

        .details-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 24px;
        }

        .stats-cards {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 16px;
          margin-bottom: 28px;
        }

        .stat-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          border-radius: 12px;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .stat-title {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
        }

        .stat-value {
          font-size: 1.8rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .small-value {
          font-size: 1.2rem;
          padding: 6px 0;
        }

        .divider {
          height: 1px;
          background: var(--border-color);
          margin: 28px 0;
        }

        .empty-text, .empty-state {
          padding: 60px 20px;
          text-align: center;
          color: var(--text-secondary);
          border: 1px dashed var(--border-color);
          border-radius: 12px;
        }

        .table-container {
          overflow-x: auto;
        }

        .worker-jobs-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }

        .worker-jobs-table th {
          padding: 12px;
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          border-bottom: 1px solid var(--border-color);
        }

        .worker-jobs-table td {
          padding: 14px 12px;
          border-bottom: 1px solid var(--border-color);
          font-size: 0.9rem;
        }

        .job-title {
          font-weight: 600;
          color: var(--text-primary);
          display: block;
        }

        .job-id-code {
          font-size: 0.75rem;
          font-family: monospace;
          color: var(--text-muted);
        }

        .priority-tag {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 2px 6px;
          border-radius: 4px;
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

        .status-idle, .status-completed {
          background: rgba(16, 185, 129, 0.15);
          color: var(--status-completed);
          border: 1px solid rgba(16, 185, 129, 0.3);
        }

        .status-busy, .status-pending {
          background: rgba(251, 191, 36, 0.15);
          color: var(--status-pending);
          border: 1px solid rgba(251, 191, 36, 0.3);
        }

        .status-processing {
          background: rgba(59, 130, 246, 0.2);
          color: #60a5fa;
          border: 1px solid var(--status-running);
        }

        .status-failed {
          background: rgba(244, 63, 94, 0.15);
          color: var(--status-failed);
          border: 1px solid rgba(244, 63, 94, 0.3);
        }

        .status-offline {
          background: rgba(255, 255, 255, 0.05);
          color: var(--status-offline);
          border: 1px solid var(--border-color);
        }

        .accept-job-btn {
          background: linear-gradient(135deg, var(--secondary) 0%, var(--secondary-hover) 100%);
          color: white;
          font-weight: 600;
          font-size: 0.8rem;
          padding: 6px 12px;
          border-radius: 6px;
          box-shadow: 0 2px 8px rgba(6, 182, 212, 0.2);
          transition: all 0.2s ease;
        }

        .accept-job-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(6, 182, 212, 0.3);
        }

        .accept-job-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          box-shadow: none;
        }

        /* Modal & Inspection Styles */
        .clickable-row {
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .clickable-row:hover {
          background: rgba(255, 255, 255, 0.03) !important;
        }

        .inspect-row-btn {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-primary);
          border: 1px solid var(--border-color);
          font-weight: 500;
          font-size: 0.75rem;
          padding: 4px 8px;
          border-radius: 6px;
          transition: all 0.2s ease;
        }

        .inspect-row-btn:hover {
          background: rgba(99, 102, 241, 0.1);
          border-color: rgba(99, 102, 241, 0.3);
        }

        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 20px;
        }

        .modal-card {
          width: 100%;
          max-width: 620px;
          background: rgba(13, 20, 35, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 16px;
          padding: 36px;
          position: relative;
          max-height: 90vh;
          overflow-y: auto;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
        }

        .modal-close-btn {
          position: absolute;
          top: 20px;
          right: 24px;
          background: none;
          border: none;
          color: var(--text-secondary);
          font-size: 2rem;
          cursor: pointer;
          line-height: 1;
          transition: color 0.2s ease;
        }

        .modal-close-btn:hover {
          color: #f43f5e;
        }

        .modal-header {
          margin-bottom: 24px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .modal-job-id {
          font-family: monospace;
          font-size: 0.8rem;
          color: var(--text-muted);
        }

        .modal-header h2 {
          font-size: 1.6rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .modal-badges {
          display: flex;
          gap: 10px;
          margin-top: 8px;
        }

        .priority-label {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 0.8rem;
          font-weight: 600;
        }

        .modal-body {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .modal-field h3 {
          font-size: 0.95rem;
          font-weight: 600;
          color: var(--text-secondary);
          margin-bottom: 8px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .modal-desc {
          color: var(--text-primary);
          font-size: 0.95rem;
          line-height: 1.5;
        }

        .code-block {
          background: #090d16;
          border: 1px solid var(--border-color);
          border-radius: 8px;
          padding: 14px;
          font-family: monospace;
          font-size: 0.85rem;
          color: #a5b4fc;
          overflow-x: auto;
          max-height: 200px;
        }

        .result-code {
          color: #10b981;
        }

        .error-text-box {
          background: rgba(244, 63, 94, 0.08);
          border: 1px solid rgba(244, 63, 94, 0.2);
          color: #fda4af;
          padding: 14px;
          border-radius: 8px;
          font-family: monospace;
          font-size: 0.85rem;
        }

        .modal-complete-form {
          margin-top: 10px;
          border-top: 1px solid var(--border-color);
          padding-top: 20px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .field-hint {
          font-size: 0.8rem;
          color: var(--text-muted);
          margin-bottom: 6px;
        }

        .modal-complete-form textarea {
          width: 100%;
          background: rgba(0, 0, 0, 0.2);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          color: var(--text-primary);
          padding: 12px;
          font-size: 0.95rem;
          resize: vertical;
        }

        .modal-complete-form textarea:focus {
          border-color: var(--primary);
          outline: none;
        }

        .submit-complete-btn {
          background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
          color: white;
          font-weight: 600;
          font-size: 0.95rem;
          padding: 10px;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(99, 102, 241, 0.25);
          transition: all 0.2s ease;
        }

        .submit-complete-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(99, 102, 241, 0.35);
        }

        .submit-complete-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .modal-review-text {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          padding: 12px 16px;
          border-radius: 8px;
          color: var(--text-primary);
          font-size: 0.95rem;
          font-style: italic;
        }

        .modal-review-text.user-review {
          border-color: rgba(99, 102, 241, 0.15);
          background: rgba(99, 102, 241, 0.01);
        }

        .font-italic {
          font-style: italic;
        }

        .status-badge-container {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .status-selector-wrapper {
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid var(--border-color);
          padding: 6px 12px;
          border-radius: 12px;
        }

        .status-select-label {
          font-size: 0.8rem;
          color: var(--text-secondary);
          font-weight: 600;
          text-transform: uppercase;
        }

        .status-select-input {
          background: var(--bg-input);
          border: 1px solid var(--border-color);
          border-radius: 6px;
          color: var(--text-primary);
          padding: 4px 10px;
          font-size: 0.85rem;
          font-weight: 500;
          outline: none;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}
