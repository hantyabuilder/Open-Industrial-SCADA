import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scaleRawToEngineering,
  scaleEngineeringToRaw,
  exceedsDeadband,
} from './scaling';
import {
  evaluateAlarmCondition,
  acknowledgeAlarmEvent,
  clearAlarmEvent,
  computeAlarmFloodAnalytics,
} from './alarms';
import { getRoleCapabilities } from './rbac';
import {
  createSeedPlcs,
  createSeedTags,
  createSeedAlarmRules,
  createSeedAlarms,
  createInitialSimulatorState,
} from './seed-data';
import { stepProcessSimulation } from './simulator';
import type { AlarmRule } from './types';

test('decimal.js linear scaling converts 4-20 mA to 0-100 Bar with exact precision', () => {
  const cfg = { rawMin: 4, rawMax: 20, engMin: 0, engMax: 100, decimals: 2 };

  const low = scaleRawToEngineering(4, cfg);
  assert.equal(low.engValue, 0);
  assert.equal(low.quality, 'GOOD');

  const mid = scaleRawToEngineering(12, cfg);
  assert.equal(mid.engValue, 50);
  assert.equal(mid.quality, 'GOOD');

  const high = scaleRawToEngineering(20, cfg);
  assert.equal(high.engValue, 100);
  assert.equal(high.quality, 'GOOD');

  // Sensor wire-break under-range (< 3.2 mA for 4-20mA span)
  const wireBreak = scaleRawToEngineering(2.5, cfg);
  assert.equal(wireBreak.quality, 'BAD_RANGE');

  // Inverse scaling for setpoint write
  const rawFor75Bar = scaleEngineeringToRaw(75, cfg);
  assert.equal(rawFor75Bar, 16);
});

test('deadband filter suppresses sub-threshold noise and passes significant deltas', () => {
  assert.equal(exceedsDeadband(50.0, 50.15, 0.2), false);
  assert.equal(exceedsDeadband(50.0, 50.2, 0.2), true);
  assert.equal(exceedsDeadband(50.0, 49.75, 0.2), true);
});

test('ISA-18.2 alarm rule enforces deadband hysteresis to prevent chatter', () => {
  const hiRule: AlarmRule = {
    id: 'r-hi',
    tagId: 'tag-09',
    tagName: 'R201_TEMP',
    area: 'Synthesis Core',
    condition: 'HI',
    priority: 'HIGH',
    threshold: 185,
    deadband: 3,
    unit: '°C',
    message: 'Reactor high temp',
    enabled: true,
  };

  // Inactive below threshold
  assert.equal(evaluateAlarmCondition(hiRule, 184.9, false), false);
  // Triggers at threshold
  assert.equal(evaluateAlarmCondition(hiRule, 185.0, false), true);
  // Stays active inside hysteresis band (182 < val < 185)
  assert.equal(evaluateAlarmCondition(hiRule, 183.0, true), true);
  // Clears once at or below threshold - deadband (182.0)
  assert.equal(evaluateAlarmCondition(hiRule, 182.0, true), false);
});

test('ISA-18.2 alarm lifecycle transitions ACTIVE_UNACK -> ACTIVE_ACK -> CLEARED', () => {
  const alarms = createSeedAlarms();
  const unack = alarms.find((a) => a.state === 'ACTIVE_UNACK');
  assert.ok(unack, 'seed data should contain an ACTIVE_UNACK alarm');

  const acked = acknowledgeAlarmEvent(unack, 'operator@example.com', 'Verified cooling flow');
  assert.equal(acked.state, 'ACTIVE_ACK');
  assert.equal(acked.acknowledgedBy, 'operator@example.com');
  assert.ok(acked.acknowledgedAt);

  const cleared = clearAlarmEvent(acked);
  assert.equal(cleared.state, 'CLEARED');
  assert.ok(cleared.clearedAt);
});

test('ISA-18.2 alarm flood analytics flags >= 10 alarms in a 10-minute window', () => {
  const now = Date.now();
  const floodEvents = Array.from({ length: 11 }, (_, idx) => ({
    id: `flood-${idx}`,
    ruleId: 'rule-07',
    tagId: 'tag-09',
    tagName: 'R201_TEMP',
    area: 'Synthesis Core',
    condition: 'HI' as const,
    priority: 'HIGH' as const,
    state: 'ACTIVE_UNACK' as const,
    message: 'Flood event',
    triggerValue: 190,
    threshold: 185,
    unit: '°C',
    activatedAt: new Date(now - idx * 15_000).toISOString(),
  }));

  const analytics = computeAlarmFloodAnalytics(floodEvents, now);
  assert.equal(analytics.isCurrentlyFlooding, true);
  assert.equal(analytics.peakPer10Min, 11);
  assert.equal(analytics.topBadActors[0]?.tagName, 'R201_TEMP');
});

test('RBAC capabilities enforce strict role boundaries', () => {
  const op = getRoleCapabilities('CONTROL_OPERATOR');
  assert.equal(op.canAcknowledgeAlarm, true);
  assert.equal(op.canWriteSetpointOrControl, true);
  assert.equal(op.canConfigureTagsAndScaling, false);
  assert.equal(op.canConfigurePlcsAndAlarms, false);

  const eng = getRoleCapabilities('AUTOMATION_ENGINEER');
  assert.equal(eng.canConfigureTagsAndScaling, true);
  assert.equal(eng.canConfigurePlcsAndAlarms, true);
  assert.equal(eng.canManageUsers, false);

  const auditor = getRoleCapabilities('AUDITOR');
  assert.equal(auditor.canAcknowledgeAlarm, false);
  assert.equal(auditor.canWriteSetpointOrControl, false);
  assert.equal(auditor.canExportReports, true);
});

test('seed data contains 4 PLCs and 24 tags, and simulator scenarios trigger real faults', () => {
  const plcs = createSeedPlcs();
  const tags = createSeedTags();
  const rules = createSeedAlarmRules();
  const alarms = createSeedAlarms();
  const sim = createInitialSimulatorState();

  assert.equal(plcs.length, 4);
  assert.equal(tags.length, 24);

  // Inject PUMP_CAVITATION scenario
  const result = stepProcessSimulation({
    tags,
    alarmRules: rules,
    alarms,
    plcs,
    simulator: { ...sim, activeScenario: 'PUMP_CAVITATION' },
  });

  const p101Fault = result.tags.find((t) => t.tagName === 'P101_FAULT');
  const pt101 = result.tags.find((t) => t.tagName === 'PT101_PRESS');
  assert.equal(p101Fault?.currentEng, 1);
  assert.ok((pt101?.currentEng ?? 99) < 22, 'cavitation should drop discharge pressure below 22 Bar');

  const faultAlarm = result.alarms.find(
    (a) => a.tagName === 'P101_FAULT' && a.state === 'ACTIVE_UNACK'
  );
  assert.ok(faultAlarm, 'cavitation should raise an ACTIVE_UNACK STATE_FAULT alarm');
});
