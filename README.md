# open-industrial-scada-web

Open-source **Web-Based Industrial SCADA & PLC/Modbus Telemetry Platform** — a modern, self-hosted alternative to Inductive Automation Ignition, AVEVA Wonderware, and Siemens WinCC.

## Core Industrial Workflows

1. **PLC / RTU Device & Protocol Gateway Registry** — Configure `Modbus TCP`, `OPC-UA`, `MQTT Sparkplug B`, and `HTTP/Webhook Gateway` controllers with IP/endpoint URIs, polling intervals (ms), live heartbeat statuses (`ONLINE`, `TIMEOUT`, `FAULT`), and site/line grouping.
2. **Industrial Tag Database & `decimal.js` Scaling Engine** — Manage `ANALOG_IN`, `ANALOG_OUT`, `DIGITAL_BOOL`, and `INT_COUNTER` tags with register addresses, exact `Raw Min/Max → Eng Min/Max` linear scaling (e.g., `4–20 mA → 0–100 Bar`) via `decimal.js`, deadband filtering, live calibration check, and read/write access locks.
3. **Interactive HMI Mimic Diagram & Builder Canvas** — ISA-101 high-performance SVG plant mimic displaying live liquid fill levels, pumps/valves (green running, red fault, gray stopped), radial pressure gauges, temperature readouts, animated process flow, Mimic Builder node repositioning, and two-step **Set-Point / Start-Stop Control Commands** with confirmation interlocks.
4. **ISA-18.2 Alarm Management & Acknowledgment Console** — Multi-priority alarm rules (`HI_HI`, `HI`, `LO`, `LO_LO`, `STATE_FAULT`) with deadband hysteresis, live unacknowledged alarm banner, full lifecycle (`ACTIVE_UNACK → ACTIVE_ACK → CLEARED`), and 10-minute rolling ISA-18.2 alarm flood analytics.
5. **High-Resolution Tag Historian & Live PLC Process Simulator** — 24-hour deadband-compressed historian archive with multi-series Recharts trend lines, CSV export, and a built-in **Live PLC Process Simulator** (Nominal, Tank Fill Surge, Pump Cavitation, Reactor Overheat, Valve Stuck Closed).
6. **Public Read-Only Facility Status Mimic** — No-login management TV route at `/mimic/PLANT-A01` with all write commands and configuration endpoints strictly disabled.
7. **Shift SCADA Operations PDF & CSV Exports** — One-click `pdf-lib` Shift Operations & Alarm Audit Log report and raw historian CSV export.

## Monorepo Architecture

```text
open-industrial-scada-web/
├── apps/
│   ├── api/                 # Fastify REST + SSE telemetry API & pdf-lib report engine
│   └── web/                 # React 19 + Vite + Tailwind CSS + TanStack Table + Recharts
├── packages/
│   ├── database/            # Drizzle ORM PostgreSQL 16 schema & pnpm db:seed script
│   └── shared/              # decimal.js scaling, ISA-18.2 alarm rules, RBAC, PLC physics
├── server.ts                # Unified full-stack server (port 3000) for dev & Docker runtime
├── Dockerfile               # Multi-stage Node 22 Alpine container build
└── docker-compose.prod.yml  # PostgreSQL 16 + SCADA web production stack
```

## Quick Start

```bash
cp .env.example .env
pnpm install
pnpm test
pnpm dev
```

Open `http://localhost:3000` for the SCADA Workbench, or `http://localhost:3000/mimic/PLANT-A01` for the public read-only TV display.

### PostgreSQL 16 Database Seeding (`pnpm db:seed`)

Start PostgreSQL 16 via Docker Compose and populate 4 PLC gateways, 24 industrial tags, ISA-18.2 alarm rules & events, 24 hours of historian samples, and RBAC accounts:

```bash
docker compose -f docker-compose.prod.yml up -d postgres
pnpm db:seed
```

### Default Seeded RBAC Credentials

| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| `ADMIN` | `admin@example.com` | `admin123` | Full plant control, PLC/tag config, alarm thresholds, audit & PDF/CSV exports |
| `CONTROL_OPERATOR` | `operator@example.com` | `operator123` | HMI monitoring, alarm ack, authorized setpoint writes; tag scaling & PLC config locked |
| `AUTOMATION_ENGINEER` | `engineer@example.com` | `engineer123` | PLC & tag scaling configuration, mimic builder, alarm thresholds |
| `AUDITOR` | `auditor@example.com` | `auditor123` | Read-only historian, alarm audit log, and PDF/CSV compliance exports |

## License

Licensed under the [Apache License 2.0](LICENSE).
