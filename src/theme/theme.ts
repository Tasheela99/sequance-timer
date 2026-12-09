import { createTheme, type Theme } from '@mui/material/styles';

export const BRAND_TOKENS = {
  primary: '#4F46E5',
  primaryLight: '#6366F1',
  primaryDark: '#4338CA',
  secondary: '#0D9488',
  secondaryLight: '#14B8A6',
  secondaryDark: '#0F766E',
  lightBg: '#F8FAFC',
  lightSurface: '#FFFFFF',
  darkBg: '#0F172A',
  darkSurface: '#1E293B',
  warning: '#F59E0B',
  success: '#16A34A',
  error: '#DC2626',
} as const;

export const COUNTDOWN_FONT_FAMILY =
  "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export function createAppTheme(mode: 'light' | 'dark', reducedMotion: boolean): Theme {
  const isDark = mode === 'dark';
  const borderColor = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.08)';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: BRAND_TOKENS.primary,
        light: BRAND_TOKENS.primaryLight,
        dark: BRAND_TOKENS.primaryDark,
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: BRAND_TOKENS.secondary,
        light: BRAND_TOKENS.secondaryLight,
        dark: BRAND_TOKENS.secondaryDark,
        contrastText: '#FFFFFF',
      },
      warning: {
        main: BRAND_TOKENS.warning,
      },
      success: {
        main: BRAND_TOKENS.success,
      },
      error: {
        main: BRAND_TOKENS.error,
      },
      background: {
        default: isDark ? BRAND_TOKENS.darkBg : BRAND_TOKENS.lightBg,
        paper: isDark ? BRAND_TOKENS.darkSurface : BRAND_TOKENS.lightSurface,
      },
      divider: borderColor,
    },
    shape: {
      borderRadius: 12,
    },
    typography: {
      fontFamily: [
        '"Plus Jakarta Sans Variable"',
        '"Plus Jakarta Sans"',
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Roboto',
        'sans-serif',
      ].join(','),
      h4: {
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h5: {
        fontWeight: 700,
        letterSpacing: '-0.015em',
      },
      h6: {
        fontWeight: 600,
        letterSpacing: '-0.01em',
      },
      subtitle1: {
        fontWeight: 600,
      },
      button: {
        textTransform: 'none',
        fontWeight: 600,
      },
    },
    transitions: reducedMotion
      ? {
          create: () => 'none',
          duration: {
            shortest: 0,
            shorter: 0,
            short: 0,
            standard: 0,
            complex: 0,
            enteringScreen: 0,
            leavingScreen: 0,
          },
        }
      : undefined,
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? BRAND_TOKENS.darkBg : BRAND_TOKENS.lightBg,
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            border: `1px solid ${borderColor}`,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            borderRadius: 16,
            border: `1px solid ${borderColor}`,
            boxShadow: isDark
              ? '0 1px 2px rgba(0, 0, 0, 0.35)'
              : '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            whiteSpace: 'nowrap',
            fontWeight: 600,
          },
          sizeSmall: {
            height: 36,
            paddingLeft: 14,
            paddingRight: 14,
            fontSize: '0.84rem',
          },
          sizeMedium: {
            height: 42,
            paddingLeft: 18,
            paddingRight: 18,
            fontSize: '0.88rem',
          },
          sizeLarge: {
            height: 46,
            paddingLeft: 22,
            paddingRight: 22,
            fontSize: '0.94rem',
          },
          contained: {
            boxShadow: 'none',
            '&:hover': {
              boxShadow: '0 2px 8px rgba(79, 70, 229, 0.25)',
            },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            height: 40,
            paddingLeft: 16,
            paddingRight: 16,
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.85rem',
            borderRadius: 10,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
          },
          sizeSmall: {
            '& .MuiOutlinedInput-input': {
              paddingTop: 9,
              paddingBottom: 9,
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontWeight: 500,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
          },
        },
      },
    },
  });
}
