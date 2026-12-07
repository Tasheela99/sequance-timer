import { countdownCueForSecond } from '../../../constants/alarms';
import {
  SCHEMA_VERSION,
  type AlarmSoundId,
  type ExecutableSection,
  type ParentWindow,
  type RuntimeStatus,
  type SoundCueId,
  type TimerTemplate,
} from '../../../models/types';
import { formatDuration } from '../../../utils/duration.utils';
import { compileTimer, leafDurationSum } from '../../../utils/sequence.utils';

export type AlarmEventKind =
  | 'countdown-tick'
  | 'leaf-warning'
  | 'custom-warning'
  | 'leaf-completion'
  | 'parent-warning'
  | 'parent-completion'
  | 'final-completion';

export interface AlarmEvent {
  id: string;
  kind: AlarmEventKind;
  priority: number;
  sound: AlarmSoundId;
  cue: SoundCueId;
  volume: number;
  label: string;
  sectionIndex: number;
  countdownSecond?: number;
  warningLevel?: 1 | 2 | 3 | 4;
  warningFraction?: number;
}

export interface RuntimeSession {
  version: number;
  template: TimerTemplate;
  sections: ExecutableSection[];
  parents: ParentWindow[];
  status: RuntimeStatus;
  currentIndex: number;
  sectionDeadlineEpochMs: number | null;
  pausedRemainingMs: number;
  skippedIndices: number[];
  firedEventIds: string[];
  startedAtEpochMs: number | null;
  updatedAtEpochMs: number;
}

export type PlayerVisualState = 'normal' | 'warning' | 'critical' | 'completed' | 'paused';

export interface RuntimeSnapshot {
  status: RuntimeStatus;
  currentSection: ExecutableSection | null;
  nextSection: ExecutableSection | null;
  currentIndex: number;
  totalSections: number;
  sectionRemainingMs: number;
  sectionElapsedMs: number;
  sectionProgress: number;
  totalDurationMs: number;
  totalRemainingMs: number;
  totalElapsedMs: number;
  overallProgress: number;
  visualState: PlayerVisualState;
  nextWarningInMs: number | null;
  activeParentIds: string[];
}

export interface ReconcileOptions {
  /**
   * When true (e.g. recovering a persisted session after page reload or reopen),
   * historical alarms that expired while away are recorded as fired without replaying.
   */
  suppressExpiredAlarms?: boolean;
}

export interface ReconcileResult {
  session: RuntimeSession;
  alarms: AlarmEvent[];
  primaryAlarm: AlarmEvent | null;
  changed: boolean;
}

const INACTIVITY_GRACE_MS = 5_000;
const COUNTDOWN_TICK_GRACE_MS = 850;

export function createRuntimeSession(template: TimerTemplate, nowEpochMs: number = Date.now()): RuntimeSession {
  const { sections, parents } = compileTimer(template.root);
  const firstDuration = sections[0]?.durationMs ?? 0;
  return {
    version: SCHEMA_VERSION,
    template,
    sections,
    parents,
    status: sections.length === 0 ? 'COMPLETED' : 'IDLE',
    currentIndex: 0,
    sectionDeadlineEpochMs: null,
    pausedRemainingMs: firstDuration,
    skippedIndices: [],
    firedEventIds: [],
    startedAtEpochMs: null,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function startSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  if (session.sections.length === 0) {
    return { ...session, status: 'COMPLETED', sectionDeadlineEpochMs: null, updatedAtEpochMs: nowEpochMs };
  }
  if (session.status === 'RUNNING') return session;
  if (session.status === 'COMPLETED') {
    return restartSession(session, nowEpochMs);
  }
  const remaining =
    session.pausedRemainingMs > 0
      ? session.pausedRemainingMs
      : (session.sections[session.currentIndex]?.durationMs ?? 0);
  return {
    ...session,
    status: 'RUNNING',
    sectionDeadlineEpochMs: nowEpochMs + remaining,
    pausedRemainingMs: remaining,
    startedAtEpochMs: session.startedAtEpochMs ?? nowEpochMs,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function pauseSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  if (session.status !== 'RUNNING' || session.sectionDeadlineEpochMs === null) {
    return session;
  }
  const reconciled = reconcileSession(session, nowEpochMs);
  if (reconciled.session.status !== 'RUNNING' || reconciled.session.sectionDeadlineEpochMs === null) {
    return reconciled.session;
  }
  const remaining = Math.max(0, reconciled.session.sectionDeadlineEpochMs - nowEpochMs);
  return {
    ...reconciled.session,
    status: 'PAUSED',
    sectionDeadlineEpochMs: null,
    pausedRemainingMs: remaining,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function resumeSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  if (session.status !== 'PAUSED') return session;
  const remaining = Math.max(1, session.pausedRemainingMs);
  return {
    ...session,
    status: 'RUNNING',
    sectionDeadlineEpochMs: nowEpochMs + remaining,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function resetSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  const firstDuration = session.sections[0]?.durationMs ?? 0;
  return {
    ...session,
    status: session.sections.length === 0 ? 'COMPLETED' : 'IDLE',
    currentIndex: 0,
    sectionDeadlineEpochMs: null,
    pausedRemainingMs: firstDuration,
    skippedIndices: [],
    firedEventIds: [],
    startedAtEpochMs: null,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function stopSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  return resetSession(session, nowEpochMs);
}

export function restartSession(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  const reset = resetSession(session, nowEpochMs);
  return startSession(reset, nowEpochMs);
}

export function skipSection(
  session: RuntimeSession,
  nowEpochMs: number = Date.now(),
): { session: RuntimeSession; alarms: AlarmEvent[] } {
  if (session.status === 'COMPLETED' || session.sections.length === 0) {
    return { session, alarms: [] };
  }
  const skipped = session.skippedIndices.includes(session.currentIndex)
    ? session.skippedIndices
    : [...session.skippedIndices, session.currentIndex];
  const fired = new Set(session.firedEventIds);
  fired.add(leafWarningId(session.currentIndex));
  fired.add(leafCompletionId(session.currentIndex));
  markCountdownFired(fired, session.currentIndex, 10, 1);

  const nextIndex = session.currentIndex + 1;
  if (nextIndex >= session.sections.length) {
    return {
      session: {
        ...session,
        status: 'COMPLETED',
        currentIndex: session.sections.length,
        sectionDeadlineEpochMs: null,
        pausedRemainingMs: 0,
        skippedIndices: skipped,
        firedEventIds: Array.from(fired),
        updatedAtEpochMs: nowEpochMs,
      },
      alarms: [],
    };
  }

  const nextDuration = session.sections[nextIndex].durationMs;
  const isRunning = session.status === 'RUNNING';
  return {
    session: {
      ...session,
      currentIndex: nextIndex,
      sectionDeadlineEpochMs: isRunning ? nowEpochMs + nextDuration : null,
      pausedRemainingMs: nextDuration,
      skippedIndices: skipped,
      firedEventIds: Array.from(fired),
      updatedAtEpochMs: nowEpochMs,
    },
    alarms: [],
  };
}

export function previousSection(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSession {
  if (session.sections.length === 0) return session;
  let targetIndex: number;
  if (session.status === 'COMPLETED') {
    targetIndex = session.sections.length - 1;
  } else if (session.currentIndex > 0) {
    targetIndex = session.currentIndex - 1;
  } else {
    targetIndex = 0;
  }

  const targetDuration = session.sections[targetIndex].durationMs;
  const skippedIndices = session.skippedIndices.filter((index) => index < targetIndex);
  const affectedParentIds = new Set(
    session.parents.filter((parent) => parent.leafEnd > targetIndex).map((parent) => parent.id),
  );
  const elapsedBeforeTarget = remainingInRange(session.sections, 0, targetIndex);
  const affectedCustomWarningIds = new Set(
    (session.template.customWarnings ?? [])
      .filter((marker) => marker.atElapsedMs >= elapsedBeforeTarget)
      .map((marker) => marker.id),
  );
  const firedEventIds = session.firedEventIds.filter((eventId) => {
    if (eventId === FINAL_COMPLETION_ID) return false;
    const leafMatch = /^leaf-(?:warn|done):(\d+)$/.exec(eventId);
    if (leafMatch) {
      return Number(leafMatch[1]) < targetIndex;
    }
    const countdownMatch = /^countdown:(\d+):\d+$/.exec(eventId);
    if (countdownMatch) {
      return Number(countdownMatch[1]) < targetIndex;
    }
    const parentMatch = /^parent-(?:warn|done):(.+)$/.exec(eventId);
    if (parentMatch) {
      return !affectedParentIds.has(parentMatch[1]);
    }
    const customWarnMatch = /^custom-warn:(.+)$/.exec(eventId);
    if (customWarnMatch) {
      return !affectedCustomWarningIds.has(customWarnMatch[1]);
    }
    return true;
  });

  const nextStatus: RuntimeStatus =
    session.status === 'RUNNING' ? 'RUNNING' : session.status === 'COMPLETED' ? 'PAUSED' : session.status;

  return {
    ...session,
    status: nextStatus,
    currentIndex: targetIndex,
    sectionDeadlineEpochMs: nextStatus === 'RUNNING' ? nowEpochMs + targetDuration : null,
    pausedRemainingMs: targetDuration,
    skippedIndices,
    firedEventIds,
    updatedAtEpochMs: nowEpochMs,
  };
}

export function reconcileSession(
  session: RuntimeSession,
  nowEpochMs: number = Date.now(),
  options: ReconcileOptions = {},
): ReconcileResult {
  if (session.status !== 'RUNNING' || session.sectionDeadlineEpochMs === null || session.sections.length === 0) {
    return { session, alarms: [], primaryAlarm: null, changed: false };
  }

  const suppressExpired = options.suppressExpiredAlarms === true;
  const fired = new Set(session.firedEventIds);
  const emitted: AlarmEvent[] = [];

  let currentIndex = session.currentIndex;
  let deadline = session.sectionDeadlineEpochMs;
  let status: RuntimeStatus = session.status;
  let pausedRemainingMs = session.pausedRemainingMs;
  let changed = false;

  // Advance across any expired section boundaries.
  while (status === 'RUNNING' && currentIndex < session.sections.length && nowEpochMs >= deadline) {
    const finishedIndex = currentIndex;
    const finishedSection = session.sections[finishedIndex];
    const nextIndex = finishedIndex + 1;
    const latenessMs = nowEpochMs - deadline;

    // Determine whether another boundary after this one has ALSO already elapsed (inactivity jump).
    const nextAlsoExpired =
      session.template.autoTransition &&
      nextIndex < session.sections.length &&
      nowEpochMs >= deadline + session.sections[nextIndex].durationMs;
    const isStaleBoundary = suppressExpired || nextAlsoExpired || latenessMs > INACTIVITY_GRACE_MS;

    // Mark the finished section's warning and countdown ticks as consumed so they never replay.
    fired.add(leafWarningId(finishedIndex));
    markCountdownFired(fired, finishedIndex, 10, 1);

    const isFinalSection = nextIndex >= session.sections.length;

    // Leaf completion alarm (non-final sections only)
    const leafDoneId = leafCompletionId(finishedIndex);
    if (!fired.has(leafDoneId)) {
      fired.add(leafDoneId);
      if (!isStaleBoundary && finishedSection.alarm.completionEnabled && !isFinalSection) {
        emitted.push({
          id: leafDoneId,
          kind: 'leaf-completion',
          priority: 3,
          sound: finishedSection.alarm.completionSound,
          cue: 'section-completed',
          volume: finishedSection.alarm.volume,
          label: `${finishedSection.name} complete`,
          sectionIndex: finishedIndex,
        });
      }
    }

    // Parent completion alarms for any parent group ending at finishedIndex (non-final only)
    for (const parent of session.parents) {
      if (parent.leafEnd - 1 !== finishedIndex) continue;
      fired.add(parentWarningId(parent.id));
      const pDoneId = parentCompletionId(parent.id);
      if (!fired.has(pDoneId)) {
        fired.add(pDoneId);
        if (!isStaleBoundary && parent.alarm.completionEnabled && !isFinalSection) {
          emitted.push({
            id: pDoneId,
            kind: 'parent-completion',
            priority: 4,
            sound: parent.alarm.completionSound,
            cue: 'section-completed',
            volume: parent.alarm.volume,
            label: `${parent.name} group complete`,
            sectionIndex: finishedIndex,
          });
        }
      }
    }

    changed = true;

    if (isFinalSection) {
      status = 'COMPLETED';
      currentIndex = session.sections.length;
      pausedRemainingMs = 0;
      if (!fired.has(FINAL_COMPLETION_ID)) {
        fired.add(FINAL_COMPLETION_ID);
        if (!isStaleBoundary && session.template.finalAlarmEnabled) {
          emitted.push({
            id: FINAL_COMPLETION_ID,
            kind: 'final-completion',
            priority: 5,
            sound: session.template.finalAlarmSound,
            cue: 'timer-completed',
            volume: session.template.defaultAlarm.volume,
            label: `${session.template.name} completed`,
            sectionIndex: finishedIndex,
          });
        }
      }
      break;
    }

    currentIndex = nextIndex;
    const nextSection = session.sections[nextIndex];
    if (session.template.autoTransition) {
      deadline = deadline + nextSection.durationMs;
      pausedRemainingMs = Math.max(0, deadline - nowEpochMs);
    } else {
      status = 'PAUSED';
      pausedRemainingMs = nextSection.durationMs;
      break;
    }
  }

  // If still running inside an active section, check leaf and parent warnings.
  if (status === 'RUNNING' && currentIndex < session.sections.length) {
    const activeSection = session.sections[currentIndex];
    const remainingMs = Math.max(0, deadline - nowEpochMs);

    // Leaf warning
    if (
      activeSection.alarm.warningEnabled &&
      activeSection.alarm.warningBeforeMs > 0 &&
      remainingMs <= activeSection.alarm.warningBeforeMs
    ) {
      const warnId = leafWarningId(currentIndex);
      if (!fired.has(warnId)) {
        fired.add(warnId);
        changed = true;
        const missedByMs = activeSection.alarm.warningBeforeMs - remainingMs;
        if (!suppressExpired && missedByMs <= INACTIVITY_GRACE_MS) {
          emitted.push({
            id: warnId,
            kind: 'leaf-warning',
            priority: 1,
            sound: activeSection.alarm.warningSound,
            cue: 'warning',
            volume: activeSection.alarm.volume,
            label: `${activeSection.name} warning`,
            sectionIndex: currentIndex,
          });
        }
      }
    }

    // Parent-level warnings for any ancestor group containing currentIndex
    for (const parent of session.parents) {
      if (currentIndex < parent.leafStart || currentIndex >= parent.leafEnd) continue;
      if (!parent.alarm.warningEnabled || parent.alarm.warningBeforeMs <= 0) continue;
      const parentRemainingMs = remainingMs + remainingInRange(session.sections, currentIndex + 1, parent.leafEnd);
      if (parentRemainingMs <= parent.alarm.warningBeforeMs) {
        const pWarnId = parentWarningId(parent.id);
        if (!fired.has(pWarnId)) {
          fired.add(pWarnId);
          changed = true;
          const missedByMs = parent.alarm.warningBeforeMs - parentRemainingMs;
          if (!suppressExpired && missedByMs <= INACTIVITY_GRACE_MS) {
            emitted.push({
              id: pWarnId,
              kind: 'parent-warning',
              priority: 2,
              sound: parent.alarm.warningSound,
              cue: 'warning',
              volume: parent.alarm.volume,
              label: `${parent.name} group warning`,
              sectionIndex: currentIndex,
            });
          }
        }
      }
    }

    // Custom main-timer warnings (elapsed-time markers across total timer duration)
    const customWarnings = session.template.customWarnings ?? [];
    if (customWarnings.length > 0) {
      const totalDurationMs = leafDurationSum(session.sections);
      const totalRemainingMs = remainingMs + remainingInRange(session.sections, currentIndex + 1, session.sections.length);
      const totalElapsedMs = Math.max(0, totalDurationMs - totalRemainingMs);
      const sortedEnabled = customWarnings
        .filter((m) => m.enabled && m.atElapsedMs > 0 && m.atElapsedMs < totalDurationMs)
        .sort((a, b) => a.atElapsedMs - b.atElapsedMs);

      for (let idx = 0; idx < sortedEnabled.length; idx += 1) {
        const marker = sortedEnabled[idx];
        if (totalElapsedMs < marker.atElapsedMs) continue;
        const cWarnId = customWarningId(marker.id);
        if (!fired.has(cWarnId)) {
          fired.add(cWarnId);
          changed = true;
          const missedByMs = totalElapsedMs - marker.atElapsedMs;
          if (!suppressExpired && missedByMs <= INACTIVITY_GRACE_MS) {
            const warningLevel = Math.min(4, idx + 1) as 1 | 2 | 3 | 4;
            const defaultMessages: Record<1 | 2 | 3 | 4, string> = {
              1: `Checkpoint 1 (${formatDuration(marker.atElapsedMs)}) — Stay on pace`,
              2: `Checkpoint 2 (${formatDuration(marker.atElapsedMs)}) — Keep moving smoothly`,
              3: `Warning (${formatDuration(marker.atElapsedMs)}) — Start wrapping up soon`,
              4: `Final warning (${formatDuration(marker.atElapsedMs)}) — Time is almost up!`,
            };
            emitted.push({
              id: cWarnId,
              kind: 'custom-warning',
              priority: 2,
              sound: session.template.defaultAlarm.warningSound,
              cue: 'warning',
              volume: session.template.defaultAlarm.volume,
              label: marker.label?.trim() || defaultMessages[warningLevel],
              sectionIndex: currentIndex,
              warningLevel,
              warningFraction: totalDurationMs > 0 ? marker.atElapsedMs / totalDurationMs : 0,
            });
          }
        }
      }
    }

    // Final 10-second individual countdown cues (countdown-10.wav .. countdown-01.wav)
    const remainingSec = Math.ceil(remainingMs / 1000);
    if (remainingSec >= 1 && remainingSec <= 10) {
      const tickId = countdownTickId(currentIndex, remainingSec);
      // Mark any earlier missed countdown seconds (10 down to remainingSec + 1) as consumed
      for (let s = 10; s > remainingSec; s -= 1) {
        const earlierId = countdownTickId(currentIndex, s);
        if (!fired.has(earlierId)) {
          fired.add(earlierId);
          changed = true;
        }
      }
      if (!fired.has(tickId)) {
        fired.add(tickId);
        changed = true;
        const cue = countdownCueForSecond(remainingSec);
        const latenessInSecMs = remainingSec * 1000 - remainingMs;
        if (cue && !suppressExpired && latenessInSecMs <= COUNTDOWN_TICK_GRACE_MS) {
          emitted.push({
            id: tickId,
            kind: 'countdown-tick',
            priority: 0,
            sound: activeSection.alarm.warningSound,
            cue,
            volume: 1,
            label: `${remainingSec}s remaining`,
            sectionIndex: currentIndex,
            countdownSecond: remainingSec,
          });
        }
      }
    }
  }

  const nextFired = Array.from(fired);
  const nextSession: RuntimeSession = changed
    ? {
        ...session,
        status,
        currentIndex,
        sectionDeadlineEpochMs: status === 'RUNNING' ? deadline : null,
        pausedRemainingMs,
        firedEventIds: nextFired,
        updatedAtEpochMs: nowEpochMs,
      }
    : session;

  const primaryAlarm = selectPrimaryAlarm(emitted);
  return {
    session: nextSession,
    alarms: emitted,
    primaryAlarm,
    changed,
  };
}

export function selectPrimaryAlarm(alarms: AlarmEvent[]): AlarmEvent | null {
  if (alarms.length === 0) return null;
  return alarms.reduce((best, candidate) => (candidate.priority > best.priority ? candidate : best));
}

export function computeSnapshot(session: RuntimeSession, nowEpochMs: number = Date.now()): RuntimeSnapshot {
  const totalDurationMs = leafDurationSum(session.sections);
  const totalSections = session.sections.length;

  if (session.status === 'COMPLETED' || session.currentIndex >= totalSections) {
    return {
      status: 'COMPLETED',
      currentSection: null,
      nextSection: null,
      currentIndex: totalSections,
      totalSections,
      sectionRemainingMs: 0,
      sectionElapsedMs: 0,
      sectionProgress: 1,
      totalDurationMs,
      totalRemainingMs: 0,
      totalElapsedMs: totalDurationMs,
      overallProgress: 1,
      visualState: 'completed',
      nextWarningInMs: null,
      activeParentIds: [],
    };
  }

  const currentSection = session.sections[session.currentIndex];
  const nextSection = session.sections[session.currentIndex + 1] ?? null;
  const rawRemaining =
    session.status === 'RUNNING' && session.sectionDeadlineEpochMs !== null
      ? Math.max(0, session.sectionDeadlineEpochMs - nowEpochMs)
      : Math.max(0, Math.min(currentSection.durationMs, session.pausedRemainingMs));

  const sectionRemainingMs = Math.min(currentSection.durationMs, rawRemaining);
  const sectionElapsedMs = Math.max(0, currentSection.durationMs - sectionRemainingMs);
  const sectionProgress = currentSection.durationMs > 0 ? sectionElapsedMs / currentSection.durationMs : 1;

  const futureMs = remainingInRange(session.sections, session.currentIndex + 1, totalSections);
  const totalRemainingMs = sectionRemainingMs + futureMs;
  const totalElapsedMs = Math.max(0, totalDurationMs - totalRemainingMs);
  const overallProgress = totalDurationMs > 0 ? totalElapsedMs / totalDurationMs : 1;

  let visualState: PlayerVisualState = 'normal';
  if (session.status === 'PAUSED') {
    visualState = 'paused';
  } else if (sectionRemainingMs <= 10_000) {
    visualState = 'critical';
  } else if (
    currentSection.alarm.warningEnabled &&
    currentSection.alarm.warningBeforeMs > 0 &&
    sectionRemainingMs <= currentSection.alarm.warningBeforeMs
  ) {
    visualState = 'warning';
  } else {
    // Also check if an active parent warning threshold is reached
    for (const parent of session.parents) {
      if (session.currentIndex < parent.leafStart || session.currentIndex >= parent.leafEnd) continue;
      if (!parent.alarm.warningEnabled || parent.alarm.warningBeforeMs <= 0) continue;
      const parentRem = sectionRemainingMs + remainingInRange(session.sections, session.currentIndex + 1, parent.leafEnd);
      if (parentRem <= parent.alarm.warningBeforeMs) {
        visualState = 'warning';
        break;
      }
    }
  }

  // Next warning time (milliseconds from now until next warning trigger)
  let nextWarningInMs: number | null = null;
  if (
    currentSection.alarm.warningEnabled &&
    currentSection.alarm.warningBeforeMs > 0 &&
    sectionRemainingMs > currentSection.alarm.warningBeforeMs
  ) {
    nextWarningInMs = sectionRemainingMs - currentSection.alarm.warningBeforeMs;
  }
  for (const parent of session.parents) {
    if (session.currentIndex < parent.leafStart || session.currentIndex >= parent.leafEnd) continue;
    if (!parent.alarm.warningEnabled || parent.alarm.warningBeforeMs <= 0) continue;
    const parentRem = sectionRemainingMs + remainingInRange(session.sections, session.currentIndex + 1, parent.leafEnd);
    if (parentRem > parent.alarm.warningBeforeMs) {
      const wait = parentRem - parent.alarm.warningBeforeMs;
      if (nextWarningInMs === null || wait < nextWarningInMs) {
        nextWarningInMs = wait;
      }
    }
  }
  for (const marker of session.template.customWarnings ?? []) {
    if (!marker.enabled || marker.atElapsedMs <= 0 || marker.atElapsedMs >= totalDurationMs) continue;
    if (marker.atElapsedMs > totalElapsedMs) {
      const wait = marker.atElapsedMs - totalElapsedMs;
      if (nextWarningInMs === null || wait < nextWarningInMs) {
        nextWarningInMs = wait;
      }
    }
  }

  return {
    status: session.status,
    currentSection,
    nextSection,
    currentIndex: session.currentIndex,
    totalSections,
    sectionRemainingMs,
    sectionElapsedMs,
    sectionProgress,
    totalDurationMs,
    totalRemainingMs,
    totalElapsedMs,
    overallProgress,
    visualState,
    nextWarningInMs,
    activeParentIds: currentSection.ancestorIds,
  };
}

function remainingInRange(sections: ExecutableSection[], startIndex: number, endExclusive: number): number {
  let sum = 0;
  for (let i = startIndex; i < endExclusive && i < sections.length; i += 1) {
    sum += sections[i].durationMs;
  }
  return sum;
}

const FINAL_COMPLETION_ID = 'final-done';

function leafWarningId(index: number): string {
  return `leaf-warn:${index}`;
}

function leafCompletionId(index: number): string {
  return `leaf-done:${index}`;
}

function parentWarningId(parentId: string): string {
  return `parent-warn:${parentId}`;
}

function parentCompletionId(parentId: string): string {
  return `parent-done:${parentId}`;
}

function customWarningId(markerId: string): string {
  return `custom-warn:${markerId}`;
}

function countdownTickId(index: number, second: number): string {
  return `countdown:${index}:${second}`;
}

function markCountdownFired(fired: Set<string>, index: number, fromSec: number, toSec: number): void {
  for (let s = fromSec; s >= toSec; s -= 1) {
    fired.add(countdownTickId(index, s));
  }
}
