import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { SavedTimersPage } from '../features/templates/SavedTimersPage';
import { TimerBuilderPage } from '../features/timer-builder/TimerBuilderPage';
import { TimerPlayerPage } from '../features/timer-player/TimerPlayerPage';

export function AppRoutes() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/builder" element={<TimerBuilderPage />} />
        <Route path="/player" element={<TimerPlayerPage />} />
        <Route path="/saved" element={<SavedTimersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}
