import React, { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { authAPI } from '../lib/api';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

    try {
      setError('');
      setLoading(true);
      const response = await authAPI.login(email, password);
      const { token, user } = response.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      
      // Redirect to index page to trigger role routing
      router.push('/');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (quickEmail: string, quickPass: string) => {
    setError('');
    setEmail(quickEmail);
    setPassword(quickPass);
  };

  return (
    <div className="login-container">
      <div className="glass-panel login-card animate-fade-in">
        <div className="login-header">
          <div className="logo-glow">JEP</div>
          <h1>Welcome Back</h1>
          <p>Sign in to the Job Execution Platform</p>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <div className="quick-access-section">
          <h2>Quick Access Portals</h2>
          <p className="quick-access-subtitle">Click below to instantly log in to any role dashboard</p>
          <div className="quick-access-grid">
            <button
              type="button"
              className="quick-card admin-card"
              onClick={() => handleQuickLogin('admin@jep.com', 'adminpassword')}
              disabled={loading}
            >
              <div className="quick-icon">🛡️</div>
              <div className="quick-info">
                <span className="quick-role">Admin</span>
                <span className="quick-desc">Schedules & Nodes</span>
              </div>
            </button>

            <button
              type="button"
              className="quick-card user-card"
              onClick={() => handleQuickLogin('user@jep.com', 'userpassword')}
              disabled={loading}
            >
              <div className="quick-icon">👤</div>
              <div className="quick-info">
                <span className="quick-role">User</span>
                <span className="quick-desc">Submit Jobs</span>
              </div>
            </button>

            <button
              type="button"
              className="quick-card worker-card"
              onClick={() => handleQuickLogin('worker@jep.com', 'workerpassword')}
              disabled={loading}
            >
              <div className="quick-icon">⚙️</div>
              <div className="quick-info">
                <span className="quick-role">Worker</span>
                <span className="quick-desc">Node Viewer</span>
              </div>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div className="login-footer">
          <p>
            Don't have an account? <Link href="/register">Create one</Link>
          </p>
          <div className="demo-credentials">
            <strong>Testing Credentials:</strong>
            <p>Admin: admin@jep.com / adminpassword</p>
            <p>User: user@jep.com / userpassword</p>
            <p>Worker: worker@jep.com / workerpassword</p>
          </div>
        </div>
      </div>

      <style jsx>{`
        .login-container {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100vh;
          padding: 20px;
        }
        
        .login-card {
          width: 100%;
          max-width: 440px;
          padding: 40px;
          display: flex;
          flex-direction: column;
        }

        .login-header {
          text-align: center;
          margin-bottom: 30px;
        }

        .logo-glow {
          font-size: 2.2rem;
          font-weight: 800;
          letter-spacing: 2px;
          background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          display: inline-block;
          margin-bottom: 12px;
          filter: drop-shadow(0 0 10px rgba(99, 102, 241, 0.4));
        }

        h1 {
          font-size: 1.8rem;
          font-weight: 700;
          color: var(--text-primary);
          margin-bottom: 6px;
        }

        .login-header p {
          color: var(--text-secondary);
          font-size: 0.95rem;
        }

        .error-banner {
          background: rgba(244, 63, 94, 0.15);
          border: 1px solid var(--status-failed);
          color: #fda4af;
          padding: 12px;
          border-radius: 8px;
          font-size: 0.9rem;
          margin-bottom: 20px;
          text-align: center;
        }

        .login-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        label {
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        input {
          background: var(--bg-input);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          color: var(--text-primary);
          padding: 12px 16px;
          font-size: 0.95rem;
          transition: all 0.2s ease;
        }

        input:focus {
          border-color: var(--primary);
          box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2);
          background: rgba(31, 41, 55, 0.8);
        }

        .submit-btn {
          margin-top: 10px;
          background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
          color: white;
          font-weight: 600;
          font-size: 1rem;
          padding: 14px;
          border-radius: 10px;
          box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
          transition: all 0.2s ease;
        }

        .submit-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(99, 102, 241, 0.4);
        }

        .submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .login-footer {
          margin-top: 24px;
          text-align: center;
          font-size: 0.9rem;
          color: var(--text-secondary);
        }

        .quick-access-section {
          margin-bottom: 24px;
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 24px;
        }

        .quick-access-section h2 {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--text-primary);
          text-align: center;
          margin-bottom: 4px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .quick-access-subtitle {
          font-size: 0.75rem;
          color: var(--text-secondary);
          text-align: center;
          margin-bottom: 16px;
        }

        .quick-access-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
        }

        .quick-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          padding: 12px 6px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .quick-card:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(99, 102, 241, 0.15);
        }

        .admin-card:hover:not(:disabled) {
          background: rgba(99, 102, 241, 0.08);
          border-color: var(--primary);
        }

        .user-card:hover:not(:disabled) {
          background: rgba(16, 185, 129, 0.08);
          border-color: var(--status-completed);
        }

        .worker-card:hover:not(:disabled) {
          background: rgba(6, 182, 212, 0.08);
          border-color: var(--secondary);
        }

        .quick-icon {
          font-size: 1.3rem;
        }

        .quick-info {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .quick-role {
          font-size: 0.85rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .quick-desc {
          font-size: 0.65rem;
          color: var(--text-muted);
          margin-top: 1px;
        }

        .demo-credentials {
          margin-top: 24px;
          padding: 14px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px dashed var(--border-color);
          border-radius: 10px;
          font-size: 0.8rem;
          text-align: left;
        }

        .demo-credentials strong {
          color: var(--text-primary);
          display: block;
          margin-bottom: 4px;
        }

        .demo-credentials p {
          color: var(--secondary);
          font-family: monospace;
        }
      `}</style>
    </div>
  );
}
