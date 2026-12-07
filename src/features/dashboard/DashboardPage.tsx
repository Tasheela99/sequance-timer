import {
  Add as AddIcon,
  Edit as EditIcon,
  PlayArrow as PlayIcon,
  Schedule as ClockIcon,
  Tune as TuneIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Grid,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import { computeSnapshot } from '../timer-player/engine/timerEngine';
import { createLeaf, createTemplate } from '../../models/factory';
import type { TimerTemplate, TimerWarningMarker } from '../../models/types';
import { durationFromParts, formatDuration, formatLiveDuration } from '../../utils/duration.utils';
import { divideNode, timerStats } from '../../utils/tree.utils';
import { MainTimerWarningsCard } from '../timer-builder/components/MainTimerWarningsCard';

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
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
            Build hierarchical sequential countdowns and run them distraction-free.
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

      {/* Quick Timer Creation */}
      <Card>
        <CardContent>
          <Stack spacing={2.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <ClockIcon color="primary" fontSize="small" />
              <Typography variant="h6">Quick Timer Creation</Typography>
            </Stack>

            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField
                  label="Timer Name"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 4, sm: 2, md: 1.5 }}>
                <TextField
                  label="Hours"
                  type="number"
                  size="small"
                  fullWidth
                  slotProps={{ htmlInput: { min: 0, max: 99 } }}
                  value={quickHours}
                  onChange={(e) => setQuickHours(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                />
              </Grid>
              <Grid size={{ xs: 4, sm: 2, md: 1.5 }}>
                <TextField
                  label="Minutes"
                  type="number"
                  size="small"
                  fullWidth
                  slotProps={{ htmlInput: { min: 0, max: 59 } }}
                  value={quickMinutes}
                  onChange={(e) => setQuickMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                />
              </Grid>
              <Grid size={{ xs: 4, sm: 2, md: 1.5 }}>
                <TextField
                  label="Seconds"
                  type="number"
                  size="small"
                  fullWidth
                  slotProps={{ htmlInput: { min: 0, max: 59 } }}
                  value={quickSeconds}
                  onChange={(e) => setQuickSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3.5 }}>
                <TextField
                  select
                  label="Initial Division"
                  size="small"
                  fullWidth
                  value={quickMode}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setQuickMode(raw === 'custom' ? 'custom' : (Number(raw) as 1 | 2 | 3 | 4));
                  }}
                >
                  <MenuItem value={1}>1 Section (Undivided)</MenuItem>
                  <MenuItem value={2}>2 Equal Sections</MenuItem>
                  <MenuItem value={3}>3 Equal Sections</MenuItem>
                  <MenuItem value={4}>4 Equal Sections</MenuItem>
                  <MenuItem value="custom">Custom Warnings (Up to 4)</MenuItem>
                </TextField>
              </Grid>
            </Grid>

            {quickMode === 'custom' && (
              <MainTimerWarningsCard
                warnings={quickCustomWarnings}
                totalDurationMs={quickDurationMs}
                displayFormat={state.settings.displayFormat}
                previewVolume={state.settings.warningVolume * state.settings.volume}
                onChange={setQuickCustomWarnings}
              />
            )}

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
