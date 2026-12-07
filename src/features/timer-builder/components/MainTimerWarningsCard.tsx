import {
  Add as AddIcon,
  DeleteOutlined as DeleteIcon,
  NotificationsActive as WarningIcon,
  VolumeUp as PreviewIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import type { DisplayFormat, TimerWarningMarker } from '../../../models/types';
import { audioService } from '../../../services/audio.service';
import { formatDuration } from '../../../utils/duration.utils';
import { createId } from '../../../utils/id';
import { WARNING_LEVEL_STYLES, type WarningLevel } from '../../../constants/warningLevels';
import { DurationInputs } from './DurationInputs';

const MAX_WARNINGS = 4;

export interface MainTimerWarningsCardProps {
  warnings: TimerWarningMarker[];
  totalDurationMs: number;
  displayFormat: DisplayFormat;
  previewVolume: number;
  onChange: (next: TimerWarningMarker[]) => void;
}

function suggestNextWarningMs(existing: TimerWarningMarker[], totalDurationMs: number): number {
  const used = new Set(existing.map((w) => w.atElapsedMs));
  const fractions = [0.5, 0.8, 0.25, 0.9, 0.6, 0.4, 0.75, 0.2];
  for (const frac of fractions) {
    // Round to nearest whole minute if total >= 3 minutes, else nearest second
    const raw = Math.floor(totalDurationMs * frac);
    const candidate =
      totalDurationMs >= 180_000
        ? Math.max(60_000, Math.min(totalDurationMs - 60_000, Math.round(raw / 60_000) * 60_000))
        : Math.max(1_000, Math.min(totalDurationMs - 1_000, Math.round(raw / 1_000) * 1_000));
    if (candidate > 0 && candidate < totalDurationMs && !used.has(candidate)) {
      return candidate;
    }
  }
  const fallback = Math.max(1_000, Math.floor(totalDurationMs / 2));
  return Math.min(totalDurationMs - 1_000, fallback);
}

export function MainTimerWarningsCard({
  warnings,
  totalDurationMs,
  displayFormat,
  previewVolume,
  onChange,
}: MainTimerWarningsCardProps) {
  const canAdd = warnings.length < MAX_WARNINGS && totalDurationMs >= 2_000;

  const handleAdd = () => {
    if (!canAdd) return;
    const atElapsedMs = suggestNextWarningMs(warnings, totalDurationMs);
    const next: TimerWarningMarker = {
      id: createId(),
      atElapsedMs,
      label: `Warning ${warnings.length + 1}`,
      enabled: true,
    };
    onChange([...warnings, next]);
  };

  const handleUpdate = (id: string, patch: Partial<TimerWarningMarker>) => {
    onChange(warnings.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  };

  const handleDelete = (id: string) => {
    onChange(warnings.filter((w) => w.id !== id));
  };

  const handlePreview = () => {
    void audioService.playCue('warning', Math.max(0.05, previewVolume), false);
  };

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
          >
            <Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <WarningIcon color="warning" fontSize="small" />
                <Typography variant="h6">Main Timer Warnings</Typography>
                <Chip
                  size="small"
                  label={`${warnings.length} / ${MAX_WARNINGS}`}
                  color={warnings.length > 0 ? 'warning' : 'default'}
                  variant="outlined"
                />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                Set up to 4 warnings directly on the main timer by elapsed time (e.g., at 04:00 and 09:00 of a 10:00
                session) without dividing into subsections.
              </Typography>
            </Box>

            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <Tooltip title="Preview warning sound (warning.wav)">
                <IconButton size="small" onClick={handlePreview} aria-label="Preview main timer warning sound">
                  <PreviewIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button
                variant="outlined"
                size="small"
                startIcon={<AddIcon />}
                disabled={!canAdd}
                onClick={handleAdd}
              >
                Add Warning
              </Button>
            </Stack>
          </Stack>

          {warnings.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No custom main-timer warnings added yet. Click <strong>Add Warning</strong> to schedule up to 4 alerts at
              specific times.
            </Typography>
          ) : (
            <Stack spacing={1.25}>
              {warnings.map((marker, index) => {
                const invalid = marker.atElapsedMs <= 0 || marker.atElapsedMs >= totalDurationMs;
                const remainingAtTrigger = Math.max(0, totalDurationMs - marker.atElapsedMs);
                const level = Math.min(4, index + 1) as WarningLevel;
                const levelStyle = WARNING_LEVEL_STYLES[level];
                return (
                  <Paper
                    key={marker.id}
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      borderColor: invalid ? 'error.main' : levelStyle.color,
                      borderLeftWidth: 4,
                      opacity: marker.enabled ? 1 : 0.65,
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', md: 'row' }}
                      spacing={1.5}
                      sx={{ alignItems: { xs: 'stretch', md: 'center' }, justifyContent: 'space-between' }}
                    >
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1.5}
                        sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, flexWrap: 'wrap' }}
                        useFlexGap
                      >
                        <Switch
                          size="small"
                          checked={marker.enabled}
                          onChange={(e) => handleUpdate(marker.id, { enabled: e.target.checked })}
                          slotProps={{ input: { 'aria-label': `Toggle warning ${index + 1}` } }}
                        />

                        <Box>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                            Trigger at (elapsed)
                          </Typography>
                          <DurationInputs
                            durationMs={marker.atElapsedMs}
                            onChange={(nextMs) => handleUpdate(marker.id, { atElapsedMs: nextMs })}
                          />
                        </Box>

                        <TextField
                          label="Message / Label (optional)"
                          size="small"
                          value={marker.label ?? ''}
                          onChange={(e) => handleUpdate(marker.id, { label: e.target.value })}
                          placeholder={levelStyle.defaultMessage}
                          sx={{ width: { xs: '100%', sm: 220 }, mt: { sm: 2.25 } }}
                        />
                      </Stack>

                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}
                      >
                        <Chip
                          size="small"
                          variant="outlined"
                          sx={
                            invalid
                              ? undefined
                              : {
                                  borderColor: levelStyle.color,
                                  color: levelStyle.color,
                                  fontWeight: 600,
                                }
                          }
                          color={invalid ? 'error' : undefined}
                          label={
                            invalid
                              ? 'Out of range'
                              : `${levelStyle.badge} · At ${formatDuration(marker.atElapsedMs, displayFormat)} (${formatDuration(remainingAtTrigger, displayFormat)} left)`
                          }
                        />
                        <Tooltip title="Remove warning">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDelete(marker.id)}
                            aria-label={`Remove warning ${index + 1}`}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
