import { Box, Tooltip, useTheme } from '@mui/material';
import type { DisplayFormat, ExecutableSection } from '../../../models/types';
import { formatDuration } from '../../../utils/duration.utils';
import { leafDurationSum } from '../../../utils/sequence.utils';

export interface SegmentedProgressBarProps {
  sections: ExecutableSection[];
  currentIndex: number;
  currentProgress: number;
  skippedIndices: number[];
  isCompleted: boolean;
  displayFormat: DisplayFormat;
  height?: number;
}

export function SegmentedProgressBar({
  sections,
  currentIndex,
  currentProgress,
  skippedIndices,
  isCompleted,
  displayFormat,
  height = 12,
}: SegmentedProgressBarProps) {
  const theme = useTheme();
  const totalMs = leafDurationSum(sections);
  const skippedSet = new Set(skippedIndices);

  if (sections.length === 0 || totalMs <= 0) return null;

  return (
    <Box
      role="progressbar"
      aria-label="Overall sequence progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={isCompleted ? 100 : Math.round(((currentIndex + currentProgress) / sections.length) * 100)}
      sx={{
        display: 'flex',
        width: '100%',
        gap: '3px',
        height,
        borderRadius: 999,
        overflow: 'hidden',
      }}
    >
      {sections.map((section, index) => {
        const widthPct = (section.durationMs / totalMs) * 100;
        const isSkipped = skippedSet.has(index);
        const isDone = isCompleted ? !isSkipped : index < currentIndex && !isSkipped;
        const isActive = !isCompleted && index === currentIndex;

        const statusLabel = isSkipped
          ? 'Skipped'
          : isDone
            ? 'Completed'
            : isActive
              ? 'Active'
              : 'Upcoming';

        const bgColor = isSkipped
          ? theme.palette.action.disabledBackground
          : isDone
            ? theme.palette.success.main
            : theme.palette.action.hover;

        return (
          <Tooltip
            key={section.id}
            title={`${section.path} ${section.name} (${formatDuration(section.durationMs, displayFormat)}) — ${statusLabel}`}
          >
            <Box
              sx={{
                position: 'relative',
                width: `${widthPct}%`,
                minWidth: 4,
                height: '100%',
                borderRadius: 1,
                bgcolor: bgColor,
                overflow: 'hidden',
                border: isActive ? `1px solid ${theme.palette.primary.main}` : 'none',
                backgroundImage: isSkipped
                  ? `repeating-linear-gradient(45deg, transparent, transparent 4px, ${theme.palette.divider} 4px, ${theme.palette.divider} 8px)`
                  : 'none',
              }}
            >
              {isActive && (
                <Box
                  sx={{
                    height: '100%',
                    width: `${Math.max(0, Math.min(100, currentProgress * 100))}%`,
                    bgcolor: 'primary.main',
                  }}
                />
              )}
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}
