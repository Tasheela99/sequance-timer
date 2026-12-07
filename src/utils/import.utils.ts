import { isAlarmSoundId } from '../constants/alarms';
import {
  SCHEMA_VERSION,
  type AlarmConfig,
  type AlarmSoundId,
  type DistributionMode,
  type TimerNode,
  type TimerTemplate,
  type TimerWarningMarker,
} from '../models/types';
import { createId } from './id';

export interface ImportSuccess {
  ok: true;
  templates: TimerTemplate[];
}

export interface ImportFailure {
  ok: false;
  error: string;
}

export function parseTimerImport(value: unknown): ImportSuccess | ImportFailure {
  if (Array.isArray(value)) {
    return parseTemplateList(value);
  }
  if (!isRecord(value)) return { ok: false, error: 'Import file must be a JSON object.' };
  if ('templates' in value) {
    if (value.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: 'Unsupported export version.' };
    }
    if (!Array.isArray(value.templates)) return { ok: false, error: 'Export is missing a templates array.' };
    return parseTemplateList(value.templates);
  }
  const single = parseTemplate(value, new Set<string>());
  if (typeof single === 'string') return { ok: false, error: single };
  return { ok: true, templates: [single] };
}

export function serializeTemplates(templates: TimerTemplate[]): string {
  return JSON.stringify(
    {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      templates,
    },
    null,
    2,
  );
}

export function withUniqueTemplateIds(template: TimerTemplate, existingIds: Set<string>): TimerTemplate {
  if (!existingIds.has(template.id)) return template;
  return {
    ...template,
    id: createId(),
    name: `${template.name} (imported)`,
    updatedAt: new Date().toISOString(),
  };
}

function parseTemplateList(values: unknown[]): ImportSuccess | ImportFailure {
  const seen = new Set<string>();
  const templates: TimerTemplate[] = [];
  for (const value of values) {
    const parsed = parseTemplate(value, seen);
    if (typeof parsed === 'string') return { ok: false, error: parsed };
    templates.push(parsed);
  }
  return { ok: true, templates };
}

function parseTemplate(value: unknown, seen: Set<string>): TimerTemplate | string {
  if (!isRecord(value)) return 'A timer template is malformed.';
  if (value.version !== SCHEMA_VERSION) return 'Unsupported timer version.';
  if (typeof value.id !== 'string' || !value.id.trim()) return 'Timer id is missing.';
  if (seen.has(value.id)) return 'Duplicate ids in the imported file.';
  seen.add(value.id);
  if (typeof value.name !== 'string' || !value.name.trim()) return 'Timer name is required.';
  if (value.description !== undefined && typeof value.description !== 'string') return 'Timer description is invalid.';
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return 'Timer timestamps are invalid.';
  if (typeof value.autoTransition !== 'boolean') return 'Automatic transition setting is invalid.';
  if (typeof value.finalAlarmEnabled !== 'boolean') return 'Final alarm setting is invalid.';
  if (typeof value.finalAlarmSound !== 'string' || !isAlarmSoundId(value.finalAlarmSound)) {
    return 'Final alarm sound is invalid.';
  }
  const defaultAlarm = parseAlarm(value.defaultAlarm);
  if (typeof defaultAlarm === 'string') return defaultAlarm;
  const root = parseNode(value.root, seen);
  if (typeof root === 'string') return root;
  const customWarnings = parseCustomWarnings(value.customWarnings, root.durationMs);
  if (typeof customWarnings === 'string') return customWarnings;
  return {
    id: value.id,
    name: value.name,
    description: typeof value.description === 'string' ? value.description : '',
    root,
    defaultAlarm,
    customWarnings,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    version: SCHEMA_VERSION,
    autoTransition: value.autoTransition,
    finalAlarmEnabled: value.finalAlarmEnabled,
    finalAlarmSound: value.finalAlarmSound,
  };
}

function parseCustomWarnings(value: unknown, totalDurationMs: number): TimerWarningMarker[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return 'Custom warnings must be an array.';
  if (value.length > 4) return 'A timer cannot have more than 4 main warnings.';
  const markers: TimerWarningMarker[] = [];
  for (const item of value) {
    if (!isRecord(item)) return 'A custom warning entry is malformed.';
    if (typeof item.id !== 'string' || !item.id.trim()) return 'Custom warning id is missing.';
    if (
      !Number.isInteger(item.atElapsedMs) ||
      (item.atElapsedMs as number) <= 0 ||
      (item.atElapsedMs as number) >= totalDurationMs
    ) {
      return 'Custom warning time must be between 0 and the total timer duration.';
    }
    if (typeof item.enabled !== 'boolean') return 'Custom warning toggle is invalid.';
    if (item.label !== undefined && typeof item.label !== 'string') return 'Custom warning label is invalid.';
    markers.push({
      id: item.id,
      atElapsedMs: item.atElapsedMs as number,
      label: typeof item.label === 'string' ? item.label : '',
      enabled: item.enabled,
    });
  }
  return markers;
}

function parseNode(value: unknown, seen: Set<string>): TimerNode | string {
  if (!isRecord(value)) return 'A section is malformed.';
  if (typeof value.id !== 'string' || !value.id.trim()) return 'Section id is missing.';
  if (seen.has(value.id)) return 'Duplicate ids in the imported file.';
  seen.add(value.id);
  if (typeof value.name !== 'string' || !value.name.trim()) return 'Section name is required.';
  if (!Number.isInteger(value.durationMs) || (value.durationMs as number) <= 0) {
    return 'Invalid duration.';
  }
  if (!Array.isArray(value.children)) return 'Section children are malformed.';
  if (value.children.length > 4) return 'A section cannot contain more than four direct children.';
  const distribution = value.distribution === 'custom' ? 'custom' : value.distribution === 'equal' ? 'equal' : null;
  if (!distribution) return 'Section distribution mode is invalid.';
  const alarm = parseAlarm(value.alarm);
  if (typeof alarm === 'string') return alarm;
  if (alarm.warningEnabled && alarm.warningBeforeMs >= (value.durationMs as number)) {
    return 'Warning duration must be shorter than its section.';
  }
  const children: TimerNode[] = [];
  for (const child of value.children) {
    const parsed = parseNode(child, seen);
    if (typeof parsed === 'string') return parsed;
    children.push(parsed);
  }
  if (children.length > 0) {
    const sum = children.reduce((total, child) => total + child.durationMs, 0);
    if (sum !== value.durationMs) return 'Child durations must add up exactly to their parent.';
  }
  return {
    id: value.id,
    name: value.name,
    durationMs: value.durationMs as number,
    alarm,
    children,
    distribution: distribution as DistributionMode,
  };
}

function parseAlarm(value: unknown): AlarmConfig | string {
  if (!isRecord(value)) return 'Alarm configuration is missing.';
  if (typeof value.warningEnabled !== 'boolean' || typeof value.completionEnabled !== 'boolean') {
    return 'Alarm toggles are invalid.';
  }
  if (!Number.isInteger(value.warningBeforeMs) || (value.warningBeforeMs as number) < 0) {
    return 'Invalid warning duration.';
  }
  if (typeof value.warningSound !== 'string' || !isAlarmSoundId(value.warningSound)) return 'Unknown warning sound.';
  if (typeof value.completionSound !== 'string' || !isAlarmSoundId(value.completionSound)) {
    return 'Unknown completion sound.';
  }
  if (typeof value.volume !== 'number' || value.volume < 0 || value.volume > 1) return 'Alarm volume is invalid.';
  return {
    warningEnabled: value.warningEnabled,
    warningBeforeMs: value.warningBeforeMs as number,
    warningSound: value.warningSound as AlarmSoundId,
    completionEnabled: value.completionEnabled,
    completionSound: value.completionSound as AlarmSoundId,
    volume: value.volume,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
