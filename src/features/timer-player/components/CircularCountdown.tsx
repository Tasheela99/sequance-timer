import { Box, Typography, useTheme } from '@mui/material';
import { WARNING_LEVEL_STYLES, type WarningLevel } from '../../../constants/warningLevels';
import type { DisplayFormat } from '../../../models/types';
import { COUNTDOWN_FONT_FAMILY } from '../../../theme/theme';
import { formatCountdown } from '../../../utils/duration.utils';
import type { PlayerVisualState } from '../engine/timerEngine';

export interface RingWarningMarker {
  id: string;
  fraction: number;
  level: WarningLevel;
}

export interface CircularCountdownProps {
  remainingMs: number;
  progress: number;
  visualState: PlayerVisualState;
  displayFormat: DisplayFormat;
  reducedMotion: boolean;
  size?: number | string;
  presentation?: boolean;
  warningMarkers?: RingWarningMarker[];
}

const VIEWBOX_SIZE = 400;

export function CircularCountdown({
  remainingMs,
  progress,
  visualState,
  displayFormat,
  reducedMotion,
  size = 360,
  presentation = false,
  warningMarkers = [],
}: CircularCountdownProps) {
  const theme = useTheme();
  const strokeWidth = presentation ? 38 : 36;
  const radius = (VIEWBOX_SIZE - strokeWidth) / 2;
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
  const charCount = timeText.length;

  // Scale font strictly relative to the ring's own width (cqi) so digits fill nicely without touching the ring
  const fontSize =
    charCount >= 8 ? '14cqi' : charCount >= 7 ? '16.5cqi' : charCount >= 6 ? '19cqi' : '23cqi';

  return (
    <Box
      sx={{
        position: 'relative',
        width: size,
        height: size,
        containerType: 'size',
        display: 'grid',
        placeItems: 'center',
        mx: 'auto',
        flexShrink: 0,
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <g transform={`rotate(-90 ${VIEWBOX_SIZE / 2} ${VIEWBOX_SIZE / 2})`}>
          <circle
            cx={VIEWBOX_SIZE / 2}
            cy={VIEWBOX_SIZE / 2}
            r={radius}
            fill="none"
            stroke={theme.palette.divider}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={VIEWBOX_SIZE / 2}
            cy={VIEWBOX_SIZE / 2}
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
        </g>

        {/* Custom Warning Dot Markers positioned directly on the circular ring */}
        {warningMarkers.map((marker) => {
          const angleRad = marker.fraction * 2 * Math.PI - Math.PI / 2;
          const cx = VIEWBOX_SIZE / 2 + radius * Math.cos(angleRad);
          const cy = VIEWBOX_SIZE / 2 + radius * Math.sin(angleRad);
          const color = WARNING_LEVEL_STYLES[marker.level].color;
          return (
            <circle
              key={marker.id}
              cx={cx}
              cy={cy}
              r={presentation ? 11 : 10}
              fill={color}
              stroke={theme.palette.background.default}
              strokeWidth={3}
            />
          );
        })}
      </svg>

      <Box sx={{ textAlign: 'center', zIndex: 1, px: presentation ? 4 : 3, width: '84%' }}>
        <Typography
          component="div"
          sx={{
            fontFamily: COUNTDOWN_FONT_FAMILY,
            fontSize,
            fontWeight: 700,
            lineHeight: 1.02,
            letterSpacing: '-0.03em',
            fontVariantNumeric: 'tabular-nums',
            color:
              visualState === 'critical' || visualState === 'warning' || visualState === 'completed'
                ? accentColor
                : 'text.primary',
          }}
          aria-live="off"
        >
          {timeText}
        </Typography>
        {!presentation && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ mt: 0.75, display: 'block', fontWeight: 600 }}
          >
            {visualState === 'completed'
              ? 'Completed'
              : visualState === 'paused'
                ? `Paused · ${percentText}`
                : `${percentText} elapsed`}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
