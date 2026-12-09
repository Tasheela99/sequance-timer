import {
  Add as NewIcon,
  AutoFixHigh as ApplyAllIcon,
  DeleteOutlined as DeleteIcon,
  PlayArrow as StartIcon,
  Save as SaveIcon,
  VolumeUp as PreviewIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  InputBase,
  List,
  ListItem,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ALARM_SOUNDS, WARNING_PRESETS_MS } from '../../constants/alarms';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import type { AlarmSoundId, TimerNode, TimerTemplate } from '../../models/types';
import { audioService } from '../../services/audio.service';
import { COUNTDOWN_FONT_FAMILY } from '../../theme/theme';
import {
  durationFromParts,
  formatClockTime,
  formatDuration,
  partsFromDuration,
} from '../../utils/duration.utils';
import { compileTimer } from '../../utils/sequence.utils';
import {
  applyAlarmToLeaves,
  divideNode,
  duplicateNode,
  formatNumberPath,
  moveNode,
  removeChildren,
  renameNode,
  resetEqual,
  setNodeAlarm,
  setNodeDuration,
  subtreeHasNestedWork,
  timerStats,
  walkNodes,
} from '../../utils/tree.utils';
import { validateTemplate, warningNotes } from '../../utils/validation.utils';
import { MainTimerWarningsCard } from './components/MainTimerWarningsCard';
import { NodeEditDialog, type NodeEditResult } from './components/NodeEditDialog';
import { TimerTreeNode } from './components/TimerTreeNode';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  action: () => void;
}

interface EditingNodeState {
  node: TimerNode;
  path: number[];
  parentDurationMs: number | null;
  siblingCount: number;
}

const DURATION_PRESETS: { label: string; minutes: number }[] = [
  { label: '5 min', minutes: 5 },
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: '20 min', minutes: 20 },
  { label: '30 min', minutes: 30 },
  { label: '1 hr', minutes: 60 },
];

const SEGMENT_COLORS = ['#6366F1', '#F87171', '#14B8A6', '#F59E0B', '#A855F7', '#0EA5E9'] as const;

function StepHeader({ step, title, right }: { step: number; title: string; right?: string }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.25 }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
        <Box
          sx={{
            width: 24,
            height: 24,
            borderRadius: '50%',
            bgcolor: isDark ? 'rgba(99, 102, 241, 0.22)' : 'rgba(79, 70, 229, 0.12)',
            color: isDark ? '#A5B4FC' : 'primary.main',
            display: 'grid',
            placeItems: 'center',
            fontSize: 12,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {step}
        </Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
      </Stack>
      {right && (
        <Typography variant="caption" color="text.secondary">
          {right}
        </Typography>
      )}
    </Stack>
  );
}

export function TimerBuilderPage() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
    setBuilderDraft,
    saveTemplate,
    deleteTemplate,
    loadTemplateIntoPlayer,
    notify,
  } = useApp();

  const template = state.builderDraft;
  const displayFormat = state.settings.displayFormat;
  const isSavedTemplate = state.templates.some((t) => t.id === template.id);

  const [nowEpochMs] = useState<number>(() => Date.now());
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [editingNode, setEditingNode] = useState<EditingNodeState | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const updateTemplate = (updater: (prev: TimerTemplate) => TimerTemplate) => {
    setBuilderDraft(updater(template));
  };

  const issues = useMemo(() => validateTemplate(template), [template]);
  const isValid = issues.length === 0;
  const stats = useMemo(() => timerStats(template.root), [template.root]);
  const compiled = useMemo(() => compileTimer(template.root), [template.root]);
  const notes = useMemo(
    () => warningNotes(template.root, template.defaultAlarm.warningBeforeMs),
    [template.root, template.defaultAlarm.warningBeforeMs],
  );

  const configuredAlarmsCount = useMemo(() => {
    let count = template.finalAlarmEnabled ? 1 : 0;
    count += (template.customWarnings ?? []).filter((w) => w.enabled).length;
    walkNodes(template.root, (node) => {
      if (node.alarm.warningEnabled) count += 1;
      if (node.alarm.completionEnabled) count += 1;
    });
    return count;
  }, [template.root, template.finalAlarmEnabled, template.customWarnings]);

  const estimatedEndTime = useMemo(
    () => formatClockTime(new Date(nowEpochMs + stats.totalMs)),
    [nowEpochMs, stats.totalMs],
  );

  const rootParts = partsFromDuration(template.root.durationMs);

  const handleNameChange = (name: string) => {
    updateTemplate((prev) => ({
      ...prev,
      name,
      root: { ...prev.root, name: name || prev.root.name },
    }));
  };

  const handleRootDurationChange = (nextMs: number) => {
    if (nextMs <= 0) return;
    updateTemplate((prev) => ({
      ...prev,
      root: setNodeDuration(prev.root, prev.root.id, nextMs, 'rescale-descendants'),
    }));
  };

  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDivide = (node: TimerNode, parts: 1 | 2 | 3 | 4) => {
    const perform = () => {
      updateTemplate((prev) => ({
        ...prev,
        root: divideNode(prev.root, node.id, parts, prev.defaultAlarm),
      }));
    };

    if (node.children.length > 0 && subtreeHasNestedWork(node)) {
      setPendingConfirm({
        title: 'Replace existing subsections?',
        description: `"${node.name}" already has configured subsections. Changing its division to ${parts} will replace them.`,
        confirmLabel: 'Replace Subsections',
        action: perform,
      });
    } else {
      perform();
    }
  };

  const handleRemoveSubdivisions = (node: TimerNode) => {
    const perform = () => {
      updateTemplate((prev) => ({
        ...prev,
        root: removeChildren(prev.root, node.id),
      }));
    };

    if (subtreeHasNestedWork(node)) {
      setPendingConfirm({
        title: 'Remove all subdivisions?',
        description: `Removing subdivisions from "${node.name}" will delete all nested sections inside it.`,
        confirmLabel: 'Remove',
        action: perform,
      });
    } else {
      perform();
    }
  };

  const handleDuplicate = (nodeId: string) => {
    const res = duplicateNode(template.root, nodeId);
    if (res.error) {
      notify(res.error, 'warning');
      return;
    }
    updateTemplate((prev) => ({ ...prev, root: res.root }));
  };

  const handleMove = (nodeId: string, direction: -1 | 1) => {
    updateTemplate((prev) => ({ ...prev, root: moveNode(prev.root, nodeId, direction) }));
  };

  const handleResetEqual = (nodeId: string) => {
    updateTemplate((prev) => ({ ...prev, root: resetEqual(prev.root, nodeId) }));
    notify('Reset child sections to equal durations', 'info');
  };

  const handleSaveNodeEdit = (result: NodeEditResult) => {
    if (!editingNode) return;
    const targetId = editingNode.node.id;
    const isRoot = editingNode.path.length === 0;
    updateTemplate((prev) => {
      let nextRoot = renameNode(prev.root, targetId, result.name);
      if (result.durationMs !== editingNode.node.durationMs) {
        nextRoot = setNodeDuration(nextRoot, targetId, result.durationMs, result.durationMode);
      }
      nextRoot = setNodeAlarm(nextRoot, targetId, result.alarm);
      return {
        ...prev,
        name: isRoot ? result.name : prev.name,
        root: nextRoot,
      };
    });
    setEditingNode(null);
  };

  const handleApplyDefaultsToLeaves = () => {
    updateTemplate((prev) => ({
      ...prev,
      root: applyAlarmToLeaves(prev.root, prev.defaultAlarm),
    }));
    notify('Applied default alarm settings to all executable sections', 'success');
  };

  const handleSaveTimer = () => {
    if (!isValid) return;
    saveTemplate(template);
  };

  const handleStartTimer = () => {
    if (!isValid) return;
    saveTemplate(template);
    loadTemplateIntoPlayer(template);
    navigate('/player');
  };

  const handleNewTimer = () => {
    const fresh = TIMER_PRESETS[TIMER_PRESETS.length - 1].build(defaultAlarmFromSettings());
    setBuilderDraft(fresh);
    setCollapsedIds(new Set());
  };

  const previewSound = (sound: AlarmSoundId) => {
    void audioService.play(sound, state.settings.volume, false);
  };

  const fieldBg = isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(15, 23, 42, 0.03)';
  const pillBorder = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.14)';

  return (
    <Stack spacing={3}>
      {/* Page Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box>
          <Typography variant="h4">Timer Builder</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Build your full schedule, divide sections recursively, or add up to 4 custom warnings.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<NewIcon />} onClick={handleNewTimer} sx={{ minWidth: 136 }}>
          New Timer
        </Button>
      </Stack>

      {/* Validation Errors */}
      {!isValid && (
        <Alert severity="error">
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
            Fix {issues.length} configuration {issues.length === 1 ? 'issue' : 'issues'} before saving or starting:
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {issues.slice(0, 5).map((issue, idx) => (
              <li key={`${issue.nodeId}-${idx}`}>
                <Typography variant="body2">
                  <strong>{issue.path}:</strong> {issue.message}
                </Typography>
              </li>
            ))}
          </Box>
        </Alert>
      )}

      {/* Auto-adjusted warning notifications */}
      {notes.length > 0 && (
        <Alert severity="info">
          <Typography variant="body2">
            Some shorter sections had their warning time automatically shortened:{' '}
            {notes.slice(0, 3).join(' ')}
            {notes.length > 3 ? ` (+${notes.length - 3} more)` : ''}
          </Typography>
        </Alert>
      )}

      {/* 2-Column Layout Matching Dashboard Creator */}
      <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
        {/* Left Column: Step-by-Step Configuration + Custom Warnings + Section Tree */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack spacing={3}>
            <Card sx={{ borderRadius: 4 }}>
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Stack spacing={3}>
                  {/* Step 1: Name & description */}
                  <Box>
                    <StepHeader step={1} title="Name your timer" />
                    <Stack spacing={1.5}>
                      <InputBase
                        value={template.name}
                        onChange={(e) => handleNameChange(e.target.value)}
                        placeholder="e.g. 20-Minute Presentation"
                        fullWidth
                        inputProps={{ 'aria-label': 'Timer Name' }}
                        sx={{
                          px: 2,
                          py: 1.25,
                          borderRadius: 2.5,
                          bgcolor: fieldBg,
                          border: `1px solid ${!template.name.trim() ? theme.palette.error.main : pillBorder}`,
                          fontSize: '0.95rem',
                          fontWeight: 500,
                          '&.Mui-focused': { borderColor: 'primary.main' },
                        }}
                      />
                      <InputBase
                        value={template.description}
                        onChange={(e) => updateTemplate((prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="Optional description or presenter notes..."
                        fullWidth
                        multiline
                        minRows={2}
                        inputProps={{ 'aria-label': 'Description (optional)' }}
                        sx={{
                          px: 2,
                          py: 1,
                          borderRadius: 2.5,
                          bgcolor: fieldBg,
                          border: `1px solid ${pillBorder}`,
                          fontSize: '0.88rem',
                          '&.Mui-focused': { borderColor: 'primary.main' },
                        }}
                      />
                    </Stack>
                  </Box>

                  {/* Step 2: How long do you have? */}
                  <Box>
                    <StepHeader step={2} title="How long do you have?" />

                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', mb: 2 }} useFlexGap>
                      {DURATION_PRESETS.map((preset) => {
                        const active = template.root.durationMs === preset.minutes * 60_000;
                        return (
                          <Button
                            key={preset.minutes}
                            size="small"
                            variant={active ? 'contained' : 'outlined'}
                            onClick={() => handleRootDurationChange(preset.minutes * 60_000)}
                            sx={{
                              borderRadius: 999,
                              height: 36,
                              minWidth: 68,
                              px: 2,
                              borderColor: active ? 'primary.main' : pillBorder,
                              color: active ? 'primary.contrastText' : 'text.primary',
                              bgcolor: active ? 'primary.main' : 'transparent',
                              '&:hover': {
                                bgcolor: active ? 'primary.dark' : 'action.hover',
                                borderColor: active ? 'primary.dark' : 'text.secondary',
                              },
                            }}
                          >
                            {preset.label}
                          </Button>
                        );
                      })}
                    </Stack>

                    {/* Big Numeric H : M : S Boxes */}
                    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                      {[
                        {
                          label: 'HOURS',
                          value: rootParts.hours,
                          max: 99,
                          onChange: (v: number) =>
                            handleRootDurationChange(durationFromParts(v, rootParts.minutes, rootParts.seconds)),
                        },
                        {
                          label: 'MINUTES',
                          value: rootParts.minutes,
                          max: 59,
                          onChange: (v: number) =>
                            handleRootDurationChange(durationFromParts(rootParts.hours, v, rootParts.seconds)),
                        },
                        {
                          label: 'SECONDS',
                          value: rootParts.seconds,
                          max: 59,
                          onChange: (v: number) =>
                            handleRootDurationChange(durationFromParts(rootParts.hours, rootParts.minutes, v)),
                        },
                      ].map((item, idx) => (
                        <Box key={item.label} sx={{ display: 'contents' }}>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                display: 'block',
                                mb: 0.75,
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.08em',
                              }}
                            >
                              {item.label}
                            </Typography>
                            <Box
                              sx={{
                                bgcolor: fieldBg,
                                border: `1px solid ${pillBorder}`,
                                borderRadius: 2.5,
                                py: 1.25,
                                px: 1,
                                '&:focus-within': { borderColor: 'primary.main' },
                              }}
                            >
                              <InputBase
                                type="number"
                                value={item.value}
                                onChange={(e) =>
                                  item.onChange(Math.max(0, Math.min(item.max, Number(e.target.value) || 0)))
                                }
                                fullWidth
                                inputProps={{
                                  min: 0,
                                  max: item.max,
                                  'aria-label': item.label,
                                  style: {
                                    textAlign: 'center',
                                    fontSize: '1.65rem',
                                    fontWeight: 700,
                                    fontFamily: COUNTDOWN_FONT_FAMILY,
                                    padding: 0,
                                  },
                                }}
                              />
                            </Box>
                          </Box>
                          {idx < 2 && (
                            <Typography
                              variant="h5"
                              color="text.secondary"
                              sx={{ pt: 2.5, fontWeight: 700, userSelect: 'none' }}
                            >
                              :
                            </Typography>
                          )}
                        </Box>
                      ))}
                    </Stack>
                  </Box>

                  {/* Step 3: Default alarms & transitions */}
                  <Box>
                    <StepHeader step={3} title="Default alarms & transitions" />
                    <Stack spacing={2}>
                      <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <TextField
                            select
                            label="Default Warning"
                            size="small"
                            fullWidth
                            value={
                              WARNING_PRESETS_MS.includes(
                                template.defaultAlarm.warningBeforeMs as (typeof WARNING_PRESETS_MS)[number],
                              )
                                ? template.defaultAlarm.warningBeforeMs
                                : 60_000
                            }
                            onChange={(e) =>
                              updateTemplate((prev) => ({
                                ...prev,
                                defaultAlarm: {
                                  ...prev.defaultAlarm,
                                  warningBeforeMs: Number(e.target.value),
                                },
                              }))
                            }
                          >
                            {WARNING_PRESETS_MS.map((ms) => (
                              <MenuItem key={ms} value={ms}>
                                {formatDuration(ms)} before end
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid>

                        <Grid size={{ xs: 12, sm: 4 }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            <TextField
                              select
                              label="Default Warning Sound"
                              size="small"
                              fullWidth
                              value={template.defaultAlarm.warningSound}
                              onChange={(e) =>
                                updateTemplate((prev) => ({
                                  ...prev,
                                  defaultAlarm: {
                                    ...prev.defaultAlarm,
                                    warningSound: e.target.value as AlarmSoundId,
                                  },
                                }))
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
                                onClick={() => previewSound(template.defaultAlarm.warningSound)}
                                aria-label="Preview default warning sound"
                                sx={{
                                  width: 38,
                                  height: 38,
                                  borderRadius: 2,
                                  bgcolor: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.1)',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                  color: 'warning.main',
                                }}
                              >
                                <PreviewIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </Grid>

                        <Grid size={{ xs: 12, sm: 4 }}>
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            <TextField
                              select
                              label="Final Completion Sound"
                              size="small"
                              fullWidth
                              disabled={!template.finalAlarmEnabled}
                              value={template.finalAlarmSound}
                              onChange={(e) =>
                                updateTemplate((prev) => ({
                                  ...prev,
                                  finalAlarmSound: e.target.value as AlarmSoundId,
                                }))
                              }
                            >
                              {ALARM_SOUNDS.map((sound) => (
                                <MenuItem key={sound.id} value={sound.id}>
                                  {sound.label}
                                </MenuItem>
                              ))}
                            </TextField>
                            <Tooltip title="Preview final sound">
                              <span>
                                <IconButton
                                  size="small"
                                  disabled={!template.finalAlarmEnabled}
                                  onClick={() => previewSound(template.finalAlarmSound)}
                                  aria-label="Preview final completion sound"
                                  sx={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: 2,
                                    bgcolor: isDark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(79, 70, 229, 0.1)',
                                    border: '1px solid rgba(99, 102, 241, 0.35)',
                                    color: 'primary.light',
                                  }}
                                >
                                  <PreviewIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Stack>
                        </Grid>
                      </Grid>

                      <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', alignItems: 'center' }} useFlexGap>
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={template.autoTransition}
                              onChange={(e) =>
                                updateTemplate((prev) => ({ ...prev, autoTransition: e.target.checked }))
                              }
                            />
                          }
                          label={<Typography variant="body2">Auto-transition sections</Typography>}
                        />
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={template.finalAlarmEnabled}
                              onChange={(e) =>
                                updateTemplate((prev) => ({ ...prev, finalAlarmEnabled: e.target.checked }))
                              }
                            />
                          }
                          label={<Typography variant="body2">Final completion alarm</Typography>}
                        />
                        <Button
                          size="small"
                          variant="text"
                          startIcon={<ApplyAllIcon />}
                          onClick={handleApplyDefaultsToLeaves}
                        >
                          Apply defaults to all sections
                        </Button>
                      </Stack>
                    </Stack>
                  </Box>
                </Stack>
              </CardContent>
            </Card>

            {/* Step 4: Main Timer Warnings (up to 4) */}
            <MainTimerWarningsCard
              warnings={template.customWarnings ?? []}
              totalDurationMs={template.root.durationMs}
              displayFormat={displayFormat}
              previewVolume={state.settings.warningVolume * state.settings.volume}
              onChange={(customWarnings) => updateTemplate((prev) => ({ ...prev, customWarnings }))}
            />

            {/* Step 5: Recursive Section Hierarchy */}
            <Card sx={{ borderRadius: 4 }}>
              <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
                <StepHeader
                  step={4}
                  title="Section hierarchy"
                  right="Click 1–4 on any section to divide recursively"
                />
                <TimerTreeNode
                  node={template.root}
                  path={[]}
                  parentDurationMs={template.root.durationMs}
                  siblingIndex={0}
                  siblingCount={1}
                  displayFormat={displayFormat}
                  collapsedIds={collapsedIds}
                  onToggleCollapse={handleToggleCollapse}
                  onDivide={handleDivide}
                  onEdit={(node, path, parentDurationMs, siblingCount) =>
                    setEditingNode({ node, path, parentDurationMs, siblingCount })
                  }
                  onDuplicate={handleDuplicate}
                  onMove={handleMove}
                  onResetEqual={handleResetEqual}
                  onRemoveSubdivisions={handleRemoveSubdivisions}
                />
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        {/* Right Column: Sticky LIVE PREVIEW + Stacked Full-Width Actions */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Stack spacing={2} sx={{ position: { lg: 'sticky' }, top: { lg: 24 } }}>
            <Card sx={{ borderRadius: 4 }}>
              <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
                <Stack spacing={2.5}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 700, letterSpacing: '0.08em' }}
                    >
                      LIVE PREVIEW
                    </Typography>
                    <Chip
                      size="small"
                      label={template.name.trim() || 'Untitled Timer'}
                      sx={{
                        bgcolor: isDark ? 'rgba(99, 102, 241, 0.18)' : 'rgba(79, 70, 229, 0.1)',
                        color: isDark ? '#A5B4FC' : 'primary.main',
                        fontWeight: 600,
                        maxWidth: 180,
                      }}
                    />
                  </Stack>

                  {/* Giant Total Duration */}
                  <Box>
                    <Typography
                      component="div"
                      sx={{
                        fontFamily: COUNTDOWN_FONT_FAMILY,
                        fontSize: { xs: '2.75rem', sm: '3.4rem' },
                        fontWeight: 700,
                        lineHeight: 1.05,
                        letterSpacing: '-0.03em',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatDuration(stats.totalMs, displayFormat)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                      Finishes at {estimatedEndTime} if you start now
                    </Typography>
                  </Box>

                  {/* Segmented Timeline Bar */}
                  <Box>
                    <Box
                      sx={{
                        display: 'flex',
                        width: '100%',
                        height: 12,
                        borderRadius: 999,
                        overflow: 'hidden',
                        gap: '3px',
                        bgcolor: 'action.hover',
                      }}
                    >
                      {compiled.sections.map((sec, idx) => (
                        <Box
                          key={sec.id}
                          sx={{
                            width: `${stats.totalMs > 0 ? (sec.durationMs / stats.totalMs) * 100 : 100}%`,
                            bgcolor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                            borderRadius: 999,
                          }}
                        />
                      ))}
                    </Box>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.75 }}>
                      <Typography variant="caption" color="text.secondary">
                        Start
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatDuration(stats.totalMs, displayFormat)}
                      </Typography>
                    </Stack>
                  </Box>

                  {/* Compact Summary Pills */}
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
                    <Chip size="small" variant="outlined" label={`${stats.executableSections} steps`} />
                    <Chip size="small" variant="outlined" label={`Depth ${stats.depth}`} />
                    <Chip size="small" variant="outlined" label={`${configuredAlarmsCount} alarms`} />
                  </Stack>

                  <Divider />

                  {/* Flattened Execution Order List */}
                  <List dense disablePadding sx={{ maxHeight: 360, overflowY: 'auto' }}>
                    {compiled.sections.map((section, idx) => {
                      const isLast = idx === compiled.sections.length - 1;
                      const segColor = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                      return (
                        <ListItem
                          key={section.id}
                          disableGutters
                          sx={{
                            py: 1,
                            borderBottom: isLast ? 'none' : '1px solid',
                            borderColor: 'divider',
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1.25}
                            sx={{ alignItems: 'center', justifyContent: 'space-between', width: '100%', minWidth: 0 }}
                          >
                            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                              <Box
                                sx={{
                                  width: 10,
                                  height: 10,
                                  borderRadius: '50%',
                                  bgcolor: segColor,
                                  flexShrink: 0,
                                }}
                              />
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                                  {section.name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  #{section.path}
                                  {section.alarm.warningEnabled
                                    ? ` · Warn -${formatDuration(section.alarm.warningBeforeMs, displayFormat)}`
                                    : ''}
                                </Typography>
                              </Box>
                            </Stack>

                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                {formatDuration(section.durationMs, displayFormat)}
                              </Typography>
                              <Chip
                                size="small"
                                label={isLast ? 'End bell' : 'Warning'}
                                sx={{
                                  height: 24,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  bgcolor: isLast
                                    ? isDark
                                      ? 'rgba(99, 102, 241, 0.2)'
                                      : 'rgba(79, 70, 229, 0.12)'
                                    : isDark
                                      ? 'rgba(245, 158, 11, 0.16)'
                                      : 'rgba(245, 158, 11, 0.12)',
                                  color: isLast
                                    ? isDark
                                      ? '#A5B4FC'
                                      : 'primary.main'
                                    : 'warning.main',
                                }}
                              />
                            </Stack>
                          </Stack>
                        </ListItem>
                      );
                    })}
                  </List>
                </Stack>
              </CardContent>
            </Card>

            {/* Stacked Full-Width Primary & Secondary Actions */}
            <Button
              variant="contained"
              size="large"
              fullWidth
              startIcon={<StartIcon />}
              disabled={!isValid}
              onClick={handleStartTimer}
              sx={{ height: 52, borderRadius: 3, fontSize: '1rem' }}
            >
              Start Timer
            </Button>

            <Button
              variant="outlined"
              size="large"
              fullWidth
              startIcon={<SaveIcon />}
              disabled={!isValid}
              onClick={handleSaveTimer}
              sx={{ height: 48, borderRadius: 3 }}
            >
              Save Timer
            </Button>

            {isSavedTemplate && (
              <Button
                variant="outlined"
                color="error"
                size="large"
                fullWidth
                startIcon={<DeleteIcon />}
                onClick={() =>
                  setPendingConfirm({
                    title: 'Delete saved timer?',
                    description: `Are you sure you want to permanently delete "${template.name}"?`,
                    confirmLabel: 'Delete Timer',
                    action: () => {
                      deleteTemplate(template.id);
                      handleNewTimer();
                    },
                  })
                }
                sx={{ height: 46, borderRadius: 3 }}
              >
                Delete Timer
              </Button>
            )}
          </Stack>
        </Grid>
      </Grid>

      <NodeEditDialog
        open={editingNode !== null}
        node={editingNode?.node ?? null}
        isRoot={editingNode ? editingNode.path.length === 0 : false}
        pathLabel={editingNode ? formatNumberPath(editingNode.path) : ''}
        parentDurationMs={editingNode?.parentDurationMs ?? null}
        siblingCount={editingNode?.siblingCount ?? 1}
        onSave={handleSaveNodeEdit}
        onClose={() => setEditingNode(null)}
      />

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        destructive
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          pendingConfirm?.action();
          setPendingConfirm(null);
        }}
      />
    </Stack>
  );
}
