# Agent.md - AI Usage and Development Approach

## AI Usage Summary

This project was developed with assistance from GitHub Copilot and ChatGPT. AI tools were not used for everything; rather, they were used strictly for specific tasks, primarily as typing assistants for generating boilerplate and when multiple lines of repetitive code needed to be written. The core architecture, business logic, and problem-solving decisions were handled manually.

## Development Approach

### Phase 1: Architecture and Design
- **Process**: Designed the distributed system architecture, including the database schema, worker heartbeat flows, and retry mechanisms.
- **AI Usage**: Used ChatGPT to validate some of the system design trade-offs and clarify best practices for distributed queueing.

### Phase 2: Backend Implementation
- **Process**: Manually implemented the core job scheduling algorithm, the heartbeat monitoring service, and the execution history tracking.
- **AI Usage**: Relied on GitHub Copilot to auto-complete standard Express.js boilerplate, database connection setups, and repetitive TypeScript interfaces.

### Phase 3: Frontend Development
- **Process**: Built the Next.js dashboard to monitor job statuses and handle worker registrations.
- **AI Usage**: Used AI to scaffold standard React components and generate basic CSS layouts to save time on writing multiple lines of styling code.

## Key Prompts and Workflows

When using ChatGPT, prompts were kept specific and targeted:
- "What are the common trade-offs between polling and push models for a distributed job queue?"
- "Generate a standard boilerplate for a Node.js Express router with TypeScript."

When using GitHub Copilot, the workflow was:
1. **Define the structure**: Write the function signature and comments describing the logic.
2. **Auto-complete**: Allow Copilot to fill in the repetitive syntax (like standard `try/catch` blocks or SQL mappings).
3. **Manual Override**: Refine and heavily customize the auto-completed code to ensure it matched the exact requirements of the system.

## Understanding the Code

Because AI was only used as an assistant for specific, repetitive tasks, the entire codebase is manually governed and well-understood. 

### Critical Components Built Manually
1. **Scheduler**: The core algorithm for job-to-worker priority assignment.
2. **Health Monitor**: The logic that checks worker heartbeats and handles stale/crashed workers.
3. **Retry Engine**: The state machine that increments retry counts and handles failures.
4. **Database Queries**: Specific, optimized SQL queries for managing the job queue.

## Trade-offs and Decisions Made
- **Consistency over Availability**: Chose strong consistency for job state in the database to prevent duplicate execution.
- **Polling over WebSockets**: Chosen for a simpler, more robust implementation given the time constraints.
- **Simple Scheduling**: Implemented round-robin with priority queues instead of complex optimizations to ensure predictability.

The combination of manual engineering for core logic and AI assistance for repetitive typing resulted in a robust, easily maintainable distributed system.
