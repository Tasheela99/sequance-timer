import { isAlarmSoundId } from '../constants/alarms';
import { SCHEMA_VERSION, type AlarmConfig, type TimerNode, type TimerTemplate, type ValidationIssue } from '../models/types';
import { formatDuration } from './duration.utils';
import { formatNumberPath, walkNodes } from './tree.utils';

export function validateTemplate(template: TimerTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!template.name.trim()) {
    issues.push({ nodeId: template.root.id, path: 'Timer', message: 'Timer name is required.' });
  }
  if (template.version !== SCHEMA_VERSION) {
    issues.push({ nodeId: template.root.id, path: 'Timer', message: 'Unsupported timer version.' });
  }
  const ids = new Set<string>();
  walkNodes(template.root, (node, path) => {
    const label = path.length === 0 ? template.name || 'Timer' : `${formatNumberPath(path)} ${node.name}`;
    if (ids.has(node.id)) {
      issues.push({ nodeId: node.id, path: label, message: 'Duplicate section id.' });
    }
    ids.add(node.id);
    if (!node.name.trim()) {
      issues.push({ nodeId: node.id, path: label, message: 'Section name is required.' });
    }
    if (!Number.isInteger(node.durationMs) || node.durationMs <= 0) {
      issues.push({ nodeId: node.id, path: label, message: 'Duration must be greater than zero.' });
    }
    if (node.children.length > 4) {
      issues.push({ nodeId: node.id, path: label, message: 'A section can have at most four direct subsections.' });
    }
    if (node.children.length > 0) {
      const sum = node.children.reduce((total, child) => total + child.durationMs, 0);
      if (sum !== node.durationMs) {
        const delta = sum - node.durationMs;
        issues.push({
          nodeId: node.id,
          path: label,
          message:
            delta > 0
              ? `Overallocated by ${formatDuration(delta)}.`
              : `Unallocated time remains: ${formatDuration(-delta)}.`,
        });
      }
    }
    issues.push(...validateAlarm(node.alarm, node.durationMs, node.id, label));
  });

  const customWarnings = template.customWarnings ?? [];
  if (customWarnings.length > 4) {
    issues.push({
      nodeId: template.root.id,
      path: 'Main Timer Warnings',
      message: 'You can configure at most 4 main timer warnings.',
    });
  }
  const seenElapsed = new Set<number>();
  for (let i = 0; i < customWarnings.length; i += 1) {
    const marker = customWarnings[i];
    const markerLabel = marker.label?.trim() || `Warning ${i + 1}`;
    if (!Number.isInteger(marker.atElapsedMs) || marker.atElapsedMs <= 0) {
      issues.push({
        nodeId: marker.id,
        path: markerLabel,
        message: 'Warning time must be greater than 00:00.',
      });
    } else if (marker.atElapsedMs >= template.root.durationMs) {
      issues.push({
        nodeId: marker.id,
        path: markerLabel,
        message: `Warning time (${formatDuration(marker.atElapsedMs)}) must be shorter than total timer duration (${formatDuration(template.root.durationMs)}).`,
      });
    } else if (marker.enabled) {
      if (seenElapsed.has(marker.atElapsedMs)) {
        issues.push({
          nodeId: marker.id,
          path: markerLabel,
          message: `Duplicate warning time at ${formatDuration(marker.atElapsedMs)}.`,
        });
      }
      seenElapsed.add(marker.atElapsedMs);
    }
  }

  return issues;
}

function validateAlarm(alarm: AlarmConfig, durationMs: number, nodeId: string, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isAlarmSoundId(alarm.warningSound) || !isAlarmSoundId(alarm.completionSound)) {
    issues.push({ nodeId, path, message: 'Unknown alarm sound.' });
  }
  if (!Number.isFinite(alarm.volume) || alarm.volume < 0 || alarm.volume > 1) {
    issues.push({ nodeId, path, message: 'Alarm volume must be between 0 and 1.' });
  }
  if (!Number.isInteger(alarm.warningBeforeMs) || alarm.warningBeforeMs < 0) {
    issues.push({ nodeId, path, message: 'Warning duration is invalid.' });
  }
  if (alarm.warningEnabled && alarm.warningBeforeMs >= durationMs) {
    issues.push({ nodeId, path, message: 'Warning must be shorter than the section.' });
  }
  return issues;
}

export function allocationOf(node: TimerNode): { allocatedMs: number; deltaMs: number } {
  const allocatedMs = node.children.reduce((sum, child) => sum + child.durationMs, 0);
  return { allocatedMs, deltaMs: node.durationMs - allocatedMs };
}

export function warningNotes(root: TimerNode, defaultWarningMs: number): string[] {
  const notes: string[] = [];
  walkNodes(root, (node, path) => {
    if (!node.alarm.warningEnabled) return;
    if (node.durationMs > defaultWarningMs) return;
    if (node.alarm.warningBeforeMs >= defaultWarningMs) return;
    const label = path.length === 0 ? node.name : `${formatNumberPath(path)} ${node.name}`;
    notes.push(`${label} warning was shortened to ${formatDuration(node.alarm.warningBeforeMs)}.`);
  });
  return notes;
}
