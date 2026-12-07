import { Alert, Button, Snackbar } from '@mui/material';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdateBanner() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (needRefresh) {
    return (
      <Snackbar
        open
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity="info"
          variant="filled"
          action={
            <>
              <Button
                color="inherit"
                size="small"
                onClick={() => void updateServiceWorker(true)}
              >
                Update
              </Button>
              <Button color="inherit" size="small" onClick={() => setNeedRefresh(false)}>
                Later
              </Button>
            </>
          }
        >
          A new version of Sequence Timer is available.
        </Alert>
      </Snackbar>
    );
  }

  if (offlineReady) {
    return (
      <Snackbar
        open
        autoHideDuration={5000}
        onClose={() => setOfflineReady(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" variant="filled" onClose={() => setOfflineReady(false)}>
          Sequence Timer is cached and ready to work offline.
        </Alert>
      </Snackbar>
    );
  }

  return null;
}
