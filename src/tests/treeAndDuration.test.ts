import { describe, expect, it } from 'vitest';
import { DEFAULT_ALARM } from '../constants/alarms';
import { createGroup, createLeaf, createTemplate } from '../models/factory';
import { distributeEqual } from '../utils/duration.utils';
import { compileTimer, leafDurationSum } from '../utils/sequence.utils';
import {
  divideNode,
  duplicateNode,
  setNodeDuration,
  sumLeaves,
} from '../utils/tree.utils';
import { validateTemplate } from '../utils/validation.utils';

const MIN = 60_000;

describe('Tree Division, Duration Distribution, and Flattening', () => {
  it('1. divides 20 minutes into two 10-minute sections', () => {
    const root = createLeaf('Presentation', 20 * MIN, DEFAULT_ALARM);
    const divided = divideNode(root, root.id, 2, DEFAULT_ALARM);
    expect(divided.children).toHaveLength(2);
    expect(divided.children.map((c) => c.durationMs)).toEqual([10 * MIN, 10 * MIN]);
  });

  it('2. divides 20 minutes into three 6-minute-40-second sections', () => {
    const root = createLeaf('Presentation', 20 * MIN, DEFAULT_ALARM);
    const divided = divideNode(root, root.id, 3, DEFAULT_ALARM);
    expect(divided.children).toHaveLength(3);
    expect(divided.children.map((c) => c.durationMs)).toEqual([400_000, 400_000, 400_000]);
  });

  it('3. divides 10 minutes into four 2-minute-30-second sections', () => {
    const root = createLeaf('Part 1', 10 * MIN, DEFAULT_ALARM);
    const divided = divideNode(root, root.id, 4, DEFAULT_ALARM);
    expect(divided.children).toHaveLength(4);
    expect(divided.children.map((c) => c.durationMs)).toEqual([150_000, 150_000, 150_000, 150_000]);
  });

  it('4. preserves original total duration across recursive subdivisions', () => {
    let root = createLeaf('Deep Timer', 20 * MIN, DEFAULT_ALARM);
    root = divideNode(root, root.id, 2, DEFAULT_ALARM);
    root = divideNode(root, root.children[0].id, 2, DEFAULT_ALARM);
    root = divideNode(root, root.children[0].children[0].id, 2, DEFAULT_ALARM);
    root = divideNode(root, root.children[1].id, 4, DEFAULT_ALARM);

    expect(root.durationMs).toBe(20 * MIN);
    expect(sumLeaves(root)).toBe(20 * MIN);
    const { sections } = compileTimer(root);
    expect(leafDurationSum(sections)).toBe(20 * MIN);
  });

  it('5. prevents any parent from containing more than four direct children', () => {
    let root = createLeaf('Max Four', 20 * MIN, DEFAULT_ALARM);
    root = divideNode(root, root.id, 4, DEFAULT_ALARM);
    expect(root.children).toHaveLength(4);

    const dupResult = duplicateNode(root, root.children[0].id);
    expect(dupResult.error).toBeDefined();
    expect(dupResult.root.children).toHaveLength(4);

    const invalidRoot = {
      ...root,
      children: [...root.children, createLeaf('Illegal 5th', 1000, DEFAULT_ALARM)],
    };
    const tpl = createTemplate({ name: 'Bad', root: invalidRoot });
    const issues = validateTemplate(tpl);
    expect(issues.some((i) => i.message.includes('four'))).toBe(true);
  });

  it('6 & 7. flattens in depth-first order without double-counting parent durations', () => {
    const root = createGroup('20 Minutes', [
      createLeaf('Section 1', 10 * MIN, DEFAULT_ALARM),
      createGroup('Section 2', [
        createLeaf('Section 2.1', 5 * MIN, DEFAULT_ALARM),
        createLeaf('Section 2.2', 5 * MIN, DEFAULT_ALARM),
      ]),
    ]);

    const { sections } = compileTimer(root);
    expect(sections.map((s) => ({ name: s.name, path: s.path, durationMs: s.durationMs }))).toEqual([
      { name: 'Section 1', path: '1', durationMs: 10 * MIN },
      { name: 'Section 2.1', path: '2.1', durationMs: 5 * MIN },
      { name: 'Section 2.2', path: '2.2', durationMs: 5 * MIN },
    ]);
    expect(leafDurationSum(sections)).toBe(20 * MIN);
  });

  it('18. duration rounding never changes the total duration', () => {
    const oddTotals = [1000, 10_000, 60_001, 999_999, 1_234_567];
    for (const total of oddTotals) {
      for (const parts of [1, 2, 3, 4] as const) {
        const shares = distributeEqual(total, parts);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
        expect(shares.every((s) => Number.isInteger(s) && s > 0)).toBe(true);
      }
    }

    // Proportional parent rescaling also preserves exact total
    let root = createLeaf('Rescale', 10_000, DEFAULT_ALARM);
    root = divideNode(root, root.id, 3, DEFAULT_ALARM);
    root = setNodeDuration(root, root.id, 7_777, 'rescale-descendants');
    expect(root.durationMs).toBe(7_777);
    expect(sumLeaves(root)).toBe(7_777);
  });
});
