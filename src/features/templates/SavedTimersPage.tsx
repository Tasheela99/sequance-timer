import {
  Add as AddIcon,
  ContentCopy as DuplicateIcon,
  DeleteOutlined as DeleteIcon,
  Download as ExportIcon,
  DriveFileRenameOutline as RenameIcon,
  Edit as EditIcon,
  PlayArrow as StartIcon,
  Search as SearchIcon,
  Upload as ImportIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { TIMER_PRESETS } from '../../constants/presets';
import { useApp } from '../../contexts/AppContext';
import type { TimerTemplate } from '../../models/types';
import { formatDuration } from '../../utils/duration.utils';
import { parseTimerImport, serializeTemplates } from '../../utils/import.utils';
import { timerStats } from '../../utils/tree.utils';

type SortKey = 'updated' | 'name' | 'duration-asc' | 'duration-desc';

function downloadJson(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SavedTimersPage() {
  const navigate = useNavigate();
  const {
    state,
    defaultAlarmFromSettings,
    setBuilderDraft,
    loadTemplateIntoPlayer,
    deleteTemplate,
    renameTemplate,
    duplicateTemplate,
    importTemplates,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [importError, setImportError] = useState<string | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<TimerTemplate | null>(null);
  const [renamingTemplate, setRenamingTemplate] = useState<TimerTemplate | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const list = trimmed
      ? state.templates.filter(
          (tpl) =>
            tpl.name.toLowerCase().includes(trimmed) ||
            tpl.description.toLowerCase().includes(trimmed),
        )
      : [...state.templates];

    list.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'duration-asc':
          return a.root.durationMs - b.root.durationMs;
        case 'duration-desc':
          return b.root.durationMs - a.root.durationMs;
        case 'updated':
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });

    return list;
  }, [state.templates, query, sortBy]);

  const handleCreateNew = () => {
    setBuilderDraft(TIMER_PRESETS[TIMER_PRESETS.length - 1].build(defaultAlarmFromSettings()));
    navigate('/builder');
  };

  const handleExportAll = () => {
    if (state.templates.length === 0) return;
    const json = serializeTemplates(state.templates);
    downloadJson('sequence-timers-export.json', json);
    notify(`Exported ${state.templates.length} timer(s)`, 'success');
  };

  const handleExportOne = (tpl: TimerTemplate) => {
    const slug = tpl.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'timer';
    downloadJson(`${slug}.json`, serializeTemplates([tpl]));
    notify(`Exported "${tpl.name}"`, 'success');
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = parseTimerImport(parsed);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      if (result.templates.length === 0) {
        setImportError('The imported file contains no timers.');
        return;
      }
      importTemplates(result.templates);
    } catch {
      setImportError('Invalid JSON file. Please select a valid Sequence Timer export.');
    }
  };

  const openRenameDialog = (tpl: TimerTemplate) => {
    setRenamingTemplate(tpl);
    setRenameValue(tpl.name);
  };

  const confirmRename = () => {
    if (!renamingTemplate || !renameValue.trim()) return;
    renameTemplate(renamingTemplate.id, renameValue.trim());
    setRenamingTemplate(null);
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
          <Typography variant="h4">Saved Timers</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Manage, search, export, and import your locally stored hierarchical timers.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void handleImportFile(e)}
          />
          <Button
            variant="outlined"
            startIcon={<ImportIcon />}
            onClick={() => fileInputRef.current?.click()}
            sx={{ minWidth: 136 }}
          >
            Import JSON
          </Button>
          <Button
            variant="outlined"
            startIcon={<ExportIcon />}
            disabled={state.templates.length === 0}
            onClick={handleExportAll}
            sx={{ minWidth: 136 }}
          >
            Export All
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreateNew} sx={{ minWidth: 136 }}>
            New Timer
          </Button>
        </Stack>
      </Stack>

      {importError && (
        <Alert severity="error" onClose={() => setImportError(null)}>
          Import failed: {importError}
        </Alert>
      )}

      {/* Search & Sort Controls */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          placeholder="Search saved timers..."
          size="small"
          fullWidth
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField
          select
          label="Sort by"
          size="small"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="updated">Recently Updated</MenuItem>
          <MenuItem value="name">Name (A–Z)</MenuItem>
          <MenuItem value="duration-asc">Duration (Shortest)</MenuItem>
          <MenuItem value="duration-desc">Duration (Longest)</MenuItem>
        </TextField>
      </Stack>

      {/* Template Grid */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 5 }}>
            <Typography variant="h6" gutterBottom>
              {state.templates.length === 0 ? 'No saved timers yet' : 'No matching timers'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {state.templates.length === 0
                ? 'Create a timer in the Timer Builder or import a JSON backup.'
                : 'Try adjusting your search query.'}
            </Typography>
            {state.templates.length === 0 && (
              <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreateNew}>
                Create Your First Timer
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((tpl) => {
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

                    <Stack direction="row" spacing={0.75} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap>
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

                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                      Updated {new Date(tpl.updatedAt).toLocaleDateString()}
                    </Typography>
                  </CardContent>

                  <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'space-between' }}>
                    <Stack direction="row" spacing={0.25}>
                      <Tooltip title="Edit in Builder">
                        <IconButton
                          size="small"
                          onClick={() => {
                            setBuilderDraft(tpl);
                            navigate('/builder');
                          }}
                          aria-label={`Edit ${tpl.name}`}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Rename">
                        <IconButton
                          size="small"
                          onClick={() => openRenameDialog(tpl)}
                          aria-label={`Rename ${tpl.name}`}
                        >
                          <RenameIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Duplicate">
                        <IconButton
                          size="small"
                          onClick={() => duplicateTemplate(tpl.id)}
                          aria-label={`Duplicate ${tpl.name}`}
                        >
                          <DuplicateIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Export JSON">
                        <IconButton
                          size="small"
                          onClick={() => handleExportOne(tpl)}
                          aria-label={`Export ${tpl.name}`}
                        >
                          <ExportIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => setDeletingTemplate(tpl)}
                          aria-label={`Delete ${tpl.name}`}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>

                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<StartIcon />}
                      onClick={() => {
                        loadTemplateIntoPlayer(tpl);
                        navigate('/player');
                      }}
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

      {/* Rename Dialog */}
      <Dialog open={renamingTemplate !== null} onClose={() => setRenamingTemplate(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Rename Timer</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Timer Name"
            fullWidth
            size="small"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') confirmRename();
            }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRenamingTemplate(null)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" disabled={!renameValue.trim()} onClick={confirmRename}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deletingTemplate !== null}
        title="Delete saved timer?"
        description={`Are you sure you want to permanently delete "${deletingTemplate?.name ?? ''}"?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingTemplate(null)}
        onConfirm={() => {
          if (deletingTemplate) deleteTemplate(deletingTemplate.id);
          setDeletingTemplate(null);
        }}
      />
    </Stack>
  );
}
