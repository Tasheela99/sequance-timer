import {
  AccountTree as BuilderIcon,
  DeleteOutlined as DeleteIcon,
  Fullscreen as FullscreenIcon,
  NotificationsActive as AlarmIcon,
  Pause as PauseIcon,
  PlayArrow as PlayIcon,
  Replay as RestartIcon,
  SkipNext as SkipIcon,
  SkipPrevious as PrevIcon,
  Stop as StopIcon,
  VolumeOff as MuteIcon,
  VolumeUp as UnmuteIcon,
  WbSunny as AwakeIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { useApp } from '../../contexts/AppContext';
import { useTimerRuntime } from '../../hooks/useTimerRuntime';
import { audioService } from '../../services/audio.service';
import { formatDuration, formatLiveDuration } from '../../utils/duration.utils';
import { CircularCountdown, type RingWarningMarker } from './components/CircularCountdown';
import { ExecutionSequencePanel } from './components/ExecutionSequencePanel';
import { FullscreenPresentationOverlay } from './components/FullscreenPresentationOverlay';
import { SegmentedProgressBar } from './components/SegmentedProgressBar';
import type { WarningLevel } from '../../constants/warningLevels';

type DestructiveAction = 'restart' | 'stop' | 'delete-session' | null;

export function TimerPlayerPage() {
  const navigate = useNavigate();
  const { state, updateSettings, setBuilderDraft, setSession, notify } = useApp();
  const {
    session,
    snapshot,
    lastAlarm,
    audioWarning,
    wakeLockSupported,
    wakeLockActive,
    togglePlayPause,
    reset,
    restart,
    stop,
    skip,
    previous,
  } = useTimerRuntime();

  const [presentationMode, setPresentationMode] = useState(false);
  const [confirmAction, setConfirmAction] = useState<DestructiveAction>(null);

  const displayFormat = state.settings.displayFormat;
  const muted = state.settings.muted;
  const reducedMotion = state.settings.reducedMotion;

  const toggleMute = useCallback(() => {
    updateSettings({ muted: !muted });
  }, [muted, updateSettings]);

  const enterFullscreen = useCallback(async () => {
    setPresentationMode(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Distraction-free overlay fallback remains active
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    setPresentationMode(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (presentationMode) {
      void exitFullscreen();
    } else {
      void enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, presentationMode]);

  // Sync native fullscreen exit (e.g., browser Escape)
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        setPresentationMode(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const isActiveRun = session?.status === 'RUNNING' || session?.status === 'PAUSED';

  const requestRestart = useCallback(() => {
    if (isActiveRun) {
      setConfirmAction('restart');
    } else {
      restart();
    }
  }, [isActiveRun, restart]);

  const requestStop = useCallback(() => {
    if (isActiveRun) {
      setConfirmAction('stop');
    } else {
      stop();
    }
  }, [isActiveRun, stop]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!session) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        togglePlayPause();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        skip();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        previous();
      } else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        toggleFullscreen();
      } else if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        toggleMute();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        requestRestart();
      } else if (event.key === 'Escape' && presentationMode) {
        event.preventDefault();
        void exitFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    session,
    togglePlayPause,
    skip,
    previous,
    toggleFullscreen,
    toggleMute,
    requestRestart,
    presentationMode,
    exitFullscreen,
  ]);

  if (!session || !snapshot) {
    return (
      <Card sx={{ maxWidth: 560, mx: 'auto', mt: 4 }}>
        <CardContent sx={{ textAlign: 'center', py: 5 }}>
          <Typography variant="h5" gutterBottom>
            No Active Timer
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            Build a new hierarchical timer or choose a preset from the Dashboard to start a countdown.
          </Typography>
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'center' }}>
            <Button variant="outlined" onClick={() => navigate('/')}>
              Go to Dashboard
            </Button>
            <Button variant="contained" startIcon={<BuilderIcon />} onClick={() => navigate('/builder')}>
              Open Timer Builder
            </Button>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  const isCompleted = snapshot.status === 'COMPLETED';
  const isRunning = snapshot.status === 'RUNNING';
  const isPaused = snapshot.status === 'PAUSED';

  const warningMarkers: RingWarningMarker[] = (session.template.customWarnings ?? [])
    .filter((m) => m.enabled && m.atElapsedMs > 0 && m.atElapsedMs < snapshot.totalDurationMs)
    .sort((a, b) => a.atElapsedMs - b.atElapsedMs)
    .map((m, idx) => ({
      id: m.id,
      fraction: snapshot.totalDurationMs > 0 ? m.atElapsedMs / snapshot.totalDurationMs : 0,
      level: Math.min(4, idx + 1) as WarningLevel,
    }));

  const handleEditInBuilder = () => {
    setBuilderDraft(session.template);
    navigate('/builder');
  };

  return (
    <Stack spacing={3}>
      {/* Top Bar */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: 1 }}>
              {session.template.name}
            </Typography>
            <Chip
              size="small"
              label={snapshot.status}
              color={
                isRunning
                  ? 'primary'
                  : isPaused
                    ? 'warning'
                    : isCompleted
                      ? 'success'
                      : 'default'
              }
            />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {isCompleted
              ? `Completed all ${snapshot.totalSections} sections`
              : `Section ${snapshot.currentIndex + 1} of ${snapshot.totalSections}`}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
          {wakeLockSupported && wakeLockActive && (
            <Chip
              icon={<AwakeIcon />}
              label="Screen Awake"
              size="small"
              color="secondary"
              variant="outlined"
            />
          )}
          <Tooltip
            title={
              state.settings.countdownEnabled
                ? 'Disable final 10-second countdown sound'
                : 'Enable final 10-second countdown sound'
            }
          >
            <Chip
              label={state.settings.countdownEnabled ? '10s Sound: On' : '10s Sound: Off'}
              size="small"
              color={state.settings.countdownEnabled ? 'primary' : 'default'}
              variant={state.settings.countdownEnabled ? 'filled' : 'outlined'}
              onClick={() => updateSettings({ countdownEnabled: !state.settings.countdownEnabled })}
              sx={{ cursor: 'pointer' }}
            />
          </Tooltip>
          <Tooltip title={muted ? 'Unmute alarms (M)' : 'Mute alarms (M)'}>
            <IconButton onClick={toggleMute} color={muted ? 'warning' : 'default'} aria-label="Toggle mute">
              {muted ? <MuteIcon /> : <UnmuteIcon />}
            </IconButton>
          </Tooltip>
          <Button variant="outlined" size="small" startIcon={<BuilderIcon />} onClick={handleEditInBuilder}>
            Edit
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<FullscreenIcon />}
            onClick={() => void enterFullscreen()}
          >
            Presentation Mode
          </Button>
          <Button
            variant="outlined"
            color="error"
            size="small"
            startIcon={<DeleteIcon />}
            onClick={() => setConfirmAction('delete-session')}
          >
            Delete Session
          </Button>
        </Stack>
      </Stack>

      {audioWarning && <Alert severity="warning">{audioWarning}</Alert>}

      {lastAlarm && (
        <Alert severity={lastAlarm.kind === 'final-completion' ? 'success' : 'info'} icon={<AlarmIcon />}>
          Last alarm: <strong>{lastAlarm.label}</strong>
        </Alert>
      )}

      <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
        {/* Main Countdown Card */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ overflow: 'visible' }}>
            <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
              <Stack spacing={2.5} sx={{ alignItems: 'center' }}>
                {/* Section Title & Hierarchy Path */}
                <Box sx={{ textAlign: 'center' }}>
                  {!isCompleted && snapshot.currentSection && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      #{snapshot.currentSection.path}
                      {snapshot.currentSection.ancestorNames.length > 1
                        ? ` · ${snapshot.currentSection.ancestorNames.slice(1).join(' › ')}`
                        : ''}
                    </Typography>
                  )}
                  <Typography variant="h4" sx={{ mt: 0.5 }}>
                    {isCompleted ? 'All Sections Complete' : snapshot.currentSection?.name}
                  </Typography>
                </Box>

                {/* Primary Circular Countdown (Full Total Timer) */}
                <CircularCountdown
                  remainingMs={snapshot.totalRemainingMs}
                  progress={snapshot.overallProgress}
                  visualState={snapshot.visualState}
                  displayFormat={displayFormat}
                  reducedMotion={reducedMotion}
                  size="min(380px, 80vw)"
                  warningMarkers={warningMarkers}
                />

                {/* Key Metrics */}
                <Grid container spacing={1.5} sx={{ width: '100%', maxWidth: 640 }}>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ textAlign: 'center', p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary">
                        Section Remaining
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatLiveDuration(snapshot.sectionRemainingMs, displayFormat, 'ceil')}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ textAlign: 'center', p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary">
                        Total Elapsed
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatLiveDuration(snapshot.totalElapsedMs, displayFormat, 'floor')}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ textAlign: 'center', p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary">
                        Overall Progress
                      </Typography>
                      <Typography variant="subtitle1">
                        {Math.round(snapshot.overallProgress * 100)}%
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Box sx={{ textAlign: 'center', p: 1.25, borderRadius: 2, bgcolor: 'action.hover' }}>
                      <Typography variant="caption" color="text.secondary">
                        Next Warning
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {snapshot.nextWarningInMs !== null
                          ? `in ${formatLiveDuration(snapshot.nextWarningInMs, displayFormat, 'ceil')}`
                          : '—'}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>

                {/* Upcoming Section */}
                {snapshot.nextSection && (
                  <Typography variant="body2" color="text.secondary">
                    Next: <strong>{snapshot.nextSection.name}</strong> —{' '}
                    {formatDuration(snapshot.nextSection.durationMs, displayFormat)}
                  </Typography>
                )}

                {/* Segmented Progress Bar */}
                <Box sx={{ width: '100%' }}>
                  <SegmentedProgressBar
                    sections={session.sections}
                    currentIndex={snapshot.currentIndex}
                    currentProgress={snapshot.sectionProgress}
                    skippedIndices={session.skippedIndices}
                    isCompleted={isCompleted}
                    displayFormat={displayFormat}
                  />
                </Box>

                <Divider sx={{ width: '100%' }} />

                {/* Primary Controls */}
                <Stack
                  direction="row"
                  spacing={1.25}
                  sx={{ alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}
                  useFlexGap
                >
                  <Tooltip title="Previous section (Left Arrow)">
                    <span>
                      <Button variant="outlined" startIcon={<PrevIcon />} onClick={previous} sx={{ minWidth: 112 }}>
                        Prev
                      </Button>
                    </span>
                  </Tooltip>

                  <Button
                    variant="contained"
                    startIcon={isRunning ? <PauseIcon /> : <PlayIcon />}
                    onClick={togglePlayPause}
                    sx={{ minWidth: 148 }}
                  >
                    {isRunning ? 'Pause' : isCompleted ? 'Restart' : isPaused ? 'Resume' : 'Start'}
                  </Button>

                  <Tooltip title="Skip current section (Right Arrow)">
                    <span>
                      <Button
                        variant="outlined"
                        endIcon={<SkipIcon />}
                        disabled={isCompleted}
                        onClick={skip}
                        sx={{ minWidth: 112 }}
                      >
                        Skip
                      </Button>
                    </span>
                  </Tooltip>

                  <Tooltip title="Restart timer from beginning (R)">
                    <Button variant="outlined" color="inherit" startIcon={<RestartIcon />} onClick={requestRestart} sx={{ minWidth: 112 }}>
                      Restart
                    </Button>
                  </Tooltip>

                  {isCompleted ? (
                    <Button variant="outlined" color="inherit" onClick={reset} sx={{ minWidth: 112 }}>
                      Reset
                    </Button>
                  ) : (
                    <Button
                      variant="outlined"
                      color="error"
                      startIcon={<StopIcon />}
                      disabled={snapshot.status === 'IDLE'}
                      onClick={requestStop}
                      sx={{ minWidth: 112 }}
                    >
                      Stop
                    </Button>
                  )}
                </Stack>

                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                  Shortcuts: Space (Play/Pause) · ← / → (Prev/Skip) · F (Fullscreen) · M (Mute) · R (Restart)
                </Typography>
              </Stack>
            </CardContent>
          </Card>

          <Alert severity="info" sx={{ mt: 2 }}>
            Keep Sequence Timer open and your screen awake during important presentations. Web browsers may suspend
            background tabs or locked devices, which can delay audio playback.
          </Alert>
        </Grid>

        {/* Execution Sequence Panel */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <ExecutionSequencePanel
            sections={session.sections}
            currentIndex={snapshot.currentIndex}
            skippedIndices={session.skippedIndices}
            isCompleted={isCompleted}
            displayFormat={displayFormat}
          />
        </Grid>
      </Grid>

      {presentationMode && (
        <FullscreenPresentationOverlay
          snapshot={snapshot}
          warningMarkers={warningMarkers}
          displayFormat={displayFormat}
          reducedMotion={reducedMotion}
          onTogglePlayPause={togglePlayPause}
          onPrevious={previous}
          onSkip={skip}
          onRequestRestart={requestRestart}
          onReset={reset}
          onExit={() => void exitFullscreen()}
        />
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === 'restart'
            ? 'Restart active timer?'
            : confirmAction === 'delete-session'
              ? 'Delete active session?'
              : 'Stop active timer?'
        }
        description={
          confirmAction === 'restart'
            ? 'This will reset progress and immediately restart the timer from Section 1.'
            : confirmAction === 'delete-session'
              ? 'This will stop and remove the current timer session. Any saved timer template will remain in Saved Timers.'
              : 'This will stop the active countdown and reset progress back to the beginning.'
        }
        confirmLabel={
          confirmAction === 'restart'
            ? 'Restart'
            : confirmAction === 'delete-session'
              ? 'Delete Session'
              : 'Stop Timer'
        }
        destructive
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction === 'restart') {
            restart();
          } else if (confirmAction === 'stop') {
            stop();
          } else if (confirmAction === 'delete-session') {
            audioService.stopAll();
            setSession(null);
            notify('Active session deleted', 'info');
          }
          setConfirmAction(null);
        }}
      />
    </Stack>
  );
}
