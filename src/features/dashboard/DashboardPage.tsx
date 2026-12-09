import {
  Add as AddIcon,
  Edit as EditIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  NotificationsActive as BellIcon,
  PlayArrow as PlayIcon,
  Schedule as ClockIcon,
  Stop as StopIcon,
  Tune as TuneIcon,
  VolumeUp as PreviewIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Collapse,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  Paper,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import { createLeaf, createTemplate } from '../../models/factory';
import type { TimerTemplate, TimerWarningMarker } from '../../models/types';
import { audioService } from '../../services/audio.service';
import { durationFromParts, formatDuration, formatLiveDuration } from '../../utils/duration.utils';
import { divideNode, timerStats } from '../../utils/tree.utils';
import { MainTimerWarningsCard } from '../timer-builder/components/MainTimerWarningsCard';
import { computeSnapshot } from '../timer-player/engine/timerEngine';

const QUICK_DURATION_CHIPS = [5, 10, 15, 20, 30, 60] as const;

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
    updateSettings,
    setBuilderDraft,
    loadTemplateIntoPlayer,
    saveTemplate,
  } = useApp();

  const [quickName, setQuickName] = useState('Quick Session');
  const [quickHours, setQuickHours] = useState(0);
  const [quickMinutes, setQuickMinutes] = useState(20);
  const [quickSeconds, setQuickSeconds] = useState(0);
  const [quickMode, setQuickMode] = useState<1 | 2 | 3 | 4 | 'custom'>(2);
  const [quickCustomWarnings, setQuickCustomWarnings] = useState<TimerWarningMarker[]>([]);
  const [soundOptionsOpen, setSoundOptionsOpen] = useState(false);

  const [nowEpochMs] = useState<number>(() => Date.now());

  const activeSession = state.session;
  const activeSnapshot = useMemo(() => {
    if (!activeSession || (activeSession.status !== 'RUNNING' && activeSession.status !== 'PAUSED')) {
      return null;
    }
    return computeSnapshot(activeSession, nowEpochMs);
  }, [activeSession, nowEpochMs]);

  const recentTemplates = useMemo(() => {
    const byId = new Map(state.templates.map((t) => [t.id, t]));
    const ordered: TimerTemplate[] = [];
    for (const id of state.recentIds) {
      const tpl = byId.get(id);
      if (tpl) ordered.push(tpl);
    }
    for (const tpl of state.templates) {
      if (!ordered.some((o) => o.id === tpl.id)) {
        ordered.push(tpl);
      }
    }
    return ordered.slice(0, 6);
  }, [state.templates, state.recentIds]);

  const quickDurationMs = durationFromParts(quickHours, quickMinutes, quickSeconds);
  const quickCustomWarningsValid =
    quickMode !== 'custom' ||
    (quickCustomWarnings.length <= 4 &&
      quickCustomWarnings.every((w) => w.atElapsedMs > 0 && w.atElapsedMs < quickDurationMs) &&
      new Set(quickCustomWarnings.filter((w) => w.enabled).map((w) => w.atElapsedMs)).size ===
        quickCustomWarnings.filter((w) => w.enabled).length);
  const minRequiredMs = quickMode === 'custom' ? 1000 : quickMode;
  const quickValid = quickName.trim().length > 0 && quickDurationMs >= minRequiredMs && quickCustomWarningsValid;

  const applyQuickMinutes = (minutes: number) => {
    if (minutes >= 60) {
      setQuickHours(Math.floor(minutes / 60));
      setQuickMinutes(minutes % 60);
    } else {
      setQuickHours(0);
      setQuickMinutes(minutes);
    }
    setQuickSeconds(0);
  };

  const buildQuickTemplate = (): TimerTemplate => {
    const alarm = defaultAlarmFromSettings();
    const rootAlarm =
      quickMode === 'custom' && quickCustomWarnings.length > 0
        ? { ...alarm, warningEnabled: false }
        : alarm;
    let root = createLeaf(quickName.trim() || 'Quick Session', quickDurationMs, rootAlarm);
    if (quickMode !== 'custom' && quickMode > 1) {
      root = divideNode(root, root.id, quickMode, alarm);
    }
    return createTemplate({
      name: quickName.trim() || 'Quick Session',
      root,
      defaultAlarm: alarm,
      customWarnings: quickMode === 'custom' ? quickCustomWarnings : [],
    });
  };

  const handleQuickCustomize = () => {
    if (!quickValid) return;
    setBuilderDraft(buildQuickTemplate());
    navigate('/builder');
  };

  const handleQuickStart = () => {
    if (!quickValid) return;
    const tpl = buildQuickTemplate();
    saveTemplate(tpl);
    loadTemplateIntoPlayer(tpl);
    navigate('/player');
  };

  const handleCreateNew = () => {
    const alarm = defaultAlarmFromSettings();
    const fresh = TIMER_PRESETS[TIMER_PRESETS.length - 1].build(alarm);
    setBuilderDraft(fresh);
    navigate('/builder');
  };

  const handleEditPreset = (presetIndex: number) => {
    const alarm = defaultAlarmFromSettings();
    const built = TIMER_PRESETS[presetIndex].build(alarm);
    setBuilderDraft(built);
    navigate('/builder');
  };

  const handleStartPreset = (presetIndex: number) => {
    const alarm = defaultAlarmFromSettings();
    const built = TIMER_PRESETS[presetIndex].build(alarm);
    loadTemplateIntoPlayer(built);
    navigate('/player');
  };

  const handleOpenTemplate = (template: TimerTemplate) => {
    setBuilderDraft(template);
    navigate('/builder');
  };

  const handleStartTemplate = (template: TimerTemplate) => {
    loadTemplateIntoPlayer(template);
    navigate('/player');
  };

  return (
    <Stack spacing={4}>
      {/* Page Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box>
          <Typography variant="h4">Dashboard</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Create a timer in seconds, or pick a ready-made preset below.
          </Typography>
        </Box>
        <Button
          variant="contained"
          size="large"
          startIcon={<AddIcon />}
          onClick={handleCreateNew}
        >
          Create New Timer
        </Button>
      </Stack>

      {/* Continue Active Timer Banner */}
      {activeSession && activeSnapshot && (
        <Card
          sx={{
            borderColor: activeSession.status === 'RUNNING' ? 'primary.main' : 'warning.main',
            borderWidth: 1.5,
          }}
        >
          <CardContent>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
            >
              <Stack spacing={0.5}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip
                    label={activeSession.status === 'RUNNING' ? 'Running' : 'Paused'}
                    color={activeSession.status === 'RUNNING' ? 'success' : 'warning'}
                    size="small"
                  />
                  <Typography variant="subtitle1">{activeSession.template.name}</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Section {activeSnapshot.currentIndex + 1} of {activeSnapshot.totalSections}:{' '}
                  <strong>{activeSnapshot.currentSection?.name}</strong> —{' '}
                  {formatLiveDuration(activeSnapshot.totalRemainingMs, state.settings.displayFormat, 'ceil')} total remaining
                </Typography>
              </Stack>
              <Button
                variant="contained"
                startIcon={<PlayIcon />}
                onClick={() => navigate('/player')}
              >
                Continue Active Timer
              </Button>
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* Guided Quick Timer Creation */}
      <Card>
        <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
          <Stack spacing={3}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }} useFlexGap>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <ClockIcon color="primary" fontSize="small" />
                <Typography variant="h6">Quick Timer Creation</Typography>
              </Stack>
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={`Total: ${formatDuration(quickDurationMs, state.settings.displayFormat)}`}
              />
            </Stack>

            {/* Step 1: Name & Duration */}
            <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, md: 5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}>
                  1. Name your timer
                </Typography>
                <TextField
                  placeholder="e.g. Team Presentation"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  fullWidth
                  size="small"
                />
              </Grid>

              <Grid size={{ xs: 12, md: 7 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}>
                  2. Choose duration
                </Typography>
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
                    {QUICK_DURATION_CHIPS.map((mins) => {
                      const active = quickDurationMs === mins * 60_000;
                      return (
                        <Chip
                          key={mins}
                          label={`${mins}m`}
                          size="small"
                          color={active ? 'primary' : 'default'}
                          variant={active ? 'filled' : 'outlined'}
                          onClick={() => applyQuickMinutes(mins)}
                          sx={{ cursor: 'pointer', fontWeight: 600 }}
                        />
                      );
                    })}
                  </Stack>

                  <Stack direction="row" spacing={1.25}>
                    <TextField
                      label="Hours"
                      type="number"
                      size="small"
                      slotProps={{ htmlInput: { min: 0, max: 99 } }}
                      value={quickHours}
                      onChange={(e) => setQuickHours(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                      sx={{ width: 96 }}
                    />
                    <TextField
                      label="Minutes"
                      type="number"
                      size="small"
                      slotProps={{ htmlInput: { min: 0, max: 59 } }}
                      value={quickMinutes}
                      onChange={(e) => setQuickMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                      sx={{ width: 96 }}
                    />
                    <TextField
                      label="Seconds"
                      type="number"
                      size="small"
                      slotProps={{ htmlInput: { min: 0, max: 59 } }}
                      value={quickSeconds}
                      onChange={(e) => setQuickSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                      sx={{ width: 96 }}
                    />
                  </Stack>
                </Stack>
              </Grid>
            </Grid>

            {/* Step 3: Structure / Warnings */}
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, fontWeight: 600 }}>
                3. Split into sections or set custom warnings
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                color="primary"
                value={quickMode}
                onChange={(_e, val: 1 | 2 | 3 | 4 | 'custom' | null) => {
                  if (val !== null) setQuickMode(val);
                }}
                sx={{ flexWrap: 'wrap', gap: 0.75, '& .MuiToggleButton-root': { borderRadius: '10px !important', border: '1px solid', borderColor: 'divider' } }}
              >
                <ToggleButton value={1}>Single Timer</ToggleButton>
                <ToggleButton value={2}>2 Sections</ToggleButton>
                <ToggleButton value={3}>3 Sections</ToggleButton>
                <ToggleButton value={4}>4 Sections</ToggleButton>
                <ToggleButton value="custom">Custom Warnings (Up to 4)</ToggleButton>
              </ToggleButtonGroup>
            </Box>

            {quickMode === 'custom' && (
              <MainTimerWarningsCard
                warnings={quickCustomWarnings}
                totalDurationMs={quickDurationMs}
                displayFormat={state.settings.displayFormat}
                previewVolume={state.settings.warningVolume * state.settings.volume}
                onChange={setQuickCustomWarnings}
              />
            )}

            {/* Collapsible Bell & Sound Options */}
            <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2.5, bgcolor: 'action.hover' }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
                  <BellIcon color="warning" fontSize="small" />
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Bell &amp; Sound Options
                  </Typography>
                  <Chip size="small" variant="outlined" label={`Warning Bell: ${state.settings.warningBellDurationSec}s`} />
                  <Chip size="small" variant="outlined" label={`End Bell: ${state.settings.endBellDurationSec}s`} />
                  <Chip
                    size="small"
                    variant="outlined"
                    color={state.settings.countdownEnabled ? 'primary' : 'default'}
                    label={`10s Countdown: ${state.settings.countdownEnabled ? 'On' : 'Off'}`}
                  />
                </Stack>

                <Button
                  size="small"
                  color="inherit"
                  endIcon={soundOptionsOpen ? <CollapseIcon /> : <ExpandIcon />}
                  onClick={() => setSoundOptionsOpen((prev) => !prev)}
                >
                  {soundOptionsOpen ? 'Hide' : 'Adjust'}
                </Button>
              </Stack>

              <Collapse in={soundOptionsOpen}>
                <Divider sx={{ my: 1.5 }} />
                <Grid container spacing={2} sx={{ alignItems: 'center' }}>
                  <Grid size={{ xs: 12, sm: 5, md: 4 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                      <TextField
                        label="Warning Bell Duration (sec)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ htmlInput: { min: 1, max: 60 } }}
                        value={state.settings.warningBellDurationSec}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1)));
                          updateSettings({ warningBellDurationSec: val });
                        }}
                      />
                      <Tooltip title={`Preview Warning Bell (${state.settings.warningBellDurationSec}s)`}>
                        <IconButton
                          size="small"
                          color="warning"
                          onClick={() =>
                            void audioService.playCue(
                              'warning',
                              Math.max(0.05, state.settings.warningVolume * state.settings.volume),
                              false,
                              state.settings.warningBellDurationSec,
                            )
                          }
                          aria-label="Preview warning bell"
                        >
                          <PreviewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 5, md: 4 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                      <TextField
                        label="End Bell Duration (sec)"
                        type="number"
                        size="small"
                        fullWidth
                        slotProps={{ htmlInput: { min: 1, max: 60 } }}
                        value={state.settings.endBellDurationSec}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(60, Math.round(Number(e.target.value) || 1)));
                          updateSettings({ endBellDurationSec: val });
                        }}
                      />
                      <Tooltip title={`Preview End Bell (${state.settings.endBellDurationSec}s)`}>
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() =>
                            void audioService.playCue(
                              'timer-completed',
                              Math.max(0.05, state.settings.completionVolume * state.settings.volume),
                              false,
                              state.settings.endBellDurationSec,
                            )
                          }
                          aria-label="Preview end bell"
                        >
                          <PreviewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 12, md: 4 }}>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={state.settings.countdownEnabled}
                            onChange={(e) => updateSettings({ countdownEnabled: e.target.checked })}
                          />
                        }
                        label={<Typography variant="body2">Final 10s Countdown Sound</Typography>}
                        sx={{ m: 0 }}
                      />
                      <Button
                        size="small"
                        variant="text"
                        color="inherit"
                        startIcon={<StopIcon />}
                        onClick={() => audioService.stopAll()}
                      >
                        Stop Bell
                      </Button>
                    </Stack>
                  </Grid>
                </Grid>
              </Collapse>
            </Paper>

            {/* Action Buttons */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
              <Button
                variant="outlined"
                startIcon={<TuneIcon />}
                disabled={!quickValid}
                onClick={handleQuickCustomize}
              >
                Customize in Builder
              </Button>
              <Button
                variant="contained"
                size="large"
                startIcon={<PlayIcon />}
                disabled={!quickValid}
                onClick={handleQuickStart}
              >
                Save &amp; Start
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {/* Recently Created / Saved Templates */}
      <Stack spacing={2}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">
            {state.templates.length > 0 ? 'Recent & Saved Timers' : 'Saved Timers'}
          </Typography>
          {state.templates.length > 0 && (
            <Button size="small" onClick={() => navigate('/saved')}>
              View All ({state.templates.length})
            </Button>
          )}
        </Stack>

        {recentTemplates.length === 0 ? (
          <Card>
            <CardContent>
              <Typography variant="body2" color="text.secondary">
                You haven&apos;t saved any timers yet. Create one above or customize a preset below.
              </Typography>
            </CardContent>
          </Card>
        ) : (
          <Grid container spacing={2}>
            {recentTemplates.map((tpl) => {
              const stats = timerStats(tpl.root);
              return (
                <Grid key={tpl.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                  <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Typography variant="subtitle1" noWrap>
                        {tpl.name}
                      </Typography>
                      {tpl.description && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{
                            mt: 0.5,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {tpl.description}
                        </Typography>
                      )}
                      <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap>
                        <Chip
                          size="small"
                          label={formatDuration(stats.totalMs, state.settings.displayFormat)}
                          color="primary"
                          variant="outlined"
                        />
                        <Chip
                          size="small"
                          label={`${stats.executableSections} section${stats.executableSections === 1 ? '' : 's'}`}
                          variant="outlined"
                        />
                        <Chip size="small" label={`Depth ${stats.depth}`} variant="outlined" />
                      </Stack>
                    </CardContent>
                    <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'space-between' }}>
                      <Button
                        size="small"
                        startIcon={<EditIcon />}
                        onClick={() => handleOpenTemplate(tpl)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<PlayIcon />}
                        onClick={() => handleStartTemplate(tpl)}
                      >
                        Start
                      </Button>
                    </CardActions>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        )}
      </Stack>

      {/* Quick-Start Presets */}
      <Stack spacing={2}>
        <Box>
          <Typography variant="h6">Quick-Start Presets</Typography>
          <Typography variant="body2" color="text.secondary">
            Every preset can be started immediately or customized in the Timer Builder.
          </Typography>
        </Box>

        <Grid container spacing={2}>
          {TIMER_PRESETS.map((preset, index) => (
            <Grid key={preset.id} size={{ xs: 12, sm: 6, lg: 4 }}>
              <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <CardContent sx={{ flexGrow: 1 }}>
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Typography variant="subtitle1">{preset.label}</Typography>
                    <Chip size="small" label={`${preset.durationMinutes} min`} color="secondary" variant="outlined" />
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {preset.tagline}
                  </Typography>
                </CardContent>
                <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'space-between' }}>
                  <Button
                    size="small"
                    startIcon={<EditIcon />}
                    onClick={() => handleEditPreset(index)}
                  >
                    Customize
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<PlayIcon />}
                    onClick={() => handleStartPreset(index)}
                  >
                    Start
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Stack>
    </Stack>
  );
}
