import { DEFAULT_ALARM, SILENT_PARENT_ALARM } from '../constants/alarms';
import type { AlarmConfig, TimerNode, TimerTemplate } from '../models/types';
import { createId } from '../utils/id';
import { fitAlarm } from '../utils/duration.utils';

export function createLeaf(name: string, durationMs: number, alarm: AlarmConfig = DEFAULT_ALARM): TimerNode {
  const fitted = fitAlarm(alarm, durationMs);
  return {
    id: createId(),
    name,
    durationMs,
    alarm: fitted.alarm,
    children: [],
    distribution: 'equal',
  };
}

export function createGroup(name: string, children: TimerNode[], alarm: AlarmConfig = SILENT_PARENT_ALARM): TimerNode {
  const durationMs = children.reduce((sum, child) => sum + child.durationMs, 0);
  return {
    id: createId(),
    name,
    durationMs,
    alarm: { ...alarm, warningEnabled: alarm.warningEnabled, completionEnabled: alarm.completionEnabled },
    children,
    distribution: children.every((child) => child.durationMs === children[0]?.durationMs) ? 'equal' : 'custom',
  };
}

export function createTemplate(input: {
  name: string;
  description?: string;
  root: TimerNode;
  defaultAlarm?: AlarmConfig;
  customWarnings?: TimerTemplate['customWarnings'];
  autoTransition?: boolean;
  finalAlarmEnabled?: boolean;
  finalAlarmSound?: TimerTemplate['finalAlarmSound'];
  id?: string;
  createdAt?: string;
  updatedAt?: string;
}): TimerTemplate {
  const now = new Date().toISOString();
  return {
    id: input.id ?? createId(),
    name: input.name,
    description: input.description ?? '',
    root: input.root,
    defaultAlarm: input.defaultAlarm ?? DEFAULT_ALARM,
    customWarnings: input.customWarnings ?? [],
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
    version: 1,
    autoTransition: input.autoTransition ?? true,
    finalAlarmEnabled: input.finalAlarmEnabled ?? true,
    finalAlarmSound: input.finalAlarmSound ?? 'completion-melody',
  };
}
