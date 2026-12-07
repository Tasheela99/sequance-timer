import { WARNING_PRESETS_MS } from '../constants/alarms';
import type { AlarmConfig, DisplayFormat } from '../models/types';

export function distributeEqual(totalMs: number, parts: number): number[] {
  if (!Number.isInteger(totalMs) || totalMs <= 0) {
    throw new Error('Duration must be a positive whole number of milliseconds.');
  }
  if (!Number.isInteger(parts) || parts < 1 || parts > 4) {
    throw new Error('A section can be divided into 1 to 4 parts.');
  }
  if (totalMs < parts) {
    throw new Error('That duration is too short to divide without a zero-length section.');
  }
  const base = Math.floor(totalMs / parts);
  const remainder = totalMs % parts;
  return Array.from({ length: parts }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function apportionIntegers(raw: number[], totalMs: number): number[] {
  if (raw.length === 0) return [];
  const floors = raw.map((value) => Math.floor(value));
  let remainder = totalMs - floors.reduce((sum, value) => sum + value, 0);
  const ranked = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);
  const result = [...floors];
  let cursor = 0;
  while (remainder > 0 && ranked.length > 0) {
    result[ranked[cursor % ranked.length].index] += 1;
    remainder -= 1;
    cursor += 1;
    if (cursor > ranked.length + totalMs + 5) break;
  }
  while (remainder < 0) {
    let donor = 0;
    for (let index = 1; index < result.length; index += 1) {
      if (result[index] > result[donor]) donor = index;
    }
    if (result[donor] <= 0) break;
    result[donor] -= 1;
    remainder += 1;
  }
  if (totalMs >= result.length) {
    for (let index = 0; index < result.length; index += 1) {
      if (result[index] >= 1) continue;
      let donor = 0;
      for (let candidate = 1; candidate < result.length; candidate += 1) {
        if (result[candidate] > result[donor]) donor = candidate;
      }
      if (donor !== index && result[donor] > 1) {
        result[index] += 1;
        result[donor] -= 1;
      }
    }
  }
  let drift = totalMs - result.reduce((sum, value) => sum + value, 0);
  let guard = 0;
  while (drift !== 0 && guard < totalMs + result.length + 8) {
    if (drift > 0) {
      result[guard % result.length] += 1;
      drift -= 1;
    } else {
      const donor = result.findIndex((value) => value > 1);
      if (donor < 0) break;
      result[donor] -= 1;
      drift += 1;
    }
    guard += 1;
  }
  return result;
}

export function distributeProportional(totalMs: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  if (!Number.isInteger(totalMs) || totalMs < weights.length) {
    throw new Error('Duration is too short to keep every section above zero.');
  }
  const safe = weights.map((weight) => (weight > 0 ? weight : 0));
  const weightSum = safe.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return distributeEqual(totalMs, weights.length);
  return apportionIntegers(
    safe.map((weight) => (weight / weightSum) * totalMs),
    totalMs,
  );
}

export function fitWarningBeforeMs(
  durationMs: number,
  requestedMs: number,
): { warningBeforeMs: number; adjusted: boolean } {
  if (durationMs <= 1) {
    return { warningBeforeMs: 0, adjusted: requestedMs > 0 };
  }
  const requested = Math.max(0, Math.floor(requestedMs));
  if (requested > 0 && requested < durationMs) {
    return { warningBeforeMs: requested, adjusted: false };
  }
  const preset = [...WARNING_PRESETS_MS].sort((left, right) => right - left).find((value) => value < durationMs);
  if (preset) return { warningBeforeMs: preset, adjusted: true };
  return {
    warningBeforeMs: Math.max(1, Math.min(durationMs - 1, Math.floor(durationMs / 2))),
    adjusted: true,
  };
}

export function fitAlarm(alarm: AlarmConfig, durationMs: number): { alarm: AlarmConfig; adjusted: boolean } {
  if (!alarm.warningEnabled) {
    return { alarm, adjusted: false };
  }
  const fitted = fitWarningBeforeMs(durationMs, alarm.warningBeforeMs);
  if (!fitted.adjusted && fitted.warningBeforeMs === alarm.warningBeforeMs) {
    return { alarm, adjusted: false };
  }
  return {
    alarm: {
      ...alarm,
      warningEnabled: fitted.warningBeforeMs > 0,
      warningBeforeMs: fitted.warningBeforeMs > 0 ? fitted.warningBeforeMs : alarm.warningBeforeMs,
    },
    adjusted: fitted.adjusted,
  };
}

export function durationFromParts(hours: number, minutes: number, seconds: number): number {
  const h = clampWhole(hours, 0, 99);
  const m = clampWhole(minutes, 0, 59);
  const s = clampWhole(seconds, 0, 59);
  return ((h * 60 + m) * 60 + s) * 1000;
}

export function partsFromDuration(durationMs: number): { hours: number; minutes: number; seconds: number } {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function formatDuration(durationMs: number, format: DisplayFormat = 'auto'): string {
  const sign = durationMs < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(durationMs));
  const hours = Math.floor(abs / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1000);
  const millis = abs % 1000;
  const pad = (value: number) => value.toString().padStart(2, '0');
  let body: string;
  if (format === 's') {
    body = `${Math.floor(abs / 1000)}s`;
  } else if (format === 'ms') {
    body = `${pad(minutes + hours * 60)}:${pad(seconds)}`;
  } else if (format === 'hms' || hours > 0) {
    body = `${hours}:${pad(minutes)}:${pad(seconds)}`;
  } else {
    body = `${pad(minutes)}:${pad(seconds)}`;
  }
  if (millis > 0 && format !== 's') {
    body += `.${millis.toString().padStart(3, '0')}`;
  }
  return sign + body;
}

export function formatLiveDuration(
  durationMs: number,
  format: DisplayFormat = 'auto',
  rounding: 'ceil' | 'floor' = 'ceil',
): string {
  const safeMs = Math.max(0, durationMs);
  const wholeSeconds = rounding === 'ceil' ? Math.ceil(safeMs / 1000) : Math.floor(safeMs / 1000);
  return formatDuration(wholeSeconds * 1000, format);
}

export function formatCountdown(durationMs: number, critical: boolean, format: DisplayFormat = 'auto'): string {
  const abs = Math.max(0, Math.trunc(durationMs));
  if (!critical) {
    const wholeSeconds = Math.ceil(abs / 1000);
    return formatDuration(wholeSeconds * 1000, format);
  }
  const minutes = Math.floor(abs / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1000);
  const tenths = Math.floor((abs % 1000) / 100);
  const pad = (value: number) => value.toString().padStart(2, '0');
  if (minutes >= 60 || format === 'hms') {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}:${pad(mins)}:${pad(seconds)}.${tenths}`;
  }
  if (minutes > 0 || format === 'ms' || format === 'auto') {
    return `${pad(minutes)}:${pad(seconds)}.${tenths}`;
  }
  return `${seconds}.${tenths}s`;
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function clampWhole(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}
