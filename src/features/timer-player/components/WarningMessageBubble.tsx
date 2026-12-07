import { Close as CloseIcon } from '@mui/icons-material';
import { Box, IconButton, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import { WARNING_LEVEL_STYLES, type WarningLevel } from '../../../constants/warningLevels';

export interface WarningMessageBubbleProps {
  level: WarningLevel;
  message: string;
  presentation?: boolean;
  tailSide?: 'left' | 'right' | 'bottom';
  onClose?: () => void;
}

function SpeechBubbleIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M12.5 4.5C7.80558 4.5 4 7.85786 4 12C4 13.736 4.668 15.334 5.79 16.605C5.59 17.89 4.92 19.12 4.2 19.95C5.86 19.86 7.58 19.35 8.85 18.58C9.97 19.17 11.2 19.5 12.5 19.5C17.1944 19.5 21 16.1421 21 12C21 7.85786 17.1944 4.5 12.5 4.5Z"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="9.2" cy="12" r="1.25" fill={color} />
      <circle cx="12.5" cy="12" r="1.25" fill={color} />
      <circle cx="15.8" cy="12" r="1.25" fill={color} />
      <path
        d="M21.8 11.2C23.2 12.2 24 13.7 24 15.4C24 16.75 23.48 17.98 22.6 18.95C22.76 19.95 23.28 20.9 23.85 21.55C22.55 21.48 21.2 21.08 20.22 20.48C19.35 20.94 18.38 21.2 17.35 21.2C15.5 21.2 13.85 20.42 12.75 19.2"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WarningMessageBubble({
  level,
  message,
  presentation = false,
  tailSide = 'bottom',
  onClose,
}: WarningMessageBubbleProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const style = WARNING_LEVEL_STYLES[level];

  const tailSx =
    tailSide === 'left'
      ? {
          left: -8,
          top: '50%',
          marginTop: '-7px',
          borderLeft: `2px solid ${style.color}`,
          borderBottom: `2px solid ${style.color}`,
        }
      : tailSide === 'right'
        ? {
            right: -8,
            top: '50%',
            marginTop: '-7px',
            borderRight: `2px solid ${style.color}`,
            borderTop: `2px solid ${style.color}`,
          }
        : {
            bottom: -8,
            left: 28,
            borderRight: `2px solid ${style.color}`,
            borderBottom: `2px solid ${style.color}`,
          };

  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        px: presentation ? 2.5 : 2,
        py: presentation ? 1.25 : 1,
        borderRadius: '16px',
        border: `2px solid ${style.color}`,
        bgcolor: isDark ? theme.palette.background.default : theme.palette.background.paper,
        backgroundImage: `linear-gradient(${isDark ? style.bgDark : style.bgLight}, ${isDark ? style.bgDark : style.bgLight})`,
        boxShadow: isDark
          ? `0 8px 28px -6px ${style.color}66`
          : `0 6px 20px -6px ${style.color}40`,
        maxWidth: presentation ? 340 : 280,
        '&::after': {
          content: '""',
          position: 'absolute',
          width: 14,
          height: 14,
          bgcolor: isDark ? theme.palette.background.default : theme.palette.background.paper,
          backgroundImage: `linear-gradient(${isDark ? style.bgDark : style.bgLight}, ${isDark ? style.bgDark : style.bgLight})`,
          transform: 'rotate(45deg)',
          ...tailSx,
        },
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <SpeechBubbleIcon color={style.color} size={presentation ? 32 : 26} />
        <Box>
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              color: style.color,
              lineHeight: 1.1,
            }}
          >
            {style.badge}
          </Typography>
          <Typography
            variant={presentation ? 'h6' : 'body2'}
            sx={{
              fontWeight: 700,
              color: 'text.primary',
              mt: 0.25,
              lineHeight: 1.25,
            }}
          >
            {message}
          </Typography>
        </Box>
        {onClose && (
          <Tooltip title="Dismiss">
            <IconButton
              size="small"
              onClick={onClose}
              aria-label="Close warning message"
              sx={{
                ml: 0.5,
                color: style.color,
                '&:hover': { bgcolor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.06)' },
              }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );
}
