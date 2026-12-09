import {
  Add as NewIcon,
  AutoFixHigh as ApplyAllIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  PlayArrow as StartIcon,
  Save as SaveIcon,
  Tune as OptionsIcon,
  VolumeUp as PreviewIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ALARM_SOUNDS, WARNING_PRESETS_MS } from '../../constants/alarms';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import type { AlarmSoundId, TimerNode, TimerTemplate } from '../../models/types';
import { audioService } from '../../services/audio.service';
import { formatClockTime, formatDuration } from '../../utils/duration.utils';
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
import { DurationInputs } from './components/DurationInputs';
import { ExecutionPreviewPanel } from './components/ExecutionPreviewPanel';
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

const QUICK_DURATION_CHIPS = [5, 10, 15, 20, 30, 60] as const;

export function TimerBuilderPage() {
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
    setBuilderDraft,
    saveTemplate,
    loadTemplateIntoPlayer,
    notify,
  } = useApp();

  const template = state.builderDraft;
  const displayFormat = state.settings.displayFormat;

  const [nowEpochMs] = useState<number>(() => Date.now());
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [editingNode, setEditingNode] = useState<EditingNodeState | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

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

  return (
    <Stack spacing={3}>
      {/* Header */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
      >
        <Box>
          <Typography variant="h4">Timer Builder</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Set your total duration, then split into sections or add custom warnings.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          <Button variant="outlined" startIcon={<NewIcon />} onClick={handleNewTimer}>
            New
          </Button>
          <Button
            variant="outlined"
            startIcon={<SaveIcon />}
            disabled={!isValid}
            onClick={handleSaveTimer}
          >
            Save Timer
          </Button>
          <Button
            variant="contained"
            startIcon={<StartIcon />}
            disabled={!isValid}
            onClick={handleStartTimer}
          >
            Start Timer
          </Button>
        </Stack>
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

      {/* Clean Essentials Card + Collapsible Advanced Options */}
      <Card>
        <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
          <Stack spacing={2.5}>
            <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, md: 5 }}>
                <TextField
                  label="Timer Name"
                  value={template.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  error={!template.name.trim()}
                  helperText={!template.name.trim() ? 'Timer name is required.' : undefined}
                  fullWidth
                  size="small"
                />
              </Grid>

              <Grid size={{ xs: 12, md: 7 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, mr: 0.5 }}>
                      Quick set:
                    </Typography>
                    {QUICK_DURATION_CHIPS.map((mins) => {
                      const active = template.root.durationMs === mins * 60_000;
                      return (
                        <Chip
                          key={mins}
                          label={`${mins}m`}
                          size="small"
                          color={active ? 'primary' : 'default'}
                          variant={active ? 'filled' : 'outlined'}
                          onClick={() => handleRootDurationChange(mins * 60_000)}
                          sx={{ cursor: 'pointer', fontWeight: 600 }}
                        />
                      );
                    })}
                  </Stack>

                  <DurationInputs
                    durationMs={template.root.durationMs}
                    onChange={handleRootDurationChange}
                  />
                </Stack>
              </Grid>
            </Grid>

            {/* Summary & Advanced Toggle Row */}
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' } }}
            >
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }} useFlexGap>
                <Chip
                  label={`Total: ${formatDuration(stats.totalMs, displayFormat)}`}
                  color="primary"
                  size="small"
                />
                <Chip
                  label={`${stats.executableSections} section${stats.executableSections === 1 ? '' : 's'}`}
                  variant="outlined"
                  size="small"
                />
                <Chip label={`Depth ${stats.depth}`} variant="outlined" size="small" />
                <Chip label={`${configuredAlarmsCount} alarms`} variant="outlined" size="small" />
                <Chip
                  label={`Est. finish: ${estimatedEndTime}`}
                  color="secondary"
                  variant="outlined"
                  size="small"
                />
              </Stack>

              <Button
                size="small"
                color="inherit"
                startIcon={<OptionsIcon fontSize="small" />}
                endIcon={advancedOpen ? <CollapseIcon /> : <ExpandIcon />}
                onClick={() => setAdvancedOpen((prev) => !prev)}
                sx={{ flexShrink: 0 }}
              >
                {advancedOpen ? 'Hide Description & Defaults' : 'Description & Default Alarms'}
              </Button>
            </Stack>

            {/* Collapsible Description & Default Alarm Settings */}
            <Collapse in={advancedOpen}>
              <Divider sx={{ mb: 2.5 }} />
              <Stack spacing={2}>
                <TextField
                  label="Description (optional)"
                  value={template.description}
                  onChange={(e) => updateTemplate((prev) => ({ ...prev, description: e.target.value }))}
                  fullWidth
                  size="small"
                  multiline
                  minRows={2}
                />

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
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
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
                        >
                          <PreviewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 4 }}>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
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
                        <IconButton
                          size="small"
                          disabled={!template.finalAlarmEnabled}
                          onClick={() => previewSound(template.finalAlarmSound)}
                          aria-label="Preview final completion sound"
                        >
                          <PreviewIcon fontSize="small" />
                        </IconButton>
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
            </Collapse>
          </Stack>
        </CardContent>
      </Card>

      {/* Main Timer Warnings (up to 4 elapsed-time markers) */}
      <MainTimerWarningsCard
        warnings={template.customWarnings ?? []}
        totalDurationMs={template.root.durationMs}
        displayFormat={displayFormat}
        previewVolume={state.settings.warningVolume * state.settings.volume}
        onChange={(customWarnings) => updateTemplate((prev) => ({ ...prev, customWarnings }))}
      />

      {/* Main Builder Area: Recursive Tree + Execution Order Preview */}
      <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={1.5}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="h6">Section Hierarchy</Typography>
              <Typography variant="caption" color="text.secondary">
                Click 1–4 on any section to divide recursively
              </Typography>
            </Stack>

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
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <ExecutionPreviewPanel sections={compiled.sections} displayFormat={displayFormat} />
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
