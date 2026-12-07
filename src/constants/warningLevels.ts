export type WarningLevel = 1 | 2 | 3 | 4;

export const WARNING_LEVEL_STYLES: Record<
  WarningLevel,
  { color: string; bgDark: string; bgLight: string; badge: string; defaultMessage: string }
> = {
  1: {
    color: '#0EA5E9',
    bgDark: 'rgba(14, 165, 233, 0.16)',
    bgLight: 'rgba(14, 165, 233, 0.1)',
    badge: 'Warning 1',
    defaultMessage: 'First checkpoint reached — Stay on pace',
  },
  2: {
    color: '#8B5CF6',
    bgDark: 'rgba(139, 92, 246, 0.18)',
    bgLight: 'rgba(139, 92, 246, 0.1)',
    badge: 'Warning 2',
    defaultMessage: 'Checkpoint reached — Keep moving smoothly',
  },
  3: {
    color: '#F59E0B',
    bgDark: 'rgba(245, 158, 11, 0.18)',
    bgLight: 'rgba(245, 158, 11, 0.12)',
    badge: 'Warning 3',
    defaultMessage: 'Time check — Begin wrapping up soon',
  },
  4: {
    color: '#EF4444',
    bgDark: 'rgba(239, 68, 68, 0.2)',
    bgLight: 'rgba(239, 68, 68, 0.12)',
    badge: 'Final Warning',
    defaultMessage: 'Final warning — Time is almost up!',
  },
};
