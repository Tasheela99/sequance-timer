import {
  GetApp as InstallIcon,
  RestartAlt as ResetIcon,
  VolumeUp as PreviewIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Slider,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ALARM_SOUNDS, countdownCueForSecond, WARNING_PRESETS_MS } from '../../constants/alarms';
import { useApp } from '../../contexts/AppContext';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import type { AlarmSoundId, DisplayFormat, SoundCueId, ThemeMode } from '../../models/types';
import { audioService } from '../../services/audio.service';
import { wakeLockService } from '../../services/wake-lock.service';
import { formatDuration } from '../../utils/duration.utils';

export function SettingsPage() {
  const { state, updateSettings, resetSettings } = useApp();
  const { settings } = state;
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();
  const [confirmReset, setConfirmReset] = useState(false);

  const previewSound = (sound: AlarmSoundId) => {
    void audioService.play(sound, settings.volume, false);
  };

  const previewCue = (cue: SoundCueId, categoryVol: number, durationSec?: number) => {
    void audioService.playCue(cue, Math.max(0.05, categoryVol * settings.volume), false, durationSec);
  };

  return (
    <Stack spacing={3} sx={{ width: '100%' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box>
          <Typography variant="h4">Settings</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Customize appearance, default alarms, display format, and offline PWA behavior.
          </Typography>
        </Box>
        <Button
          variant="outlined"
          color="error"
          startIcon={<ResetIcon />}
          onClick={() => setConfirmReset(true)}
        >
          Reset Defaults
        </Button>
      </Stack>

      {/* Appearance & Display */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Appearance &amp; Display
          </Typography>
          <Stack spacing={2.5} sx={{ mt: 1.5 }}>
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Theme
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={settings.themeMode}
                onChange={(_e, value: ThemeMode | null) => {
                  if (value) updateSettings({ themeMode: value });
                }}
              >
                <ToggleButton value="light">Light</ToggleButton>
                <ToggleButton value="dark">Dark</ToggleButton>
                <ToggleButton value="system">System</ToggleButton>
              </ToggleButtonGroup>
            </Box>

            <TextField
              select
              label="Default Timer Display Format"
              size="small"
              value={settings.displayFormat}
              onChange={(e) => updateSettings({ displayFormat: e.target.value as DisplayFormat })}
              sx={{ maxWidth: 320 }}
            >
              <MenuItem value="auto">Auto (MM:SS or H:MM:SS)</MenuItem>
              <MenuItem value="hms">Always Hours (H:MM:SS)</MenuItem>
              <MenuItem value="ms">Minutes &amp; Seconds (MM:SS)</MenuItem>
              <MenuItem value="s">Total Seconds (e.g. 1200s)</MenuItem>
            </TextField>

            <FormControlLabel
              control={
                <Switch
                  checked={settings.reducedMotion}
                  onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
                />
              }
              label="Reduce animations and transitions"
            />
          </Stack>
        </CardContent>
      </Card>

      {/* Audio & Alarm Defaults */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Audio &amp; Default Alarms
          </Typography>
          <Stack spacing={2.5} sx={{ mt: 1.5 }}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  select
                  label="Default Warning Duration"
                  size="small"
                  fullWidth
                  value={
                    WARNING_PRESETS_MS.includes(
                      settings.defaultWarningMs as (typeof WARNING_PRESETS_MS)[number],
                    )
                      ? settings.defaultWarningMs
                      : 60_000
                  }
                  onChange={(e) => updateSettings({ defaultWarningMs: Number(e.target.value) })}
                >
                  {WARNING_PRESETS_MS.map((ms) => (
                    <MenuItem key={ms} value={ms}>
                      {formatDuration(ms)} before section end
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <TextField
                    select
                    label="Default Warning Sound"
                    size="small"
                    fullWidth
                    value={settings.defaultWarningSound}
                    onChange={(e) =>
                      updateSettings({ defaultWarningSound: e.target.value as AlarmSoundId })
                    }
                  >
                    {ALARM_SOUNDS.map((sound) => (
                      <MenuItem key={sound.id} value={sound.id}>
                        {sound.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Tooltip title="Preview sound">
                    <IconButton
                      size="small"
                      onClick={() => previewSound(settings.defaultWarningSound)}
                      aria-label="Preview default warning sound"
                    >
                      <PreviewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <TextField
                    select
                    label="Default Section Completion Sound"
                    size="small"
                    fullWidth
                    value={settings.defaultCompletionSound}
                    onChange={(e) =>
                      updateSettings({ defaultCompletionSound: e.target.value as AlarmSoundId })
                    }
                  >
                    {ALARM_SOUNDS.map((sound) => (
                      <MenuItem key={sound.id} value={sound.id}>
                        {sound.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Tooltip title="Preview sound">
                    <IconButton
                      size="small"
                      onClick={() => previewSound(settings.defaultCompletionSound)}
                      aria-label="Preview default completion sound"
                    >
                      <PreviewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Warning Bell Ring Duration (sec)"
                  type="number"
                  size="small"
                  fullWidth
                  slotProps={{ htmlInput: { min: 1, max: 60 } }}
                  value={settings.warningBellDurationSec}
                  onChange={(e) =>
                    updateSettings({
                      warningBellDurationSec: Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1))),
                    })
                  }
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="End Bell Ring Duration (sec)"
                  type="number"
                  size="small"
                  fullWidth
                  slotProps={{ htmlInput: { min: 1, max: 60 } }}
                  value={settings.endBellDurationSec}
                  onChange={(e) =>
                    updateSettings({
                      endBellDurationSec: Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1))),
                    })
                  }
                />
              </Grid>
            </Grid>

            <Stack spacing={1.5} sx={{ maxWidth: 460 }}>
              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ minWidth: 150 }}>
                  Master Volume ({Math.round(settings.volume * 100)}%)
                </Typography>
                <Slider
                  value={settings.volume}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(_e, val) => updateSettings({ volume: val as number })}
                  aria-label="Master alarm volume"
                />
              </Stack>

              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ minWidth: 150 }}>
                  Warning Volume ({Math.round(settings.warningVolume * 100)}%)
                </Typography>
                <Slider
                  value={settings.warningVolume}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(_e, val) => updateSettings({ warningVolume: val as number })}
                  aria-label="Warning alarm volume"
                />
              </Stack>

              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ minWidth: 150 }}>
                  Countdown Volume ({Math.round(settings.countdownVolume * 100)}%)
                </Typography>
                <Slider
                  value={settings.countdownVolume}
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!settings.countdownEnabled}
                  onChange={(_e, val) => updateSettings({ countdownVolume: val as number })}
                  aria-label="Countdown audio volume"
                />
              </Stack>

              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary" sx={{ minWidth: 150 }}>
                  Completion Volume ({Math.round(settings.completionVolume * 100)}%)
                </Typography>
                <Slider
                  value={settings.completionVolume}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(_e, val) => updateSettings({ completionVolume: val as number })}
                  aria-label="Completion alarm volume"
                />
              </Stack>
            </Stack>

            <Stack spacing={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.countdownEnabled}
                    onChange={(e) => updateSettings({ countdownEnabled: e.target.checked })}
                  />
                }
                label="Enable final 10-second audio countdown (10…1)"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.sectionCompletionEnabled}
                    onChange={(e) => updateSettings({ sectionCompletionEnabled: e.target.checked })}
                  />
                }
                label="Enable section completion alarms by default"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.muted}
                    onChange={(e) => updateSettings({ muted: e.target.checked })}
                  />
                }
                label="Mute all alarms"
              />
            </Stack>

            <Divider />

            <Stack spacing={1.5}>
              <Typography variant="subtitle2">Sound Previews</Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PreviewIcon fontSize="small" />}
                  onClick={() => previewCue('timer-started', settings.completionVolume)}
                >
                  Timer Started
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PreviewIcon fontSize="small" />}
                  onClick={() => previewCue('warning', settings.warningVolume, settings.warningBellDurationSec)}
                >
                  Warning Bell ({settings.warningBellDurationSec}s)
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PreviewIcon fontSize="small" />}
                  onClick={() => previewCue('section-completed', settings.completionVolume)}
                >
                  Section Completed
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PreviewIcon fontSize="small" />}
                  onClick={() => previewCue('timer-completed', settings.completionVolume, settings.endBellDurationSec)}
                >
                  End Bell ({settings.endBellDurationSec}s)
                </Button>
              </Stack>

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                  Final 10-Second Individual Countdown Previews
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((sec) => {
                    const cue = countdownCueForSecond(sec);
                    return (
                      <Button
                        key={sec}
                        size="small"
                        variant="outlined"
                        sx={{ minWidth: 40, px: 1 }}
                        onClick={() => cue && previewCue(cue, settings.countdownVolume)}
                        aria-label={`Preview countdown ${sec}`}
                      >
                        {sec}
                      </Button>
                    );
                  })}
                </Stack>
              </Box>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Screen Wake Lock & PWA */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Screen Wake Lock &amp; Offline App (PWA)
          </Typography>
          <Stack spacing={2} sx={{ mt: 1.5 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={settings.keepAwake}
                  onChange={(e) => updateSettings({ keepAwake: e.target.checked })}
                />
              }
              label="Keep screen awake while a timer is running"
            />
            <Typography variant="caption" color="text.secondary">
              {wakeLockService.isSupported()
                ? 'Screen Wake Lock API is supported in this browser.'
                : 'Screen Wake Lock API is not supported in this browser; keep your screen active manually during presentations.'}
            </Typography>

            <Divider />

            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
              {canInstall && (
                <Button
                  variant="contained"
                  color="secondary"
                  startIcon={<InstallIcon />}
                  onClick={() => void promptInstall()}
                >
                  Install Sequence Timer
                </Button>
              )}
              <Typography variant="body2" color="text.secondary">
                {isInstalled
                  ? 'Sequence Timer is installed as a standalone offline-ready app.'
                  : 'Install Sequence Timer via your browser menu (Add to Home Screen on iOS/Android, or Install App in Chrome/Edge) for offline standalone use.'}
              </Typography>
            </Stack>

            <Alert severity="info">
              Browser limitation: Web browsers cannot guarantee precise background alarm playback when a device is
              locked, suspended, or the browser app is terminated. Keep Sequence Timer open and the screen awake during
              important talks, exams, or meetings.
            </Alert>
          </Stack>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all settings?"
        description="This will restore theme, volume, alarm defaults, and display preferences to their original values. Your saved timers will not be affected."
        confirmLabel="Reset Settings"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetSettings();
          setConfirmReset(false);
        }}
      />
    </Stack>
  );
}
