import { Box, Typography, useTheme } from '@mui/material';
import type { DisplayFormat } from '../../../models/types';
import { formatCountdown } from '../../../utils/duration.utils';
import type { PlayerVisualState } from '../engine/timerEngine';

export interface CircularCountdownProps {
  remainingMs: number;
  progress: number;
  visualState: PlayerVisualState;
  displayFormat: DisplayFormat;
  reducedMotion: boolean;
  size?: number;
}

export function CircularCountdown({
  remainingMs,
  progress,
  visualState,
  displayFormat,
  reducedMotion,
  size = 280,
}: CircularCountdownProps) {
  const theme = useTheme();
  const strokeWidth = Math.max(10, Math.round(size * 0.04));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clamped);

  const accentColor = (() => {
    switch (visualState) {
      case 'warning':
        return theme.palette.warning.main;
      case 'critical':
        return theme.palette.error.main;
      case 'completed':
        return theme.palette.success.main;
      case 'paused':
        return theme.palette.text.secondary;
      case 'normal':
      default:
        return theme.palette.primary.main;
    }
  })();

  const critical = visualState === 'critical' && remainingMs > 0;
  const timeText =
    visualState === 'completed'
      ? '00:00'
      : formatCountdown(remainingMs, critical, displayFormat);

  const percentText = `${Math.round(clamped * 100)}%`;
  const isLongText = timeText.length >= 7;
  const fontSize =
    size >= 340
      ? isLongText
        ? '3.5rem'
        : '4.5rem'
      : size >= 260
        ? isLongText
          ? '2.5rem'
          : '3.25rem'
        : isLongText
          ? '2rem'
          : '2.5rem';

  return (
    <Box
      sx={{
        position: 'relative',
        width: size,
        height: size,
        display: 'grid',
        placeItems: 'center',
        mx: 'auto',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: 'rotate(-90deg)', position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={theme.palette.divider}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: reducedMotion ? 'none' : 'stroke-dashoffset 120ms linear, stroke 200ms ease',
          }}
        />
      </svg>

      <Box sx={{ textAlign: 'center', zIndex: 1, px: 2.5, maxWidth: size - strokeWidth * 3 }}>
        <Typography
          component="div"
          sx={{
            fontSize,
            fontWeight: 700,
            lineHeight: 1.05,
            letterSpacing: '-0.03em',
            fontVariantNumeric: 'tabular-nums',
            color: visualState === 'critical' || visualState === 'warning' || visualState === 'completed'
              ? accentColor
              : 'text.primary',
          }}
          aria-live="off"
        >
          {timeText}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: 'block', fontWeight: 600 }}>
          {visualState === 'completed'
            ? 'Completed'
            : visualState === 'paused'
              ? `Paused · ${percentText}`
              : `${percentText} elapsed`}
        </Typography>
      </Box>
    </Box>
  );
}
