# Job Execution Platform - System Architecture

## Overview

The Job Execution Platform is a distributed system designed to handle asynchronous job processing across multiple worker nodes. The architecture emphasizes reliability, scalability, and fault tolerance.

## System Components

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Applications                      │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    Frontend Dashboard                        │
│                  (Next.js React App)                         │
└────────────────────────┬────────────────────────────────────┘
                         │ REST API / WebSocket
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                     API Server                               │
│              (Express.js TypeScript)                         │
│  - Job Management                                            │
│  - Worker Management                                         │
│  - Scheduling Engine                                         │
│  - Heartbeat Monitor                                         │
└────────────────────────┬────────────────────────────────────┘
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
    ┌──────────┐   ┌──────────┐   ┌──────────────┐
    │PostgreSQL│   │  Redis   │   │  Job Queue   │
    │ Database │   │  Cache   │   │  (In-Memory) │
    └──────────┘   └──────────┘   └──────────────┘
          ▲              │              │
          └──────────────┼──────────────┘
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
    ┌──────────┐   ┌──────────┐   ┌──────────┐
    │ Worker 1 │   │ Worker 2 │   │ Worker N │
    │ Service  │   │ Service  │   │ Service  │
    └──────────┘   └──────────┘   └──────────┘
```

## Design Decisions

### 1. Database Schema (PostgreSQL)

**Why PostgreSQL?**
- ACID compliance ensures job state consistency
- JSON support for flexible job payload storage
- Excellent for relational data (jobs, workers, execution history)
- Built-in support for complex queries and indexing

**Core Tables:**
- `jobs` - Job metadata, status, and configuration
- `workers` - Worker registration and availability info
- `job_assignments` - Job-to-worker assignments
- `execution_history` - Audit trail of job execution
- `job_retries` - Retry attempt tracking

### 2. Job Scheduling Strategy

**Algorithm: Round-Robin with Priority Queue**
- Jobs are queued based on priority (HIGH, NORMAL, LOW)
- Within the same priority, FIFO ordering applies
- Workers are selected based on:
  - Health status (recent heartbeat)
  - Current workload
  - Resource requirements match

**Scheduling Flow:**
```
New Job Submitted
    ↓
Add to Priority Queue
    ↓
Scheduler Process (runs every 100ms)
    ↓
Get highest priority pending job
    ↓
Find available worker with resources
    ↓
Create assignment and set job to ASSIGNED
    ↓
Notify worker via API
    ↓
Worker executes job
```

### 3. Worker Health Monitoring

**Heartbeat Mechanism:**
- Workers send heartbeat every 5 seconds
- Heartbeat includes:
  - Worker ID
  - Current task count
  - Resource utilization (CPU, memory)
  - Timestamp

**Health Check Logic:**
- Missing heartbeat for 30 seconds → Worker marked UNHEALTHY
- Missing heartbeat for 60 seconds → Worker marked DEAD
- Jobs reassigned from dead workers to queue

**Recovery Strategy:**
```
Worker becomes UNHEALTHY
    ↓
System waits 30 seconds
    ↓
If still no heartbeat → mark DEAD
    ↓
Recover all ASSIGNED jobs
    ↓
Reset job status to PENDING
    ↓
Increment retry counter
    ↓
Re-queue job
```

### 4. Retry and Failure Handling

**Retry Policy:**
- Max retries: 3 attempts (configurable)
- Exponential backoff: 1s, 4s, 16s delays between retries
- Jobs with max retries exhausted → FAILED status

**Failure Scenarios:**
1. **Worker crash during execution**
   - Heartbeat missed → Worker marked DEAD
   - Job reset to PENDING, retry counter incremented
   - Job re-queued if retries available

2. **Job execution timeout**
   - Worker doesn't report completion within timeout
   - Job reassigned with retry

3. **Database connection failure**
   - Exponential backoff for reconnection (5s, 10s, 20s, 30s)
   - Jobs in PENDING state temporarily queued in memory

4. **Worker startup failure**
   - Worker cannot start → remains DISCONNECTED
   - Retried on next heartbeat cycle

### 5. Concurrency and Locking

**Job State Transitions:**
```
PENDING ──→ ASSIGNED ──→ RUNNING ──→ COMPLETED
  │            │           ↓
  └────────────┴──→ FAILED ──→ RETRIED
                      │
                      └──→ ABANDONED (max retries)
```

**Optimistic Locking:**
- Each job has a version field
- Prevents race conditions during state updates
- If conflict detected, operation retried

### 6. Scalability Considerations

**Horizontal Scaling:**
- **Backend API**: Stateless design, can run multiple instances behind load balancer
- **Workers**: Independently scalable, register with central coordinator
- **Database**: Connection pooling with configurable pool size

**Performance Optimizations:**
- Batch job assignments (process multiple jobs per scheduler cycle)
- Indexed queries on job status and priority
- Redis caching for worker availability list
- WebSocket for real-time job status updates

**Limits and Tuning:**
- Max jobs per scheduling cycle: 100
- Connection pool size: 20
- Redis queue max size: 10,000 (in-memory safety limit)
- Worker heartbeat interval: 5 seconds

### 7. Job Payload and Configuration

**Job Schema:**
```json
{
  "id": "job-uuid",
  "type": "computation-type",
  "payload": {},
  "priority": "HIGH|NORMAL|LOW",
  "maxRetries": 3,
  "timeout": 300000,
  "createdAt": "2024-01-01T00:00:00Z",
  "status": "PENDING|ASSIGNED|RUNNING|COMPLETED|FAILED"
}
```

**Worker Requirements:**
- Workers declare supported job types
- Scheduler respects type matching during assignment
- Future: Resource requirement specification (CPU cores, memory)

## Failure Handling Strategies

### Strategy 1: Idempotent Job Execution
All jobs are designed to be idempotent - executing the same job multiple times produces the same result. This enables safe retry without side effects.

### Strategy 2: Distributed Consensus
- Scheduler maintains source of truth in database
- Workers query database for current state
- No eventual consistency issues for critical operations

### Strategy 3: Graceful Degradation
- If Redis unavailable, fall back to database queue
- If notification fails, workers poll for jobs
- Slow operations don't block client responses

## API Endpoints

### Job Endpoints
- `POST /api/jobs` - Submit new job
- `GET /api/jobs/:id` - Get job status
- `GET /api/jobs` - List jobs (with filtering)
- `DELETE /api/jobs/:id` - Cancel job

### Worker Endpoints
- `POST /api/workers/register` - Register worker
- `POST /api/workers/:id/heartbeat` - Send heartbeat
- `GET /api/workers/:id/jobs` - Get assigned jobs
- `POST /api/workers/:id/jobs/:jobId/complete` - Mark job complete

### Monitoring Endpoints
- `GET /api/metrics` - System metrics
- `GET /api/health` - Health check

## Deployment Considerations

### Production Checklist
- [ ] Database backups configured
- [ ] Connection pooling optimized for traffic
- [ ] Monitoring and alerting set up
- [ ] Error tracking (Sentry, etc.)
- [ ] Rate limiting enabled
- [ ] API authentication implemented
- [ ] Job encryption for sensitive payloads

### Disaster Recovery
- Database replication for redundancy
- Job state snapshots for recovery
- Worker registration persistence
- Graceful shutdown procedures for workers

## Trade-offs

1. **Strong Consistency vs. Availability**: Chose strong consistency for job state to prevent duplicate execution.
2. **Polling vs. Push**: Use polling for worker availability to reduce server complexity.
3. **In-memory vs. Persistent Queue**: Use database as primary store for durability; Redis for performance.
4. **Simple Scheduling vs. Complex Optimization**: Started with round-robin for clarity; can enhance with ML-based optimization later.

## Future Enhancements

1. **Advanced Scheduling**: ML-based worker selection based on historical performance
2. **Job Dependencies**: Support for job DAGs and workflow orchestration
3. **Resource Quotas**: Limit jobs per user or priority level
4. **Dynamic Worker Scaling**: Auto-scale workers based on queue depth
5. **Job Priorities with SLA**: Guarantee execution SLAs based on priority
6. **WebSocket Real-time Updates**: Push notifications for job status changes
