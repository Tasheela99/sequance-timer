import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import {
  computeSnapshot,
  pauseSession,
  previousSection,
  reconcileSession,
  resetSession,
  restartSession,
  resumeSession,
  skipSection,
  startSession,
  stopSession,
  type AlarmEvent,
  type RuntimeSession,
  type RuntimeSnapshot,
} from '../features/timer-player/engine/timerEngine';
import { audioService } from '../services/audio.service';
import { wakeLockService } from '../services/wake-lock.service';

export interface UseTimerRuntimeResult {
  session: RuntimeSession | null;
  snapshot: RuntimeSnapshot | null;
  lastAlarm: AlarmEvent | null;
  audioWarning: string | null;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  start: () => void;
  pause: () => void;
  resume: () => void;
  togglePlayPause: () => void;
  reset: () => void;
  restart: () => void;
  stop: () => void;
  skip: () => void;
  previous: () => void;
}

export function useTimerRuntime(): UseTimerRuntimeResult {
  const { state, setSession, notify } = useApp();
  const { session, settings } = state;

  const [nowEpochMs, setNowEpochMs] = useState<number>(() => Date.now());
  const [lastAlarm, setLastAlarm] = useState<AlarmEvent | null>(null);
  const [audioWarning, setAudioWarning] = useState<string | null>(() =>
    audioService.isSupported() ? null : 'Web Audio API is unavailable in this browser; alarms will be silent.',
  );
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);

  const sessionRef = useRef<RuntimeSession | null>(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const triggerAlarm = useCallback(
    (alarm: AlarmEvent) => {
      setLastAlarm(alarm);
      const currentSettings = settingsRef.current;
      const effectiveVolume = Math.max(0, Math.min(1, alarm.volume * currentSettings.volume));
      void audioService.play(alarm.sound, effectiveVolume, currentSettings.muted).then((ok) => {
        if (!ok && !currentSettings.muted) {
          setAudioWarning('Browser blocked audio playback. Click or tap anywhere on the page to enable alarm sounds.');
        } else {
          setAudioWarning(null);
        }
      });
    },
    [],
  );

  const tick = useCallback(() => {
    const current = sessionRef.current;
    const now = Date.now();
    setNowEpochMs(now);
    if (!current || current.status !== 'RUNNING') return;

    const result = reconcileSession(current, now);
    if (result.changed) {
      sessionRef.current = result.session;
      setSession(result.session);
    }
    if (result.primaryAlarm) {
      triggerAlarm(result.primaryAlarm);
    }
  }, [setSession, triggerAlarm]);

  // Scheduled tick + visibilitychange reconciliation
  const isRunning = session?.status === 'RUNNING';
  useEffect(() => {
    if (!isRunning) return;

    const intervalId = window.setInterval(tick, 100);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isRunning, tick]);

  // Screen Wake Lock lifecycle
  const keepAwake = settings.keepAwake;
  useEffect(() => {
    let disposed = false;

    const syncWakeLock = async () => {
      if (isRunning && keepAwake) {
        const acquired = await wakeLockService.acquire();
        if (!disposed) setWakeLockActive(acquired);
      } else {
        await wakeLockService.release();
        if (!disposed) setWakeLockActive(false);
      }
    };

    void syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isRunning && keepAwake) {
        void wakeLockService.acquire().then((acquired) => {
          if (!disposed) setWakeLockActive(acquired);
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void wakeLockService.release();
    };
  }, [isRunning, keepAwake]);

  const ensureAudioUnlocked = useCallback(() => {
    if (!audioService.isSupported()) return;
    void audioService.unlock().then((ok) => {
      if (ok) setAudioWarning(null);
    });
  }, []);

  const start = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    ensureAudioUnlocked();
    const now = Date.now();
    const next = startSession(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [ensureAudioUnlocked, setSession]);

  const pause = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const next = pauseSession(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [setSession]);

  const resume = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    ensureAudioUnlocked();
    const now = Date.now();
    const next = resumeSession(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [ensureAudioUnlocked, setSession]);

  const togglePlayPause = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    if (current.status === 'RUNNING') {
      pause();
    } else if (current.status === 'PAUSED') {
      resume();
    } else {
      start();
    }
  }, [pause, resume, start]);

  const reset = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const next = resetSession(current, now);
    setNowEpochMs(now);
    setLastAlarm(null);
    setSession(next);
  }, [setSession]);

  const restart = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    ensureAudioUnlocked();
    const now = Date.now();
    const next = restartSession(current, now);
    setNowEpochMs(now);
    setLastAlarm(null);
    setSession(next);
    notify('Timer restarted', 'info');
  }, [ensureAudioUnlocked, notify, setSession]);

  const stop = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const next = stopSession(current, now);
    setNowEpochMs(now);
    setLastAlarm(null);
    setSession(next);
    notify('Timer stopped', 'info');
  }, [notify, setSession]);

  const skip = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const { session: next } = skipSection(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [setSession]);

  const previous = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const next = previousSection(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [setSession]);

  const snapshot = useMemo(() => {
    if (!session) return null;
    return computeSnapshot(session, nowEpochMs);
  }, [session, nowEpochMs]);

  return {
    session,
    snapshot,
    lastAlarm,
    audioWarning,
    wakeLockSupported: wakeLockService.isSupported(),
    wakeLockActive,
    start,
    pause,
    resume,
    togglePlayPause,
    reset,
    restart,
    stop,
    skip,
    previous,
  };
}
