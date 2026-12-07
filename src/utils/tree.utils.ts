import type { AlarmConfig, TimerNode } from '../models/types';
import { fitAlarm, distributeEqual, distributeProportional } from './duration.utils';
import { createId } from './id';

export interface TimerStats {
  totalMs: number;
  primarySections: number;
  executableSections: number;
  depth: number;
  leafMs: number;
}

export function findNode(root: TimerNode, id: string): TimerNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(root: TimerNode, id: string): TimerNode | null {
  if (root.id === id) return null;
  for (const child of root.children) {
    if (child.id === id) return root;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

export function getNumberPath(root: TimerNode, id: string): number[] | null {
  if (root.id === id) return [];
  const walk = (node: TimerNode, path: number[]): number[] | null => {
    for (let index = 0; index < node.children.length; index += 1) {
      const child = node.children[index];
      const next = [...path, index + 1];
      if (child.id === id) return next;
      const found = walk(child, next);
      if (found) return found;
    }
    return null;
  };
  return walk(root, []);
}

export function formatNumberPath(path: number[]): string {
  return path.length === 0 ? 'Timer' : path.join('.');
}

export function mapNode(root: TimerNode, id: string, updater: (node: TimerNode) => TimerNode): TimerNode {
  if (root.id === id) return updater(root);
  let changed = false;
  const children = root.children.map((child) => {
    const next = mapNode(child, id, updater);
    if (next !== child) changed = true;
    return next;
  });
  return changed ? { ...root, children } : root;
}

export function scaleNode(node: TimerNode, durationMs: number): TimerNode {
  const alarm = fitAlarm(node.alarm, durationMs).alarm;
  if (node.children.length === 0) {
    return { ...node, durationMs, alarm };
  }
  const durations = distributeProportional(
    durationMs,
    node.children.map((child) => child.durationMs),
  );
  return {
    ...node,
    durationMs,
    alarm,
    children: node.children.map((child, index) => scaleNode(child, durations[index] ?? 1)),
  };
}

export function minimumDuration(node: TimerNode): number {
  if (node.children.length === 0) return 1;
  return node.children.reduce((sum, child) => sum + minimumDuration(child), 0);
}

export function canDivide(durationMs: number, parts: number): boolean {
  return parts >= 1 && parts <= 4 && durationMs >= parts;
}

export function divideNode(root: TimerNode, nodeId: string, parts: 1 | 2 | 3 | 4, defaults: AlarmConfig): TimerNode {
  const target = findNode(root, nodeId);
  if (!target || !canDivide(target.durationMs, parts)) return root;
  const path = getNumberPath(root, nodeId) ?? [];
  return mapNode(root, nodeId, (node) => {
    if (parts === 1) {
      return { ...node, children: [], distribution: 'equal' };
    }
    const durations = distributeEqual(node.durationMs, parts);
    const inherited = node.children.length === 0 ? node.alarm : defaults;
    const children = durations.map((durationMs, index) => {
      const childPath = [...path, index + 1];
      const fitted = fitAlarm({ ...inherited, warningEnabled: true }, durationMs);
      return {
        id: createId(),
        name: `Section ${childPath.join('.')}`,
        durationMs,
        alarm: fitted.alarm,
        children: [],
        distribution: 'equal' as const,
      };
    });
    const alarm =
      node.children.length === 0
        ? { ...node.alarm, warningEnabled: false, completionEnabled: false }
        : node.alarm;
    return { ...node, children, distribution: 'equal', alarm };
  });
}

export function renameNode(root: TimerNode, nodeId: string, name: string): TimerNode {
  return mapNode(root, nodeId, (node) => ({ ...node, name }));
}

export function setNodeAlarm(root: TimerNode, nodeId: string, alarm: AlarmConfig): TimerNode {
  return mapNode(root, nodeId, (node) => ({ ...node, alarm: fitAlarm(alarm, node.durationMs).alarm }));
}

export type DurationEditMode = 'rescale-descendants' | 'redistribute-siblings' | 'custom';

export function setNodeDuration(
  root: TimerNode,
  nodeId: string,
  durationMs: number,
  mode: DurationEditMode,
): TimerNode {
  if (!Number.isInteger(durationMs) || durationMs < 1) return root;
  if (root.id === nodeId || mode === 'rescale-descendants') {
    const target = findNode(root, nodeId);
    if (!target) return root;
    if (durationMs < minimumDuration(target)) return root;
    return mapNode(root, nodeId, (node) => scaleNode(node, durationMs));
  }
  const parent = findParent(root, nodeId);
  if (!parent) return root;
  const index = parent.children.findIndex((child) => child.id === nodeId);
  if (index < 0) return root;
  const target = parent.children[index];
  if (durationMs < minimumDuration(target)) return root;

  if (mode === 'redistribute-siblings') {
    const maxAllowed = parent.durationMs - (parent.children.length - 1);
    const nextDuration = Math.min(durationMs, maxAllowed);
    if (nextDuration < 1) return root;
    const others = parent.children.filter((child) => child.id !== nodeId);
    const shares = distributeProportional(
      parent.durationMs - nextDuration,
      others.map((child) => child.durationMs),
    );
    let shareIndex = 0;
    const children = parent.children.map((child) => {
      if (child.id === nodeId) return scaleNode(child, nextDuration);
      const share = shares[shareIndex] ?? 1;
      shareIndex += 1;
      return scaleNode(child, share);
    });
    return mapNode(root, parent.id, (node) => ({
      ...node,
      children,
      distribution: children.every((child) => child.durationMs === children[0]?.durationMs) ? 'equal' : 'custom',
    }));
  }

  const children = parent.children.map((child) =>
    child.id === nodeId ? scaleNode(child, durationMs) : child,
  );
  return mapNode(root, parent.id, (node) => ({ ...node, children, distribution: 'custom' }));
}

export function removeChildren(root: TimerNode, nodeId: string): TimerNode {
  return mapNode(root, nodeId, (node) => ({ ...node, children: [], distribution: 'equal' }));
}

export function duplicateNode(root: TimerNode, nodeId: string): { root: TimerNode; error?: string } {
  const parent = findParent(root, nodeId);
  if (!parent) return { root, error: 'The top-level timer cannot be duplicated into a sibling slot.' };
  if (parent.children.length >= 4) {
    return { root, error: 'A section can have at most four direct subsections.' };
  }
  const index = parent.children.findIndex((child) => child.id === nodeId);
  if (index < 0) return { root, error: 'Section not found.' };
  const inserted = [
    ...parent.children.slice(0, index + 1),
    cloneTree(parent.children[index]),
    ...parent.children.slice(index + 1),
  ];
  const durations = distributeProportional(
    parent.durationMs,
    inserted.map((child) => child.durationMs),
  );
  const children = inserted.map((child, childIndex) => scaleNode(child, durations[childIndex] ?? 1));
  return {
    root: mapNode(root, parent.id, (node) => ({
      ...node,
      children,
      distribution: children.every((child) => child.durationMs === children[0]?.durationMs) ? 'equal' : 'custom',
    })),
  };
}

export function moveNode(root: TimerNode, nodeId: string, direction: -1 | 1): TimerNode {
  const parent = findParent(root, nodeId);
  if (!parent) return root;
  const index = parent.children.findIndex((child) => child.id === nodeId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= parent.children.length) return root;
  const children = [...parent.children];
  const [item] = children.splice(index, 1);
  children.splice(target, 0, item);
  return mapNode(root, parent.id, (node) => ({ ...node, children }));
}

export function resetEqual(root: TimerNode, nodeId: string): TimerNode {
  return mapNode(root, nodeId, (node) => {
    if (node.children.length === 0) return node;
    if (node.durationMs < node.children.length) return node;
    const durations = distributeEqual(node.durationMs, node.children.length);
    return {
      ...node,
      distribution: 'equal',
      children: node.children.map((child, index) => scaleNode(child, durations[index] ?? 1)),
    };
  });
}

export function cloneTree(node: TimerNode): TimerNode {
  return {
    ...node,
    id: createId(),
    alarm: { ...node.alarm },
    children: node.children.map((child) => cloneTree(child)),
  };
}

export function countLeaves(node: TimerNode): number {
  if (node.children.length === 0) return 1;
  return node.children.reduce((sum, child) => sum + countLeaves(child), 0);
}

export function sumLeaves(node: TimerNode): number {
  if (node.children.length === 0) return node.durationMs;
  return node.children.reduce((sum, child) => sum + sumLeaves(child), 0);
}

export function maxDepth(node: TimerNode): number {
  if (node.children.length === 0) return 1;
  return 1 + Math.max(...node.children.map((child) => maxDepth(child)));
}

export function timerStats(root: TimerNode): TimerStats {
  return {
    totalMs: root.durationMs,
    primarySections: root.children.length === 0 ? 1 : root.children.length,
    executableSections: countLeaves(root),
    depth: maxDepth(root),
    leafMs: sumLeaves(root),
  };
}

export function applyAlarmToLeaves(root: TimerNode, alarm: AlarmConfig): TimerNode {
  if (root.children.length === 0) {
    return { ...root, alarm: fitAlarm(alarm, root.durationMs).alarm };
  }
  return { ...root, children: root.children.map((child) => applyAlarmToLeaves(child, alarm)) };
}

export function walkNodes(node: TimerNode, visit: (node: TimerNode, path: number[]) => void, path: number[] = []): void {
  visit(node, path);
  node.children.forEach((child, index) => walkNodes(child, visit, [...path, index + 1]));
}

export function subtreeHasNestedWork(node: TimerNode): boolean {
  return node.children.some((child) => child.children.length > 0 || child.name.trim().length > 0);
}
