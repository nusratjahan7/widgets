import { BrowserWindow, nativeTheme, screen, type WebContents } from 'electron';
import path from 'node:path';
import {
  WIDGET_SHADOW_MARGIN,
  defaultConfig,
  sizeForPreset,
  type SizePreset,
} from '../shared/config/index.js';
import { defaultWidgetState } from '../shared/config/settings.js';
import { IPC } from '../shared/ipc.js';
import {
  PHOTO_WIDGET_ID,
  isPhotoWidgetId,
  type PhotoWidgetState,
} from '../shared/photo/types.js';
import type {
  GlassBackdrop,
  ResizeEdge,
  SettingsSnapshot,
  WidgetBounds,
  WidgetContext,
  WidgetState,
} from '../shared/types.js';
import {
  WIDGETS,
  WIDGET_IDS,
  type WidgetDefinition,
  type WidgetId,
  type WidgetKind,
} from '../shared/widgets.js';
import { debounce } from './debounce.js';
import { glassBackdropForBounds, refreshDesktopBackdrop } from './desktopBackdrop.js';
import { DEV_SERVER_URL, PRELOAD_PATH, RENDERER_DIR } from './paths.js';
import {
  getPhotoWidget,
  listPhotoWidgets,
  mergePhotoWidgetConfig,
  patchPhotoWidgetState,
} from './photo/instances.js';
import { getSettingsWindow } from './settingsWindow.js';
import {
  getSettings,
  mergeWidgetConfig,
  patchWidgetState,
  readWidgetState,
  setWidgetVisible as persistVisible,
  writeWidgetState,
} from './settings.js';

const LINUX = process.platform === 'linux';
const MAC = process.platform === 'darwin';
const WINDOWS = process.platform === 'win32';
const RENDERER_PATH = path.join(RENDERER_DIR, 'widget.html');

const windows = new Map<string, BrowserWindow>();
const dirtyWindows = new Set<string>();

export function getWidgetWindow(id: string): BrowserWindow | undefined {
  return windows.get(id);
}

function kindForKey(key: string): WidgetKind {
  return isPhotoWidgetId(key) ? PHOTO_WIDGET_ID : (key as WidgetId);
}

function definitionForKey(key: string): WidgetDefinition {
  return WIDGETS[kindForKey(key)];
}

function stateForKey(key: string): WidgetState | PhotoWidgetState | undefined {
  if (isPhotoWidgetId(key)) return getPhotoWidget(key);
  return readWidgetState(key as WidgetId);
}

function configForKey(key: string): WidgetState['config'] {
  return stateForKey(key)?.config ?? defaultConfig(definitionForKey(key).config);
}

function patchStateForKey(key: string, patch: Partial<WidgetState>): void {
  if (isPhotoWidgetId(key)) {
    patchPhotoWidgetState(key, patch);
    return;
  }
  patchWidgetState(key as WidgetId, patch);
}

function mergeConfigForKey(key: string, patch: Record<string, unknown>): WidgetState['config'] {
  if (isPhotoWidgetId(key)) return mergePhotoWidgetConfig(key, patch) ?? configForKey(key);
  return mergeWidgetConfig(key as WidgetId, patch);
}

function persistVisibleForKey(key: string, visible: boolean): void {
  if (isPhotoWidgetId(key)) {
    patchPhotoWidgetState(key, { visible });
    return;
  }
  persistVisible(key as WidgetId, visible);
}

export function buildContext(id: string): WidgetContext {
  const settings = getSettings();
  const kind = kindForKey(id);
  const config = configForKey(id);
  const state = stateForKey(id);
  return {
    id,
    kind,
    theme: settings.theme,
    resolvedTheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
    locked: settings.locked || config.locked === true,
    widgetBackground: settings.widgetBackground,
    glass: settings.glass,
    weather: settings.weather,
    config,
    ...(kind === PHOTO_WIDGET_ID
      ? { photos: (state as PhotoWidgetState | undefined)?.images ?? [] }
      : {}),
  };
}

export function settingsSnapshot(): SettingsSnapshot {
  return {
    settings: getSettings(),
    resolvedTheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
  };
}

export function broadcastSnapshot(): void {
  broadcast(IPC.settingsSnapshot, settingsSnapshot());
}

export function broadcastContext(): void {
  for (const [id, win] of windows) {
    if (!win.isDestroyed()) win.webContents.send(IPC.settings, buildContext(id));
  }
}

export function broadcast(channel: string, payload: unknown): void {
  for (const win of windows.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
  const settings = getSettingsWindow();
  if (settings && !settings.isDestroyed()) settings.webContents.send(channel, payload);
}

export function widgetIdForWebContents(contents: WebContents): string | null {
  const win = BrowserWindow.fromWebContents(contents);
  if (!win) return null;
  for (const [id, candidate] of windows) {
    if (candidate === win) return id;
  }
  return null;
}

function clampToDisplay(bounds: WidgetBounds): WidgetBounds {
  const area = screen.getDisplayMatching(bounds).workArea;
  const width = Math.min(Math.max(bounds.width, 160), area.width);
  const height = Math.min(Math.max(bounds.height, 120), area.height);
  const x = Math.min(Math.max(bounds.x, area.x), Math.max(area.x, area.x + area.width - width));
  const y = Math.min(Math.max(bounds.y, area.y), Math.max(area.y, area.y + area.height - height));
  return { x, y, width, height };
}

/** Window geometry includes a transparent margin for the outer drop shadow. */
function toWindowBounds(bounds: WidgetBounds): WidgetBounds {
  return {
    x: bounds.x - WIDGET_SHADOW_MARGIN,
    y: bounds.y - WIDGET_SHADOW_MARGIN,
    width: bounds.width + WIDGET_SHADOW_MARGIN * 2,
    height: bounds.height + WIDGET_SHADOW_MARGIN * 2,
  };
}

function toWidgetBounds(bounds: WidgetBounds): WidgetBounds {
  return {
    x: bounds.x + WIDGET_SHADOW_MARGIN,
    y: bounds.y + WIDGET_SHADOW_MARGIN,
    width: Math.max(1, bounds.width - WIDGET_SHADOW_MARGIN * 2),
    height: Math.max(1, bounds.height - WIDGET_SHADOW_MARGIN * 2),
  };
}

let spawnCursor: { x: number; y: number } | null = null;

/** Packs newly opened widgets down the right edge, wrapping into a new column. */
function nextSpawnBounds(definition: WidgetDefinition): WidgetBounds {
  const area = screen.getPrimaryDisplay().workArea;
  const margin = 28;
  const gap = 16;

  if (!spawnCursor) spawnCursor = { x: area.x + area.width - margin, y: area.y + margin };

  let x = spawnCursor.x - definition.width;
  let y = spawnCursor.y;

  if (y + definition.height > area.y + area.height - margin) {
    spawnCursor.x = x - margin;
    spawnCursor.y = area.y + margin;
    x = spawnCursor.x - definition.width;
    y = spawnCursor.y;
  }

  spawnCursor.y = y + definition.height + gap;
  return clampToDisplay({ x, y, width: definition.width, height: definition.height });
}

/**
 * Pins a widget below every app window and shows it on all workspaces.
 * The workspace hint is dropped until the window is mapped, so this must run
 * after each show, not just at creation.
 */
function applyDesktopLayer(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
}

/**
 * Re-asserts the properties that make a widget behave like a desktop item.
 * At login the window manager can miss the hints set at creation time, so this
 * runs after every show as well as on display changes.
 */
function reapplyDesktopProps(win: BrowserWindow, id: string): void {
  if (win.isDestroyed()) return;
  win.setSkipTaskbar(true);
  win.setAlwaysOnTop(false);
  win.setResizable(!(getSettings().locked || configForKey(id).locked === true));
  applyDesktopLayer(win);
}

export function createWidget(id: string): BrowserWindow {
  const existing = windows.get(id);
  if (existing && !existing.isDestroyed()) {
    existing.showInactive();
    reapplyDesktopProps(existing, id);
    return existing;
  }

  const definition = definitionForKey(id);
  const saved = stateForKey(id);
  const config = saved?.config ?? defaultConfig(definition.config);
  const bounds = clampToDisplay(saved ?? nextSpawnBounds(definition));
  const locked = getSettings().locked || config.locked === true;

  const win = new BrowserWindow({
    ...toWindowBounds(bounds),
    minWidth: definition.minWidth + WIDGET_SHADOW_MARGIN * 2,
    minHeight: definition.minHeight + WIDGET_SHADOW_MARGIN * 2,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: !locked,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    acceptFirstMouse: true,
    show: false,
    ...(MAC ? { vibrancy: 'under-window' as const, visualEffectState: 'active' as const } : {}),
    ...(WINDOWS ? { backgroundMaterial: 'acrylic' as const } : {}),
    ...(LINUX ? { type: 'desktop' as const } : {}),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  windows.set(id, win);
  if (!saved && !isPhotoWidgetId(id)) writeWidgetState(id as WidgetId, defaultWidgetState(id as WidgetId, bounds, true));

  // Keep a useful title for window tools; the page would otherwise overwrite it.
  win.on('page-title-updated', (event) => event.preventDefault());
  win.setTitle(`Desktop Widget · ${definition.title}`);

  // Desktop layer: never above app windows, visible on every workspace.
  win.setAlwaysOnTop(false);

  // Keep it pinned below the stack and on every workspace after show/hide cycles.
  win.on('show', () => reapplyDesktopProps(win, id));

  // Chromium inflates frameless transparent windows by a few pixels on
  // fractional X11 scaling. Persisting that startup geometry would compound on
  // every launch, so only save after the window has settled and moved for real.
  let settled = false;
  setTimeout(() => {
    settled = true;
  }, 1500);

  const persist = debounce(() => {
    if (win.isDestroyed() || !dirtyWindows.has(id)) return;
    patchStateForKey(id, toWidgetBounds(win.getBounds()));
    dirtyWindows.delete(id);
  }, 250);

  const handleGeometry = () => {
    if (!settled) return;
    // A move under fractional scaling can emit a spurious resize; don't record it.
    if (drag?.id === id || resizeState?.id === id) return;
    dirtyWindows.add(id);
    persist();
  };

  // Linux emits move/resize while dragging; macOS/Windows also emit the
  // past-tense variants. Listen to both and let the debounce coalesce them.
  win.on('move', handleGeometry);
  win.on('resize', handleGeometry);
  win.on('moved', handleGeometry);
  win.on('resized', handleGeometry);
  win.on('close', () => {
    if (win.isDestroyed() || !dirtyWindows.has(id)) return;
    patchStateForKey(id, toWidgetBounds(win.getBounds()));
    dirtyWindows.delete(id);
  });
  win.on('closed', () => {
    persist.cancel();
    dirtyWindows.delete(id);
    windows.delete(id);
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[widget:${id}] renderer exited: ${details.reason}`);
  });

  win.once('ready-to-show', () => {
    if (stateForKey(id)?.visible === false) return;

    // The display may have finished configuring after window creation. Clamp
    // the saved geometry again so a resolution change never leaves it off-screen.
    const state = stateForKey(id);
    if (state) {
      const target = clampToDisplay(state);
      const current = toWidgetBounds(win.getBounds());
      if (
        current.x !== target.x ||
        current.y !== target.y ||
        current.width !== target.width ||
        current.height !== target.height
      ) {
        win.setBounds(toWindowBounds(target));
      }
    }

    // The 'show' handler applies the workspace + below hints once the window
    // is mapped.
    win.showInactive();
    reapplyDesktopProps(win, id);
  });

  const kind = kindForKey(id);
  if (DEV_SERVER_URL) {
    void win.loadURL(
      `${DEV_SERVER_URL}/widget.html?widget=${kind}&instance=${encodeURIComponent(id)}`,
    );
  } else {
    void win.loadFile(RENDERER_PATH, { query: { widget: kind, instance: id } });
  }

  return win;
}

/** Clamps every widget back into the current work areas after a display change. */
export function reclampAll(): void {
  for (const [id, win] of windows) {
    if (win.isDestroyed()) continue;
    const state = stateForKey(id);
    if (!state) continue;

    const target = clampToDisplay(state);
    const current = toWidgetBounds(win.getBounds());
    if (
      target.x !== current.x ||
      target.y !== current.y ||
      target.width !== current.width ||
      target.height !== current.height
    ) {
      win.setBounds(toWindowBounds(target));
      patchStateForKey(id, target);
      reapplyDesktopProps(win, id);
    }
  }
}

let displayTimer: NodeJS.Timeout | null = null;

/** Re-clamps widgets when monitors are added, removed, or reconfigured. */
export function watchDisplayChanges(): void {
  const schedule = () => {
    if (displayTimer) clearTimeout(displayTimer);
    displayTimer = setTimeout(() => {
      displayTimer = null;
      reclampAll();
      void refreshDesktopBackdrop()
        .catch(() => {})
        .finally(() => broadcast(IPC.backdropChanged, Date.now()));
    }, 400);
  };

  screen.on('display-added', schedule);
  screen.on('display-removed', schedule);
  screen.on('display-metrics-changed', schedule);
}

/** Writes any pending geometry immediately, e.g. before the app exits. */
export function flushWidgetState(): void {
  for (const [id, win] of windows) {
    if (win.isDestroyed() || !dirtyWindows.has(id)) continue;
    patchStateForKey(id, toWidgetBounds(win.getBounds()));
    dirtyWindows.delete(id);
  }
}

export function setWidgetVisible(id: string, visible: boolean): void {
  if (!visible) {
    const win = windows.get(id);
    if (win && !win.isDestroyed()) win.hide();
    persistVisibleForKey(id, false);
    return;
  }

  const win = windows.get(id);
  if (!win || win.isDestroyed()) {
    // Mark it visible first: createWidget skips showing windows saved as hidden.
    persistVisibleForKey(id, true);
    createWidget(id);
    return;
  }

  win.showInactive();
  persistVisibleForKey(id, true);
}

export function isWidgetVisible(id: string): boolean {
  const win = windows.get(id);
  return Boolean(win && !win.isDestroyed() && win.isVisible());
}

function allWidgetKeys(): string[] {
  return [...WIDGET_IDS, ...listPhotoWidgets().map((widget) => widget.id)];
}

export function anyWidgetVisible(): boolean {
  return allWidgetKeys().some((id) => isWidgetVisible(id));
}

export function showAll(): void {
  for (const id of allWidgetKeys()) setWidgetVisible(id, true);
}

export function hideAll(): void {
  for (const id of allWidgetKeys()) {
    if (windows.has(id)) setWidgetVisible(id, false);
  }
}

export function toggleAll(): void {
  if (anyWidgetVisible()) hideAll();
  else showAll();
}

export function applyLocked(locked: boolean): void {
  for (const [id, win] of windows) {
    if (!win.isDestroyed()) win.setResizable(!(locked || configForKey(id).locked === true));
  }
  broadcastContext();
  broadcastSnapshot();
}

/** Closes or creates the widget window immediately. */
export function setWidgetEnabled(id: WidgetId, enabled: boolean): void {
  if (enabled) {
    const existing = windows.get(id);
    if (existing && !existing.isDestroyed()) {
      persistVisible(id, true);
      existing.showInactive();
    } else {
      if (readWidgetState(id)) persistVisible(id, true);
      createWidget(id);
    }
  } else {
    const win = windows.get(id);
    if (win && !win.isDestroyed()) win.close();

    if (readWidgetState(id)) persistVisible(id, false);
    else writeWidgetState(id, defaultWidgetState(id, clampToDisplay(nextSpawnBounds(WIDGETS[id])), false));
  }

  broadcastContext();
  broadcastSnapshot();
}

export function applyWidgetConfig(id: string, config: WidgetState['config']): void {
  const win = windows.get(id);
  if (!win || win.isDestroyed()) return;
  win.setResizable(!(getSettings().locked || config.locked === true));
}

/** Applies a size preset, or explicit dimensions for a custom size. */
export function applyWidgetSize(id: string, preset: SizePreset, custom?: { width: number; height: number }): void {
  const definition = definitionForKey(id);
  const dims = custom ?? (preset === 'custom' ? null : sizeForPreset(definition, preset));
  if (!dims) return;

  const win = windows.get(id);
  if (win && !win.isDestroyed()) {
    const [windowX, windowY] = win.getPosition();
    const bounds = clampToDisplay({
      x: windowX + WIDGET_SHADOW_MARGIN,
      y: windowY + WIDGET_SHADOW_MARGIN,
      width: dims.width,
      height: dims.height,
    });
    win.setBounds(toWindowBounds(bounds));
    patchStateForKey(id, bounds);
    return;
  }

  patchStateForKey(id, {
    width: Math.max(definition.minWidth, Math.round(dims.width)),
    height: Math.max(definition.minHeight, Math.round(dims.height)),
  });
}

export function widgetBackdrop(id: string): GlassBackdrop | null {
  const win = windows.get(id);
  if (win && !win.isDestroyed()) {
    return glassBackdropForBounds(toWidgetBounds(win.getBounds()));
  }
  const state = stateForKey(id);
  if (!state) return null;
  return glassBackdropForBounds({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
  });
}

/** Resets config + size to defaults, keeping visibility and position. */
export function resetWidgets(id?: WidgetId): void {
  for (const widgetId of id ? [id] : WIDGET_IDS) {
    const definition = WIDGETS[widgetId];
    const state = readWidgetState(widgetId);
    if (!state) continue;

    const config = defaultConfig(definition.config);
    const win = windows.get(widgetId);

    if (win && !win.isDestroyed()) {
      const [windowX, windowY] = win.getPosition();
      const bounds = clampToDisplay({
        x: windowX + WIDGET_SHADOW_MARGIN,
        y: windowY + WIDGET_SHADOW_MARGIN,
        width: definition.width,
        height: definition.height,
      });
      win.setBounds(toWindowBounds(bounds));
      writeWidgetState(widgetId, { ...bounds, visible: true, config });
      win.setResizable(!getSettings().locked);
    } else {
      patchWidgetState(widgetId, { width: definition.width, height: definition.height, config });
    }
  }

  broadcastContext();
  broadcastSnapshot();
}

interface DragState {
  id: string;
  origin: { x: number; y: number };
  start: { x: number; y: number };
  size: { width: number; height: number };
}

let drag: DragState | null = null;

/**
 * Dragging is driven by the renderer: Chromium's drag regions do not reliably
 * start a native move for transparent frameless windows on X11, so the renderer
 * streams pointer deltas and we reposition the window here.
 */
export function beginDrag(id: string, screenX: number, screenY: number): void {
  const win = windows.get(id);
  if (!win || win.isDestroyed()) return;

  const [windowX, windowY] = win.getPosition();
  const current = toWidgetBounds(win.getBounds());
  // Prefer the persisted size: the live bounds include the fractional-scale
  // inflation and would otherwise bake it in on every drag.
  const stored = stateForKey(id);
  drag = {
    id,
    origin: { x: windowX + WIDGET_SHADOW_MARGIN, y: windowY + WIDGET_SHADOW_MARGIN },
    start: { x: screenX, y: screenY },
    size: { width: stored?.width ?? current.width, height: stored?.height ?? current.height },
  };
}

export function updateDrag(id: string, screenX: number, screenY: number): void {
  if (!drag || drag.id !== id) return;
  const win = windows.get(id);
  if (!win || win.isDestroyed()) return;

  // Fractional scaling makes a plain move inflate the window by a few pixels,
  // so pin the intended size while relocating it.
  win.setBounds(
    toWindowBounds(
      clampToDisplay({
        x: drag.origin.x + Math.round(screenX - drag.start.x),
        y: drag.origin.y + Math.round(screenY - drag.start.y),
        width: drag.size.width,
        height: drag.size.height,
      }),
    ),
  );
}

export function endDrag(): void {
  const finished = drag;
  drag = null;
  if (!finished) return;

  const win = windows.get(finished.id);
  if (!win || win.isDestroyed()) return;

  const bounds = toWidgetBounds(win.getBounds());
  patchStateForKey(finished.id, {
    x: bounds.x,
    y: bounds.y,
    width: finished.size.width,
    height: finished.size.height,
  });
  broadcastSnapshot();
}

const RESIZE_EDGES: readonly ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

interface ResizeState {
  id: string;
  edge: ResizeEdge;
  origin: WidgetBounds;
  start: { x: number; y: number };
  last: WidgetBounds;
}

let resizeState: ResizeState | null = null;

export function beginResize(id: string, edge: string, screenX: number, screenY: number): void {
  if (!(RESIZE_EDGES as readonly string[]).includes(edge)) return;

  const win = windows.get(id);
  if (!win || win.isDestroyed()) return;

  const config = configForKey(id);
  if (getSettings().locked || config.locked === true) return;

  const [windowX, windowY] = win.getPosition();
  const stored = stateForKey(id);
  const live = toWidgetBounds(win.getBounds());
  const origin: WidgetBounds = {
    x: windowX + WIDGET_SHADOW_MARGIN,
    y: windowY + WIDGET_SHADOW_MARGIN,
    width: stored?.width ?? live.width,
    height: stored?.height ?? live.height,
  };

  resizeState = {
    id,
    edge: edge as ResizeEdge,
    origin,
    start: { x: screenX, y: screenY },
    last: origin,
  };
}

export function updateResize(screenX: number, screenY: number): void {
  const state = resizeState;
  if (!state) return;

  const win = windows.get(state.id);
  if (!win || win.isDestroyed()) return;

  const definition = definitionForKey(state.id);
  const dx = Math.round(screenX - state.start.x);
  const dy = Math.round(screenY - state.start.y);
  let { x, y, width, height } = state.origin;

  if (state.edge.includes('e')) width += dx;
  if (state.edge.includes('s')) height += dy;
  if (state.edge.includes('w')) {
    width -= dx;
    x += dx;
  }
  if (state.edge.includes('n')) {
    height -= dy;
    y += dy;
  }

  if (width < definition.minWidth) {
    if (state.edge.includes('w')) x -= definition.minWidth - width;
    width = definition.minWidth;
  }
  if (height < definition.minHeight) {
    if (state.edge.includes('n')) y -= definition.minHeight - height;
    height = definition.minHeight;
  }

  const bounds = clampToDisplay({ x, y, width, height });
  state.last = bounds;
  win.setBounds(toWindowBounds(bounds));
}

export function endResize(): void {
  const finished = resizeState;
  resizeState = null;
  if (!finished) return;

  patchStateForKey(finished.id, finished.last);
  mergeConfigForKey(finished.id, { size: 'custom' });
  broadcastSnapshot();
}

export function reloadAll(): void {
  for (const win of windows.values()) {
    if (!win.isDestroyed()) win.webContents.reloadIgnoringCache();
  }
}

/** Closes a widget window immediately without persisting geometry. */
export function destroyWidget(id: string): void {
  const win = windows.get(id);
  dirtyWindows.delete(id);
  if (win && !win.isDestroyed()) {
    win.destroy();
  }
  windows.delete(id);
}

export function spawnBoundsForPhoto(): WidgetBounds {
  return nextSpawnBounds(WIDGETS[PHOTO_WIDGET_ID]);
}

export function clampToWorkArea(bounds: WidgetBounds): WidgetBounds {
  return clampToDisplay(bounds);
}
