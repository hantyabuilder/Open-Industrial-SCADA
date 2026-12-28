import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull(), // ADMIN | CONTROL_OPERATOR | AUTOMATION_ENGINEER | AUDITOR
  passwordHash: text('password_hash').notNull(),
  facilityCode: text('facility_code').notNull().default('PLANT-A01'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const plcDevices = pgTable('plc_devices', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  protocol: text('protocol').notNull(), // MODBUS_TCP | OPC_UA | MQTT_SPARKPLUG_B | HTTP_WEBHOOK
  endpoint: text('endpoint').notNull(),
  site: text('site').notNull(),
  line: text('line').notNull(),
  pollingIntervalMs: integer('polling_interval_ms').notNull().default(1000),
  status: text('status').notNull().default('ONLINE'), // ONLINE | TIMEOUT | FAULT
  lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }).notNull(),
  latencyMs: integer('latency_ms').notNull().default(12),
  firmwareVersion: text('firmware_version').notNull().default('1.0.0'),
  enabled: boolean('enabled').notNull().default(true),
});

export const industrialTags = pgTable(
  'industrial_tags',
  {
    id: text('id').primaryKey(),
    tagName: text('tag_name').notNull().unique(),
    description: text('description').notNull(),
    plcId: text('plc_id')
      .notNull()
      .references(() => plcDevices.id, { onDelete: 'cascade' }),
    registerAddress: text('register_address').notNull(),
    dataType: text('data_type').notNull(), // ANALOG_IN | ANALOG_OUT | DIGITAL_BOOL | INT_COUNTER
    unit: text('unit').notNull(),
    rawMin: doublePrecision('raw_min').notNull().default(4),
    rawMax: doublePrecision('raw_max').notNull().default(20),
    engMin: doublePrecision('eng_min').notNull().default(0),
    engMax: doublePrecision('eng_max').notNull().default(100),
    deadband: doublePrecision('deadband').notNull().default(0.2),
    permission: text('permission').notNull().default('READ_ONLY'), // READ_ONLY | READ_WRITE
    currentRaw: doublePrecision('current_raw').notNull().default(0),
    currentEng: doublePrecision('current_eng').notNull().default(0),
    quality: text('quality').notNull().default('GOOD'),
    area: text('area').notNull(),
    decimals: integer('decimals').notNull().default(2),
    setpointMin: doublePrecision('setpoint_min'),
    setpointMax: doublePrecision('setpoint_max'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_tags_plc_id').on(table.plcId)]
);

export const alarmRules = pgTable('alarm_rules', {
  id: text('id').primaryKey(),
  tagId: text('tag_id')
    .notNull()
    .references(() => industrialTags.id, { onDelete: 'cascade' }),
  tagName: text('tag_name').notNull(),
  area: text('area').notNull(),
  condition: text('condition').notNull(), // HI_HI | HI | LO | LO_LO | STATE_FAULT
  priority: text('priority').notNull(), // CRITICAL | HIGH | MEDIUM | LOW
  threshold: doublePrecision('threshold').notNull(),
  deadband: doublePrecision('deadband').notNull().default(0),
  unit: text('unit').notNull(),
  message: text('message').notNull(),
  enabled: boolean('enabled').notNull().default(true),
});

export const alarmEvents = pgTable(
  'alarm_events',
  {
    id: text('id').primaryKey(),
    ruleId: text('rule_id')
      .notNull()
      .references(() => alarmRules.id, { onDelete: 'cascade' }),
    tagId: text('tag_id').notNull(),
    tagName: text('tag_name').notNull(),
    area: text('area').notNull(),
    condition: text('condition').notNull(),
    priority: text('priority').notNull(),
    state: text('state').notNull(), // ACTIVE_UNACK | ACTIVE_ACK | CLEARED
    message: text('message').notNull(),
    triggerValue: doublePrecision('trigger_value').notNull(),
    threshold: doublePrecision('threshold').notNull(),
    unit: text('unit').notNull(),
    activatedAt: timestamp('activated_at', { withTimezone: true }).notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    acknowledgedBy: text('acknowledged_by'),
    ackNote: text('ack_note'),
    clearedAt: timestamp('cleared_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_alarm_events_state').on(table.state),
    index('idx_alarm_events_activated').on(table.activatedAt),
  ]
);

export const historianSamples = pgTable(
  'historian_samples',
  {
    id: text('id').primaryKey(),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
    tagId: text('tag_id')
      .notNull()
      .references(() => industrialTags.id, { onDelete: 'cascade' }),
    tagName: text('tag_name').notNull(),
    rawValue: doublePrecision('raw_value').notNull(),
    engValue: doublePrecision('eng_value').notNull(),
    quality: text('quality').notNull().default('GOOD'),
  },
  (table) => [index('idx_historian_tag_ts').on(table.tagId, table.timestamp)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    timestamp: timestamp('timestamp', { withTimezone: true }).defaultNow().notNull(),
    actorEmail: text('actor_email').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    previousValue: text('previous_value').notNull(),
    newValue: text('new_value').notNull(),
    reason: text('reason').notNull(),
    facilityCode: text('facility_code').notNull().default('PLANT-A01'),
  },
  (table) => [index('idx_audit_timestamp').on(table.timestamp)]
);
