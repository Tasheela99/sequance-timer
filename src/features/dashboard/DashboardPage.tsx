import {
  Add as AddIcon,
  DeleteOutlined as DeleteIcon,
  Edit as EditIcon,
  PlayArrow as PlayIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import { createLeaf, createTemplate } from '../../models/factory';
import type { TimerTemplate, TimerWarningMarker } from '../../models/types';
import { audioService } from '../../services/audio.service';
import { formatDuration, formatLiveDuration } from '../../utils/duration.utils';
import { divideNode, timerStats } from '../../utils/tree.utils';
import { computeSnapshot } from '../timer-player/engine/timerEngine';
import { QuickTimerCreator, type QuickMode } from './components/QuickTimerCreator';

export function DashboardPage() {
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
    updateSettings,
    setBuilderDraft,
    loadTemplateIntoPlayer,
    saveTemplate,
    deleteTemplate,
    setSession,
    notify,
  } = useApp();

  const [nowEpochMs] = useState<number>(() => Date.now());
  const [deletingTemplate, setDeletingTemplate] = useState<TimerTemplate | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState(false);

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

  const buildFromCreator = (data: {
    name: string;
    durationMs: number;
    mode: QuickMode;
    customWarnings: TimerWarningMarker[];
  }): TimerTemplate => {
    const alarm = defaultAlarmFromSettings();
    const rootAlarm =
      data.mode === 'custom' && data.customWarnings.length > 0
        ? { ...alarm, warningEnabled: false }
        : alarm;
    let root = createLeaf(data.name, data.durationMs, rootAlarm);
    if (data.mode !== 'custom' && data.mode > 1) {
      root = divideNode(root, root.id, data.mode, alarm);
    }
    return createTemplate({
      name: data.name,
      root,
      defaultAlarm: alarm,
      customWarnings: data.mode === 'custom' ? data.customWarnings : [],
    });
  };

  const handleQuickCustomize = (data: {
    name: string;
    durationMs: number;
    mode: QuickMode;
    customWarnings: TimerWarningMarker[];
  }) => {
    setBuilderDraft(buildFromCreator(data));
    navigate('/builder');
  };

  const handleQuickStart = (data: {
    name: string;
    durationMs: number;
    mode: QuickMode;
    customWarnings: TimerWarningMarker[];
  }) => {
    const tpl = buildFromCreator(data);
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
            Set it up once, hit start, and let the bells keep you on time.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleCreateNew}
          sx={{ minWidth: 180 }}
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
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteIcon />}
                  onClick={() => setConfirmDeleteSession(true)}
                >
                  Delete Session
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PlayIcon />}
                  onClick={() => navigate('/player')}
                >
                  Continue Active Timer
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* 2-Column Quick Timer Creator with Live Preview */}
      <QuickTimerCreator
        settings={state.settings}
        nowEpochMs={nowEpochMs}
        onUpdateSettings={updateSettings}
        onCustomize={handleQuickCustomize}
        onSaveAndStart={handleQuickStart}
      />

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
                    <CardActions sx={{ px: 2, pb: 2, pt: 0, gap: 1 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditIcon />}
                        onClick={() => handleOpenTemplate(tpl)}
                        sx={{ flex: 1 }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<PlayIcon />}
                        onClick={() => handleStartTemplate(tpl)}
                        sx={{ flex: 1 }}
                      >
                        Start
                      </Button>
                      <Tooltip title={`Delete "${tpl.name}"`}>
                        <IconButton
                          size="small"
                          color="error"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={() => setDeletingTemplate(tpl)}
                          sx={{
                            width: 36,
                            height: 36,
                            borderRadius: 2,
                            border: '1px solid',
                            borderColor: 'error.main',
                          }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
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
                <CardActions sx={{ px: 2, pb: 2, pt: 0, gap: 1.25 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<EditIcon />}
                    onClick={() => handleEditPreset(index)}
                    sx={{ flex: 1 }}
                  >
                    Customize
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<PlayIcon />}
                    onClick={() => handleStartPreset(index)}
                    sx={{ flex: 1 }}
                  >
                    Start
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Stack>
      <ConfirmDialog
        open={deletingTemplate !== null}
        title="Delete saved timer?"
        description={`Are you sure you want to permanently delete "${deletingTemplate?.name ?? ''}"?`}
        confirmLabel="Delete Timer"
        destructive
        onCancel={() => setDeletingTemplate(null)}
        onConfirm={() => {
          if (deletingTemplate) deleteTemplate(deletingTemplate.id);
          setDeletingTemplate(null);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteSession}
        title="Delete active session?"
        description={`This will stop and remove the active "${activeSession?.template.name ?? ''}" session. Your saved template will not be deleted.`}
        confirmLabel="Delete Session"
        destructive
        onCancel={() => setConfirmDeleteSession(false)}
        onConfirm={() => {
          audioService.stopAll();
          setSession(null);
          notify('Active session deleted', 'info');
          setConfirmDeleteSession(false);
        }}
      />
    </Stack>
  );
}
