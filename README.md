# Job Execution Platform

A distributed job execution system where users can submit computational jobs that execute asynchronously across workers.

## Quick Start

### Prerequisites

- Node.js 20+ (or run `./scripts/setup-node.sh` to install locally under `.tools/`)
- Optional: PostgreSQL 14+ for persistent storage (see below)

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd job-execution-platform

# Install dependencies
npm install

# Setup environment variables
cp packages/backend/.env.example packages/backend/.env
cp packages/frontend/.env.example packages/frontend/.env.local

# Start all services (backend, worker, frontend)
./scripts/start.sh
```

Open http://localhost:3000 for the dashboard. The API runs on http://localhost:3001.

### Environment Configuration

#### Backend (`packages/backend/.env`)

```env
# Use memory:// for zero-setup local dev, or PostgreSQL for persistence:
DATABASE_URL=memory://
# DATABASE_URL=postgresql://user:password@localhost:5432/jep

NODE_ENV=development
PORT=3001
LOG_LEVEL=info
WORKER_HEARTBEAT_TIMEOUT_MINUTES=5
HEARTBEAT_CHECK_INTERVAL=30000
JOB_RETRY_ATTEMPTS=3
SCHEDULER_CYCLE_INTERVAL=5000
RETRY_INTERVAL=10000
```

#### Frontend (`packages/frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

#### Worker (`packages/worker/.env`)

```env
API_URL=http://localhost:3001
WORKER_NAME=worker-1
HEARTBEAT_INTERVAL=30000
```

### Running the Application

```bash
# All services (recommended)
./scripts/start.sh

# Or individually with npm workspaces:
npm run dev --workspace=@jep/backend
npm run dev --workspace=@jep/worker
npm run dev --workspace=@jep/frontend
```

### Database Options

**In-memory (default):** Set `DATABASE_URL=memory://` in `packages/backend/.env`. Tables are created automatically on startup via pg-mem. No PostgreSQL install required.

**PostgreSQL (recommended for production-like setup):**

```bash
# macOS with Homebrew
brew install postgresql@16
brew services start postgresql@16
createdb jep

# Update packages/backend/.env
DATABASE_URL=postgresql://localhost:5432/jep
```

Migrations run automatically when the backend starts.

### Running Tests

```bash
npm test
```

## Architecture

See [Architecture.md](./Architecture.md) for detailed system architecture, design decisions, and scalability considerations.

## Features

- **Job Submission**: Submit computational jobs for asynchronous execution
- **Worker Registration**: Workers register and become available for job processing
- **Job Scheduling**: Priority-based assignment of jobs to available workers
- **Execution Monitoring**: Real-time tracking of job status and execution history
- **Heartbeat Monitoring**: Workers send periodic heartbeats; stale workers are marked offline
- **Retry Policies**: Automatic retry for failed jobs and worker crash recovery
- **Failure Recovery**: Jobs reassigned when workers go offline
- **Queue Prioritization**: Higher-priority jobs scheduled first

## Tech Stack

- **Backend**: Node.js, Express, TypeScript
- **Frontend**: React, Next.js, TypeScript
- **Database**: PostgreSQL (with pg-mem fallback for local dev)
- **Monitoring**: Winston (logging)

## Project Structure

```
job-execution-platform/
├── packages/
│   ├── backend/          # API server, scheduler, heartbeat monitor
│   ├── worker/           # Worker service for job execution
│   └── frontend/         # Next.js dashboard
├── scripts/
│   ├── start.sh          # Start all services
│   └── setup-node.sh     # Install local Node.js
├── Architecture.md       # System architecture documentation
├── Agent.md              # AI usage and development approach
└── README.md             # This file
```

## Assumptions

- PostgreSQL is the preferred database; pg-mem is used when `DATABASE_URL=memory://`
- Workers communicate with the backend via REST APIs
- Job execution is simulated with configurable processing time in the payload
- Default max retries per job is 3

## Support

For detailed implementation notes, see [Architecture.md](./Architecture.md).
