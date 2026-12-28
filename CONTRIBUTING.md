# Contributing to `open-industrial-scada-web`

Thank you for contributing to the open-source Industrial SCADA & PLC/Modbus Telemetry Platform.

## Architecture & Monorepo Layout

- `packages/shared`: Pure TypeScript SCADA core — `decimal.js` linear scaling engine, ISA-18.2 alarm evaluation with deadband hysteresis, RBAC capability matrix, and deterministic PLC process simulator physics.
- `packages/database`: PostgreSQL 16 Drizzle ORM schema (`schema.ts`) and idempotent database seeder (`seed.ts`).
- `apps/api`: Standalone Fastify REST + SSE telemetry server and `pdf-lib` Shift Operations & Alarm Audit Log report generator.
- `apps/web` / `src`: React 19 + Tailwind CSS + TanStack Table + Recharts + Interactive SVG HMI Mimic Diagram Builder.

## Local Development Workflow

1. Copy `.env.example` to `.env`.
2. Install dependencies: `pnpm install` (or `npm install`).
3. Run core SCADA logic unit tests: `npm test`.
4. Type-check and compile: `npm run lint && npm run build`.
5. Seed PostgreSQL 16 (when running with Docker/Postgres): `pnpm db:seed`.

## Safety & Industrial Engineering Standards

- All analog register scaling MUST use `decimal.js` to avoid IEEE-754 floating-point drift.
- Every actuator command or setpoint write MUST enforce a two-step safety interlock confirmation and record an immutable audit log entry.
- Alarm thresholds MUST support deadband hysteresis in accordance with ISA-18.2.
- All pull requests must pass `npm test` and `npm run lint` before review.
