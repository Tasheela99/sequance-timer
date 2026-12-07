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
    audioService.isSupported() ? null : 'Audio playback is unavailable in this browser; alarms will be silent.',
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

  // Preload all local WAV assets on mount to minimize playback latency
  useEffect(() => {
    void audioService.preloadAll();
    return () => {
      audioService.stopAll();
    };
  }, []);

  // Immediately silence any active audio when user mutes
  useEffect(() => {
    if (settings.muted) {
      audioService.stopAll();
    }
  }, [settings.muted]);

  const triggerAlarm = useCallback((alarm: AlarmEvent) => {
    const currentSettings = settingsRef.current;

    if (alarm.kind === 'countdown-tick') {
      if (!currentSettings.countdownEnabled) return;
      const countdownVol = Math.max(0, Math.min(1, currentSettings.countdownVolume * currentSettings.volume));
      void audioService.playCue(alarm.cue, countdownVol, currentSettings.muted).then((ok) => {
        if (!ok && !currentSettings.muted) {
          setAudioWarning('Browser blocked audio playback. Click or tap anywhere on the page to enable alarm sounds.');
        } else {
          setAudioWarning(null);
        }
      });
      return;
    }

    setLastAlarm(alarm);

    const categoryVolume =
      alarm.kind === 'leaf-warning' || alarm.kind === 'parent-warning' || alarm.kind === 'custom-warning'
        ? currentSettings.warningVolume
        : currentSettings.completionVolume;

    const effectiveVolume = Math.max(0, Math.min(1, alarm.volume * categoryVolume * currentSettings.volume));
    void audioService.playCue(alarm.cue, effectiveVolume, currentSettings.muted).then((ok) => {
      if (!ok && !currentSettings.muted) {
        setAudioWarning('Browser blocked audio playback. Click or tap anywhere on the page to enable alarm sounds.');
      } else {
        setAudioWarning(null);
      }
    });
  }, []);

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
      if (ok) {
        setAudioWarning(null);
        void audioService.preloadAll();
      }
    });
  }, []);

  const playTimerStartedSound = useCallback(() => {
    const currentSettings = settingsRef.current;
    const effectiveVolume = Math.max(0, Math.min(1, currentSettings.completionVolume * currentSettings.volume));
    void audioService.playCue('timer-started', effectiveVolume, currentSettings.muted).then((ok) => {
      if (!ok && !currentSettings.muted) {
        setAudioWarning('Browser blocked audio playback. Click or tap anywhere on the page to enable alarm sounds.');
      } else {
        setAudioWarning(null);
      }
    });
  }, []);

  const start = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const isFreshStart = current.status === 'IDLE' || current.status === 'COMPLETED';
    ensureAudioUnlocked();
    const now = Date.now();
    const next = startSession(current, now);
    setNowEpochMs(now);
    setSession(next);
    if (isFreshStart) {
      playTimerStartedSound();
    }
  }, [ensureAudioUnlocked, playTimerStartedSound, setSession]);

  const pause = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    audioService.stopAll();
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
    audioService.stopAll();
    const now = Date.now();
    const next = resetSession(current, now);
    setNowEpochMs(now);
    setLastAlarm(null);
    setSession(next);
  }, [setSession]);

  const restart = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    audioService.stopAll();
    ensureAudioUnlocked();
    const now = Date.now();
    const next = restartSession(current, now);
    setNowEpochMs(now);
    setLastAlarm(null);
    setSession(next);
    playTimerStartedSound();
    notify('Timer restarted', 'info');
  }, [ensureAudioUnlocked, notify, playTimerStartedSound, setSession]);

  const stop = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    audioService.stopAll();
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
    audioService.stopAll();
    const now = Date.now();
    const { session: next } = skipSection(current, now);
    setNowEpochMs(now);
    setSession(next);
  }, [setSession]);

  const previous = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    audioService.stopAll();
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
