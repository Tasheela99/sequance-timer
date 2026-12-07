import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ALARM } from '../constants/alarms';
import {
  computeSnapshot,
  createRuntimeSession,
  pauseSession,
  previousSection,
  reconcileSession,
  resumeSession,
  skipSection,
  startSession,
} from '../features/timer-player/engine/timerEngine';
import { createGroup, createLeaf, createTemplate } from '../models/factory';
import type { AlarmConfig } from '../models/types';

const MIN = 60_000;
const SEC = 1_000;

function makePresentationTemplate() {
  const leafAlarm: AlarmConfig = {
    ...DEFAULT_ALARM,
    warningEnabled: true,
    warningBeforeMs: 60 * SEC,
    completionEnabled: true,
  };
  return createTemplate({
    name: 'Presentation Timer',
    root: createGroup('Presentation Timer', [
      createLeaf('Introduction', 10 * MIN, leafAlarm),
      createLeaf('Main Topic', 5 * MIN, leafAlarm),
      createLeaf('Conclusion', 5 * MIN, leafAlarm),
    ]),
    finalAlarmEnabled: true,
    finalAlarmSound: 'completion-melody',
  });
}

describe('Sequential Execution Engine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('8 & 9. triggers warning alarms at the exact threshold and only once per section', () => {
    const tpl = makePresentationTemplate();
    let session = createRuntimeSession(tpl, Date.now());
    session = startSession(session, Date.now());

    // 8:59 elapsed (1:01 remaining) -> no warning yet
    vi.advanceTimersByTime(8 * MIN + 59 * SEC);
    let res = reconcileSession(session, Date.now());
    expect(res.alarms).toHaveLength(0);

    // 9:00 elapsed (1:00 remaining) -> warning fires
    vi.advanceTimersByTime(1 * SEC);
    res = reconcileSession(res.session, Date.now());
    expect(res.alarms.some((a) => a.kind === 'leaf-warning')).toBe(true);
    session = res.session;

    // 9:05 elapsed -> warning must NOT fire again
    vi.advanceTimersByTime(5 * SEC);
    res = reconcileSession(session, Date.now());
    expect(res.alarms.filter((a) => a.kind === 'leaf-warning')).toHaveLength(0);
  });

  it('10 & 14. automatically transitions between sections and fires final completion alarm exactly once', () => {
    const tpl = makePresentationTemplate();
    let session = createRuntimeSession(tpl, Date.now());
    session = startSession(session, Date.now());

    // Finish Introduction (10m)
    vi.advanceTimersByTime(10 * MIN);
    let res = reconcileSession(session, Date.now());
    session = res.session;
    expect(session.status).toBe('RUNNING');
    expect(session.currentIndex).toBe(1);
    expect(session.sections[session.currentIndex].name).toBe('Main Topic');

    // Finish Main Topic (5m)
    vi.advanceTimersByTime(5 * MIN);
    res = reconcileSession(session, Date.now());
    session = res.session;
    expect(session.status).toBe('RUNNING');
    expect(session.currentIndex).toBe(2);
    expect(session.sections[session.currentIndex].name).toBe('Conclusion');

    // Finish Conclusion (5m) -> COMPLETED with final completion alarm
    vi.advanceTimersByTime(5 * MIN);
    res = reconcileSession(session, Date.now());
    session = res.session;
    expect(session.status).toBe('COMPLETED');
    expect(res.alarms.filter((a) => a.kind === 'final-completion')).toHaveLength(1);
    expect(res.primaryAlarm?.kind).toBe('final-completion');

    // Reconciling again after completion does not re-fire final alarm
    vi.advanceTimersByTime(5 * SEC);
    const after = reconcileSession(session, Date.now());
    expect(after.alarms).toHaveLength(0);
  });

  it('11. pause and resume preserve remaining duration accurately', () => {
    const tpl = makePresentationTemplate();
    let session = createRuntimeSession(tpl, Date.now());
    session = startSession(session, Date.now());

    // Run 3 minutes into 10-minute section -> 7 minutes left
    vi.advanceTimersByTime(3 * MIN);
    session = pauseSession(session, Date.now());
    expect(session.status).toBe('PAUSED');
    expect(session.pausedRemainingMs).toBe(7 * MIN);

    // Wait 15 minutes while paused -> remaining must NOT decrease
    vi.advanceTimersByTime(15 * MIN);
    const snapPaused = computeSnapshot(session, Date.now());
    expect(snapPaused.sectionRemainingMs).toBe(7 * MIN);

    // Resume -> deadline should be now + 7 minutes
    session = resumeSession(session, Date.now());
    expect(session.status).toBe('RUNNING');
    const snapResumed = computeSnapshot(session, Date.now());
    expect(snapResumed.sectionRemainingMs).toBe(7 * MIN);
  });

  it('12 & 13. reconciles browser inactivity across multiple expired section boundaries without alarm bursts', () => {
    const tpl = makePresentationTemplate();
    let session = createRuntimeSession(tpl, Date.now());
    session = startSession(session, Date.now());

    // Jump 16 minutes ahead (passes Section 1 [10m] and Section 2 [5m], lands 1m into Section 3 [5m])
    vi.advanceTimersByTime(16 * MIN);
    const res = reconcileSession(session, Date.now());
    expect(res.session.status).toBe('RUNNING');
    expect(res.session.currentIndex).toBe(2);
    // Should NOT replay a burst of outdated historical alarms
    expect(res.alarms).toHaveLength(0);

    const snap = computeSnapshot(res.session, Date.now());
    expect(snap.sectionRemainingMs).toBe(4 * MIN);
  });

  it('17. triggers parent-level alarms at the correct group-level threshold', () => {
    const parentAlarm: AlarmConfig = {
      ...DEFAULT_ALARM,
      warningEnabled: true,
      warningBeforeMs: 60 * SEC,
      warningSound: 'gentle-notification',
      completionEnabled: false,
    };
    const silentLeaf: AlarmConfig = {
      ...DEFAULT_ALARM,
      warningEnabled: false,
      completionEnabled: false,
    };

    // 10-minute parent containing four 2.5-minute children
    const group = createGroup(
      'Group A',
      [
        createLeaf('A.1', 150 * SEC, silentLeaf),
        createLeaf('A.2', 150 * SEC, silentLeaf),
        createLeaf('A.3', 150 * SEC, silentLeaf),
        createLeaf('A.4', 150 * SEC, silentLeaf),
      ],
      parentAlarm,
    );
    const tpl = createTemplate({
      name: 'Parent Alarm Test',
      root: createGroup('Root', [group, createLeaf('Final', 5 * MIN, silentLeaf)]),
    });

    let session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    // Advance through A.1, A.2, A.3 (7m30s total) + 1m29s into A.4 = 8m59s (1m01s left in Group A)
    vi.advanceTimersByTime(150 * SEC);
    session = reconcileSession(session, Date.now()).session;
    vi.advanceTimersByTime(150 * SEC);
    session = reconcileSession(session, Date.now()).session;
    vi.advanceTimersByTime(150 * SEC);
    session = reconcileSession(session, Date.now()).session;
    vi.advanceTimersByTime(89 * SEC);
    let res = reconcileSession(session, Date.now());
    expect(res.alarms.filter((a) => a.kind === 'parent-warning')).toHaveLength(0);

    // 1 more second -> 9:00 elapsed (60s left in Group A) -> parent warning triggers!
    vi.advanceTimersByTime(1 * SEC);
    res = reconcileSession(res.session, Date.now());
    expect(res.alarms.some((a) => a.kind === 'parent-warning')).toBe(true);
  });

  it('19. runtime recovery does not replay expired alarms when reopening after completion', () => {
    const tpl = makePresentationTemplate();
    const session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    // Simulate app closed for 25 minutes (entire 20m timer expired while closed)
    vi.advanceTimersByTime(25 * MIN);
    const recovered = reconcileSession(session, Date.now(), { suppressExpiredAlarms: true });
    expect(recovered.session.status).toBe('COMPLETED');
    expect(recovered.alarms).toHaveLength(0);
  });

  it('handles skipping final section and returning to previous section cleanly', () => {
    const tpl = makePresentationTemplate();
    let session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    session = skipSection(session, Date.now()).session;
    expect(session.currentIndex).toBe(1);
    expect(session.skippedIndices).toEqual([0]);

    session = skipSection(session, Date.now()).session;
    session = skipSection(session, Date.now()).session;
    expect(session.status).toBe('COMPLETED');
    expect(session.skippedIndices).toEqual([0, 1, 2]);

    // Go back to previous section from COMPLETED -> restarts last section
    session = previousSection(session, Date.now());
    expect(session.currentIndex).toBe(2);
    expect(session.status).toBe('PAUSED');
    expect(session.pausedRemainingMs).toBe(5 * MIN);
  });
});
