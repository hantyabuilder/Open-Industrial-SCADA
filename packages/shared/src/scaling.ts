import Decimal from 'decimal.js';
import type { ScalingConfig, TagQuality } from './types';

export interface ScaledResult {
  engValue: number;
  quality: TagQuality;
}

/**
 * Precision linear scaling from PLC raw register signal to engineering units
 * using decimal.js (e.g., 4-20 mA -> 0-100 Bar, 0-65535 -> 0-5000 RPM).
 */
export function scaleRawToEngineering(
  rawValue: number,
  config: ScalingConfig
): ScaledResult {
  const raw = new Decimal(rawValue);
  const rawMin = new Decimal(config.rawMin);
  const rawMax = new Decimal(config.rawMax);
  const engMin = new Decimal(config.engMin);
  const engMax = new Decimal(config.engMax);
  const decimals = config.decimals ?? 2;

  const rawSpan = rawMax.minus(rawMin);
  if (rawSpan.isZero()) {
    return {
      engValue: engMin.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber(),
      quality: 'UNCERTAIN',
    };
  }

  // Detect sensor wire-break / over-range fault beyond 5% margin outside raw bounds
  const margin = rawSpan.abs().times(new Decimal('0.05'));
  const lowLimit = Decimal.min(rawMin, rawMax).minus(margin);
  const highLimit = Decimal.max(rawMin, rawMax).plus(margin);

  let quality: TagQuality = 'GOOD';
  if (raw.lt(lowLimit) || raw.gt(highLimit)) {
    quality = 'BAD_RANGE';
  } else if (raw.lt(Decimal.min(rawMin, rawMax)) || raw.gt(Decimal.max(rawMin, rawMax))) {
    quality = 'UNCERTAIN';
  }

  const ratio = raw.minus(rawMin).div(rawSpan);
  const eng = engMin.plus(ratio.times(engMax.minus(engMin)));

  return {
    engValue: eng.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber(),
    quality,
  };
}

/**
 * Inverse linear scaling from operator engineering setpoint back to PLC raw register value.
 */
export function scaleEngineeringToRaw(
  engValue: number,
  config: ScalingConfig
): number {
  const eng = new Decimal(engValue);
  const rawMin = new Decimal(config.rawMin);
  const rawMax = new Decimal(config.rawMax);
  const engMin = new Decimal(config.engMin);
  const engMax = new Decimal(config.engMax);

  const engSpan = engMax.minus(engMin);
  if (engSpan.isZero()) {
    return rawMin.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
  }

  const ratio = eng.minus(engMin).div(engSpan);
  const raw = rawMin.plus(ratio.times(rawMax.minus(rawMin)));
  return raw.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Checks if a new value exceeds the configured deadband filter relative to the last stored value.
 */
export function exceedsDeadband(
  previousValue: number,
  nextValue: number,
  deadband: number
): boolean {
  if (deadband <= 0) return true;
  const delta = new Decimal(nextValue).minus(new Decimal(previousValue)).abs();
  return delta.gte(new Decimal(deadband));
}
