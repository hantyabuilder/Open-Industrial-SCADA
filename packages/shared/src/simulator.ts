import { clearAlarmEvent, evaluateAlarmCondition } from './alarms';
import { scaleEngineeringToRaw, scaleRawToEngineering } from './scaling';
import type {
  AlarmEvent,
  AlarmRule,
  IndustrialTag,
  PlcDevice,
  SimulatorState,
} from './types';

export interface SimulationStepResult {
  tags: IndustrialTag[];
  alarms: AlarmEvent[];
  plcs: PlcDevice[];
  simulator: SimulatorState;
  changedTagIds: string[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function updateTagValue(tag: IndustrialTag, nextEng: number, nowIso: string): IndustrialTag {
  if (tag.dataType === 'DIGITAL_BOOL' || tag.dataType === 'INT_COUNTER') {
    const rounded = Math.round(nextEng);
    return {
      ...tag,
      currentRaw: rounded,
      currentEng: rounded,
      quality: 'GOOD',
      updatedAt: nowIso,
    };
  }
  const raw = scaleEngineeringToRaw(nextEng, {
    rawMin: tag.rawMin,
    rawMax: tag.rawMax,
    engMin: tag.engMin,
    engMax: tag.engMax,
  });
  const scaled = scaleRawToEngineering(raw, {
    rawMin: tag.rawMin,
    rawMax: tag.rawMax,
    engMin: tag.engMin,
    engMax: tag.engMax,
    decimals: tag.decimals,
  });
  return {
    ...tag,
    currentRaw: raw,
    currentEng: scaled.engValue,
    quality: scaled.quality,
    updatedAt: nowIso,
  };
}

/**
 * Pure deterministic process physics tick for the Live PLC Process Simulator.
 * Simulates tank filling/draining, pump cavitation, reactor thermal runaway,
 * cooling valve heat rejection, and valve back-pressure surges.
 */
export function stepProcessSimulation(input: {
  tags: IndustrialTag[];
  alarmRules: AlarmRule[];
  alarms: AlarmEvent[];
  plcs: PlcDevice[];
  simulator: SimulatorState;
  nowIso?: string;
}): SimulationStepResult {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const nextTick = input.simulator.tickCount + 1;
  const dt = input.simulator.speedMultiplier;
  const scenario = input.simulator.activeScenario;

  const byName = new Map<string, IndustrialTag>();
  for (const t of input.tags) {
    byName.set(t.tagName, { ...t });
  }

  const get = (name: string) => byName.get(name)?.currentEng ?? 0;
  const set = (name: string, val: number) => {
    const tag = byName.get(name);
    if (tag) {
      byName.set(name, updateTagValue(tag, val, nowIso));
    }
  };

  // Deterministic pseudo-noise based on tick count (reproducible in unit tests)
  const microNoise = (offset: number, amp: number) =>
    Math.sin(nextTick * 0.73 + offset) * amp + Math.cos(nextTick * 0.31 + offset * 2) * amp * 0.5;

  const xv101Open = get('XV101_CMD') >= 1;
  const p101Run = get('P101_RUN') >= 1;
  const p202Run = get('P202_RUN') >= 1;
  const xv301Open = get('XV301_CMD') >= 1;
  const tempSp = get('R201_TEMP_SP');
  const cv201Pos = get('CV201_POS');

  // 1. Feed Tank TK-101 Level & Temp
  let tk101Lvl = get('TK101_LVL');
  const inflowRate = xv101Open ? (scenario === 'TANK_FILL_SURGE' ? 3.8 : 1.15) : 0;
  const p101Outflow = p101Run && scenario !== 'PUMP_CAVITATION' ? 1.1 : p101Run ? 0.35 : 0;
  tk101Lvl = clamp(tk101Lvl + (inflowRate - p101Outflow) * dt + microNoise(1, 0.12), 4, 99.5);
  set('TK101_LVL', tk101Lvl);
  set('TK101_TEMP', clamp(42.0 + microNoise(2, 0.6), 20, 95));

  // 2. Feed Pump P-101 Mechanics, Cavitation Fault & Discharge Pressure
  const cavitation = scenario === 'PUMP_CAVITATION';
  set('P101_FAULT', cavitation ? 1 : 0);

  const targetP101Rpm = p101Run ? (cavitation ? 1850 + microNoise(3, 290) : 2420 + microNoise(3, 25)) : 0;
  set('P101_RPM', clamp(targetP101Rpm, 0, 3600));

  const targetPt101 = p101Run
    ? cavitation
      ? 14.5 + microNoise(4, 3.8)
      : 46.5 + (tk101Lvl - 50) * 0.08 + microNoise(4, 0.45)
    : 2.1 + microNoise(4, 0.1);
  set('PT101_PRESS', clamp(targetPt101, 0, 100));

  const targetFt101 = p101Run
    ? cavitation
      ? 24.0 + microNoise(5, 8.5)
      : 84.0 + microNoise(5, 1.2)
    : 0;
  set('FT101_FLOW', clamp(targetFt101, 0, 150));

  const targetVib = p101Run
    ? cavitation
      ? 11.4 + Math.abs(microNoise(6, 2.2))
      : 2.1 + Math.abs(microNoise(6, 0.35))
    : 0.25;
  set('P101_VIB', clamp(targetVib, 0, 25));

  // 3. Synthesis Reactor R-201 Core Temp, Pressure, Level, Agitator
  let r201Temp = get('R201_TEMP');
  const coolingEffect = (cv201Pos / 100) * 2.8;
  const thermalDrive =
    scenario === 'REACTOR_OVERHEAT'
      ? 4.6 - coolingEffect * 0.7
      : (tempSp - r201Temp) * 0.14 - (cv201Pos - 48) * 0.03;
  r201Temp = clamp(r201Temp + thermalDrive * dt + microNoise(7, 0.35), 40, 260);
  set('R201_TEMP', r201Temp);
  set('R201_ESTOP', r201Temp >= 215 ? 1 : 0);

  const r201Lvl = clamp(
    get('R201_LVL') + ((p101Run ? 0.55 : 0) - (p202Run ? 0.52 : 0)) * dt + microNoise(8, 0.15),
    15,
    96
  );
  set('R201_LVL', r201Lvl);

  const r201Press = clamp(
    32 + (r201Temp - 110) * 0.38 + (scenario === 'VALVE_STUCK_CLOSED' ? 18 : 0) + microNoise(9, 0.4),
    5,
    98
  );
  set('R201_PRESS', r201Press);
  set('M201_RPM', clamp(340 + microNoise(10, 6), 0, 600));

  // 4. Product Dispatch Pump P-202, Storage Tank TK-301, Header Valve XV-301
  const effectiveXv301Open = scenario === 'VALVE_STUCK_CLOSED' ? false : xv301Open;
  if (scenario === 'VALVE_STUCK_CLOSED' && xv301Open) {
    set('XV301_CMD', 0);
  }

  const p202Flow = p202Run ? (effectiveXv301Open ? 79.5 + microNoise(11, 1.4) : 9.2 + microNoise(11, 1.5)) : 0;
  set('FT202_FLOW', clamp(p202Flow, 0, 150));

  const pt301Press = p202Run
    ? effectiveXv301Open
      ? 38.5 + microNoise(12, 0.6)
      : 78.4 + microNoise(12, 1.8)
    : 4.0 + microNoise(12, 0.2);
  set('PT301_PRESS', clamp(pt301Press, 0, 100));

  const tk301Lvl = clamp(
    get('TK301_LVL') + ((p202Run ? 0.45 : 0) - (effectiveXv301Open ? 0.42 : 0)) * dt + microNoise(13, 0.12),
    10,
    97
  );
  set('TK301_LVL', tk301Lvl);

  // 5. Power & Batch Counter
  const powerKw =
    82 +
    (p101Run ? 58 : 0) +
    (p202Run ? 46 : 0) +
    (r201Temp / 200) * 28 +
    (cavitation ? 22 : 0) +
    microNoise(14, 1.8);
  set('LINE1_KW', clamp(powerKw, 20, 490));

  if (nextTick % 20 === 0 && p101Run && p202Run) {
    set('BATCH_CNT', get('BATCH_CNT') + 1);
  }

  const nextTags = input.tags.map((orig) => byName.get(orig.tagName) ?? orig);
  const changedTagIds = nextTags
    .filter((t, i) => t.currentEng !== input.tags[i].currentEng)
    .map((t) => t.id);

  // 6. Evaluate ISA-18.2 Alarm Rules with Deadband Hysteresis
  const nextAlarms = [...input.alarms];
  for (const rule of input.alarmRules) {
    const tag = byName.get(rule.tagName);
    if (!tag) continue;

    const activeIdx = nextAlarms.findIndex(
      (a) => a.ruleId === rule.id && a.state !== 'CLEARED'
    );
    const isCurrentlyActive = activeIdx !== -1;
    const shouldBeActive = evaluateAlarmCondition(rule, tag.currentEng, isCurrentlyActive);

    if (shouldBeActive && !isCurrentlyActive) {
      nextAlarms.unshift({
        id: `alm-${rule.id}-${nextTick}-${Date.now().toString(36)}`,
        ruleId: rule.id,
        tagId: tag.id,
        tagName: tag.tagName,
        area: rule.area,
        condition: rule.condition,
        priority: rule.priority,
        state: 'ACTIVE_UNACK',
        message: rule.message,
        triggerValue: tag.currentEng,
        threshold: rule.threshold,
        unit: rule.unit,
        activatedAt: nowIso,
      });
    } else if (!shouldBeActive && isCurrentlyActive) {
      const currentAlarm = nextAlarms[activeIdx];
      // Per ISA-18.2: only acknowledged alarms transition to CLEARED on return-to-normal;
      // unacknowledged alarms stay visible until an operator explicitly acknowledges them.
      if (currentAlarm.state === 'ACTIVE_ACK') {
        nextAlarms[activeIdx] = clearAlarmEvent(currentAlarm, nowIso);
      }
    } else if (shouldBeActive && isCurrentlyActive) {
      nextAlarms[activeIdx] = {
        ...nextAlarms[activeIdx],
        triggerValue: tag.currentEng,
      };
    }
  }

  // Keep alarm history bounded to latest 250 entries
  const boundedAlarms = nextAlarms.slice(0, 250);

  // 7. Update PLC Heartbeats & Latency
  const nextPlcs = input.plcs.map((plc, idx) => ({
    ...plc,
    lastHeartbeatAt: plc.enabled ? nowIso : plc.lastHeartbeatAt,
    status: !plc.enabled
      ? ('TIMEOUT' as const)
      : cavitation && plc.id === 'plc-01'
        ? ('FAULT' as const)
        : ('ONLINE' as const),
    latencyMs: plc.enabled
      ? Math.max(6, Math.round(10 + idx * 7 + Math.abs(microNoise(idx + 20, 4))))
      : 0,
  }));

  return {
    tags: nextTags,
    alarms: boundedAlarms,
    plcs: nextPlcs,
    simulator: {
      ...input.simulator,
      tickCount: nextTick,
      lastTickAt: nowIso,
    },
    changedTagIds,
  };
}
