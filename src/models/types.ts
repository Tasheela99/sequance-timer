export const SCHEMA_VERSION = 1;

export const RUNTIME_STATUSES = ['IDLE', 'RUNNING', 'PAUSED', 'COMPLETED'] as const;

export type RuntimeStatus = (typeof RUNTIME_STATUSES)[number];

export type DistributionMode = 'equal' | 'custom';

export type ThemeMode = 'light' | 'dark' | 'system';

export type DisplayFormat = 'auto' | 'hms' | 'ms' | 's';

export type AlarmSoundId =
  | 'soft-bell'
  | 'classic-beep'
  | 'digital-alert'
  | 'double-chime'
  | 'gentle-notification'
  | 'completion-melody';

export interface AlarmConfig {
  warningEnabled: boolean;
  warningBeforeMs: number;
  warningSound: AlarmSoundId;
  completionEnabled: boolean;
  completionSound: AlarmSoundId;
  volume: number;
}

export interface TimerNode {
  id: string;
  name: string;
  durationMs: number;
  alarm: AlarmConfig;
  children: TimerNode[];
  distribution: DistributionMode;
}

export interface TimerTemplate {
  id: string;
  name: string;
  description: string;
  root: TimerNode;
  defaultAlarm: AlarmConfig;
  createdAt: string;
  updatedAt: string;
  version: number;
  autoTransition: boolean;
  finalAlarmEnabled: boolean;
  finalAlarmSound: AlarmSoundId;
}

export interface ExecutableSection {
  id: string;
  name: string;
  path: string;
  durationMs: number;
  alarm: AlarmConfig;
  ancestorIds: string[];
  ancestorNames: string[];
}

export interface ParentWindow {
  id: string;
  name: string;
  path: string;
  leafStart: number;
  leafEnd: number;
  alarm: AlarmConfig;
}

export interface AppSettings {
  version: number;
  themeMode: ThemeMode;
  defaultWarningMs: number;
  defaultWarningSound: AlarmSoundId;
  defaultCompletionSound: AlarmSoundId;
  volume: number;
  sectionCompletionEnabled: boolean;
  keepAwake: boolean;
  reducedMotion: boolean;
  displayFormat: DisplayFormat;
  muted: boolean;
}

export interface ValidationIssue {
  nodeId: string;
  path: string;
  message: string;
}
