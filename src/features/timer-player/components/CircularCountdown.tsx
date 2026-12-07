import { Box, Typography, useTheme } from '@mui/material';
import { WARNING_LEVEL_STYLES, type WarningLevel } from '../../../constants/warningLevels';
import type { DisplayFormat } from '../../../models/types';
import { COUNTDOWN_FONT_FAMILY } from '../../../theme/theme';
import { formatCountdown } from '../../../utils/duration.utils';
import type { AlarmEvent, PlayerVisualState } from '../engine/timerEngine';
import { WarningMessageBubble } from './WarningMessageBubble';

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
  activeWarningBanner?: AlarmEvent | null;
  onDismissWarningBanner?: () => void;
}

const VIEWBOX_SIZE = 400;

export function CircularCountdown({
  remainingMs,
  progress,
  visualState,
  displayFormat,
  reducedMotion,
  size = 280,
  presentation = false,
  warningMarkers = [],
  activeWarningBanner = null,
  onDismissWarningBanner,
}: CircularCountdownProps) {
  const theme = useTheme();
  const strokeWidth = presentation ? 36 : 24;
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
  const isLongText = timeText.length >= 7;

  const fontSize = presentation
    ? isLongText
      ? 'clamp(3.5rem, 13.5vmin, 11rem)'
      : 'clamp(5rem, 19.5vmin, 16rem)'
    : typeof size === 'number' && size >= 260
      ? isLongText
        ? '2.5rem'
        : '3.25rem'
      : isLongText
        ? '2rem'
        : '2.5rem';

  // Compute exact anchor coordinates on the ring for the active custom warning bubble
  const bubbleAnchor = (() => {
    if (!activeWarningBanner) return null;
    const frac = Math.max(0, Math.min(1, activeWarningBanner.warningFraction ?? clamped));
    const angleRad = frac * 2 * Math.PI - Math.PI / 2;
    const ux = Math.cos(angleRad);
    const uy = Math.sin(angleRad);
    const onRightHalf = ux >= 0;
    const xPct = 50 + ux * 51;
    const yPct = Math.max(14, Math.min(86, 50 + uy * 51));
    return {
      xPct,
      yPct,
      tailSide: (onRightHalf ? 'left' : 'right') as 'left' | 'right',
    };
  })();

  return (
    <Box
      sx={{
        position: 'relative',
        width: size,
        height: size,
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
              r={presentation ? 9 : 7}
              fill={color}
              stroke={theme.palette.background.default}
              strokeWidth={3}
            />
          );
        })}
      </svg>

      <Box sx={{ textAlign: 'center', zIndex: 1, px: presentation ? 4 : 2.5, width: '84%' }}>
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

      {/* Speech-Bubble Callout anchored right at the warning point on the ring */}
      {activeWarningBanner && bubbleAnchor && (
        <Box
          sx={{
            position: 'absolute',
            left: { xs: '50%', md: `${bubbleAnchor.xPct}%` },
            top: { xs: '104%', md: `${bubbleAnchor.yPct}%` },
            transform: {
              xs: 'translate(-50%, 0)',
              md:
                bubbleAnchor.tailSide === 'left'
                  ? 'translate(14px, -50%)'
                  : 'translate(calc(-100% - 14px), -50%)',
            },
            zIndex: 10,
            width: 'max-content',
          }}
        >
          <WarningMessageBubble
            level={activeWarningBanner.warningLevel ?? 1}
            message={activeWarningBanner.label}
            presentation={presentation}
            tailSide={bubbleAnchor.tailSide}
            onClose={onDismissWarningBanner}
          />
        </Box>
      )}
    </Box>
  );
}
