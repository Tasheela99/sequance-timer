import { VolumeUp as PreviewIcon } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Slider,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { ALARM_SOUNDS, WARNING_PRESETS_MS } from '../../../constants/alarms';
import type { AlarmConfig, AlarmSoundId, TimerNode } from '../../../models/types';
import { audioService } from '../../../services/audio.service';
import { formatDuration } from '../../../utils/duration.utils';
import { minimumDuration, type DurationEditMode } from '../../../utils/tree.utils';
import { DurationInputs } from './DurationInputs';

export interface NodeEditResult {
  name: string;
  durationMs: number;
  durationMode: DurationEditMode;
  alarm: AlarmConfig;
}

export interface NodeEditDialogProps {
  open: boolean;
  node: TimerNode | null;
  isRoot: boolean;
  pathLabel: string;
  parentDurationMs: number | null;
  siblingCount: number;
  onSave: (result: NodeEditResult) => void;
  onClose: () => void;
}

export function NodeEditDialog({
  open,
  node,
  isRoot,
  pathLabel,
  parentDurationMs,
  siblingCount,
  onSave,
  onClose,
}: NodeEditDialogProps) {
  if (!open || !node) return null;
  return (
    <NodeEditDialogInner
      key={node.id}
      node={node}
      isRoot={isRoot}
      pathLabel={pathLabel}
      parentDurationMs={parentDurationMs}
      siblingCount={siblingCount}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

function NodeEditDialogInner({
  node,
  isRoot,
  pathLabel,
  parentDurationMs,
  siblingCount,
  onSave,
  onClose,
}: Omit<NodeEditDialogProps, 'open' | 'node'> & { node: TimerNode }) {
  const [name, setName] = useState(node.name);
  const [durationMs, setDurationMs] = useState(node.durationMs);
  const [durationMode, setDurationMode] = useState<DurationEditMode>(
    isRoot ? 'rescale-descendants' : 'redistribute-siblings',
  );
  const [alarm, setAlarm] = useState<AlarmConfig>({ ...node.alarm });

  const minMs = minimumDuration(node);
  const hasChildren = node.children.length > 0;
  const maxRedistributeMs =
    parentDurationMs !== null && siblingCount > 1 ? parentDurationMs - (siblingCount - 1) * 1000 : null;

  const durationInvalid =
    durationMs < Math.max(1000, minMs) ||
    (durationMode === 'redistribute-siblings' && maxRedistributeMs !== null && durationMs > maxRedistributeMs);
  const warningInvalid = alarm.warningEnabled && (alarm.warningBeforeMs <= 0 || alarm.warningBeforeMs >= durationMs);
  const nameInvalid = name.trim().length === 0;

  const previewSound = (sound: AlarmSoundId) => {
    void audioService.play(sound, alarm.volume, false);
  };

  const handleSave = () => {
    if (nameInvalid || durationInvalid || warningInvalid) return;
    onSave({
      name: name.trim(),
      durationMs,
      durationMode,
      alarm,
    });
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        Edit Section {pathLabel}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3} sx={{ pt: 0.5 }}>
          {/* Name */}
          <TextField
            label="Section Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={nameInvalid}
            helperText={nameInvalid ? 'Section name is required.' : undefined}
            fullWidth
            size="small"
          />

          {/* Duration */}
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">Duration</Typography>
            <DurationInputs durationMs={durationMs} onChange={setDurationMs} />
            {durationInvalid && (
              <Alert severity="error" sx={{ py: 0.5 }}>
                {durationMs < Math.max(1000, minMs)
                  ? `Duration must be at least ${formatDuration(Math.max(1000, minMs))}.`
                  : `With sibling redistribution, duration must leave time for sibling sections.`}
              </Alert>
            )}

            {!isRoot && siblingCount > 1 && (
              <RadioGroup
                value={durationMode}
                onChange={(e) => setDurationMode(e.target.value as DurationEditMode)}
              >
                <FormControlLabel
                  value="redistribute-siblings"
                  control={<Radio size="small" />}
                  label={
                    <Typography variant="body2">
                      Automatically redistribute remaining parent time among siblings
                    </Typography>
                  }
                />
                <FormControlLabel
                  value="custom"
                  control={<Radio size="small" />}
                  label={
                    <Typography variant="body2">
                      Independent custom duration (adjust other siblings manually to match parent)
                    </Typography>
                  }
                />
              </RadioGroup>
            )}

            {hasChildren && (
              <Typography variant="caption" color="text.secondary">
                Changing this section&apos;s duration will proportionally rescale its {node.children.length} subsections.
              </Typography>
            )}
          </Stack>

          <Divider />

          {/* Alarms */}
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle2">
                {hasChildren ? 'Parent Group Alarms (Optional)' : 'Section Alarms'}
              </Typography>
              {hasChildren && (
                <Typography variant="caption" color="text.secondary">
                  Parent alarms are disabled by default. When enabled, they trigger based on remaining time across all
                  descendant sections in this group.
                </Typography>
              )}
            </Box>

            {/* Warning Alarm */}
            <Stack spacing={1.5}>
              <FormControlLabel
                control={
                  <Switch
                    checked={alarm.warningEnabled}
                    onChange={(e) => setAlarm((prev) => ({ ...prev, warningEnabled: e.target.checked }))}
                  />
                }
                label="Warning alarm before section ends"
              />

              {alarm.warningEnabled && (
                <Stack spacing={1.5} sx={{ pl: 1 }}>
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
                    {WARNING_PRESETS_MS.map((presetMs) => (
                      <Chip
                        key={presetMs}
                        label={formatDuration(presetMs)}
                        size="small"
                        disabled={presetMs >= durationMs}
                        color={alarm.warningBeforeMs === presetMs ? 'primary' : 'default'}
                        variant={alarm.warningBeforeMs === presetMs ? 'filled' : 'outlined'}
                        onClick={() => setAlarm((prev) => ({ ...prev, warningBeforeMs: presetMs }))}
                      />
                    ))}
                  </Stack>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                    <TextField
                      label="Custom Warning (seconds)"
                      type="number"
                      size="small"
                      value={Math.floor(alarm.warningBeforeMs / 1000)}
                      onChange={(e) => {
                        const secs = Math.max(0, Math.floor(Number(e.target.value) || 0));
                        setAlarm((prev) => ({ ...prev, warningBeforeMs: secs * 1000 }));
                      }}
                      error={warningInvalid}
                      helperText={
                        warningInvalid
                          ? `Must be between 1s and ${Math.max(1, Math.floor(durationMs / 1000) - 1)}s`
                          : undefined
                      }
                      sx={{ width: 200 }}
                    />

                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexGrow: 1 }}>
                      <TextField
                        select
                        label="Warning Sound"
                        size="small"
                        fullWidth
                        value={alarm.warningSound}
                        onChange={(e) =>
                          setAlarm((prev) => ({ ...prev, warningSound: e.target.value as AlarmSoundId }))
                        }
                      >
                        {ALARM_SOUNDS.map((sound) => (
                          <MenuItem key={sound.id} value={sound.id}>
                            {sound.label}
                          </MenuItem>
                        ))}
                      </TextField>
                      <Tooltip title="Preview warning sound">
                        <IconButton
                          size="small"
                          onClick={() => previewSound(alarm.warningSound)}
                          aria-label="Preview warning sound"
                        >
                          <PreviewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </Stack>
              )}
            </Stack>

            {/* Completion Alarm */}
            <Stack spacing={1.5}>
              <FormControlLabel
                control={
                  <Switch
                    checked={alarm.completionEnabled}
                    onChange={(e) => setAlarm((prev) => ({ ...prev, completionEnabled: e.target.checked }))}
                  />
                }
                label={hasChildren ? 'Group completion alarm' : 'Section completion alarm'}
              />

              {alarm.completionEnabled && (
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', pl: 1 }}>
                  <TextField
                    select
                    label="Completion Sound"
                    size="small"
                    fullWidth
                    value={alarm.completionSound}
                    onChange={(e) =>
                      setAlarm((prev) => ({ ...prev, completionSound: e.target.value as AlarmSoundId }))
                    }
                  >
                    {ALARM_SOUNDS.map((sound) => (
                      <MenuItem key={sound.id} value={sound.id}>
                        {sound.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Tooltip title="Preview completion sound">
                    <IconButton
                      size="small"
                      onClick={() => previewSound(alarm.completionSound)}
                      aria-label="Preview completion sound"
                    >
                      <PreviewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              )}
            </Stack>

            {/* Volume */}
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
              <Typography variant="body2" color="text.secondary" sx={{ minWidth: 96 }}>
                Volume ({Math.round(alarm.volume * 100)}%)
              </Typography>
              <Slider
                value={alarm.volume}
                min={0}
                max={1}
                step={0.05}
                onChange={(_e, val) => setAlarm((prev) => ({ ...prev, volume: val as number }))}
                aria-label="Section alarm volume"
              />
            </Stack>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={nameInvalid || durationInvalid || warningInvalid}
        >
          Apply Changes
        </Button>
      </DialogActions>
    </Dialog>
  );
}
