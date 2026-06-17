import React, { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { authAPI } from '../lib/api';

export default function Register() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('USER');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Please fill in all fields');
      return;
    }

    try {
      setError('');
      setLoading(true);
      await authAPI.register(name, email, password, role);
      // Automatically redirect to login page
      router.push('/login?registered=true');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Registration failed. Try a different email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="glass-panel login-card animate-fade-in">
        <div className="login-header">
          <div className="logo-glow">JEP</div>
          <h1>Create Account</h1>
          <p>Get started with Job Execution Platform</p>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="name">Full Name</label>
            <input
              id="name"
              type="text"
              placeholder="John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              placeholder="john@company.com"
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

          <div className="form-group">
            <label>Platform Role</label>
            <div className="role-selector-grid">
              <button
                type="button"
                className={`role-select-card user-select ${role === 'USER' ? 'active' : ''}`}
                onClick={() => setRole('USER')}
                disabled={loading}
              >
                <div className="role-icon">👤</div>
                <div className="role-text">
                  <span className="role-name">User</span>
                  <span className="role-desc">Submit & track jobs</span>
                </div>
              </button>

              <button
                type="button"
                className={`role-select-card worker-select ${role === 'WORKER' ? 'active' : ''}`}
                onClick={() => setRole('WORKER')}
                disabled={loading}
              >
                <div className="role-icon">⚙️</div>
                <div className="role-text">
                  <span className="role-name">Worker</span>
                  <span className="role-desc">Monitor assigned queues</span>
                </div>
              </button>
            </div>
          </div>

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <div className="login-footer">
          <p>
            Already have an account? <Link href="/login">Sign In</Link>
          </p>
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

        .role-selector-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 12px;
          margin-top: 4px;
        }

        @media (min-width: 400px) {
          .role-selector-grid {
            grid-template-columns: 1fr 1fr;
          }
        }

        .role-select-card {
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          padding: 14px 10px;
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          text-align: left;
          width: 100%;
        }

        .role-select-card:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.05);
        }

        .role-select-card.active.user-select {
          background: rgba(16, 185, 129, 0.08);
          border-color: var(--status-completed);
          box-shadow: 0 0 12px rgba(16, 185, 129, 0.2);
        }

        .role-select-card.active.worker-select {
          background: rgba(6, 182, 212, 0.08);
          border-color: var(--secondary);
          box-shadow: 0 0 12px rgba(6, 182, 212, 0.2);
        }

        .role-icon {
          font-size: 1.4rem;
        }

        .role-text {
          display: flex;
          flex-direction: column;
        }

        .role-name {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--text-primary);
        }

        .role-desc {
          font-size: 0.65rem;
          color: var(--text-secondary);
          line-height: 1.2;
          margin-top: 2px;
        }
      `}</style>
    </div>
  );
}
