import {
  FullscreenExit as ExitFullscreenIcon,
  Pause as PauseIcon,
  PlayArrow as PlayIcon,
  Replay as RestartIcon,
  SkipNext as SkipIcon,
  SkipPrevious as PrevIcon,
  VolumeOff as MuteIcon,
  VolumeUp as UnmuteIcon,
} from '@mui/icons-material';
import { Box, Button, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import type { DisplayFormat } from '../../../models/types';
import { formatDuration, formatLiveDuration } from '../../../utils/duration.utils';
import type { RuntimeSession, RuntimeSnapshot } from '../engine/timerEngine';
import { CircularCountdown } from './CircularCountdown';
import { SegmentedProgressBar } from './SegmentedProgressBar';

export interface FullscreenPresentationOverlayProps {
  session: RuntimeSession;
  snapshot: RuntimeSnapshot;
  displayFormat: DisplayFormat;
  reducedMotion: boolean;
  muted: boolean;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onSkip: () => void;
  onRequestRestart: () => void;
  onToggleMute: () => void;
  onExit: () => void;
}

export function FullscreenPresentationOverlay({
  session,
  snapshot,
  displayFormat,
  reducedMotion,
  muted,
  onTogglePlayPause,
  onPrevious,
  onSkip,
  onRequestRestart,
  onToggleMute,
  onExit,
}: FullscreenPresentationOverlayProps) {
  const isCompleted = snapshot.status === 'COMPLETED';
  const isRunning = snapshot.status === 'RUNNING';

  return (
    <Box
      role="dialog"
      aria-label="Fullscreen presentation mode"
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: (theme) => theme.zIndex.modal + 10,
        bgcolor: 'background.default',
        color: 'text.primary',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        p: { xs: 2.5, sm: 4, md: 6 },
      }}
    >
      {/* Top Bar */}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.5 }}>
            {session.template.name}
          </Typography>
          {!isCompleted && (
            <Typography variant="body2" color="text.secondary">
              Section {snapshot.currentIndex + 1} of {snapshot.totalSections}
              {snapshot.currentSection?.path ? ` · #${snapshot.currentSection.path}` : ''}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={1}>
          <Tooltip title={muted ? 'Unmute (M)' : 'Mute (M)'}>
            <IconButton onClick={onToggleMute} color={muted ? 'warning' : 'default'}>
              {muted ? <MuteIcon /> : <UnmuteIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Exit fullscreen (Esc / F)">
            <IconButton onClick={onExit} aria-label="Exit fullscreen presentation mode">
              <ExitFullscreenIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      {/* Center Dominant Countdown */}
      <Stack spacing={3} sx={{ alignItems: 'center', my: 'auto' }}>
        <Typography
          variant="h3"
          sx={{ fontWeight: 700, textAlign: 'center', fontSize: { xs: '1.75rem', sm: '2.5rem', md: '3rem' } }}
        >
          {isCompleted ? 'Timer Complete' : snapshot.currentSection?.name}
        </Typography>

        <CircularCountdown
          remainingMs={snapshot.sectionRemainingMs}
          progress={snapshot.sectionProgress}
          visualState={snapshot.visualState}
          displayFormat={displayFormat}
          reducedMotion={reducedMotion}
          size={360}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 4 }} sx={{ alignItems: 'center' }}>
          <Typography variant="h6" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            Total remaining: <strong>{formatLiveDuration(snapshot.totalRemainingMs, displayFormat, 'ceil')}</strong>
          </Typography>
          {snapshot.nextSection && (
            <Typography variant="h6" color="text.secondary">
              Next: <strong>{snapshot.nextSection.name}</strong> ({formatDuration(snapshot.nextSection.durationMs, displayFormat)})
            </Typography>
          )}
        </Stack>
      </Stack>

      {/* Bottom Progress & Minimal Controls */}
      <Stack spacing={2.5} sx={{ maxWidth: 880, width: '100%', mx: 'auto' }}>
        <SegmentedProgressBar
          sections={session.sections}
          currentIndex={snapshot.currentIndex}
          currentProgress={snapshot.sectionProgress}
          skippedIndices={session.skippedIndices}
          isCompleted={isCompleted}
          displayFormat={displayFormat}
          height={10}
        />

        <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'center', alignItems: 'center' }}>
          <Tooltip title="Previous section (Left Arrow)">
            <IconButton onClick={onPrevious} size="large" aria-label="Previous section">
              <PrevIcon />
            </IconButton>
          </Tooltip>

          <Button
            variant="contained"
            size="large"
            startIcon={isRunning ? <PauseIcon /> : <PlayIcon />}
            onClick={onTogglePlayPause}
            sx={{ minWidth: 140 }}
          >
            {isRunning ? 'Pause' : isCompleted ? 'Restart' : snapshot.status === 'PAUSED' ? 'Resume' : 'Start'}
          </Button>

          <Tooltip title="Skip section (Right Arrow)">
            <span>
              <IconButton onClick={onSkip} disabled={isCompleted} size="large" aria-label="Skip section">
                <SkipIcon />
              </IconButton>
            </span>
          </Tooltip>

          <Tooltip title="Restart (R)">
            <IconButton onClick={onRequestRestart} size="large" aria-label="Restart timer">
              <RestartIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>
    </Box>
  );
}
