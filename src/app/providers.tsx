import { CssBaseline, ThemeProvider, useMediaQuery } from '@mui/material';
import { useMemo, type ReactNode } from 'react';
import { AppProvider, useApp } from '../contexts/AppContext';
import { createAppTheme } from '../theme/theme';

function ThemeBridge({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const resolvedMode: 'light' | 'dark' =
    state.settings.themeMode === 'system'
      ? prefersDark
        ? 'dark'
        : 'light'
      : state.settings.themeMode;

  const reducedMotion = state.settings.reducedMotion || prefersReducedMotion;

  const theme = useMemo(
    () => createAppTheme(resolvedMode, reducedMotion),
    [resolvedMode, reducedMotion],
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <ThemeBridge>{children}</ThemeBridge>
    </AppProvider>
  );
}
