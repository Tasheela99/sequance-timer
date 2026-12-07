import type { AlarmConfig, AlarmSoundId } from '../models/types';

export const ALARM_SOUNDS: { id: AlarmSoundId; label: string; description: string }[] = [
  { id: 'soft-bell', label: 'Soft Bell', description: 'Warm decaying bell' },
  { id: 'classic-beep', label: 'Classic Beep', description: 'Short steady beep' },
  { id: 'digital-alert', label: 'Digital Alert', description: 'Two-tone digital alert' },
  { id: 'double-chime', label: 'Double Chime', description: 'Pair of bright chimes' },
  { id: 'gentle-notification', label: 'Gentle Notification', description: 'Soft three-note cue' },
  { id: 'completion-melody', label: 'Completion Melody', description: 'Rising four-note finish' },
];

export const WARNING_PRESETS_MS = [10_000, 15_000, 30_000, 60_000, 120_000] as const;

export const DEFAULT_WARNING_MS = 60_000;

export const DEFAULT_ALARM: AlarmConfig = {
  warningEnabled: true,
  warningBeforeMs: DEFAULT_WARNING_MS,
  warningSound: 'soft-bell',
  completionEnabled: true,
  completionSound: 'classic-beep',
  volume: 1,
};

export const SILENT_PARENT_ALARM: AlarmConfig = {
  warningEnabled: false,
  warningBeforeMs: DEFAULT_WARNING_MS,
  warningSound: 'gentle-notification',
  completionEnabled: false,
  completionSound: 'double-chime',
  volume: 1,
};

export function isAlarmSoundId(value: string): value is AlarmSoundId {
  return ALARM_SOUNDS.some((sound) => sound.id === value);
}

export function alarmSoundLabel(id: AlarmSoundId): string {
  return ALARM_SOUNDS.find((sound) => sound.id === id)?.label ?? id;
}
