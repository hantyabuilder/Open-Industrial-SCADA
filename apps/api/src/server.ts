import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import { scadaRuntime } from './runtime-store';
import { generateShiftReportPdf } from './pdf-report';
import type { ScadaUser } from '../../../packages/shared/src/types';

export function buildFastifyServer() {
  const app = Fastify({ logger: true });

  app.register(cors, { origin: true });

  const resolveActor = (headers: Record<string, unknown>): ScadaUser => {
    const emailOrRole =
      (headers['x-scada-user'] as string) ||
      (headers['x-scada-role'] as string) ||
      'admin@example.com';
    return scadaRuntime.getUserByRoleOrEmail(emailOrRole);
  };

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'open-industrial-scada-api',
    timestamp: new Date().toISOString(),
  }));

  app.post('/api/auth/login', async (request, reply) => {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Valid email and password are required.' });
    }
    const user = scadaRuntime.authenticate(parsed.data.email, parsed.data.password);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid SCADA credentials.' });
    }
    return { user };
  });

  app.get('/api/snapshot', async () => scadaRuntime.getSnapshot());

  // Server-Sent Events (SSE) sub-second / 1s live tag streaming
  app.get('/api/stream/tags', async (request, reply) => {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    const push = (snap: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(snap)}\n\n`);
    };

    push(scadaRuntime.getSnapshot());
    const unsubscribe = scadaRuntime.subscribe(push);

    request.raw.on('close', () => {
      unsubscribe();
    });
  });

  // Public read-only facility status mimic endpoint (no auth, strictly read-only)
  app.get('/api/public/mimic/:facilityCode', async (request, reply) => {
    const { facilityCode } = request.params as { facilityCode: string };
    const pub = scadaRuntime.getPublicFacilitySnapshot(facilityCode);
    if (!pub) {
      return reply.status(404).send({ error: `Facility '${facilityCode}' not found.` });
    }
    return pub;
  });

  app.post('/api/tags/:tagId/command', async (request, reply) => {
    const { tagId } = request.params as { tagId: string };
    const schema = z.object({ value: z.number(), reason: z.string().optional().default('') });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Numeric target value is required.' });
    }
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.writeTagCommand(actor, tagId, parsed.data.value, parsed.data.reason);
    if (!result.ok) {
      return reply.status(result.status).send({ error: result.error });
    }
    return { tag: result.tag };
  });

  app.patch('/api/tags/:tagId', async (request, reply) => {
    const { tagId } = request.params as { tagId: string };
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.updateTagConfig(actor, tagId, request.body as Record<string, unknown>);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { tag: result.tag };
  });

  app.post('/api/tags', async (request, reply) => {
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.createTag(actor, request.body as Parameters<typeof scadaRuntime.createTag>[1]);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return reply.status(201).send({ tag: result.tag });
  });

  app.post('/api/plcs', async (request, reply) => {
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.upsertPlc(actor, request.body as Record<string, unknown>);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { plc: result.plc };
  });

  app.post('/api/alarms/:alarmId/ack', async (request, reply) => {
    const { alarmId } = request.params as { alarmId: string };
    const body = (request.body as { note?: string } | null) ?? {};
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.acknowledgeAlarm(actor, alarmId, body.note);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { alarm: result.alarm };
  });

  app.post('/api/alarms/ack-all', async (request, reply) => {
    const body = (request.body as { note?: string } | null) ?? {};
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.acknowledgeAllAlarms(actor, body.note);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { count: result.count };
  });

  app.patch('/api/alarm-rules/:ruleId', async (request, reply) => {
    const { ruleId } = request.params as { ruleId: string };
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.updateAlarmRule(actor, ruleId, request.body as Record<string, unknown>);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { rule: result.rule };
  });

  app.get('/api/alarms/analytics', async () => scadaRuntime.getAlarmAnalytics());

  app.post('/api/simulator', async (request, reply) => {
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.updateSimulator(
      actor,
      request.body as Parameters<typeof scadaRuntime.updateSimulator>[1]
    );
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { simulator: result.simulator };
  });

  app.patch('/api/mimic/nodes/:nodeId', async (request, reply) => {
    const { nodeId } = request.params as { nodeId: string };
    const body = request.body as { x: number; y: number };
    const actor = resolveActor(request.headers);
    const result = scadaRuntime.updateMimicNodePosition(actor, nodeId, body.x, body.y);
    if (!result.ok) return reply.status(result.status).send({ error: result.error });
    return { node: result.node };
  });

  app.get('/api/historian', async (request) => {
    const q = request.query as { tags?: string; hours?: string };
    const tagIds = q.tags ? q.tags.split(',').filter(Boolean) : [];
    const hours = Number(q.hours || 24);
    return { samples: scadaRuntime.queryHistorian(tagIds, Number.isFinite(hours) ? hours : 24) };
  });

  app.get('/api/historian/export', async (request, reply) => {
    const q = request.query as { tags?: string; hours?: string };
    const tagIds = q.tags ? q.tags.split(',').filter(Boolean) : [];
    const hours = Number(q.hours || 24);
    const actor = resolveActor(request.headers);
    scadaRuntime.recordReportExport(actor, 'CSV_HISTORIAN');
    const csv = scadaRuntime.exportHistorianCsv(tagIds, Number.isFinite(hours) ? hours : 24);
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="scada-historian-export.csv"')
      .send(csv);
  });

  app.get('/api/reports/shift-pdf', async (request, reply) => {
    const actor = resolveActor(request.headers);
    scadaRuntime.recordReportExport(actor, 'PDF_SHIFT_REPORT');
    const pdfBytes = await generateShiftReportPdf(scadaRuntime.getSnapshot(), actor);
    return reply
      .header('Content-Type', 'application/pdf')
      .header(
        'Content-Disposition',
        `attachment; filename="shift-scada-audit-${new Date().toISOString().slice(0, 10)}.pdf"`
      )
      .send(Buffer.from(pdfBytes));
  });

  return app;
}

// Run directly when launched as standalone API container
if (process.argv[1]?.endsWith('apps/api/src/server.ts')) {
  const port = Number(process.env.API_PORT || 4000);
  const app = buildFastifyServer();
  app.listen({ port, host: '0.0.0.0' }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
