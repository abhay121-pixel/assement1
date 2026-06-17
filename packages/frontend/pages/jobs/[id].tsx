import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { jobAPI } from '../../lib/api';

interface ExecutionHistoryEntry {
  id: string;
  job_id: string;
  worker_id?: string;
  status: string;
  result?: string;
  error?: string;
  created_at: string;
}

interface JobAssignment {
  id: string;
  job_id: string;
  worker_id: string;
  attempt_number: number;
  assigned_at: string;
  completed_at?: string;
  status: string;
}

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
  payload?: any;
  result?: any;
  worker_review?: string;
  user_review?: string;
  error_message?: string;
  retry_count: number;
  max_retries: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  updated_at: string;
}

export default function JobDetail() {
  const router = useRouter();
  const { id } = router.query;
  const [user, setUser] = useState<any>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [history, setHistory] = useState<ExecutionHistoryEntry[]>([]);
  const [assignments, setAssignments] = useState<JobAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // User review state variables
  const [userReviewText, setUserReviewText] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  // Session guard
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userJson = localStorage.getItem('user');

    if (!token || !userJson) {
      router.push('/login');
      return;
    }

    setUser(JSON.parse(userJson));
  }, [router]);

  const handleUserReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !userReviewText.trim()) return;

    try {
      setReviewSubmitting(true);
      setReviewError('');
      setReviewSuccess('');
      
      const response = await jobAPI.submitUserReview(id as string, userReviewText);
      setJob(response.data);
      setReviewSuccess('Feedback submitted successfully!');
      setUserReviewText('');
    } catch (err: any) {
      setReviewError(err.response?.data?.error || 'Failed to submit feedback');
    } finally {
      setReviewSubmitting(false);
    }
  };

  useEffect(() => {
    if (!id || !user) return;

    const fetchJobData = async () => {
      try {
        const [jobResponse, historyResponse] = await Promise.all([
          jobAPI.getJob(id as string),
          jobAPI.getJobHistory(id as string),
        ]);
        setJob(jobResponse.data);
        setHistory(historyResponse.data.history);
        setAssignments(historyResponse.data.assignments);
        setError('');
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to fetch job details');
      } finally {
        setLoading(false);
      }
    };

    fetchJobData();
    const interval = setInterval(fetchJobData, 3000);
    return () => clearInterval(interval);
  }, [id, user]);

  if (loading) {
    return (
      <div className="center-container">
        <div className="spinner"></div>
        <p>Fetching job specifications...</p>
        <style jsx>{`
          .center-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            gap: 16px;
            color: var(--text-secondary);
          }
          .spinner {
            width: 40px;
            height: 40px;
            border: 3px solid rgba(255, 255, 255, 0.05);
            border-top-color: var(--primary);
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
          }
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  if (error) {
    return (
      <div className="center-container">
        <div className="glass-panel error-card animate-fade-in">
          <h2>Access Error</h2>
          <p>{error}</p>
          <button onClick={() => router.push('/')} className="back-home-btn">
            &larr; Back to Dashboard
          </button>
        </div>
        <style jsx>{`
          .center-container {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            padding: 20px;
          }
          .error-card {
            width: 100%;
            max-width: 480px;
            padding: 36px;
            text-align: center;
            display: flex;
            flex-direction: column;
            gap: 16px;
          }
          h2 { color: var(--status-failed); }
          p { color: var(--text-secondary); }
          .back-home-btn {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid var(--border-color);
            color: var(--text-primary);
            padding: 10px 20px;
            border-radius: 8px;
            margin-top: 10px;
          }
          .back-home-btn:hover {
            background: rgba(255, 255, 255, 0.1);
          }
        `}</style>
      </div>
    );
  }

  if (!job) return <div className="center-container">Job not found</div>;

  return (
    <div className="detail-container animate-fade-in">
      <div className="navigation-header">
        <button onClick={() => router.push('/')} className="back-btn">
          &larr; Back to Dashboard
        </button>
      </div>

      <div className="glass-panel job-card">
        <div className="job-card-header">
          <div className="title-section">
            <span className="job-id-label">Task ID: {job.id}</span>
            <h1>{job.title}</h1>
            {job.description && <p className="job-desc">{job.description}</p>}
          </div>
          <div className="badge-section">
            <span className={`status-badge status-${job.status}`}>{job.status}</span>
            <span className="priority-label">Priority {job.priority}</span>
          </div>
        </div>

        <div className="divider" />

        {/* Metadata section */}
        <div className="metadata-section">
          <div className="metadata-column">
            <h3>Execution Information</h3>
            <div className="meta-list">
              <div className="meta-item">
                <span>Created:</span>
                <strong>{new Date(job.created_at).toLocaleString()}</strong>
              </div>
              {job.started_at && (
                <div className="meta-item">
                  <span>Started:</span>
                  <strong>{new Date(job.started_at).toLocaleString()}</strong>
                </div>
              )}
              {job.completed_at && (
                <div className="meta-item">
                  <span>Completed:</span>
                  <strong>{new Date(job.completed_at).toLocaleString()}</strong>
                </div>
              )}
              <div className="meta-item">
                <span>Retries:</span>
                <strong>{job.retry_count} / {job.max_retries} Attempts</strong>
              </div>
              {job.worker_name && (
                <div className="meta-item">
                  <span>Worker Node:</span>
                  <strong>{job.worker_name}</strong>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Results/Errors */}
        {job.error_message && (
          <>
            <div className="divider" />
            <div className="output-section">
              <div className="error-block">
                <h3>Execution Error</h3>
                <div className="error-text-box">{job.error_message}</div>
              </div>
            </div>
          </>
        )}

        {job.worker_review && (
          <>
            <div className="divider" />
            <div className="review-section">
              <h3>Worker Accomplishment Review</h3>
              <div className="review-card glass-panel font-italic">
                "{job.worker_review}"
              </div>
            </div>
          </>
        )}

        {job.user_review && (
          <>
            <div className="divider" />
            <div className="review-section">
              <h3>User Feedback & Review</h3>
              <div className="review-card glass-panel user-review-card font-italic">
                "{job.user_review}"
              </div>
            </div>
          </>
        )}

        {job.status === 'completed' && !job.user_review && user?.role === 'USER' && (
          <>
            <div className="divider" />
            <div className="submit-review-section">
              <h3>Submit Job Review & Feedback</h3>
              <p className="subtitle">Let the worker know how their work was or record any completion feedback.</p>
              {reviewError && <div className="error-banner">{reviewError}</div>}
              {reviewSuccess && <div className="success-banner">{reviewSuccess}</div>}
              <form onSubmit={handleUserReviewSubmit} className="review-form">
                <textarea
                  placeholder="Write your review or feedback here..."
                  rows={4}
                  value={userReviewText}
                  onChange={(e) => setUserReviewText(e.target.value)}
                  disabled={reviewSubmitting}
                  required
                />
                <button type="submit" className="submit-review-btn" disabled={reviewSubmitting}>
                  {reviewSubmitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </form>
            </div>
          </>
        )}

        {/* Assignments timeline */}
        {assignments.length > 0 && (
          <>
            <div className="divider" />
            <div className="timeline-section">
              <h3>Node Assignment History</h3>
              <div className="timeline-grid">
                {assignments.map((assignment) => (
                  <div key={assignment.id} className="timeline-item glass-panel">
                    <div className="timeline-item-header">
                      <strong>Attempt #{assignment.attempt_number}</strong>
                      <span className={`status-badge status-${assignment.status}`}>
                        {assignment.status}
                      </span>
                    </div>
                    <p>Worker Node: <span className="code-font">{assignment.worker_id}</span></p>
                    <p>Assigned At: {new Date(assignment.assigned_at).toLocaleTimeString()}</p>
                    {assignment.completed_at && (
                      <p>Completed At: {new Date(assignment.completed_at).toLocaleTimeString()}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Event Logs */}
        {history.length > 0 && (
          <>
            <div className="divider" />
            <div className="logs-section">
              <h3>Live Event Trace</h3>
              <div className="logs-timeline">
                {history.map((entry) => (
                  <div key={entry.id} className="log-row">
                    <span className="log-time">
                      {new Date(entry.created_at).toLocaleTimeString()}
                    </span>
                    <span className="log-dot" />
                    <div className="log-content">
                      <strong className={`status-text-${entry.status}`}>
                        {entry.status.toUpperCase()}
                      </strong>
                      {entry.worker_id && (
                        <span className="log-detail-worker">
                          by worker <span className="code-font">{entry.worker_id.substring(0, 8)}...</span>
                        </span>
                      )}
                      {entry.error && (
                        <p className="log-detail-error">{entry.error}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <style jsx>{`
        .detail-container {
          padding: 24px;
          max-width: 1000px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .back-btn {
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid var(--border-color);
          color: var(--text-secondary);
          padding: 8px 16px;
          border-radius: 8px;
          font-weight: 500;
          transition: all 0.2s ease;
        }

        .back-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: var(--text-primary);
        }

        .job-card {
          padding: 36px;
        }

        .job-card-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 20px;
          flex-wrap: wrap;
        }

        .job-id-label {
          font-family: monospace;
          font-size: 0.8rem;
          color: var(--text-muted);
          background: rgba(255, 255, 255, 0.03);
          padding: 2px 8px;
          border-radius: 4px;
        }

        h1 {
          font-size: 1.8rem;
          font-weight: 700;
          color: var(--text-primary);
          margin-top: 8px;
        }

        .job-desc {
          color: var(--text-secondary);
          font-size: 1rem;
          margin-top: 6px;
        }

        .badge-section {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 8px;
        }

        .priority-label {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-secondary);
          padding: 4px 10px;
          border-radius: 6px;
          font-size: 0.85rem;
          font-weight: 600;
        }

        .divider {
          height: 1px;
          background: var(--border-color);
          margin: 28px 0;
        }

        .section-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 28px;
        }

        @media (min-width: 768px) {
          .section-grid {
            grid-template-columns: 1fr 1fr;
          }
        }

        h3 {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--text-primary);
          margin-bottom: 16px;
        }

        .meta-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .meta-item {
          display: flex;
          justify-content: space-between;
          font-size: 0.95rem;
        }

        .meta-item span {
          color: var(--text-secondary);
        }

        .meta-item strong {
          color: var(--text-primary);
        }

        .code-font {
          font-family: monospace;
          font-size: 0.85rem;
          color: var(--secondary);
          background: rgba(6, 182, 212, 0.05);
          padding: 2px 6px;
          border-radius: 4px;
        }

        .code-block {
          background: #090d16;
          border: 1px solid var(--border-color);
          border-radius: 8px;
          padding: 16px;
          font-family: monospace;
          font-size: 0.85rem;
          color: #a5b4fc;
          overflow-x: auto;
        }

        .output-section {
          display: flex;
          flex-direction: column;
          gap: 24px;
        }

        .result-code {
          color: #10b981;
          background: rgba(16, 185, 129, 0.03);
          border-color: rgba(16, 185, 129, 0.15);
        }

        .error-text-box {
          background: rgba(244, 63, 94, 0.08);
          border: 1px solid rgba(244, 63, 94, 0.2);
          color: #fda4af;
          padding: 16px;
          border-radius: 8px;
          font-family: monospace;
          font-size: 0.85rem;
          word-break: break-all;
        }

        .timeline-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 16px;
        }

        .timeline-item {
          padding: 16px;
          font-size: 0.85rem;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .timeline-item-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .timeline-item p {
          color: var(--text-secondary);
        }

        .logs-timeline {
          display: flex;
          flex-direction: column;
          gap: 14px;
          position: relative;
          padding-left: 20px;
        }

        .logs-timeline::before {
          content: '';
          position: absolute;
          left: 5px;
          top: 8px;
          bottom: 8px;
          width: 2px;
          background: var(--border-color);
        }

        .log-row {
          display: flex;
          gap: 16px;
          position: relative;
          align-items: flex-start;
        }

        .log-time {
          font-family: monospace;
          font-size: 0.8rem;
          color: var(--text-muted);
          width: 80px;
          flex-shrink: 0;
        }

        .log-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--text-muted);
          position: absolute;
          left: -18px;
          top: 6px;
          border: 2px solid var(--bg-primary);
        }

        .log-content {
          font-size: 0.9rem;
        }

        .log-detail-worker {
          color: var(--text-muted);
          font-size: 0.8rem;
          margin-left: 8px;
        }

        .log-detail-error {
          color: var(--status-failed);
          font-family: monospace;
          font-size: 0.8rem;
          margin-top: 4px;
        }

        /* Status colors */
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
          --status-color: var(--status-completed);
        }

        .status-failed {
          background: rgba(244, 63, 94, 0.15);
          color: var(--status-failed);
          border: 1px solid rgba(244, 63, 94, 0.3);
          --status-color: var(--status-failed);
        }

        .status-text-completed { color: var(--status-completed); }
        .status-text-failed { color: var(--status-failed); }
        .status-text-processing { color: var(--status-running); }
        .status-text-pending { color: var(--status-pending); }
        .status-text-assigned { color: #93c5fd; }
        .status-text-abandoned { color: var(--status-offline); }

        /* Review and submit styles */
        .review-card {
          padding: 16px 20px;
          font-size: 0.95rem;
          line-height: 1.5;
          color: var(--text-primary);
          border-left: 3px solid var(--primary);
        }

        .user-review-card {
          border-left-color: var(--secondary);
          background: rgba(6, 182, 212, 0.02);
        }

        .submit-review-section {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .review-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .review-form textarea {
          width: 100%;
          background: rgba(0, 0, 0, 0.2);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          color: var(--text-primary);
          padding: 12px;
          font-size: 0.95rem;
          resize: vertical;
        }

        .review-form textarea:focus {
          border-color: var(--primary);
          outline: none;
        }

        .submit-review-btn {
          background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
          color: white;
          font-weight: 600;
          font-size: 0.95rem;
          padding: 10px 20px;
          border-radius: 8px;
          align-self: flex-start;
          box-shadow: 0 4px 12px rgba(99, 102, 241, 0.25);
          transition: all 0.2s ease;
        }

        .submit-review-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(99, 102, 241, 0.35);
        }

        .submit-review-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .font-italic {
          font-style: italic;
        }
      `}</style>
    </div>
  );
}
