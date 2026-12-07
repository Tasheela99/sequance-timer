import {
  CheckCircle as DoneIcon,
  PlayArrow as ActiveIcon,
  RadioButtonUnchecked as UpcomingIcon,
  SkipNext as SkippedIcon,
} from '@mui/icons-material';
import { Box, Card, CardContent, Chip, Divider, List, ListItem, Stack, Typography } from '@mui/material';
import type { DisplayFormat, ExecutableSection } from '../../../models/types';
import { formatDuration } from '../../../utils/duration.utils';

export interface ExecutionSequencePanelProps {
  sections: ExecutableSection[];
  currentIndex: number;
  skippedIndices: number[];
  isCompleted: boolean;
  displayFormat: DisplayFormat;
}

export function ExecutionSequencePanel({
  sections,
  currentIndex,
  skippedIndices,
  isCompleted,
  displayFormat,
}: ExecutionSequencePanelProps) {
  const skippedSet = new Set(skippedIndices);

  return (
    <Card>
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="subtitle1">Execution Sequence</Typography>
          <Chip
            size="small"
            label={`${Math.min(currentIndex + (isCompleted ? 0 : 1), sections.length)} / ${sections.length}`}
            variant="outlined"
          />
        </Stack>
        <Divider sx={{ mb: 1 }} />
        <List dense disablePadding sx={{ maxHeight: 440, overflowY: 'auto' }}>
          {sections.map((section, index) => {
            const isSkipped = skippedSet.has(index);
            const isDone = isCompleted ? !isSkipped : index < currentIndex && !isSkipped;
            const isActive = !isCompleted && index === currentIndex;

            return (
              <ListItem
                key={section.id}
                sx={{
                  px: 1.25,
                  py: 1,
                  mb: 0.5,
                  borderRadius: 2,
                  bgcolor: isActive ? 'action.selected' : 'transparent',
                  borderLeft: '3px solid',
                  borderColor: isActive
                    ? 'primary.main'
                    : isDone
                      ? 'success.main'
                      : isSkipped
                        ? 'text.disabled'
                        : 'transparent',
                  opacity: isDone || isSkipped ? 0.72 : 1,
                }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', width: '100%', minWidth: 0 }}>
                  {isActive ? (
                    <ActiveIcon fontSize="small" color="primary" />
                  ) : isDone ? (
                    <DoneIcon fontSize="small" color="success" />
                  ) : isSkipped ? (
                    <SkippedIcon fontSize="small" color="disabled" />
                  ) : (
                    <UpcomingIcon fontSize="small" color="disabled" />
                  )}

                  <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        {section.path}
                      </Typography>
                      <Typography
                        variant="body2"
                        noWrap
                        sx={{ fontWeight: isActive ? 700 : 500, textDecoration: isSkipped ? 'line-through' : 'none' }}
                      >
                        {section.name}
                      </Typography>
                    </Stack>
                    {section.ancestorNames.length > 1 && (
                      <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                        {section.ancestorNames.slice(1).join(' › ')}
                      </Typography>
                    )}
                  </Box>

                  <Stack sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: isActive ? 700 : 500, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatDuration(section.durationMs, displayFormat)}
                    </Typography>
                    {isSkipped && (
                      <Typography variant="caption" color="text.secondary">
                        Skipped
                      </Typography>
                    )}
                  </Stack>
                </Stack>
              </ListItem>
            );
          })}
        </List>
      </CardContent>
    </Card>
  );
}
