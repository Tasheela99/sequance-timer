import {
  FullscreenExit as ExitFullscreenIcon,
  Pause as PauseIcon,
  PlayArrow as PlayIcon,
  Replay as RestartIcon,
  RestartAlt as ResetIcon,
  SkipNext as SkipIcon,
  SkipPrevious as PrevIcon,
} from '@mui/icons-material';
import { Box, IconButton, Portal, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import type { DisplayFormat } from '../../../models/types';
import type { AlarmEvent, RuntimeSnapshot } from '../engine/timerEngine';
import { CircularCountdown, type RingWarningMarker } from './CircularCountdown';

export interface FullscreenPresentationOverlayProps {
  snapshot: RuntimeSnapshot;
  warningMarkers: RingWarningMarker[];
  activeWarningBanner: AlarmEvent | null;
  onDismissWarningBanner: () => void;
  displayFormat: DisplayFormat;
  reducedMotion: boolean;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onSkip: () => void;
  onRequestRestart: () => void;
  onReset: () => void;
  onExit: () => void;
}

export function FullscreenPresentationOverlay({
  snapshot,
  warningMarkers,
  activeWarningBanner,
  onDismissWarningBanner,
  displayFormat,
  reducedMotion,
  onTogglePlayPause,
  onPrevious,
  onSkip,
  onRequestRestart,
  onReset,
  onExit,
}: FullscreenPresentationOverlayProps) {
  const theme = useTheme();
  const isCompleted = snapshot.status === 'COMPLETED';
  const isRunning = snapshot.status === 'RUNNING';
  const isDark = theme.palette.mode === 'dark';
  const ringBorderColor = isDark ? 'rgba(255, 255, 255, 0.8)' : 'rgba(15, 23, 42, 0.35)';

  const secondaryButtonSx = {
    width: 56,
    height: 56,
    borderRadius: '50%',
    border: `2px solid ${ringBorderColor}`,
    color: isDark ? '#FFFFFF' : 'text.primary',
    '&:hover': {
      bgcolor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'action.hover',
      borderColor: isDark ? '#FFFFFF' : 'text.primary',
    },
    '&.Mui-disabled': {
      borderColor: isDark ? 'rgba(255, 255, 255, 0.25)' : 'action.disabled',
    },
  };

  return (
    <Portal>
      <Box
        role="dialog"
        aria-label="Fullscreen presentation mode"
        sx={{
          position: 'fixed',
          inset: 0,
          m: 0,
          zIndex: (t) => t.zIndex.modal + 100,
          bgcolor: 'background.default',
          color: 'text.primary',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          p: { xs: 1.5, sm: 2.5 },
        }}
      >
      {/* Subtle Exit Button in Top-Right */}
      <Box
        sx={{
          position: 'fixed',
          top: 16,
          right: 16,
          opacity: 0.45,
          transition: 'opacity 150ms ease',
          '&:hover': { opacity: 1 },
        }}
      >
        <Tooltip title="Exit fullscreen (Esc / F)">
          <IconButton onClick={onExit} aria-label="Exit fullscreen presentation mode">
            <ExitFullscreenIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Center: Title + Massive Circular Countdown */}
      <Stack spacing={{ xs: 1, md: 1.5 }} sx={{ alignItems: 'center', my: 'auto', width: '100%' }}>
        <Typography
          variant="h2"
          sx={{
            fontWeight: 700,
            textAlign: 'center',
            fontSize: { xs: '1.6rem', sm: '2.25rem', md: '2.75rem' },
          }}
        >
          {isCompleted ? 'Timer Complete' : snapshot.currentSection?.name}
        </Typography>

        <CircularCountdown
          remainingMs={snapshot.totalRemainingMs}
          progress={snapshot.overallProgress}
          visualState={snapshot.visualState}
          displayFormat={displayFormat}
          reducedMotion={reducedMotion}
          size="min(74vh, 92vw)"
          presentation
          warningMarkers={warningMarkers}
          activeWarningBanner={activeWarningBanner}
          onDismissWarningBanner={onDismissWarningBanner}
        />
      </Stack>

      {/* Bottom Larger Icon-Only Controls with White Rounded Borders */}
      <Stack
        direction="row"
        spacing={2}
        sx={{
          justifyContent: 'center',
          alignItems: 'center',
          opacity: 0.85,
          transition: 'opacity 150ms ease',
          '&:hover': { opacity: 1 },
        }}
      >
        <Tooltip title="Previous section (Left Arrow)">
          <IconButton onClick={onPrevious} aria-label="Previous section" sx={secondaryButtonSx}>
            <PrevIcon sx={{ fontSize: 28 }} />
          </IconButton>
        </Tooltip>

        <Tooltip
          title={
            isRunning
              ? 'Pause (Space)'
              : isCompleted
                ? 'Restart (Space)'
                : snapshot.status === 'PAUSED'
                  ? 'Resume (Space)'
                  : 'Start (Space)'
          }
        >
          <IconButton
            onClick={onTogglePlayPause}
            aria-label={isRunning ? 'Pause' : isCompleted ? 'Restart' : 'Start'}
            sx={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              border: `2px solid ${isDark ? '#FFFFFF' : theme.palette.primary.main}`,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              '&:hover': { bgcolor: 'primary.dark' },
            }}
          >
            {isRunning ? <PauseIcon sx={{ fontSize: 32 }} /> : <PlayIcon sx={{ fontSize: 32 }} />}
          </IconButton>
        </Tooltip>

        <Tooltip title="Skip section (Right Arrow)">
          <span>
            <IconButton
              onClick={onSkip}
              disabled={isCompleted}
              aria-label="Skip section"
              sx={secondaryButtonSx}
            >
              <SkipIcon sx={{ fontSize: 28 }} />
            </IconButton>
          </span>
        </Tooltip>

        <Tooltip title="Restart (R)">
          <IconButton onClick={onRequestRestart} aria-label="Restart timer" sx={secondaryButtonSx}>
            <RestartIcon sx={{ fontSize: 28 }} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Reset timer">
          <IconButton onClick={onReset} aria-label="Reset timer" sx={secondaryButtonSx}>
            <ResetIcon sx={{ fontSize: 28 }} />
          </IconButton>
        </Tooltip>
      </Stack>
      </Box>
    </Portal>
  );
}
