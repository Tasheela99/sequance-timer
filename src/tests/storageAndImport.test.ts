import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_ALARM } from '../constants/alarms';
import { OFFLINE_NAVIGATE_FALLBACK, PWA_NAME, PWA_SHORT_NAME } from '../constants/pwa';
import { STORAGE_KEYS } from '../constants/storage';
import { createGroup, createLeaf, createTemplate } from '../models/factory';
import { loadTemplates, saveTemplates } from '../services/storage.service';
import { parseTimerImport, serializeTemplates } from '../utils/import.utils';

const MIN = 60_000;

describe('Local Storage Persistence, JSON Import Validation, and Offline PWA Config', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('15. saves and restores timer templates accurately from Local Storage', () => {
    const tpl = createTemplate({
      name: 'Saved Keynote',
      description: 'Offline keynote timer',
      root: createGroup('Saved Keynote', [
        createLeaf('Intro', 5 * MIN, DEFAULT_ALARM),
        createLeaf('Body', 15 * MIN, DEFAULT_ALARM),
      ]),
    });

    const saveRes = saveTemplates([tpl]);
    expect(saveRes.ok).toBe(true);

    const loaded = loadTemplates();
    expect(loaded.corrupted).toBe(false);
    expect(loaded.error).toBeNull();
    expect(loaded.value).toHaveLength(1);
    expect(loaded.value[0].id).toBe(tpl.id);
    expect(loaded.value[0].root.children).toHaveLength(2);
  });

  it('16. rejects invalid imported templates (bad version, >4 children, duplicate IDs, mismatched durations)', () => {
    const validTpl = createTemplate({
      name: 'Valid',
      root: createGroup('Valid', [
        createLeaf('A', 5 * MIN, DEFAULT_ALARM),
        createLeaf('B', 5 * MIN, DEFAULT_ALARM),
      ]),
    });

    // Valid round-trip
    const roundTrip = parseTimerImport(JSON.parse(serializeTemplates([validTpl])));
    expect(roundTrip.ok).toBe(true);

    // Unsupported version
    const badVersion = parseTimerImport({ ...validTpl, version: 99 });
    expect(badVersion.ok).toBe(false);

    // More than 4 children
    const tooManyChildren = parseTimerImport({
      ...validTpl,
      root: {
        ...validTpl.root,
        durationMs: 5 * MIN,
        children: [
          createLeaf('1', MIN, DEFAULT_ALARM),
          createLeaf('2', MIN, DEFAULT_ALARM),
          createLeaf('3', MIN, DEFAULT_ALARM),
          createLeaf('4', MIN, DEFAULT_ALARM),
          createLeaf('5', MIN, DEFAULT_ALARM),
        ],
      },
    });
    expect(tooManyChildren.ok).toBe(false);

    // Duplicate IDs
    const dupIdChild = createLeaf('Dup', 5 * MIN, DEFAULT_ALARM);
    const dupIds = parseTimerImport({
      ...validTpl,
      root: {
        ...validTpl.root,
        children: [dupIdChild, { ...dupIdChild }],
      },
    });
    expect(dupIds.ok).toBe(false);

    // Mismatched child sum
    const badSum = parseTimerImport({
      ...validTpl,
      root: {
        ...validTpl.root,
        durationMs: 12 * MIN,
      },
    });
    expect(badSum.ok).toBe(false);
  });

  it('handles corrupted Local Storage gracefully without crashing', () => {
    window.localStorage.setItem(STORAGE_KEYS.templates, '{not-valid-json');
    const loaded = loadTemplates();
    expect(loaded.corrupted).toBe(true);
    expect(loaded.error).toBeTruthy();
    expect(loaded.value).toEqual([]);
    // Existing raw data is preserved rather than overwritten
    expect(window.localStorage.getItem(STORAGE_KEYS.templates)).toBe('{not-valid-json');
  });

  it('20. offline PWA constants and client-only persistence work without network access', () => {
    expect(PWA_NAME).toBe('Sequence Timer');
    expect(PWA_SHORT_NAME).toBeTruthy();
    expect(OFFLINE_NAVIGATE_FALLBACK).toBe('/index.html');

    // Verify full export/import + storage operates strictly offline in client memory/localStorage
    const tpl = createTemplate({
      name: 'Offline Exam Timer',
      root: createLeaf('Offline Exam Timer', 30 * MIN, DEFAULT_ALARM),
    });
    saveTemplates([tpl]);
    const restored = loadTemplates();
    expect(restored.value[0]?.name).toBe('Offline Exam Timer');
  });
});
