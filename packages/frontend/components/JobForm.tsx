import React, { useState } from 'react';
import { jobAPI } from '../lib/api';
import styles from '../styles/JobForm.module.css';

interface JobFormProps {
  onJobCreated?: (job: any) => void;
}

export const JobForm: React.FC<JobFormProps> = ({ onJobCreated }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await jobAPI.createJob(title, description, {}, priority);
      setTitle('');
      setDescription('');
      setPriority(0);
      if (onJobCreated) {
        onJobCreated(response.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create job');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <h2>Create New Job</h2>
      <form onSubmit={handleSubmit}>
        <div className={styles.formGroup}>
          <label htmlFor="title">Job Title *</label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={loading}
            placeholder="Enter job title"
          />
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={loading}
            placeholder="Enter job description"
            rows={4}
          />
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="priority">Priority</label>
          <select
            id="priority"
            value={priority}
            onChange={(e) => setPriority(parseInt(e.target.value))}
            disabled={loading}
          >
            <option value={0}>Low (0)</option>
            <option value={1}>Medium (1)</option>
            <option value={2}>High (2)</option>
            <option value={3}>Urgent (3)</option>
          </select>
        </div>

        {error && <div className={styles.error}>{error}</div>}

        <button type="submit" disabled={loading} className={styles.submitBtn}>
          {loading ? 'Creating...' : 'Create Job'}
        </button>
      </form>
    </div>
  );
};

export default JobForm;
