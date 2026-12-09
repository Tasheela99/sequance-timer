import type { AlarmConfig, AlarmSoundId, SoundCueId } from '../models/types';

export const SOUND_CUE_FILES: Record<SoundCueId, string> = {
  'timer-started': 'sounds/timer-started.wav',
  warning: 'sounds/warning_bell.mpeg',
  'section-completed': 'sounds/section-completed.wav',
  'timer-completed': 'sounds/end_bell.mpeg',
  'countdown-10': 'sounds/countdown-10.wav',
  'countdown-09': 'sounds/countdown-09.wav',
  'countdown-08': 'sounds/countdown-08.wav',
  'countdown-07': 'sounds/countdown-07.wav',
  'countdown-06': 'sounds/countdown-06.wav',
  'countdown-05': 'sounds/countdown-05.wav',
  'countdown-04': 'sounds/countdown-04.wav',
  'countdown-03': 'sounds/countdown-03.wav',
  'countdown-02': 'sounds/countdown-02.wav',
  'countdown-01': 'sounds/countdown-01.wav',
};

export const PRELOAD_SOUND_CUES: SoundCueId[] = Object.keys(SOUND_CUE_FILES) as SoundCueId[];

export function countdownCueForSecond(second: number): SoundCueId | null {
  if (!Number.isInteger(second) || second < 1 || second > 10) return null;
  const padded = second.toString().padStart(2, '0');
  return `countdown-${padded}` as SoundCueId;
}

export function resolveSoundUrl(cue: SoundCueId): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${SOUND_CUE_FILES[cue]}`;
}

export const ALARM_SOUNDS: { id: AlarmSoundId; label: string; description: string; cue: SoundCueId }[] = [
  { id: 'soft-bell', label: 'Warning Bell (warning_bell.mpeg)', description: 'Custom warning bell', cue: 'warning' },
  {
    id: 'classic-beep',
    label: 'Section Completed (section-completed.wav)',
    description: 'Non-final section finish cue',
    cue: 'section-completed',
  },
  {
    id: 'digital-alert',
    label: 'Timer Started (timer-started.wav)',
    description: 'Timer start confirmation cue',
    cue: 'timer-started',
  },
  {
    id: 'double-chime',
    label: 'Section Chime (section-completed.wav)',
    description: 'Section boundary chime',
    cue: 'section-completed',
  },
  {
    id: 'gentle-notification',
    label: 'Group Warning Bell (warning_bell.mpeg)',
    description: 'Group or section warning bell',
    cue: 'warning',
  },
  {
    id: 'completion-melody',
    label: 'End Bell (end_bell.mpeg)',
    description: 'Final timer completion bell',
    cue: 'timer-completed',
  },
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

export function cueForAlarmSound(id: AlarmSoundId): SoundCueId {
  return ALARM_SOUNDS.find((sound) => sound.id === id)?.cue ?? 'warning';
}
