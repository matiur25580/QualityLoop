# QualityLoop

QualityLoop is a manufacturing quality management platform connecting inspections, non-conformances, supplier assessments, and corrective and preventive actions (CAPA) across production sites.

## Product capabilities
- Configurable inspection plans and quality checkpoints
- Product, batch, and supplier traceability
- Non-conformance and defect management
- Root-cause analysis and CAPA workflows
- Supplier quality assessments and scorecards
- Quality metrics, trends, and audit evidence

## Technology
- React, TypeScript, Vite
- Node.js, Express, TypeScript
- MongoDB, Mongoose
- Zod environment validation, Helmet, CORS, rate limiting, Pino logging
- Vitest and Supertest
- Docker Compose and GitHub Actions

## Prerequisites
- Node.js 22+
- npm 10+
- Docker Desktop (optional, for MongoDB and containerized development)

## Local development
1. Copy .env.example to .env and review the values.
2. Start MongoDB locally, or run docker compose up -d mongo.
3. Install dependencies with npm install.
4. Start the API and web application with npm run dev.

The web app is available at http://localhost:5174; the API is available at http://localhost:4100.

## Quality commands
- npm run typecheck
- npm test
- npm run build
- npm run lint
- npm run format:check

## API health
- GET /api/health/live checks process liveness.
- GET /api/health reports API and MongoDB readiness.

## Milestone 1 scope
This milestone establishes the TypeScript monorepo, React web shell, Express API, MongoDB connection lifecycle, validated environment configuration, baseline security middleware, structured logging, health endpoints, automated API tests, Dockerfiles, Compose services, and CI workflow.

Domain authentication, tenant isolation, quality data models, and inspection/CAPA workflows are reserved for subsequent milestones.
