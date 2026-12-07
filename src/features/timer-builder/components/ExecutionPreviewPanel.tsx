import { NotificationsActive as AlarmIcon, QueuePlayNext as SequenceIcon } from '@mui/icons-material';
import { Box, Card, CardContent, Chip, Divider, List, ListItem, Stack, Typography } from '@mui/material';
import type { DisplayFormat, ExecutableSection } from '../../../models/types';
import { formatDuration } from '../../../utils/duration.utils';
import { leafDurationSum } from '../../../utils/sequence.utils';

export interface ExecutionPreviewPanelProps {
  sections: ExecutableSection[];
  displayFormat: DisplayFormat;
}

export function ExecutionPreviewPanel({ sections, displayFormat }: ExecutionPreviewPanelProps) {
  const totalMs = leafDurationSum(sections);

  return (
    <Card sx={{ position: { lg: 'sticky' }, top: { lg: 24 } }}>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <SequenceIcon color="primary" fontSize="small" />
            <Typography variant="subtitle1">Execution Order</Typography>
          </Stack>
          <Chip
            size="small"
            label={`${sections.length} step${sections.length === 1 ? '' : 's'}`}
            color="primary"
            variant="outlined"
          />
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Flattened depth-first leaf sequence. Parent groups organize timing without adding extra time.
        </Typography>

        <Divider sx={{ mb: 1 }} />

        <List dense disablePadding sx={{ maxHeight: 460, overflowY: 'auto' }}>
          {sections.map((section, index) => (
            <ListItem
              key={section.id}
              disableGutters
              sx={{
                py: 0.9,
                borderBottom: index < sections.length - 1 ? '1px solid' : 'none',
                borderColor: 'divider',
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', width: '100%', minWidth: 0 }}>
                <Box
                  sx={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    bgcolor: 'action.selected',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {index + 1}
                </Box>
                <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                    {section.name}
                  </Typography>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">
                      #{section.path}
                    </Typography>
                    {section.alarm.warningEnabled && (
                      <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
                        <AlarmIcon sx={{ fontSize: 12, color: 'warning.main' }} />
                        <Typography variant="caption" color="text.secondary">
                          -{formatDuration(section.alarm.warningBeforeMs, displayFormat)}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Box>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                >
                  {formatDuration(section.durationMs, displayFormat)}
                </Typography>
              </Stack>
            </ListItem>
          ))}
        </List>

        <Divider sx={{ mt: 1, mb: 1.5 }} />

        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            Total Execution Time
          </Typography>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {formatDuration(totalMs, displayFormat)}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}
