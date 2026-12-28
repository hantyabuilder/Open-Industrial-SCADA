import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { scadaRuntime } from './apps/api/src/runtime-store';
import { generateShiftReportPdf } from './apps/api/src/pdf-report';
import type { ScadaUser } from './packages/shared/src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '2mb' }));

  const resolveActor = (req: express.Request): ScadaUser => {
    const headerVal =
      (req.headers['x-scada-user'] as string) ||
      (req.headers['x-scada-role'] as string) ||
      'admin@example.com';
    return scadaRuntime.getUserByRoleOrEmail(headerVal);
  };

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'open-industrial-scada-web',
      timestamp: new Date().toISOString(),
    });
  });

  // Authentication (Default Admin admin@example.com / admin123 + role accounts)
  app.post('/api/auth/login', (req, res) => {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }
    const user = scadaRuntime.authenticate(parsed.data.email, parsed.data.password);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials. Try admin@example.com / admin123.' });
      return;
    }
    res.json({ user });
  });

  // Full Live Snapshot
  app.get('/api/snapshot', (_req, res) => {
    res.json(scadaRuntime.getSnapshot());
  });

  // Live SSE Tag Telemetry Stream
  app.get('/api/stream/tags', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    const push = (snap: unknown) => {
      res.write(`data: ${JSON.stringify(snap)}\n\n`);
    };

    push(scadaRuntime.getSnapshot());
    const unsubscribe = scadaRuntime.subscribe(push);

    req.on('close', () => {
      unsubscribe();
    });
  });

  // Public Read-Only Facility Status Mimic API (strictly read-only, no login required)
  app.get('/api/public/mimic/:facilityCode', (req, res) => {
    const pub = scadaRuntime.getPublicFacilitySnapshot(req.params.facilityCode);
    if (!pub) {
      res.status(404).json({ error: `Facility '${req.params.facilityCode}' not found.` });
      return;
    }
    res.json(pub);
  });

  // Two-Step Safe Control Command / Setpoint Write
  app.post('/api/tags/:tagId/command', (req, res) => {
    const schema = z.object({ value: z.number(), reason: z.string().optional().default('') });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Numeric target value is required.' });
      return;
    }
    const actor = resolveActor(req);
    const result = scadaRuntime.writeTagCommand(
      actor,
      req.params.tagId,
      parsed.data.value,
      parsed.data.reason
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ tag: result.tag });
  });

  // Tag Scaling & Engineering Config Update (ADMIN / AUTOMATION_ENGINEER only)
  app.patch('/api/tags/:tagId', (req, res) => {
    const actor = resolveActor(req);
    const result = scadaRuntime.updateTagConfig(actor, req.params.tagId, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ tag: result.tag });
  });

  // Provision New Industrial Tag
  app.post('/api/tags', (req, res) => {
    const actor = resolveActor(req);
    const result = scadaRuntime.createTag(actor, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ tag: result.tag });
  });

  // PLC / RTU Gateway Registry Upsert
  app.post('/api/plcs', (req, res) => {
    const actor = resolveActor(req);
    const result = scadaRuntime.upsertPlc(actor, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ plc: result.plc });
  });

  // ISA-18.2 Alarm Acknowledge
  app.post('/api/alarms/:alarmId/ack', (req, res) => {
    const actor = resolveActor(req);
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const result = scadaRuntime.acknowledgeAlarm(actor, req.params.alarmId, note);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ alarm: result.alarm });
  });

  app.post('/api/alarms/ack-all', (req, res) => {
    const actor = resolveActor(req);
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const result = scadaRuntime.acknowledgeAllAlarms(actor, note);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ count: result.count });
  });

  app.patch('/api/alarm-rules/:ruleId', (req, res) => {
    const actor = resolveActor(req);
    const result = scadaRuntime.updateAlarmRule(actor, req.params.ruleId, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ rule: result.rule });
  });

  app.get('/api/alarms/analytics', (_req, res) => {
    res.json(scadaRuntime.getAlarmAnalytics());
  });

  // Live PLC Process Simulator Controls
  app.post('/api/simulator', (req, res) => {
    const actor = resolveActor(req);
    const result = scadaRuntime.updateSimulator(actor, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ simulator: result.simulator });
  });

  // Interactive SVG Mimic Builder Layout Update
  app.patch('/api/mimic/nodes/:nodeId', (req, res) => {
    const actor = resolveActor(req);
    const { x, y } = req.body as { x: number; y: number };
    const result = scadaRuntime.updateMimicNodePosition(actor, req.params.nodeId, x, y);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ node: result.node });
  });

  // High-Resolution Tag Historian Query
  app.get('/api/historian', (req, res) => {
    const tagsParam = typeof req.query.tags === 'string' ? req.query.tags : '';
    const tagIds = tagsParam ? tagsParam.split(',').filter(Boolean) : [];
    const hours = Number(req.query.hours || 24);
    res.json({
      samples: scadaRuntime.queryHistorian(tagIds, Number.isFinite(hours) ? hours : 24),
    });
  });

  // CSV Raw Historian Export
  app.get('/api/historian/export', (req, res) => {
    const tagsParam = typeof req.query.tags === 'string' ? req.query.tags : '';
    const tagIds = tagsParam ? tagsParam.split(',').filter(Boolean) : [];
    const hours = Number(req.query.hours || 24);
    const actor = resolveActor(req);
    scadaRuntime.recordReportExport(actor, 'CSV_HISTORIAN');
    const csv = scadaRuntime.exportHistorianCsv(tagIds, Number.isFinite(hours) ? hours : 24);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="scada-historian-export.csv"');
    res.send(csv);
  });

  // One-Click Shift SCADA Operations & Alarm Audit Log PDF (pdf-lib)
  app.get('/api/reports/shift-pdf', async (req, res) => {
    try {
      const actor = resolveActor(req);
      scadaRuntime.recordReportExport(actor, 'PDF_SHIFT_REPORT');
      const pdfBytes = await generateShiftReportPdf(scadaRuntime.getSnapshot(), actor);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="shift-scada-audit-${new Date().toISOString().slice(0, 10)}.pdf"`
      );
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      console.error('PDF generation error:', err);
      res.status(500).json({ error: 'Failed to generate Shift SCADA PDF report.' });
    }
  });

  // Frontend Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Open Industrial SCADA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SCADA server:', err);
  process.exit(1);
});
