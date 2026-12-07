import { Stack, TextField } from '@mui/material';
import { durationFromParts, partsFromDuration } from '../../../utils/duration.utils';

export interface DurationInputsProps {
  durationMs: number;
  onChange: (nextMs: number) => void;
  size?: 'small' | 'medium';
  disabled?: boolean;
  labelPrefix?: string;
}

export function DurationInputs({
  durationMs,
  onChange,
  size = 'small',
  disabled = false,
  labelPrefix = '',
}: DurationInputsProps) {
  const { hours, minutes, seconds } = partsFromDuration(durationMs);

  const update = (nextH: number, nextM: number, nextS: number) => {
    onChange(durationFromParts(nextH, nextM, nextS));
  };

  return (
    <Stack direction="row" spacing={1.25}>
      <TextField
        label={`${labelPrefix}Hours`}
        type="number"
        size={size}
        disabled={disabled}
        value={hours}
        slotProps={{ htmlInput: { min: 0, max: 99 } }}
        onChange={(e) => update(Number(e.target.value) || 0, minutes, seconds)}
        sx={{ width: 92 }}
      />
      <TextField
        label={`${labelPrefix}Min`}
        type="number"
        size={size}
        disabled={disabled}
        value={minutes}
        slotProps={{ htmlInput: { min: 0, max: 59 } }}
        onChange={(e) => update(hours, Number(e.target.value) || 0, seconds)}
        sx={{ width: 92 }}
      />
      <TextField
        label={`${labelPrefix}Sec`}
        type="number"
        size={size}
        disabled={disabled}
        value={seconds}
        slotProps={{ htmlInput: { min: 0, max: 59 } }}
        onChange={(e) => update(hours, minutes, Number(e.target.value) || 0)}
        sx={{ width: 92 }}
      />
    </Stack>
  );
}
