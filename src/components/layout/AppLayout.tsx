import {
  AccountTree as BuilderIcon,
  Bookmarks as SavedIcon,
  Dashboard as DashboardIcon,
  GetApp as InstallIcon,
  PlayCircleOutlined as PlayerIcon,
  Settings as SettingsIcon,
  Timer as LogoIcon,
  VolumeOff as MuteIcon,
  VolumeUp as UnmuteIcon,
} from '@mui/icons-material';
import {
  Alert,
  AppBar,
  Badge,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Snackbar,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { PwaUpdateBanner } from '../feedback/PwaUpdateBanner';

const DRAWER_WIDTH = 248;

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/', icon: <DashboardIcon /> },
  { label: 'Builder', path: '/builder', icon: <BuilderIcon /> },
  { label: 'Player', path: '/player', icon: <PlayerIcon /> },
  { label: 'Saved', path: '/saved', icon: <SavedIcon /> },
  { label: 'Settings', path: '/settings', icon: <SettingsIcon /> },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const location = useLocation();
  const navigate = useNavigate();
  const { state, updateSettings, dismissStorageWarning, dismissToast } = useApp();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  const activeSession = state.session;
  const isTimerRunning = activeSession?.status === 'RUNNING';
  const isTimerPaused = activeSession?.status === 'PAUSED';

  const currentNavPath =
    NAV_ITEMS.find((item) =>
      item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path),
    )?.path ?? '/';

  const activeToast = state.toasts[0] ?? null;

  const toggleMute = () => {
    updateSettings({ muted: !state.settings.muted });
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {isDesktop ? (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
              borderRight: `1px solid ${theme.palette.divider}`,
              borderTop: 0,
              borderBottom: 0,
              borderLeft: 0,
              borderRadius: 0,
              display: 'flex',
              flexDirection: 'column',
              p: 2,
            },
          }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', px: 1, py: 1, mb: 2 }}>
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: '10px',
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <LogoIcon fontSize="small" />
            </Box>
            <Box>
              <Typography variant="subtitle1" sx={{ lineHeight: 1.1 }}>
                Sequence Timer
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Hierarchical Countdown
              </Typography>
            </Box>
          </Stack>

          <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
            <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              {NAV_ITEMS.map((item) => {
                const selected = currentNavPath === item.path;
                const showBadge = item.path === '/player' && (isTimerRunning || isTimerPaused);
                return (
                  <ListItemButton
                    key={item.path}
                    selected={selected}
                    onClick={() => navigate(item.path)}
                    sx={{
                      flexGrow: 0,
                      borderRadius: '10px',
                      px: 1.5,
                      py: 1,
                      '&.Mui-selected': {
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        '& .MuiListItemIcon-root': { color: 'primary.contrastText' },
                        '&:hover': { bgcolor: 'primary.dark' },
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, color: selected ? 'inherit' : 'text.secondary' }}>
                      {showBadge ? (
                        <Badge
                          variant="dot"
                          color={isTimerRunning ? 'success' : 'warning'}
                        >
                          {item.icon}
                        </Badge>
                      ) : (
                        item.icon
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={item.label}
                      slotProps={{ primary: { sx: { fontWeight: selected ? 600 : 500, fontSize: 14 } } }}
                    />
                    {item.path === '/player' && isTimerRunning && (
                      <Chip
                        label="Live"
                        size="small"
                        color={selected ? 'default' : 'success'}
                        sx={{
                          height: 20,
                          fontSize: 11,
                          bgcolor: selected ? 'rgba(255,255,255,0.2)' : undefined,
                          color: selected ? 'inherit' : undefined,
                        }}
                      />
                    )}
                  </ListItemButton>
                );
              })}
            </List>
          </Box>

          <Divider sx={{ my: 1.5 }} />

          <Stack spacing={1}>
            <Button
              size="small"
              variant="outlined"
              color={state.settings.muted ? 'warning' : 'inherit'}
              startIcon={state.settings.muted ? <MuteIcon /> : <UnmuteIcon />}
              onClick={toggleMute}
              fullWidth
            >
              {state.settings.muted ? 'Alarms Muted' : 'Alarms On'}
            </Button>

            {canInstall && (
              <Button
                size="small"
                variant="contained"
                color="secondary"
                startIcon={<InstallIcon />}
                onClick={() => void promptInstall()}
                fullWidth
              >
                Install App
              </Button>
            )}
            {isInstalled && (
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                Installed offline-ready PWA
              </Typography>
            )}
          </Stack>
        </Drawer>
      ) : (
        <AppBar
          position="fixed"
          color="inherit"
          elevation={0}
          sx={{
            borderBottom: `1px solid ${theme.palette.divider}`,
            bgcolor: 'background.paper',
          }}
        >
          <Toolbar sx={{ justifyContent: 'space-between', minHeight: 56 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Box
                sx={{
                  width: 30,
                  height: 30,
                  borderRadius: 1.5,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <LogoIcon sx={{ fontSize: 18 }} />
              </Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Sequence Timer
              </Typography>
            </Stack>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              {canInstall && (
                <Tooltip title="Install App">
                  <IconButton size="small" color="secondary" onClick={() => void promptInstall()}>
                    <InstallIcon />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title={state.settings.muted ? 'Unmute alarms' : 'Mute alarms'}>
                <IconButton
                  size="small"
                  color={state.settings.muted ? 'warning' : 'default'}
                  onClick={toggleMute}
                  aria-label={state.settings.muted ? 'Unmute alarms' : 'Mute alarms'}
                >
                  {state.settings.muted ? <MuteIcon /> : <UnmuteIcon />}
                </IconButton>
              </Tooltip>
            </Stack>
          </Toolbar>
        </AppBar>
      )}

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          pt: isDesktop ? 3 : 9,
          pb: isDesktop ? 4 : 10,
          px: { xs: 2, sm: 3, lg: 4 },
          maxWidth: 1400,
          mx: 'auto',
          width: '100%',
        }}
      >
        {state.storageWarnings.length > 0 && (
          <Stack spacing={1} sx={{ mb: 2 }}>
            {state.storageWarnings.map((warning) => (
              <Alert
                key={warning}
                severity="warning"
                onClose={() => dismissStorageWarning(warning)}
              >
                {warning}
              </Alert>
            ))}
          </Stack>
        )}

        {children}
      </Box>

      {!isDesktop && (
        <Paper
          elevation={3}
          sx={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: theme.zIndex.appBar,
            borderRadius: 0,
            borderTop: `1px solid ${theme.palette.divider}`,
          }}
        >
          <BottomNavigation
            showLabels
            value={currentNavPath}
            onChange={(_event, newValue: string) => navigate(newValue)}
          >
            {NAV_ITEMS.map((item) => {
              const showBadge = item.path === '/player' && (isTimerRunning || isTimerPaused);
              return (
                <BottomNavigationAction
                  key={item.path}
                  value={item.path}
                  label={item.label}
                  icon={
                    showBadge ? (
                      <Badge variant="dot" color={isTimerRunning ? 'success' : 'warning'}>
                        {item.icon}
                      </Badge>
                    ) : (
                      item.icon
                    )
                  }
                />
              );
            })}
          </BottomNavigation>
        </Paper>
      )}

      <Snackbar
        open={activeToast !== null}
        autoHideDuration={3500}
        onClose={() => activeToast && dismissToast(activeToast.id)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {activeToast ? (
          <Alert
            severity={activeToast.severity}
            variant="filled"
            onClose={() => dismissToast(activeToast.id)}
          >
            {activeToast.text}
          </Alert>
        ) : undefined}
      </Snackbar>

      <PwaUpdateBanner />
    </Box>
  );
}
