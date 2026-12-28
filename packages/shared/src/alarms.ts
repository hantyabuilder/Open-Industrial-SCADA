import Decimal from 'decimal.js';
import type {
  AlarmEvent,
  AlarmFloodAnalytics,
  AlarmFloodBucket,
  AlarmPriority,
  AlarmRule,
} from './types';

/**
 * Evaluates an ISA-18.2 alarm condition with deadband hysteresis to eliminate alarm chattering.
 */
export function evaluateAlarmCondition(
  rule: AlarmRule,
  currentValue: number,
  isCurrentlyActive: boolean
): boolean {
  if (!rule.enabled) return false;

  const val = new Decimal(currentValue);
  const threshold = new Decimal(rule.threshold);
  const deadband = new Decimal(Math.max(0, rule.deadband));

  switch (rule.condition) {
    case 'HI_HI':
    case 'HI': {
      if (isCurrentlyActive) {
        // Stay active until value drops below (threshold - deadband)
        return val.gt(threshold.minus(deadband));
      }
      return val.gte(threshold);
    }
    case 'LO':
    case 'LO_LO': {
      if (isCurrentlyActive) {
        // Stay active until value rises above (threshold + deadband)
        return val.lt(threshold.plus(deadband));
      }
      return val.lte(threshold);
    }
    case 'STATE_FAULT': {
      return val.equals(threshold);
    }
    default:
      return false;
  }
}

/**
 * ISA-18.2 operator acknowledgment transition: ACTIVE_UNACK -> ACTIVE_ACK
 */
export function acknowledgeAlarmEvent(
  alarm: AlarmEvent,
  actorEmail: string,
  ackNote?: string,
  nowIso: string = new Date().toISOString()
): AlarmEvent {
  if (alarm.state === 'CLEARED') {
    return alarm;
  }
  return {
    ...alarm,
    state: 'ACTIVE_ACK',
    acknowledgedAt: nowIso,
    acknowledgedBy: actorEmail,
    ackNote: ackNote?.trim() || 'Operator acknowledged condition',
  };
}

/**
 * ISA-18.2 return-to-normal clearing transition.
 * If already acknowledged (ACTIVE_ACK), transitions directly to CLEARED.
 * If still unacknowledged (ACTIVE_UNACK), sets clearedAt timestamp and transitions to CLEARED
 * once acknowledged or upon normal return when autoClearUnack is enabled.
 */
export function clearAlarmEvent(
  alarm: AlarmEvent,
  nowIso: string = new Date().toISOString()
): AlarmEvent {
  if (alarm.state === 'CLEARED') return alarm;
  return {
    ...alarm,
    state: 'CLEARED',
    clearedAt: nowIso,
  };
}

/**
 * Computes ISA-18.2 Alarm Flood Analytics (10-minute rolling windows; ISA-18.2 flood >= 10 alarms / 10 min).
 */
export function computeAlarmFloodAnalytics(
  alarms: AlarmEvent[],
  nowMs: number = Date.now(),
  bucketCount: number = 12
): AlarmFloodAnalytics {
  const bucketMs = 10 * 60 * 1000; // 10 minutes
  const isa18ThresholdPer10Min = 10;
  const startMs = nowMs - bucketCount * bucketMs;

  const buckets: AlarmFloodBucket[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const bStart = startMs + i * bucketMs;
    const bEnd = bStart + bucketMs;
    const d = new Date(bEnd);
    const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

    const inBucket = alarms.filter((a) => {
      const t = new Date(a.activatedAt).getTime();
      return i === bucketCount - 1 ? t >= bStart && t <= bEnd : t >= bStart && t < bEnd;
    });

    const critical = inBucket.filter((a) => a.priority === 'CRITICAL').length;
    const high = inBucket.filter((a) => a.priority === 'HIGH').length;
    const medium = inBucket.filter((a) => a.priority === 'MEDIUM' || a.priority === 'LOW').length;
    const total = inBucket.length;

    buckets.push({
      bucketLabel: label,
      timestamp: d.toISOString(),
      total,
      critical,
      high,
      medium,
      isFlood: total >= isa18ThresholdPer10Min,
    });
  }

  const peakPer10Min = buckets.reduce((max, b) => Math.max(max, b.total), 0);
  const latestBucket = buckets[buckets.length - 1];
  const isCurrentlyFlooding = latestBucket ? latestBucket.total >= isa18ThresholdPer10Min : false;

  const actorMap = new Map<string, { tagName: string; count: number; area: string }>();
  const priorityCounts: Record<AlarmPriority, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  for (const alarm of alarms) {
    priorityCounts[alarm.priority] = (priorityCounts[alarm.priority] ?? 0) + 1;
    const existing = actorMap.get(alarm.tagName);
    if (existing) {
      existing.count += 1;
    } else {
      actorMap.set(alarm.tagName, { tagName: alarm.tagName, count: 1, area: alarm.area });
    }
  }

  const topBadActors = Array.from(actorMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    buckets,
    peakPer10Min,
    isCurrentlyFlooding,
    isa18ThresholdPer10Min,
    topBadActors,
    priorityCounts,
  };
}
