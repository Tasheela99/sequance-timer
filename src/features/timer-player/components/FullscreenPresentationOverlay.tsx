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
        p: { xs: 2, sm: 3, md: 4 },
      }}
    >
      {/* Top Bar */}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.5, fontWeight: 700 }}>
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

      {/* Center Large Circular Countdown */}
      <Stack spacing={{ xs: 1.5, md: 2.5 }} sx={{ alignItems: 'center', my: 'auto', width: '100%' }}>
        <Typography
          variant="h3"
          sx={{
            fontWeight: 700,
            textAlign: 'center',
            fontSize: { xs: '1.5rem', sm: '2.25rem', md: '2.75rem' },
          }}
        >
          {isCompleted ? 'Timer Complete' : snapshot.currentSection?.name}
        </Typography>

        <CircularCountdown
          remainingMs={snapshot.sectionRemainingMs}
          progress={snapshot.sectionProgress}
          visualState={snapshot.visualState}
          displayFormat={displayFormat}
          reducedMotion={reducedMotion}
          size="min(56vh, 80vw, 560px)"
          presentation
        />

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={{ xs: 0.75, sm: 5 }}
          sx={{ alignItems: 'center' }}
        >
          <Typography
            variant="h6"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums', fontSize: { xs: '1rem', md: '1.35rem' } }}
          >
            Total remaining:{' '}
            <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>
              {formatLiveDuration(snapshot.totalRemainingMs, displayFormat, 'ceil')}
            </Box>
          </Typography>
          {snapshot.nextSection && (
            <Typography
              variant="h6"
              color="text.secondary"
              sx={{ fontSize: { xs: '1rem', md: '1.35rem' } }}
            >
              Next:{' '}
              <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>
                {snapshot.nextSection.name}
              </Box>{' '}
              ({formatDuration(snapshot.nextSection.durationMs, displayFormat)})
            </Typography>
          )}
        </Stack>
      </Stack>

      {/* Bottom Overall Progress & Minimal Controls */}
      <Stack spacing={2} sx={{ maxWidth: 1120, width: '100%', mx: 'auto' }}>
        <SegmentedProgressBar
          sections={session.sections}
          currentIndex={snapshot.currentIndex}
          currentProgress={snapshot.sectionProgress}
          skippedIndices={session.skippedIndices}
          isCompleted={isCompleted}
          displayFormat={displayFormat}
          height={14}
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
            sx={{ minWidth: 148 }}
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
