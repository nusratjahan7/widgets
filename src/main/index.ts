import { app, dialog, ipcMain, nativeTheme, powerMonitor, screen, type IpcMainInvokeEvent } from 'electron';
import {
  GLASS_LIMITS,
  isGlobalBackground,
  isHexColor,
  isRecord,
  isSizePreset,
} from '../shared/config/index.js';
import { IPC } from '../shared/ipc.js';
import { PANEL_LIMITS } from '../shared/clipboard-panel/types.js';
import { isPhotoWidgetId } from '../shared/photo/types.js';
import type { PhotoImportResult, ThemeSettings, WidgetUpdateResult } from '../shared/types.js';
import { WIDGET_IDS, isWidgetId } from '../shared/widgets.js';
import { AUTOSTART_HIDDEN_FLAG, applyAutostart } from './autolaunch.js';
import { openCityEditor } from './cityEditor.js';
import {
  ClipboardPanelController,
  getClipboardPanel,
  registerPanelMediaScheme,
  sendToPanel,
  servePanelMedia,
  setClipboardPanel,
} from './clipboard-panel/index.js';
import * as clipboardHistory from './clipboard-panel/history.js';
import * as clipboardRecents from './clipboard-panel/recents.js';
import { searchKlipy } from './clipboard-panel/klipy.js';
import {
  getSettings,
  mergeWidgetConfig,
  migrateSettings,
  store,
} from './settings.js';
import { getSettingsWindow, openSettings } from './settingsWindow.js';
import { applyDockIcon, destroyDockIcon } from './dockIcon.js';
import { captureDesktopBackdrop, startBackdropWatcher } from './desktopBackdrop.js';
import { markQuitting } from './appState.js';
import { deleteReminder, listReminders, saveReminder } from './reminders.js';
import { openReminderEditor } from './reminderEditor.js';
import { checkReminders, startReminderScheduler } from './reminderScheduler.js';
import { sampleSystemStats } from './systemStats.js';
import { startBatteryWatch, stopBatteryWatch } from './battery.js';
import {
  importPhotoFiles,
  registerPhotoMediaScheme,
  servePhotoMedia,
} from './photo/media.js';
import {
  addPhotoWidget,
  appendPhotoImages,
  duplicatePhotoWidget,
  getPhotoWidget,
  listPhotoWidgets,
  reconcilePhotoMedia,
  removePhotoWidget,
  reorderPhotoWidgets,
  updatePhotoWidget,
} from './photo/instances.js';
import { initTheme, setAccent, setThemeMode } from './theme.js';
import { createTray, destroyTray, refreshTray } from './tray.js';
import {
  checkForUpdates,
  getUpdateStatus,
  openUpdatePage,
  startUpdateChecker,
} from './updateChecker.js';
import { ensureWeatherDefaults, getWeather, setWeatherCity } from './weather.js';
import * as wm from './windowManager.js';

const VALID_MODES: ThemeSettings['mode'][] = ['dark', 'light', 'system'];

let clipboardPanel: ClipboardPanelController | null = null;

registerPanelMediaScheme();
registerPhotoMediaScheme();

const PHOTO_FILTERS = [{ name: 'Images (PNG, JPEG)', extensions: ['png', 'jpg', 'jpeg'] }];

function canAccessPhotoWidget(event: IpcMainInvokeEvent, instanceId: string): boolean {
  if (wm.widgetIdForWebContents(event.sender) === instanceId) return true;
  const settingsWin = getSettingsWindow();
  return Boolean(
    settingsWin && !settingsWin.isDestroyed() && event.sender === settingsWin.webContents,
  );
}

function importPathsIntoPhotoWidget(
  instanceId: string,
  paths: string[],
): PhotoImportResult {
  const uniquePaths = [...new Set(paths.filter((item): item is string => typeof item === 'string' && item.length > 0))].slice(
    0,
    50,
  );
  if (uniquePaths.length === 0) {
    return { snapshot: wm.settingsSnapshot(), added: 0, failed: 0 };
  }
  const ids = importPhotoFiles(uniquePaths);
  if (ids.length > 0) {
    appendPhotoImages(instanceId, ids);
    wm.broadcastContext();
    wm.broadcastSnapshot();
  }
  return {
    snapshot: wm.settingsSnapshot(),
    added: ids.length,
    failed: uniquePaths.length - ids.length,
    ...(ids.length === 0 ? { error: 'Could not import those images.' } : {}),
  };
}

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function applySettingsPatch(raw: unknown): void {
  if (!isRecord(raw)) return;

  const theme = isRecord(raw.theme) ? raw.theme : null;
  if (theme) {
    if (typeof theme.mode === 'string' && VALID_MODES.includes(theme.mode as ThemeSettings['mode'])) {
      setThemeMode(theme.mode as ThemeSettings['mode']);
    }
    if (isHexColor(theme.accent)) setAccent(theme.accent);
  }

  if (typeof raw.locked === 'boolean') {
    store.set('locked', raw.locked);
    wm.applyLocked(raw.locked);
  }

  if (typeof raw.autostart === 'boolean') {
    store.set('autostart', raw.autostart);
    applyAutostart(raw.autostart);
  }

  if (typeof raw.keepDockIcon === 'boolean') {
    store.set('keepDockIcon', raw.keepDockIcon);
    applyDockIcon(raw.keepDockIcon);
  }

  if (isGlobalBackground(raw.widgetBackground)) {
    store.set('widgetBackground', raw.widgetBackground);
  }

  if (isRecord(raw.glass)) {
    const current = getSettings().glass;
    const clamp = (value: unknown, fallback: number, min: number, max: number) =>
      isCoordinate(value) ? Math.round(Math.min(max, Math.max(min, value))) : fallback;
    const glass = raw.glass;
    store.set('glass', {
      blur: clamp(glass.blur, current.blur, GLASS_LIMITS.blur.min, GLASS_LIMITS.blur.max),
      opacity: clamp(glass.opacity, current.opacity, GLASS_LIMITS.opacity.min, GLASS_LIMITS.opacity.max),
      tint: clamp(glass.tint, current.tint, GLASS_LIMITS.tint.min, GLASS_LIMITS.tint.max),
    });
  }

  if (isRecord(raw.clipboardPanel)) {
    const current = getSettings().clipboardPanel;
    const panel = raw.clipboardPanel;
    const merged = {
      enabled: typeof panel.enabled === 'boolean' ? panel.enabled : current.enabled,
      background: panel.background === 'glass' ? 'glass' : panel.background === 'solid' ? 'solid' : current.background,
      historyEnabled:
        typeof panel.historyEnabled === 'boolean' ? panel.historyEnabled : current.historyEnabled,
      autoPaste: typeof panel.autoPaste === 'boolean' ? panel.autoPaste : current.autoPaste,
      klipyApiKey:
        typeof panel.klipyApiKey === 'string'
          ? panel.klipyApiKey.trim().slice(0, PANEL_LIMITS.klipyKey)
          : current.klipyApiKey,
    };
    store.set('clipboardPanel', merged);
    clipboardPanel?.applySettings(merged);
  }

  const weather = isRecord(raw.weather) ? raw.weather : null;
  if (weather) {
    const current = getSettings().weather;
    store.set('weather', {
      city: typeof weather.city === 'string' ? weather.city.slice(0, 120) : current.city,
      latitude: isCoordinate(weather.latitude) ? weather.latitude : current.latitude,
      longitude: isCoordinate(weather.longitude) ? weather.longitude : current.longitude,
      units: weather.units === 'imperial' ? 'imperial' : weather.units === 'metric' ? 'metric' : current.units,
    });
  }

  wm.broadcastContext();
  wm.broadcastSnapshot();
  sendToPanel(IPC.settingsSnapshot, wm.settingsSnapshot());
  refreshTray();
}

// Needed on some X11 drivers for per-pixel transparency.
app.commandLine.appendSwitch('enable-transparent-visuals');

function registerIpc(): void {
  ipcMain.handle(IPC.context, (event) => {
    const id = wm.widgetIdForWebContents(event.sender);
    if (!id) throw new Error('Unknown widget window');
    return wm.buildContext(id);
  });

  ipcMain.handle(IPC.framePaddingGet, (event) => {
    const id = wm.widgetIdForWebContents(event.sender);
    return wm.framePadding(id);
  });

  ipcMain.handle(IPC.statsGet, () => sampleSystemStats());

  ipcMain.handle(IPC.weatherGet, () => getWeather());

  ipcMain.handle(IPC.weatherSetCity, async (_event, city: unknown) => {
    const trimmed = typeof city === 'string' ? city.trim() : '';
    if (!trimmed) return { ok: false, error: 'Type a city name.' };

    try {
      const place = await setWeatherCity(trimmed);
      if (!place) return { ok: false, error: `No match for “${trimmed}”.` };

      wm.broadcast(IPC.weather, await getWeather(true));
      refreshTray();
      return { ok: true, name: place.name };
    } catch (error) {
      console.error('[ipc] city lookup failed', error);
      return { ok: false, error: 'Lookup failed — check the connection.' };
    }
  });

  ipcMain.handle(IPC.weatherOpenEditor, () => {
    openCityEditor(getSettings().weather.city);
  });

  ipcMain.handle(IPC.remindersGet, () => listReminders());

  ipcMain.handle(IPC.remindersSave, (_event, draft: unknown) => {
    const next = saveReminder(draft);
    checkReminders();
    return next;
  });

  ipcMain.handle(IPC.remindersDelete, (_event, id: unknown) => {
    const next = deleteReminder(id);
    checkReminders();
    return next;
  });

  ipcMain.handle(IPC.remindersOpenEditor, () => openReminderEditor());

  ipcMain.handle(IPC.appearanceGet, () => ({
    theme: getSettings().theme,
    resolvedTheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
  }));

  ipcMain.on(IPC.dragStart, (event, screenX: unknown, screenY: unknown) => {
    const id = wm.widgetIdForWebContents(event.sender);
    if (!id || !isCoordinate(screenX) || !isCoordinate(screenY)) return;
    wm.beginDrag(id, screenX, screenY);
  });

  ipcMain.on(IPC.dragMove, (event, screenX: unknown, screenY: unknown) => {
    const id = wm.widgetIdForWebContents(event.sender);
    if (!id || !isCoordinate(screenX) || !isCoordinate(screenY)) return;
    wm.updateDrag(id, screenX, screenY);
  });

  ipcMain.on(IPC.dragEnd, () => wm.endDrag());

  ipcMain.on(IPC.resizeStart, (event, edge: unknown, screenX: unknown, screenY: unknown) => {
    const id = wm.widgetIdForWebContents(event.sender);
    if (!id || typeof edge !== 'string' || !isCoordinate(screenX) || !isCoordinate(screenY)) return;
    wm.beginResize(id, edge, screenX, screenY);
  });

  ipcMain.on(IPC.resizeMove, (event, screenX: unknown, screenY: unknown) => {
    if (!wm.widgetIdForWebContents(event.sender)) return;
    if (!isCoordinate(screenX) || !isCoordinate(screenY)) return;
    wm.updateResize(screenX, screenY);
  });

  ipcMain.on(IPC.resizeEnd, () => wm.endResize());

  ipcMain.handle(IPC.themeSet, (_event, patch: Partial<ThemeSettings>) => {
    if (patch?.mode && VALID_MODES.includes(patch.mode)) setThemeMode(patch.mode);
    if (typeof patch?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(patch.accent)) setAccent(patch.accent);
    refreshTray();
  });

  ipcMain.handle(IPC.settingsGet, () => wm.settingsSnapshot());

  ipcMain.handle(IPC.settingsSet, (_event, patch: unknown) => {
    applySettingsPatch(patch);
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.settingsOpen, () => openSettings());

  ipcMain.handle(IPC.appQuit, () => app.quit());

  ipcMain.handle(IPC.updateStatusGet, () => getUpdateStatus());
  ipcMain.handle(IPC.updateCheck, () => checkForUpdates());
  ipcMain.handle(IPC.updateOpen, () => openUpdatePage());

  ipcMain.handle(IPC.widgetToggle, (_event, payload: unknown) => {
    if (!isRecord(payload) || !isWidgetId(payload.id) || typeof payload.enabled !== 'boolean') {
      throw new Error('Invalid widget toggle');
    }
    wm.setWidgetEnabled(payload.id, payload.enabled);
    refreshTray();
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.widgetUpdate, async (_event, payload: unknown): Promise<WidgetUpdateResult> => {
    if (!isRecord(payload) || !isWidgetId(payload.id)) {
      return { ok: false, error: 'Unknown widget.', snapshot: wm.settingsSnapshot() };
    }

    const id = payload.id;
    const configPatch = isRecord(payload.config) ? payload.config : null;
    let error: string | undefined;

    if (configPatch) {
      const merged = mergeWidgetConfig(id, configPatch);

      // Weather is a single global source, so its fields update app-wide state.
      if (id === 'weather') {
        const current = getSettings().weather;
        if (configPatch.units === 'metric' || configPatch.units === 'imperial') {
          if (configPatch.units !== current.units) {
            store.set('weather', { ...current, units: configPatch.units });
            wm.broadcast(IPC.weather, await getWeather(true));
          }
        }

        const city = typeof configPatch.city === 'string' ? configPatch.city.trim() : '';
        if (city) {
          const place = await setWeatherCity(city);
          if (!place) error = `No match for “${city}”.`;
          else {
            wm.broadcast(IPC.weather, await getWeather(true));
            refreshTray();
          }
        }
      }

      if ('size' in configPatch && isSizePreset(merged.size)) {
        wm.applyWidgetSize(id, merged.size);
      }

      wm.applyWidgetConfig(id, merged);
    }

    if (isRecord(payload.size) && isCoordinate(payload.size.width) && isCoordinate(payload.size.height)) {
      mergeWidgetConfig(id, { size: 'custom' });
      wm.applyWidgetSize(id, 'custom', { width: payload.size.width, height: payload.size.height });
    }

    wm.broadcastContext();
    wm.broadcastSnapshot();

    return { ok: !error, error, snapshot: wm.settingsSnapshot() };
  });

  ipcMain.handle(IPC.widgetReset, (_event, payload: unknown) => {
    const id = isRecord(payload) && isWidgetId(payload.id) ? payload.id : undefined;
    wm.resetWidgets(id);
    refreshTray();
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.widgetReload, () => wm.reloadAll());

  ipcMain.handle(IPC.photoAdd, () => {
    const state = addPhotoWidget(wm.spawnBoundsForPhoto());
    wm.createWidget(state.id);
    wm.broadcastContext();
    wm.broadcastSnapshot();
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.photoDuplicate, (_event, instanceId: unknown) => {
    if (!isPhotoWidgetId(instanceId)) return wm.settingsSnapshot();
    const current = getPhotoWidget(instanceId);
    if (!current) return wm.settingsSnapshot();

    const bounds = wm.clampToWorkArea({
      ...current,
      x: current.x + 24,
      y: current.y + 24,
    });
    const copy = duplicatePhotoWidget(instanceId, bounds);
    if (copy) {
      if (copy.visible) wm.createWidget(copy.id);
      wm.broadcastContext();
      wm.broadcastSnapshot();
    }
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.photoRemove, (_event, instanceId: unknown) => {
    if (!isPhotoWidgetId(instanceId)) return wm.settingsSnapshot();
    wm.destroyWidget(instanceId);
    removePhotoWidget(instanceId);
    wm.broadcastContext();
    wm.broadcastSnapshot();
    refreshTray();
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.photoReorder, (_event, ids: unknown) => {
    if (Array.isArray(ids) && ids.every((item) => typeof item === 'string')) {
      reorderPhotoWidgets(ids);
      wm.broadcastSnapshot();
    }
    return wm.settingsSnapshot();
  });

  ipcMain.handle(IPC.photoUpdate, (_event, payload: unknown): WidgetUpdateResult => {
    if (!isRecord(payload) || !isPhotoWidgetId(payload.id)) {
      return { ok: false, error: 'Unknown photo widget.', snapshot: wm.settingsSnapshot() };
    }
    const id = payload.id;
    if (!getPhotoWidget(id)) {
      return { ok: false, error: 'Unknown photo widget.', snapshot: wm.settingsSnapshot() };
    }

    let error: string | undefined;
    const configPatch = isRecord(payload.config) ? payload.config : null;

    if (configPatch) {
      const next = updatePhotoWidget(id, { config: configPatch });
      if (next) {
        if ('size' in configPatch && isSizePreset(next.config.size)) {
          wm.applyWidgetSize(id, next.config.size);
        }
        wm.applyWidgetConfig(id, next.config);
      } else {
        error = 'Could not update photo widget.';
      }
    }

    if (isRecord(payload.size) && isCoordinate(payload.size.width) && isCoordinate(payload.size.height)) {
      const next = updatePhotoWidget(id, { config: { size: 'custom' } });
      if (next) {
        wm.applyWidgetSize(id, 'custom', { width: payload.size.width, height: payload.size.height });
        wm.applyWidgetConfig(id, next.config);
      } else {
        error = 'Could not resize photo widget.';
      }
    }

    if (Array.isArray(payload.images)) {
      const next = updatePhotoWidget(id, { images: payload.images });
      if (!next) error = 'Could not save photos.';
    }

    if (typeof payload.visible === 'boolean') {
      wm.setWidgetVisible(id, payload.visible);
    }

    wm.broadcastContext();
    wm.broadcastSnapshot();
    return { ok: !error, error, snapshot: wm.settingsSnapshot() };
  });

  ipcMain.handle(IPC.photoPick, async (event, instanceId: unknown): Promise<PhotoImportResult> => {
    if (!isPhotoWidgetId(instanceId) || !getPhotoWidget(instanceId) || !canAccessPhotoWidget(event, instanceId)) {
      return { snapshot: wm.settingsSnapshot(), added: 0, failed: 0, error: 'Unknown photo widget.' };
    }

    const parent = getSettingsWindow();
    const options = {
      title: 'Add photos',
      properties: ['openFile' as const, 'multiSelections' as const],
      filters: PHOTO_FILTERS,
    };
    const result =
      parent && !parent.isDestroyed()
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return { snapshot: wm.settingsSnapshot(), added: 0, failed: 0 };
    }
    return importPathsIntoPhotoWidget(instanceId, result.filePaths);
  });

  ipcMain.handle(IPC.photoImport, (event, payload: unknown): PhotoImportResult => {
    if (
      !isRecord(payload) ||
      !isPhotoWidgetId(payload.id) ||
      !Array.isArray(payload.paths) ||
      !getPhotoWidget(payload.id) ||
      !canAccessPhotoWidget(event, payload.id)
    ) {
      return { snapshot: wm.settingsSnapshot(), added: 0, failed: 0, error: 'Invalid photo import.' };
    }
    return importPathsIntoPhotoWidget(payload.id, payload.paths);
  });

  ipcMain.handle(IPC.widgetBackdrop, (event, requestedId: unknown) => {
    const senderId = wm.widgetIdForWebContents(event.sender);
    if (senderId) return wm.widgetBackdrop(senderId);

    const settingsWin = getSettingsWindow();
    if (
      settingsWin &&
      !settingsWin.isDestroyed() &&
      event.sender === settingsWin.webContents &&
      (isWidgetId(requestedId) || isPhotoWidgetId(requestedId))
    ) {
      return wm.widgetBackdrop(requestedId);
    }
    return null;
  });

  ipcMain.handle(IPC.panelToggle, () => clipboardPanel?.toggle());

  ipcMain.on(IPC.panelHide, () => clipboardPanel?.hide());

  ipcMain.on(IPC.panelDragStart, (_event, screenX: unknown, screenY: unknown) => {
    if (!isCoordinate(screenX) || !isCoordinate(screenY)) return;
    clipboardPanel?.beginDrag(screenX, screenY);
  });

  ipcMain.on(IPC.panelDragMove, (_event, screenX: unknown, screenY: unknown) => {
    if (!isCoordinate(screenX) || !isCoordinate(screenY)) return;
    clipboardPanel?.updateDrag(screenX, screenY);
  });

  ipcMain.on(IPC.panelDragEnd, () => clipboardPanel?.endDrag());

  ipcMain.handle(IPC.panelStatus, () => {
    return (
      clipboardPanel?.status() ?? {
        session: 'other',
        pasteTool: null,
        clipboardWatch: false,
        klipyConfigured: Boolean(getSettings().clipboardPanel.klipyApiKey),
      }
    );
  });

  ipcMain.handle(IPC.panelHistoryGet, () => clipboardHistory.list());
  ipcMain.handle(IPC.panelRecentsGet, () => clipboardRecents.list());

  ipcMain.handle(IPC.panelHistoryDelete, (_event, id: unknown) => clipboardHistory.remove(id));

  ipcMain.handle(IPC.panelHistoryClear, () => clipboardHistory.clear());

  ipcMain.handle(IPC.panelHistoryPin, (_event, payload: unknown) => {
    if (!isRecord(payload)) return clipboardHistory.list();
    return clipboardHistory.setPinned(payload.id, payload.pinned);
  });

  ipcMain.handle(IPC.panelUseItem, (_event, payload: unknown) => clipboardPanel?.useItem(payload));

  ipcMain.handle(IPC.panelKlipy, (_event, query: unknown) =>
    searchKlipy(typeof query === 'string' ? query : '', getSettings().clipboardPanel.klipyApiKey),
  );

  ipcMain.handle(IPC.panelBackdrop, () => clipboardPanel?.backdrop() ?? null);
}

function startLoops(): void {
  const pushStats = async () => wm.broadcast(IPC.stats, await sampleSystemStats());
  void pushStats();
  setInterval(pushStats, 1500);
  startBatteryWatch(() => void pushStats());

  const pushWeather = async () => {
    const snapshot = await getWeather();
    wm.broadcast(IPC.weather, snapshot);
    // Retry quickly after a failed lookup; otherwise poll every 15 minutes.
    setTimeout(pushWeather, snapshot ? 15 * 60 * 1000 : 60 * 1000);
  };
  void pushWeather();
}

const DISPLAY_READY_EDGE = 200;
const DISPLAY_SETTLE_MS = 1200;
const DISPLAY_READY_TIMEOUT_MS = 5000;

function displayReady(): boolean {
  return screen
    .getAllDisplays()
    .some(({ workArea }) => workArea.width >= DISPLAY_READY_EDGE && workArea.height >= DISPLAY_READY_EDGE);
}

/**
 * At login the panel/work area can still be configuring after app.whenReady().
 * Wait for a usable work area, then let the layout settle before placing widgets.
 */
function waitForDisplayReady(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    let settle: NodeJS.Timeout | undefined;

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      if (settle) clearTimeout(settle);
      screen.removeListener('display-added', check);
      screen.removeListener('display-metrics-changed', check);
      resolve();
    };

    const check = () => {
      if (done || !displayReady()) return;
      // Restart the settle window whenever the layout changes again.
      if (settle) clearTimeout(settle);
      settle = setTimeout(finish, DISPLAY_SETTLE_MS);
    };

    const timeout = setTimeout(finish, DISPLAY_READY_TIMEOUT_MS);
    screen.on('display-added', check);
    screen.on('display-metrics-changed', check);
    check();
  });
}

async function start(): Promise<void> {
  migrateSettings();
  registerIpc();
  initTheme();
  servePanelMedia();
  servePhotoMedia();
  ensureWeatherDefaults();
  reconcilePhotoMedia();
  applyAutostart(getSettings().autostart);

  wm.watchDisplayChanges();
  if (wantsHidden) await waitForDisplayReady();
  await captureDesktopBackdrop();
  startBackdropWatcher(() => {
    const at = Date.now();
    wm.broadcast(IPC.backdropChanged, at);
    sendToPanel(IPC.backdropChanged, at);
  });

  for (const id of WIDGET_IDS) {
    const state = getSettings().widgets[id];
    if (!state || state.visible) wm.createWidget(id);
  }
  for (const photo of listPhotoWidgets()) {
    if (photo.visible) wm.createWidget(photo.id);
  }

  powerMonitor.on('resume', () => {
    wm.reclampAll();
    wm.broadcast(IPC.resume, Date.now());
  });

  createTray();
  applyDockIcon(getSettings().keepDockIcon);
  startLoops();
  startReminderScheduler();
  startUpdateChecker((next) => {
    wm.broadcast(IPC.updateStatus, next);
    refreshTray();
  });

  clipboardPanel = new ClipboardPanelController(getSettings().clipboardPanel);
  setClipboardPanel(clipboardPanel);
  void clipboardPanel.start();
}

const wantsToggle = process.argv.includes('--toggle');
const wantsHidden = process.argv.includes(AUTOSTART_HIDDEN_FLAG);

if (!app.requestSingleInstanceLock({ toggle: wantsToggle })) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv, _workingDirectory, data) => {
    if ((isRecord(data) && data.toggle === true) || argv.includes('--toggle')) {
      getClipboardPanel()?.toggle();
      return;
    }
    // An autostart launch racing an existing instance must stay headless.
    if (argv.includes(AUTOSTART_HIDDEN_FLAG)) return;
    openSettings();
  });

  app.whenReady().then(async () => {
    await start();
    if (wantsToggle) getClipboardPanel()?.toggle();
  });

  // Widgets may all be hidden; the tray keeps the app alive.
  app.on('window-all-closed', () => {});
  app.on('activate', () => {
    if (wantsToggle || getClipboardPanel()?.isVisible()) return;
    openSettings();
  });
  app.on('before-quit', () => {
    markQuitting();
    stopBatteryWatch();
    wm.flushWidgetState();
    clipboardPanel?.stop();
    setClipboardPanel(null);
    destroyDockIcon();
    destroyTray();
  });
}
