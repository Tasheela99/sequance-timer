import { DEFAULT_ALARM, isAlarmSoundId } from '../constants/alarms';
import { STORAGE_KEYS } from '../constants/storage';
import {
  RUNTIME_STATUSES,
  SCHEMA_VERSION,
  type AppSettings,
  type DisplayFormat,
  type RuntimeStatus,
  type ThemeMode,
  type TimerTemplate,
} from '../models/types';
import type { RuntimeSession } from '../features/timer-player/engine/timerEngine';
import { parseTimerImport } from '../utils/import.utils';

export const DEFAULT_SETTINGS: AppSettings = {
  version: SCHEMA_VERSION,
  themeMode: 'system',
  defaultWarningMs: DEFAULT_ALARM.warningBeforeMs,
  defaultWarningSound: DEFAULT_ALARM.warningSound,
  defaultCompletionSound: DEFAULT_ALARM.completionSound,
  volume: 1,
  warningVolume: 1,
  countdownVolume: 0.85,
  completionVolume: 1,
  warningBellDurationSec: 5,
  endBellDurationSec: 5,
  countdownEnabled: true,
  sectionCompletionEnabled: true,
  keepAwake: true,
  reducedMotion: false,
  displayFormat: 'auto',
  muted: false,
};

export interface StorageLoadResult<T> {
  value: T;
  corrupted: boolean;
  error: string | null;
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeReadRaw(key: string): { raw: string | null; error: string | null } {
  const storage = getStorage();
  if (!storage) return { raw: null, error: 'Local storage is unavailable in this browser.' };
  try {
    return { raw: storage.getItem(key), error: null };
  } catch {
    return { raw: null, error: 'Could not read from local storage.' };
  }
}

function safeWriteRaw(key: string, value: string): { ok: boolean; error: string | null } {
  const storage = getStorage();
  if (!storage) return { ok: false, error: 'Local storage is unavailable in this browser.' };
  try {
    storage.setItem(key, value);
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: 'Could not save to local storage (storage may be full or restricted).' };
  }
}

function safeRemove(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function loadTemplates(): StorageLoadResult<TimerTemplate[]> {
  const { raw, error } = safeReadRaw(STORAGE_KEYS.templates);
  if (error) return { value: [], corrupted: false, error };
  if (raw === null) return { value: [], corrupted: false, error: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = parseTimerImport(parsed);
    if (!result.ok) {
      return {
        value: [],
        corrupted: true,
        error: `Saved timers data is corrupted (${result.error}). Your existing raw data was preserved.`,
      };
    }
    return { value: result.templates, corrupted: false, error: null };
  } catch {
    return {
      value: [],
      corrupted: true,
      error: 'Saved timers data could not be parsed. Your existing raw data was preserved.',
    };
  }
}

export function saveTemplates(templates: TimerTemplate[]): { ok: boolean; error: string | null } {
  const payload = JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    templates,
  });
  return safeWriteRaw(STORAGE_KEYS.templates, payload);
}

export function loadSettings(): StorageLoadResult<AppSettings> {
  const { raw, error } = safeReadRaw(STORAGE_KEYS.settings);
  if (error) return { value: DEFAULT_SETTINGS, corrupted: false, error };
  if (raw === null) return { value: DEFAULT_SETTINGS, corrupted: false, error: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { value: DEFAULT_SETTINGS, corrupted: true, error: 'Saved settings were invalid; using defaults.' };
    }
    const obj = parsed as Record<string, unknown>;
    const themeMode: ThemeMode =
      obj.themeMode === 'light' || obj.themeMode === 'dark' || obj.themeMode === 'system'
        ? obj.themeMode
        : DEFAULT_SETTINGS.themeMode;
    const displayFormat: DisplayFormat =
      obj.displayFormat === 'auto' ||
      obj.displayFormat === 'hms' ||
      obj.displayFormat === 'ms' ||
      obj.displayFormat === 's'
        ? obj.displayFormat
        : DEFAULT_SETTINGS.displayFormat;

    const settings: AppSettings = {
      version: SCHEMA_VERSION,
      themeMode,
      defaultWarningMs:
        typeof obj.defaultWarningMs === 'number' && Number.isInteger(obj.defaultWarningMs) && obj.defaultWarningMs >= 0
          ? obj.defaultWarningMs
          : DEFAULT_SETTINGS.defaultWarningMs,
      defaultWarningSound:
        typeof obj.defaultWarningSound === 'string' && isAlarmSoundId(obj.defaultWarningSound)
          ? obj.defaultWarningSound
          : DEFAULT_SETTINGS.defaultWarningSound,
      defaultCompletionSound:
        typeof obj.defaultCompletionSound === 'string' && isAlarmSoundId(obj.defaultCompletionSound)
          ? obj.defaultCompletionSound
          : DEFAULT_SETTINGS.defaultCompletionSound,
      volume:
        typeof obj.volume === 'number' && Number.isFinite(obj.volume) && obj.volume >= 0 && obj.volume <= 1
          ? obj.volume
          : DEFAULT_SETTINGS.volume,
      warningVolume:
        typeof obj.warningVolume === 'number' &&
        Number.isFinite(obj.warningVolume) &&
        obj.warningVolume >= 0 &&
        obj.warningVolume <= 1
          ? obj.warningVolume
          : DEFAULT_SETTINGS.warningVolume,
      countdownVolume:
        typeof obj.countdownVolume === 'number' &&
        Number.isFinite(obj.countdownVolume) &&
        obj.countdownVolume >= 0 &&
        obj.countdownVolume <= 1
          ? obj.countdownVolume
          : DEFAULT_SETTINGS.countdownVolume,
      completionVolume:
        typeof obj.completionVolume === 'number' &&
        Number.isFinite(obj.completionVolume) &&
        obj.completionVolume >= 0 &&
        obj.completionVolume <= 1
          ? obj.completionVolume
          : DEFAULT_SETTINGS.completionVolume,
      warningBellDurationSec:
        typeof obj.warningBellDurationSec === 'number' &&
        Number.isFinite(obj.warningBellDurationSec) &&
        obj.warningBellDurationSec >= 1 &&
        obj.warningBellDurationSec <= 60
          ? Math.round(obj.warningBellDurationSec)
          : DEFAULT_SETTINGS.warningBellDurationSec,
      endBellDurationSec:
        typeof obj.endBellDurationSec === 'number' &&
        Number.isFinite(obj.endBellDurationSec) &&
        obj.endBellDurationSec >= 1 &&
        obj.endBellDurationSec <= 60
          ? Math.round(obj.endBellDurationSec)
          : DEFAULT_SETTINGS.endBellDurationSec,
      countdownEnabled:
        typeof obj.countdownEnabled === 'boolean' ? obj.countdownEnabled : DEFAULT_SETTINGS.countdownEnabled,
      sectionCompletionEnabled:
        typeof obj.sectionCompletionEnabled === 'boolean'
          ? obj.sectionCompletionEnabled
          : DEFAULT_SETTINGS.sectionCompletionEnabled,
      keepAwake: typeof obj.keepAwake === 'boolean' ? obj.keepAwake : DEFAULT_SETTINGS.keepAwake,
      reducedMotion: typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
      displayFormat,
      muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_SETTINGS.muted,
    };
    return { value: settings, corrupted: false, error: null };
  } catch {
    return { value: DEFAULT_SETTINGS, corrupted: true, error: 'Saved settings could not be parsed; using defaults.' };
  }
}

export function saveSettings(settings: AppSettings): { ok: boolean; error: string | null } {
  return safeWriteRaw(STORAGE_KEYS.settings, JSON.stringify({ ...settings, version: SCHEMA_VERSION }));
}

export function loadRecentIds(): string[] {
  const { raw } = safeReadRaw(STORAGE_KEYS.recent);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function saveRecentIds(ids: string[]): void {
  safeWriteRaw(STORAGE_KEYS.recent, JSON.stringify(ids.slice(0, 10)));
}

export function loadRuntimeSession(): StorageLoadResult<RuntimeSession | null> {
  const { raw, error } = safeReadRaw(STORAGE_KEYS.session);
  if (error) return { value: null, corrupted: false, error };
  if (!raw) return { value: null, corrupted: false, error: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidRuntimeSession(parsed)) {
      return { value: null, corrupted: true, error: 'Previous active timer session was corrupted and skipped.' };
    }
    return { value: parsed, corrupted: false, error: null };
  } catch {
    return { value: null, corrupted: true, error: 'Previous active timer session could not be parsed.' };
  }
}

export function saveRuntimeSession(session: RuntimeSession | null): void {
  if (!session) {
    safeRemove(STORAGE_KEYS.session);
    return;
  }
  safeWriteRaw(STORAGE_KEYS.session, JSON.stringify(session));
}

export function loadDraftTemplate(): TimerTemplate | null {
  const { raw } = safeReadRaw(STORAGE_KEYS.draft);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = parseTimerImport(parsed);
    if (!result.ok || result.templates.length === 0) return null;
    return result.templates[0];
  } catch {
    return null;
  }
}

export function saveDraftTemplate(template: TimerTemplate | null): void {
  if (!template) {
    safeRemove(STORAGE_KEYS.draft);
    return;
  }
  safeWriteRaw(STORAGE_KEYS.draft, JSON.stringify(template));
}

function isValidRuntimeSession(value: unknown): value is RuntimeSession {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (obj.version !== SCHEMA_VERSION) return false;
  if (typeof obj.status !== 'string' || !RUNTIME_STATUSES.includes(obj.status as RuntimeStatus)) return false;
  if (typeof obj.currentIndex !== 'number' || !Number.isInteger(obj.currentIndex) || obj.currentIndex < 0) return false;
  if (obj.sectionDeadlineEpochMs !== null && typeof obj.sectionDeadlineEpochMs !== 'number') return false;
  if (typeof obj.pausedRemainingMs !== 'number' || obj.pausedRemainingMs < 0) return false;
  if (!Array.isArray(obj.sections) || !Array.isArray(obj.parents)) return false;
  if (!Array.isArray(obj.skippedIndices) || !Array.isArray(obj.firedEventIds)) return false;
  const parsedTemplate = parseTimerImport(obj.template);
  if (!parsedTemplate.ok) return false;
  return true;
}
