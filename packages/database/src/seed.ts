import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import {
  SEED_USERS,
  createSeedPlcs,
  createSeedTags,
  createSeedAlarmRules,
  createSeedAlarms,
  createSeedHistorian24h,
  createSeedAuditLogs,
} from '../../shared/src/seed-data';

async function seed() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required to run pnpm db:seed');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  const nowIso = new Date().toISOString();
  const plcs = createSeedPlcs(nowIso);
  const tags = createSeedTags(nowIso);
  const rules = createSeedAlarmRules();
  const alarms = createSeedAlarms();
  const historian = createSeedHistorian24h(tags);
  const auditEntries = createSeedAuditLogs();

  console.log('Seeding open-industrial-scada-web PostgreSQL 16 database...');

  for (const user of SEED_USERS) {
    const passwordHash = await bcrypt.hash(user.passwordPlain, 10);
    await db
      .insert(schema.users)
      .values({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        passwordHash,
        facilityCode: user.facilityCode,
      })
      .onConflictDoNothing();
  }

  for (const plc of plcs) {
    await db
      .insert(schema.plcDevices)
      .values({
        ...plc,
        lastHeartbeatAt: new Date(plc.lastHeartbeatAt),
      })
      .onConflictDoNothing();
  }

  for (const tag of tags) {
    await db
      .insert(schema.industrialTags)
      .values({
        ...tag,
        updatedAt: new Date(tag.updatedAt),
      })
      .onConflictDoNothing();
  }

  for (const rule of rules) {
    await db.insert(schema.alarmRules).values(rule).onConflictDoNothing();
  }

  for (const alarm of alarms) {
    await db
      .insert(schema.alarmEvents)
      .values({
        ...alarm,
        activatedAt: new Date(alarm.activatedAt),
        acknowledgedAt: alarm.acknowledgedAt ? new Date(alarm.acknowledgedAt) : null,
        clearedAt: alarm.clearedAt ? new Date(alarm.clearedAt) : null,
      })
      .onConflictDoNothing();
  }

  // Batch insert 24h historian samples
  const batchSize = 200;
  for (let i = 0; i < historian.length; i += batchSize) {
    const chunk = historian.slice(i, i + batchSize).map((sample, idx) => ({
      id: `hist-${i + idx}-${sample.tagId}`,
      timestamp: new Date(sample.timestamp),
      tagId: sample.tagId,
      tagName: sample.tagName,
      rawValue: sample.rawValue,
      engValue: sample.engValue,
      quality: sample.quality,
    }));
    await db.insert(schema.historianSamples).values(chunk).onConflictDoNothing();
  }

  for (const entry of auditEntries) {
    await db
      .insert(schema.auditLogs)
      .values({
        ...entry,
        timestamp: new Date(entry.timestamp),
      })
      .onConflictDoNothing();
  }

  console.log(
    `Seeded ${SEED_USERS.length} users, ${plcs.length} PLCs, ${tags.length} tags, ${rules.length} alarm rules, ${alarms.length} alarms, ${historian.length} historian samples, and ${auditEntries.length} audit entries.`
  );
  await pool.end();
}

seed().catch((err) => {
  console.error('Database seed failed:', err);
  process.exit(1);
});
