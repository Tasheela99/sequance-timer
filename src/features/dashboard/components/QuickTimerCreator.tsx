import {
  Add as PlusIcon,
  PlayArrow as PlayIcon,
  Remove as MinusIcon,
  Tune as TuneIcon,
  VolumeUp as SpeakerIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Switch,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { WARNING_LEVEL_STYLES, type WarningLevel } from '../../../constants/warningLevels';
import type { AppSettings, TimerWarningMarker } from '../../../models/types';
import { audioService } from '../../../services/audio.service';
import { COUNTDOWN_FONT_FAMILY } from '../../../theme/theme';
import {
  distributeEqual,
  durationFromParts,
  formatClockTime,
  formatDuration,
} from '../../../utils/duration.utils';
import { MainTimerWarningsCard } from '../../timer-builder/components/MainTimerWarningsCard';

export type QuickMode = 1 | 2 | 3 | 4 | 'custom';

export interface QuickTimerCreatorProps {
  settings: AppSettings;
  nowEpochMs: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCustomize: (data: {
    name: string;
    durationMs: number;
    mode: QuickMode;
    customWarnings: TimerWarningMarker[];
  }) => void;
  onSaveAndStart: (data: {
    name: string;
    durationMs: number;
    mode: QuickMode;
    customWarnings: TimerWarningMarker[];
  }) => void;
}

const DURATION_PRESETS: { label: string; minutes: number }[] = [
  { label: '5 min', minutes: 5 },
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: '20 min', minutes: 20 },
  { label: '30 min', minutes: 30 },
  { label: '1 hr', minutes: 60 },
];

const MODE_OPTIONS: { value: QuickMode; label: string }[] = [
  { value: 1, label: 'Single' },
  { value: 2, label: '2 sections' },
  { value: 3, label: '3 sections' },
  { value: 4, label: '4 sections' },
  { value: 'custom', label: 'Custom' },
];

const SEGMENT_COLORS = ['#6366F1', '#F87171', '#14B8A6', '#F59E0B', '#A855F7'] as const;

interface PreviewSegment {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  color: string;
  badgeLabel: string;
  badgeTone: 'warning' | 'end';
}

function StepHeader({ step, title }: { step: number; title: string }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.25 }}>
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
  );
}

export function QuickTimerCreator({
  settings,
  nowEpochMs,
  onUpdateSettings,
  onCustomize,
  onSaveAndStart,
}: QuickTimerCreatorProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [name, setName] = useState('Quick Session');
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(20);
  const [seconds, setSeconds] = useState(0);
  const [mode, setMode] = useState<QuickMode>(2);
  const [customWarnings, setCustomWarnings] = useState<TimerWarningMarker[]>([]);

  const durationMs = durationFromParts(hours, minutes, seconds);

  const customWarningsValid =
    mode !== 'custom' ||
    (customWarnings.length <= 4 &&
      customWarnings.every((w) => w.atElapsedMs > 0 && w.atElapsedMs < durationMs) &&
      new Set(customWarnings.filter((w) => w.enabled).map((w) => w.atElapsedMs)).size ===
        customWarnings.filter((w) => w.enabled).length);

  const minRequiredMs = mode === 'custom' ? 1000 : mode;
  const isValid = name.trim().length > 0 && durationMs >= minRequiredMs && customWarningsValid;

  const applyPresetMinutes = (totalMinutes: number) => {
    if (totalMinutes >= 60) {
      setHours(Math.floor(totalMinutes / 60));
      setMinutes(totalMinutes % 60);
    } else {
      setHours(0);
      setMinutes(totalMinutes);
    }
    setSeconds(0);
  };

  const segments = useMemo<PreviewSegment[]>(() => {
    if (durationMs <= 0) return [];

    if (mode === 'custom') {
      const sorted = customWarnings
        .filter((w) => w.enabled && w.atElapsedMs > 0 && w.atElapsedMs < durationMs)
        .sort((a, b) => a.atElapsedMs - b.atElapsedMs);

      if (sorted.length === 0) {
        return [
          {
            id: 'full',
            title: 'Full session',
            startMs: 0,
            endMs: durationMs,
            durationMs,
            color: SEGMENT_COLORS[0],
            badgeLabel: 'End bell',
            badgeTone: 'end',
          },
        ];
      }

      const result: PreviewSegment[] = [];
      let cursor = 0;
      sorted.forEach((marker, idx) => {
        const level = Math.min(4, idx + 1) as WarningLevel;
        result.push({
          id: marker.id,
          title: marker.label?.trim() || `Part ${idx + 1}`,
          startMs: cursor,
          endMs: marker.atElapsedMs,
          durationMs: marker.atElapsedMs - cursor,
          color: WARNING_LEVEL_STYLES[level].color,
          badgeLabel: 'Warning bell',
          badgeTone: 'warning',
        });
        cursor = marker.atElapsedMs;
      });
      result.push({
        id: 'final',
        title: `Part ${sorted.length + 1} · final stretch`,
        startMs: cursor,
        endMs: durationMs,
        durationMs: durationMs - cursor,
        color: '#F87171',
        badgeLabel: 'End bell',
        badgeTone: 'end',
      });
      return result;
    }

    if (mode === 1 || durationMs < mode) {
      return [
        {
          id: 'single',
          title: 'Full session',
          startMs: 0,
          endMs: durationMs,
          durationMs,
          color: SEGMENT_COLORS[0],
          badgeLabel: 'End bell',
          badgeTone: 'end',
        },
      ];
    }

    const parts = distributeEqual(durationMs, mode);
    let cursor = 0;
    return parts.map((partMs, idx) => {
      const startMs = cursor;
      const endMs = cursor + partMs;
      cursor = endMs;
      const isLast = idx === parts.length - 1;
      return {
        id: `part-${idx + 1}`,
        title: isLast ? `Part ${idx + 1} · final stretch` : `Part ${idx + 1}`,
        startMs,
        endMs,
        durationMs: partMs,
        color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
        badgeLabel: isLast ? 'End bell' : 'Warning bell',
        badgeTone: isLast ? 'end' : 'warning',
      };
    });
  }, [durationMs, mode, customWarnings]);

  const finishesAtText = useMemo(
    () => formatClockTime(new Date(nowEpochMs + durationMs)),
    [nowEpochMs, durationMs],
  );

  const modeHelperText =
    mode === 1
      ? 'Runs as one continuous timer with the end bell at completion.'
      : mode === 'custom'
        ? 'Add up to 4 custom warning bell points anywhere along the timeline.'
        : 'The talk is split into equal parts, and the warning bell rings at each break.';

  const fieldBg = isDark ? 'rgba(15, 23, 42, 0.55)' : 'rgba(15, 23, 42, 0.03)';
  const pillBorder = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.14)';

  const payload = {
    name: name.trim() || 'Quick Session',
    durationMs,
    mode,
    customWarnings,
  };

  return (
    <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
      {/* Left Column: Numbered Creation Card */}
      <Grid size={{ xs: 12, lg: 7 }}>
        <Card sx={{ borderRadius: 4 }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack spacing={3}>
              {/* Step 1: Name your timer */}
              <Box>
                <StepHeader step={1} title="Name your timer" />
                <InputBase
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Quick Session"
                  fullWidth
                  inputProps={{ 'aria-label': 'Timer Name' }}
                  sx={{
                    px: 2,
                    py: 1.25,
                    borderRadius: 2.5,
                    bgcolor: fieldBg,
                    border: `1px solid ${pillBorder}`,
                    fontSize: '0.95rem',
                    fontWeight: 500,
                    '&.Mui-focused': {
                      borderColor: 'primary.main',
                    },
                  }}
                />
              </Box>

              {/* Step 2: How long do you have? */}
              <Box>
                <StepHeader step={2} title="How long do you have?" />

                {/* Preset Pills */}
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', mb: 2 }} useFlexGap>
                  {DURATION_PRESETS.map((preset) => {
                    const active = durationMs === preset.minutes * 60_000;
                    return (
                      <Button
                        key={preset.minutes}
                        size="small"
                        variant={active ? 'contained' : 'outlined'}
                        onClick={() => applyPresetMinutes(preset.minutes)}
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
                      value: hours,
                      max: 99,
                      onChange: (v: number) => setHours(v),
                    },
                    {
                      label: 'MINUTES',
                      value: minutes,
                      max: 59,
                      onChange: (v: number) => setMinutes(v),
                    },
                    {
                      label: 'SECONDS',
                      value: seconds,
                      max: 59,
                      onChange: (v: number) => setSeconds(v),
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

              {/* Step 3: When should the warning bell ring? */}
              <Box>
                <StepHeader step={3} title="When should the warning bell ring?" />
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                  {MODE_OPTIONS.map((opt) => {
                    const active = mode === opt.value;
                    return (
                      <Button
                        key={String(opt.value)}
                        size="small"
                        variant={active ? 'contained' : 'outlined'}
                        onClick={() => setMode(opt.value)}
                        sx={{
                          borderRadius: 999,
                          height: 38,
                          minWidth: 84,
                          px: 2.25,
                          borderColor: active ? 'primary.main' : pillBorder,
                          color: active ? 'primary.contrastText' : 'text.primary',
                          bgcolor: active ? 'primary.main' : 'transparent',
                          '&:hover': {
                            bgcolor: active ? 'primary.dark' : 'action.hover',
                            borderColor: active ? 'primary.dark' : 'text.secondary',
                          },
                        }}
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  {modeHelperText}
                </Typography>

                {mode === 'custom' && (
                  <Box sx={{ mt: 2 }}>
                    <MainTimerWarningsCard
                      warnings={customWarnings}
                      totalDurationMs={durationMs}
                      displayFormat={settings.displayFormat}
                      previewVolume={settings.warningVolume * settings.volume}
                      onChange={setCustomWarnings}
                    />
                  </Box>
                )}
              </Box>

              {/* Step 4: Bell & sound */}
              <Box>
                <StepHeader step={4} title="Bell & sound" />

                <Grid container spacing={2}>
                  {/* Warning Bell Stepper */}
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        mb: 0.75,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        color: 'warning.main',
                      }}
                    >
                      WARNING BELL LENGTH
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Paper
                        variant="outlined"
                        sx={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          px: 0.75,
                          height: 44,
                          borderRadius: 2.5,
                          bgcolor: fieldBg,
                          borderColor: pillBorder,
                        }}
                      >
                        <IconButton
                          size="small"
                          aria-label="Decrease warning bell duration"
                          onClick={() =>
                            onUpdateSettings({
                              warningBellDurationSec: Math.max(1, settings.warningBellDurationSec - 1),
                            })
                          }
                        >
                          <MinusIcon fontSize="small" />
                        </IconButton>
                        <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {settings.warningBellDurationSec} sec
                        </Typography>
                        <IconButton
                          size="small"
                          aria-label="Increase warning bell duration"
                          onClick={() =>
                            onUpdateSettings({
                              warningBellDurationSec: Math.min(60, settings.warningBellDurationSec + 1),
                            })
                          }
                        >
                          <PlusIcon fontSize="small" />
                        </IconButton>
                      </Paper>

                      <Tooltip title={`Preview Warning Bell (${settings.warningBellDurationSec}s)`}>
                        <IconButton
                          aria-label="Preview warning bell"
                          onClick={() =>
                            void audioService.playCue(
                              'warning',
                              Math.max(0.05, settings.warningVolume * settings.volume),
                              false,
                              settings.warningBellDurationSec,
                            )
                          }
                          sx={{
                            width: 44,
                            height: 44,
                            borderRadius: 2.5,
                            bgcolor: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.1)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: 'warning.main',
                            '&:hover': { bgcolor: 'rgba(245, 158, 11, 0.24)' },
                          }}
                        >
                          <SpeakerIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Grid>

                  {/* End Bell Stepper */}
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        mb: 0.75,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        color: 'primary.light',
                      }}
                    >
                      END BELL LENGTH
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Paper
                        variant="outlined"
                        sx={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          px: 0.75,
                          height: 44,
                          borderRadius: 2.5,
                          bgcolor: fieldBg,
                          borderColor: pillBorder,
                        }}
                      >
                        <IconButton
                          size="small"
                          aria-label="Decrease end bell duration"
                          onClick={() =>
                            onUpdateSettings({
                              endBellDurationSec: Math.max(1, settings.endBellDurationSec - 1),
                            })
                          }
                        >
                          <MinusIcon fontSize="small" />
                        </IconButton>
                        <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {settings.endBellDurationSec} sec
                        </Typography>
                        <IconButton
                          size="small"
                          aria-label="Increase end bell duration"
                          onClick={() =>
                            onUpdateSettings({
                              endBellDurationSec: Math.min(60, settings.endBellDurationSec + 1),
                            })
                          }
                        >
                          <PlusIcon fontSize="small" />
                        </IconButton>
                      </Paper>

                      <Tooltip title={`Preview End Bell (${settings.endBellDurationSec}s)`}>
                        <IconButton
                          aria-label="Preview end bell"
                          onClick={() =>
                            void audioService.playCue(
                              'timer-completed',
                              Math.max(0.05, settings.completionVolume * settings.volume),
                              false,
                              settings.endBellDurationSec,
                            )
                          }
                          sx={{
                            width: 44,
                            height: 44,
                            borderRadius: 2.5,
                            bgcolor: isDark ? 'rgba(99, 102, 241, 0.16)' : 'rgba(79, 70, 229, 0.1)',
                            border: '1px solid rgba(99, 102, 241, 0.35)',
                            color: 'primary.light',
                            '&:hover': { bgcolor: 'rgba(99, 102, 241, 0.26)' },
                          }}
                        >
                          <SpeakerIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Grid>
                </Grid>

                {/* Final 10 seconds countdown row */}
                <Paper
                  variant="outlined"
                  sx={{
                    mt: 2,
                    px: 2,
                    py: 1.5,
                    borderRadius: 2.5,
                    bgcolor: fieldBg,
                    borderColor: pillBorder,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      Final 10 seconds countdown
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      A tick on every second before the end bell.
                    </Typography>
                  </Box>
                  <Switch
                    checked={settings.countdownEnabled}
                    onChange={(e) => onUpdateSettings({ countdownEnabled: e.target.checked })}
                    slotProps={{ input: { 'aria-label': 'Final 10 seconds countdown' } }}
                  />
                </Paper>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      {/* Right Column: Live Preview Card + Stacked Full-Width CTAs */}
      <Grid size={{ xs: 12, lg: 5 }}>
        <Stack spacing={2}>
          <Card sx={{ borderRadius: 4 }}>
            <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
              <Stack spacing={2.5}>
                {/* Header row */}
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
                    label={name.trim() || 'Untitled Timer'}
                    sx={{
                      bgcolor: isDark ? 'rgba(99, 102, 241, 0.18)' : 'rgba(79, 70, 229, 0.1)',
                      color: isDark ? '#A5B4FC' : 'primary.main',
                      fontWeight: 600,
                      maxWidth: 180,
                    }}
                  />
                </Stack>

                {/* Big Total Time */}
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
                    {formatDuration(durationMs, settings.displayFormat)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                    Finishes at {finishesAtText} if you start now
                  </Typography>
                </Box>

                {/* Segmented Colored Timeline Bar */}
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
                    {segments.map((seg) => (
                      <Box
                        key={seg.id}
                        sx={{
                          width: `${durationMs > 0 ? (seg.durationMs / durationMs) * 100 : 100}%`,
                          bgcolor: seg.color,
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
                      {formatDuration(durationMs, settings.displayFormat)}
                    </Typography>
                  </Stack>
                </Box>

                <Divider />

                {/* Segment Breakdown Rows */}
                <Stack spacing={1.5}>
                  {segments.map((seg) => (
                    <Stack
                      key={seg.id}
                      direction="row"
                      spacing={1.25}
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <Box
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            bgcolor: seg.color,
                            flexShrink: 0,
                          }}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                            {seg.title}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatDuration(seg.startMs, settings.displayFormat)} →{' '}
                            {formatDuration(seg.endMs, settings.displayFormat)}
                          </Typography>
                        </Box>
                      </Stack>

                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {formatDuration(seg.durationMs, settings.displayFormat)}
                        </Typography>
                        <Chip
                          size="small"
                          label={seg.badgeLabel}
                          sx={{
                            height: 24,
                            fontSize: 11,
                            fontWeight: 700,
                            bgcolor:
                              seg.badgeTone === 'warning'
                                ? isDark
                                  ? 'rgba(245, 158, 11, 0.16)'
                                  : 'rgba(245, 158, 11, 0.12)'
                                : isDark
                                  ? 'rgba(99, 102, 241, 0.2)'
                                  : 'rgba(79, 70, 229, 0.12)',
                            color:
                              seg.badgeTone === 'warning'
                                ? 'warning.main'
                                : isDark
                                  ? '#A5B4FC'
                                  : 'primary.main',
                          }}
                        />
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              </Stack>
            </CardContent>
          </Card>

          {/* Stacked Full-Width Primary & Secondary Buttons */}
          <Button
            variant="contained"
            size="large"
            fullWidth
            startIcon={<PlayIcon />}
            disabled={!isValid}
            onClick={() => onSaveAndStart(payload)}
            sx={{ height: 52, borderRadius: 3, fontSize: '1rem' }}
          >
            Save &amp; Start
          </Button>

          <Button
            variant="outlined"
            size="large"
            fullWidth
            startIcon={<TuneIcon />}
            disabled={!isValid}
            onClick={() => onCustomize(payload)}
            sx={{ height: 48, borderRadius: 3 }}
          >
            Customize in Builder
          </Button>
        </Stack>
      </Grid>
    </Grid>
  );
}
