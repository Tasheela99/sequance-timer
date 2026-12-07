import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { TIMER_PRESETS } from '../constants/presets';
import {
  createRuntimeSession,
  reconcileSession,
  type RuntimeSession,
} from '../features/timer-player/engine/timerEngine';
import type { AlarmConfig, AppSettings, TimerTemplate } from '../models/types';
import {
  DEFAULT_SETTINGS,
  loadDraftTemplate,
  loadRecentIds,
  loadRuntimeSession,
  loadSettings,
  loadTemplates,
  saveDraftTemplate,
  saveRecentIds,
  saveRuntimeSession,
  saveSettings,
  saveTemplates,
} from '../services/storage.service';
import { createId } from '../utils/id';
import { withUniqueTemplateIds } from '../utils/import.utils';
import { cloneTree } from '../utils/tree.utils';

export type ToastSeverity = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  text: string;
  severity: ToastSeverity;
}

export interface AppState {
  templates: TimerTemplate[];
  templatesStorageCorrupted: boolean;
  settings: AppSettings;
  recentIds: string[];
  builderDraft: TimerTemplate;
  session: RuntimeSession | null;
  storageWarnings: string[];
  toasts: ToastMessage[];
}

type AppAction =
  | { type: 'UPSERT_TEMPLATE'; template: TimerTemplate }
  | { type: 'DELETE_TEMPLATE'; id: string }
  | { type: 'RENAME_TEMPLATE'; id: string; name: string }
  | { type: 'DUPLICATE_TEMPLATE'; id: string }
  | { type: 'IMPORT_TEMPLATES'; templates: TimerTemplate[] }
  | { type: 'MARK_RECENT'; id: string }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<AppSettings> }
  | { type: 'RESET_SETTINGS' }
  | { type: 'SET_BUILDER_DRAFT'; template: TimerTemplate }
  | { type: 'SET_SESSION'; session: RuntimeSession | null }
  | { type: 'DISMISS_STORAGE_WARNING'; warning: string }
  | { type: 'PUSH_TOAST'; toast: ToastMessage }
  | { type: 'DISMISS_TOAST'; id: string };

function alarmFromSettings(settings: AppSettings): AlarmConfig {
  return {
    warningEnabled: true,
    warningBeforeMs: settings.defaultWarningMs,
    warningSound: settings.defaultWarningSound,
    completionEnabled: settings.sectionCompletionEnabled,
    completionSound: settings.defaultCompletionSound,
    volume: settings.volume,
  };
}

function createInitialState(): AppState {
  const warnings: string[] = [];

  const settingsLoad = loadSettings();
  if (settingsLoad.error) warnings.push(settingsLoad.error);

  const templatesLoad = loadTemplates();
  if (templatesLoad.error) warnings.push(templatesLoad.error);

  const sessionLoad = loadRuntimeSession();
  if (sessionLoad.error) warnings.push(sessionLoad.error);

  let recoveredSession = sessionLoad.value;
  if (recoveredSession && recoveredSession.status === 'RUNNING') {
    const reconciled = reconcileSession(recoveredSession, Date.now(), { suppressExpiredAlarms: true });
    recoveredSession = reconciled.session;
    saveRuntimeSession(recoveredSession);
  }

  const savedDraft = loadDraftTemplate();
  const defaultDraft =
    savedDraft ?? TIMER_PRESETS[TIMER_PRESETS.length - 1].build(alarmFromSettings(settingsLoad.value));

  return {
    templates: templatesLoad.value,
    templatesStorageCorrupted: templatesLoad.corrupted,
    settings: settingsLoad.value,
    recentIds: loadRecentIds(),
    builderDraft: defaultDraft,
    session: recoveredSession,
    storageWarnings: warnings,
    toasts: [],
  };
}

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'UPSERT_TEMPLATE': {
      const now = new Date().toISOString();
      const updated: TimerTemplate = { ...action.template, updatedAt: now };
      const exists = state.templates.some((t) => t.id === updated.id);
      const templates = exists
        ? state.templates.map((t) => (t.id === updated.id ? updated : t))
        : [updated, ...state.templates];
      const recentIds = [updated.id, ...state.recentIds.filter((id) => id !== updated.id)].slice(0, 10);
      return {
        ...state,
        templates,
        templatesStorageCorrupted: false,
        recentIds,
      };
    }
    case 'DELETE_TEMPLATE': {
      return {
        ...state,
        templates: state.templates.filter((t) => t.id !== action.id),
        recentIds: state.recentIds.filter((id) => id !== action.id),
      };
    }
    case 'RENAME_TEMPLATE': {
      const now = new Date().toISOString();
      return {
        ...state,
        templates: state.templates.map((t) =>
          t.id === action.id
            ? { ...t, name: action.name, root: { ...t.root, name: action.name }, updatedAt: now }
            : t,
        ),
      };
    }
    case 'DUPLICATE_TEMPLATE': {
      const source = state.templates.find((t) => t.id === action.id);
      if (!source) return state;
      const now = new Date().toISOString();
      const copyName = `${source.name} (Copy)`;
      const clonedRoot = cloneTree(source.root);
      clonedRoot.name = copyName;
      const duplicate: TimerTemplate = {
        ...source,
        id: createId(),
        name: copyName,
        root: clonedRoot,
        createdAt: now,
        updatedAt: now,
      };
      return {
        ...state,
        templates: [duplicate, ...state.templates],
      };
    }
    case 'IMPORT_TEMPLATES': {
      const existingIds = new Set(state.templates.map((t) => t.id));
      const added: TimerTemplate[] = [];
      for (const tpl of action.templates) {
        const unique = withUniqueTemplateIds(tpl, existingIds);
        existingIds.add(unique.id);
        added.push(unique);
      }
      return {
        ...state,
        templates: [...added, ...state.templates],
        templatesStorageCorrupted: false,
      };
    }
    case 'MARK_RECENT': {
      const recentIds = [action.id, ...state.recentIds.filter((id) => id !== action.id)].slice(0, 10);
      return { ...state, recentIds };
    }
    case 'UPDATE_SETTINGS': {
      return { ...state, settings: { ...state.settings, ...action.patch } };
    }
    case 'RESET_SETTINGS': {
      return { ...state, settings: { ...DEFAULT_SETTINGS } };
    }
    case 'SET_BUILDER_DRAFT': {
      return { ...state, builderDraft: action.template };
    }
    case 'SET_SESSION': {
      return { ...state, session: action.session };
    }
    case 'DISMISS_STORAGE_WARNING': {
      return { ...state, storageWarnings: state.storageWarnings.filter((w) => w !== action.warning) };
    }
    case 'PUSH_TOAST': {
      return { ...state, toasts: [...state.toasts.slice(-3), action.toast] };
    }
    case 'DISMISS_TOAST': {
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };
    }
  }
}

export interface AppContextValue {
  state: AppState;
  defaultAlarmFromSettings: () => AlarmConfig;
  saveTemplate: (template: TimerTemplate) => void;
  deleteTemplate: (id: string) => void;
  renameTemplate: (id: string, name: string) => void;
  duplicateTemplate: (id: string) => void;
  importTemplates: (templates: TimerTemplate[]) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
  setBuilderDraft: (template: TimerTemplate) => void;
  setSession: (session: RuntimeSession | null) => void;
  loadTemplateIntoPlayer: (template: TimerTemplate) => RuntimeSession;
  dismissStorageWarning: (warning: string) => void;
  notify: (text: string, severity?: ToastSeverity) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);

  // Persist templates only if storage wasn't corrupted (never silently overwrite corrupted data)
  useEffect(() => {
    if (state.templatesStorageCorrupted) return;
    saveTemplates(state.templates);
  }, [state.templates, state.templatesStorageCorrupted]);

  useEffect(() => {
    saveSettings(state.settings);
  }, [state.settings]);

  useEffect(() => {
    saveRecentIds(state.recentIds);
  }, [state.recentIds]);

  useEffect(() => {
    saveDraftTemplate(state.builderDraft);
  }, [state.builderDraft]);

  const notify = useCallback((text: string, severity: ToastSeverity = 'info') => {
    dispatch({ type: 'PUSH_TOAST', toast: { id: createId(), text, severity } });
  }, []);

  const dismissToast = useCallback((id: string) => {
    dispatch({ type: 'DISMISS_TOAST', id });
  }, []);

  const defaultAlarmFromSettings = useCallback(
    () => alarmFromSettings(state.settings),
    [state.settings],
  );

  const saveTemplate = useCallback(
    (template: TimerTemplate) => {
      dispatch({ type: 'UPSERT_TEMPLATE', template });
      notify(`Saved "${template.name}"`, 'success');
    },
    [notify],
  );

  const deleteTemplate = useCallback(
    (id: string) => {
      dispatch({ type: 'DELETE_TEMPLATE', id });
      notify('Timer deleted', 'info');
    },
    [notify],
  );

  const renameTemplate = useCallback(
    (id: string, name: string) => {
      dispatch({ type: 'RENAME_TEMPLATE', id, name });
      notify(`Renamed to "${name}"`, 'success');
    },
    [notify],
  );

  const duplicateTemplate = useCallback(
    (id: string) => {
      dispatch({ type: 'DUPLICATE_TEMPLATE', id });
      notify('Timer duplicated', 'success');
    },
    [notify],
  );

  const importTemplates = useCallback(
    (templates: TimerTemplate[]) => {
      dispatch({ type: 'IMPORT_TEMPLATES', templates });
      notify(
        templates.length === 1 ? `Imported "${templates[0].name}"` : `Imported ${templates.length} timers`,
        'success',
      );
    },
    [notify],
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    dispatch({ type: 'UPDATE_SETTINGS', patch });
  }, []);

  const resetSettings = useCallback(() => {
    dispatch({ type: 'RESET_SETTINGS' });
    notify('Settings reset to defaults', 'info');
  }, [notify]);

  const setBuilderDraft = useCallback((template: TimerTemplate) => {
    dispatch({ type: 'SET_BUILDER_DRAFT', template });
  }, []);

  const setSession = useCallback((session: RuntimeSession | null) => {
    dispatch({ type: 'SET_SESSION', session });
    saveRuntimeSession(session);
  }, []);

  const loadTemplateIntoPlayer = useCallback(
    (template: TimerTemplate): RuntimeSession => {
      const next = createRuntimeSession(template, Date.now());
      dispatch({ type: 'SET_SESSION', session: next });
      dispatch({ type: 'MARK_RECENT', id: template.id });
      saveRuntimeSession(next);
      return next;
    },
    [],
  );

  const dismissStorageWarning = useCallback((warning: string) => {
    dispatch({ type: 'DISMISS_STORAGE_WARNING', warning });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      defaultAlarmFromSettings,
      saveTemplate,
      deleteTemplate,
      renameTemplate,
      duplicateTemplate,
      importTemplates,
      updateSettings,
      resetSettings,
      setBuilderDraft,
      setSession,
      loadTemplateIntoPlayer,
      dismissStorageWarning,
      notify,
      dismissToast,
    }),
    [
      state,
      defaultAlarmFromSettings,
      saveTemplate,
      deleteTemplate,
      renameTemplate,
      duplicateTemplate,
      importTemplates,
      updateSettings,
      resetSettings,
      setBuilderDraft,
      setSession,
      loadTemplateIntoPlayer,
      dismissStorageWarning,
      notify,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider.');
  return ctx;
}
