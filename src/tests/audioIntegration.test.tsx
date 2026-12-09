import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ALARM, PRELOAD_SOUND_CUES, SOUND_CUE_FILES } from '../constants/alarms';
import { AppProvider, useApp } from '../contexts/AppContext';
import {
  computeSnapshot,
  createRuntimeSession,
  previousSection,
  reconcileSession,
  startSession,
} from '../features/timer-player/engine/timerEngine';
import { useTimerRuntime } from '../hooks/useTimerRuntime';
import { createGroup, createLeaf, createTemplate } from '../models/factory';
import { audioService } from '../services/audio.service';
import { validateTemplate } from '../utils/validation.utils';

const SEC = 1_000;
const MIN = 60_000;

function makeTwoSectionTemplate() {
  return createTemplate({
    name: 'Audio Test Timer',
    root: createGroup('Audio Test Timer', [
      createLeaf('Part 1', 2 * MIN, {
        ...DEFAULT_ALARM,
        warningEnabled: true,
        warningBeforeMs: 60 * SEC,
        completionEnabled: true,
      }),
      createLeaf('Part 2', 2 * MIN, {
        ...DEFAULT_ALARM,
        warningEnabled: true,
        warningBeforeMs: 60 * SEC,
        completionEnabled: true,
      }),
    ]),
    finalAlarmEnabled: true,
    finalAlarmSound: 'completion-melody',
  });
}

describe('Custom WAV Audio Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('maps all 14 individual sound assets including warning_bell.mpeg and end_bell.mpeg', () => {
    expect(PRELOAD_SOUND_CUES).toHaveLength(14);
    expect(SOUND_CUE_FILES['timer-started']).toBe('sounds/timer-started.wav');
    expect(SOUND_CUE_FILES.warning).toBe('sounds/warning_bell.mpeg');
    expect(SOUND_CUE_FILES['section-completed']).toBe('sounds/section-completed.wav');
    expect(SOUND_CUE_FILES['timer-completed']).toBe('sounds/end_bell.mpeg');
    expect(SOUND_CUE_FILES['countdown-10']).toBe('sounds/countdown-10.wav');
    expect(SOUND_CUE_FILES['countdown-01']).toBe('sounds/countdown-01.wav');
    expect(Object.values(SOUND_CUE_FILES)).not.toContain('sounds/countdown-10-seconds.wav');
  });

  it('emits warning.wav at 60s, individual countdown-10..01, section-completed.wav on non-final, and only timer-completed.wav at final boundary', () => {
    const tpl = makeTwoSectionTemplate();
    let session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    // 1:00 elapsed (60s left) -> warning.wav
    vi.advanceTimersByTime(60 * SEC);
    let res = reconcileSession(session, Date.now());
    session = res.session;
    expect(res.primaryAlarm?.cue).toBe('warning');

    // Advance to 10s remaining -> step 1 second at a time down to 1s remaining
    vi.advanceTimersByTime(50 * SEC);
    const countdownCues: string[] = [];
    for (let expected = 10; expected >= 1; expected -= 1) {
      res = reconcileSession(session, Date.now());
      session = res.session;
      expect(res.primaryAlarm?.kind).toBe('countdown-tick');
      if (res.primaryAlarm) countdownCues.push(res.primaryAlarm.cue);

      // Re-ticking 200ms later inside the same second must NOT duplicate the cue
      vi.advanceTimersByTime(200);
      const dupCheck = reconcileSession(session, Date.now());
      expect(dupCheck.alarms).toHaveLength(0);
      session = dupCheck.session;

      vi.advanceTimersByTime(800);
    }

    expect(countdownCues).toEqual([
      'countdown-10',
      'countdown-09',
      'countdown-08',
      'countdown-07',
      'countdown-06',
      'countdown-05',
      'countdown-04',
      'countdown-03',
      'countdown-02',
      'countdown-01',
    ]);

    // Section 1 completes at 2:00 -> section-completed.wav and auto-transitions to Section 2
    res = reconcileSession(session, Date.now());
    session = res.session;
    expect(res.primaryAlarm?.cue).toBe('section-completed');
    expect(session.currentIndex).toBe(1);
    expect(session.status).toBe('RUNNING');

    // Finish Section 2 (final section) -> ONLY timer-completed.wav, never section-completed.wav
    vi.advanceTimersByTime(119 * SEC);
    session = reconcileSession(session, Date.now()).session;
    vi.advanceTimersByTime(1 * SEC);
    res = reconcileSession(session, Date.now());
    expect(res.session.status).toBe('COMPLETED');
    expect(res.alarms.map((a) => a.cue)).toEqual(['timer-completed']);
    expect(res.primaryAlarm?.cue).toBe('timer-completed');
  });

  it('does not replay missed countdown sounds after browser inactivity or recovery, and resets them on previous section', () => {
    const tpl = makeTwoSectionTemplate();
    let session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    // Jump straight from 2:00 left to 3.5s left (inactivity skipped 10..4)
    vi.advanceTimersByTime(116_500);
    const res = reconcileSession(session, Date.now());
    session = res.session;
    // Missed ticks 10..5 are marked fired without replaying; 4s was entered 500ms ago (within grace)
    expect(res.alarms.filter((a) => a.kind === 'countdown-tick')).toHaveLength(1);
    expect(res.primaryAlarm?.cue).toBe('countdown-04');

    // Recovery with suppressExpiredAlarms: true emits zero cues
    vi.advanceTimersByTime(2 * SEC);
    const recovered = reconcileSession(session, Date.now(), { suppressExpiredAlarms: true });
    expect(recovered.alarms).toHaveLength(0);

    // Going back to previous section clears countdown fired flags for section 0
    const rewound = previousSection(recovered.session, Date.now());
    expect(rewound.firedEventIds.some((id) => id.startsWith('countdown:0:'))).toBe(false);
  });

  it('plays timer-started on start, stops active audio on pause/reset/stop, and respects countdownEnabled and category volumes', () => {
    const playCueSpy = vi.spyOn(audioService, 'playCue').mockResolvedValue(true);
    const stopAllSpy = vi.spyOn(audioService, 'stopAll').mockImplementation(() => {});
    vi.spyOn(audioService, 'unlock').mockResolvedValue(true);
    vi.spyOn(audioService, 'preloadAll').mockResolvedValue();

    const wrapper = ({ children }: { children: ReactNode }) => <AppProvider>{children}</AppProvider>;

    const { result } = renderHook(
      () => {
        const app = useApp();
        const runtime = useTimerRuntime();
        return { app, runtime };
      },
      { wrapper },
    );

    const tpl = makeTwoSectionTemplate();

    act(() => {
      result.current.app.updateSettings({
        volume: 0.8,
        warningVolume: 0.5,
        countdownVolume: 0.25,
        completionVolume: 1,
        countdownEnabled: true,
      });
      result.current.app.loadTemplateIntoPlayer(tpl);
    });

    // Start plays timer-started.wav at completionVolume * masterVolume (1 * 0.8 = 0.8)
    act(() => {
      result.current.runtime.start();
    });
    expect(playCueSpy).toHaveBeenCalledWith('timer-started', 0.8, false);

    // Pause stops active audio immediately
    act(() => {
      result.current.runtime.pause();
    });
    expect(stopAllSpy).toHaveBeenCalled();

    // Resume does NOT replay timer-started.wav
    playCueSpy.mockClear();
    act(() => {
      result.current.runtime.resume();
    });
    expect(playCueSpy).not.toHaveBeenCalledWith('timer-started', expect.anything(), expect.anything());

    // Advance 60s -> warning_bell.mpeg at warningVolume * masterVolume (0.5 * 0.8 = 0.4) for configured 5s
    act(() => {
      vi.advanceTimersByTime(60 * SEC);
    });
    expect(playCueSpy).toHaveBeenCalledWith('warning', 0.4, false, 5);

    // Disable countdown -> advancing into final 10s must NOT play countdown-10.wav
    playCueSpy.mockClear();
    act(() => {
      result.current.app.updateSettings({ countdownEnabled: false });
    });
    act(() => {
      vi.advanceTimersByTime(50 * SEC);
    });
    expect(playCueSpy).not.toHaveBeenCalledWith('countdown-10', expect.anything(), expect.anything());

    // Stop calls stopAll()
    stopAllSpy.mockClear();
    act(() => {
      result.current.runtime.stop();
    });
    expect(stopAllSpy).toHaveBeenCalled();
  });

  it('triggers custom main-timer warnings at 4th and 9th minute of a 10-minute session and enforces max 4', () => {
    const tpl = createTemplate({
      name: '10-Minute Session',
      root: createLeaf('10-Minute Session', 10 * MIN, {
        ...DEFAULT_ALARM,
        warningEnabled: false,
      }),
      customWarnings: [
        { id: 'w1', atElapsedMs: 4 * MIN, label: '4th Minute Check', enabled: true },
        { id: 'w2', atElapsedMs: 9 * MIN, label: '9th Minute Check', enabled: true },
      ],
    });

    expect(validateTemplate(tpl)).toHaveLength(0);

    let session = startSession(createRuntimeSession(tpl, Date.now()), Date.now());

    // At 0:00 -> nextWarningInMs should be 4 minutes
    expect(computeSnapshot(session, Date.now()).nextWarningInMs).toBe(4 * MIN);

    // 3:59 elapsed -> no warning yet
    vi.advanceTimersByTime(3 * MIN + 59 * SEC);
    let res = reconcileSession(session, Date.now());
    expect(res.alarms).toHaveLength(0);

    // 4:00 elapsed -> 4th-minute custom warning triggers once
    vi.advanceTimersByTime(1 * SEC);
    res = reconcileSession(res.session, Date.now());
    session = res.session;
    expect(res.primaryAlarm?.kind).toBe('custom-warning');
    expect(res.primaryAlarm?.cue).toBe('warning');
    expect(res.primaryAlarm?.label).toBe('4th Minute Check');

    // 4:05 elapsed -> does not fire again; nextWarningInMs points to 9th minute (4m55s away)
    vi.advanceTimersByTime(5 * SEC);
    res = reconcileSession(session, Date.now());
    expect(res.alarms).toHaveLength(0);
    expect(computeSnapshot(res.session, Date.now()).nextWarningInMs).toBe(4 * MIN + 55 * SEC);

    // 9:00 elapsed -> 9th-minute custom warning triggers once
    vi.advanceTimersByTime(4 * MIN + 55 * SEC);
    res = reconcileSession(res.session, Date.now());
    expect(res.primaryAlarm?.kind).toBe('custom-warning');
    expect(res.primaryAlarm?.cue).toBe('warning');
    expect(res.primaryAlarm?.label).toBe('9th Minute Check');

    // More than 4 custom warnings is rejected by validation
    const tooMany = createTemplate({
      name: 'Too Many Warnings',
      root: createLeaf('10-Minute Session', 10 * MIN, DEFAULT_ALARM),
      customWarnings: [
        { id: '1', atElapsedMs: 1 * MIN, enabled: true },
        { id: '2', atElapsedMs: 2 * MIN, enabled: true },
        { id: '3', atElapsedMs: 3 * MIN, enabled: true },
        { id: '4', atElapsedMs: 4 * MIN, enabled: true },
        { id: '5', atElapsedMs: 5 * MIN, enabled: true },
      ],
    });
    expect(validateTemplate(tooMany).some((i) => i.message.includes('4'))).toBe(true);
  });
});
