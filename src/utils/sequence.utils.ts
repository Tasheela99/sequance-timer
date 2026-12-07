import type { ExecutableSection, ParentWindow, TimerNode } from '../models/types';

export interface CompiledTimer {
  sections: ExecutableSection[];
  parents: ParentWindow[];
}

export function compileTimer(root: TimerNode): CompiledTimer {
  const sections: ExecutableSection[] = [];
  const parents: ParentWindow[] = [];

  const walk = (node: TimerNode, path: number[], ancestors: { id: string; name: string }[]): void => {
    if (node.children.length === 0) {
      sections.push({
        id: node.id,
        name: node.name,
        path: path.join('.'),
        durationMs: node.durationMs,
        alarm: node.alarm,
        ancestorIds: ancestors.map((ancestor) => ancestor.id),
        ancestorNames: ancestors.map((ancestor) => ancestor.name),
      });
      return;
    }
    const start = sections.length;
    node.children.forEach((child, index) => {
      walk(child, [...path, index + 1], [...ancestors, { id: node.id, name: node.name }]);
    });
    parents.push({
      id: node.id,
      name: node.name,
      path: path.length === 0 ? 'root' : path.join('.'),
      leafStart: start,
      leafEnd: sections.length,
      alarm: node.alarm,
    });
  };

  if (root.children.length === 0) {
    walk(root, [1], []);
  } else {
    const start = sections.length;
    root.children.forEach((child, index) => {
      walk(child, [index + 1], [{ id: root.id, name: root.name }]);
    });
    parents.push({
      id: root.id,
      name: root.name,
      path: 'root',
      leafStart: start,
      leafEnd: sections.length,
      alarm: root.alarm,
    });
  }

  return { sections, parents };
}

export function leafDurationSum(sections: { durationMs: number }[]): number {
  return sections.reduce((sum, section) => sum + section.durationMs, 0);
}
