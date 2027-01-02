import type { Settings, ThemeMode, WidgetBounds, WidgetState } from '../types.js';
import type { ClipboardPanelSettings } from '../clipboard-panel/types.js';
import { clampCrop } from '../photo/crop.js';
import {
  PHOTO_LIMITS,
  PHOTO_WIDGET_ID,
  isPhotoWidgetId,
  isValidPhotoImageId,
  type PhotoItem,
  type PhotoWidgetState,
} from '../photo/types.js';
import { WIDGETS, WIDGET_IDS, type WidgetId } from '../widgets.js';
import { DEFAULT_GLASS, GLASS_LIMITS, isGlobalBackground } from './common.js';
import { defaultConfig, isHexColor, isRecord, sanitizeConfig } from './values.js';

export const CLIPBOARD_PANEL_DEFAULTS: ClipboardPanelSettings = {
  enabled: true,
  background: 'solid',
  historyEnabled: true,
  autoPaste: true,
  klipyApiKey: '',
};

export const DEFAULT_SETTINGS: Settings = {
  theme: { mode: 'dark', accent: '#8b7ed6' },
  locked: false,
  autostart: true,
  keepDockIcon: false,
  widgetBackground: 'glass',
  glass: { ...DEFAULT_GLASS },
  weather: { city: '', latitude: null, longitude: null, units: 'metric' },
  clipboardPanel: CLIPBOARD_PANEL_DEFAULTS,
  widgets: {},
  photoWidgets: [],
};

const MODES: ThemeMode[] = ['dark', 'light', 'system'];

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function clamped(value: unknown, fallback: number, min: number, max: number): number {
  return finite(value) ? Math.round(Math.min(max, Math.max(min, value))) : fallback;
}

export function sanitizeWidgetState(id: WidgetId, raw: unknown): WidgetState | undefined {
  if (!isRecord(raw)) return undefined;

  const { x, y, width, height } = raw;
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height)) return undefined;

  const definition = WIDGETS[id];
  return {
    x,
    y,
    width: Math.max(definition.minWidth, Math.round(width)),
    height: Math.max(definition.minHeight, Math.round(height)),
    visible: raw.visible !== false,
    config: sanitizeConfig(definition.config, raw.config),
  };
}

export function defaultWidgetState(id: WidgetId, bounds: WidgetBounds, visible = true): WidgetState {
  return { ...bounds, visible, config: defaultConfig(WIDGETS[id].config) };
}

function sanitizePhotoItem(raw: unknown): PhotoItem | null {
  if (!isRecord(raw)) return null;
  if (!isValidPhotoImageId(raw.imageId)) return null;
  return { imageId: raw.imageId, crop: clampCrop(raw.crop) };
}

export function sanitizePhotoWidget(raw: unknown): PhotoWidgetState | undefined {
  if (!isRecord(raw)) return undefined;
  if (!isPhotoWidgetId(raw.id)) return undefined;

  const { x, y, width, height } = raw;
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height)) return undefined;

  const definition = WIDGETS[PHOTO_WIDGET_ID];
  const sourceImages = Array.isArray(raw.images) ? raw.images : [];
  const images = sourceImages
    .slice(0, PHOTO_LIMITS.maxImagesPerWidget)
    .map(sanitizePhotoItem)
    .filter((item): item is PhotoItem => item !== null);

  return {
    id: raw.id,
    x,
    y,
    width: Math.max(definition.minWidth, Math.round(width)),
    height: Math.max(definition.minHeight, Math.round(height)),
    visible: raw.visible !== false,
    config: sanitizeConfig(definition.config, raw.config),
    images,
  };
}

export function sanitizePhotoWidgets(raw: unknown): PhotoWidgetState[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: PhotoWidgetState[] = [];
  for (const entry of raw) {
    const state = sanitizePhotoWidget(entry);
    if (!state || seen.has(state.id)) continue;
    seen.add(state.id);
    result.push(state);
  }
  return result;
}

export function sanitizeSettings(raw: unknown): Settings {
  const source = isRecord(raw) ? raw : {};
  const theme = isRecord(source.theme) ? source.theme : {};
  const glass = isRecord(source.glass) ? source.glass : {};
  const weather = isRecord(source.weather) ? source.weather : {};
  const widgets = isRecord(source.widgets) ? source.widgets : {};
  const clipboardPanel = isRecord(source.clipboardPanel) ? source.clipboardPanel : {};

  const nextWidgets: Settings['widgets'] = {};
  for (const id of WIDGET_IDS) {
    const state = sanitizeWidgetState(id, widgets[id]);
    if (state) nextWidgets[id] = state;
  }

  return {
    theme: {
      mode: MODES.includes(theme.mode as ThemeMode) ? (theme.mode as ThemeMode) : DEFAULT_SETTINGS.theme.mode,
      accent: isHexColor(theme.accent) ? theme.accent.toLowerCase() : DEFAULT_SETTINGS.theme.accent,
    },
    locked: source.locked === true,
    autostart: typeof source.autostart === 'boolean' ? source.autostart : DEFAULT_SETTINGS.autostart,
    keepDockIcon: source.keepDockIcon === true,
    widgetBackground: isGlobalBackground(source.widgetBackground)
      ? source.widgetBackground
      : DEFAULT_SETTINGS.widgetBackground,
    glass: {
      blur: clamped(glass.blur, DEFAULT_GLASS.blur, GLASS_LIMITS.blur.min, GLASS_LIMITS.blur.max),
      opacity: clamped(
        glass.opacity,
        DEFAULT_GLASS.opacity,
        GLASS_LIMITS.opacity.min,
        GLASS_LIMITS.opacity.max,
      ),
      tint: clamped(glass.tint, DEFAULT_GLASS.tint, GLASS_LIMITS.tint.min, GLASS_LIMITS.tint.max),
    },
    weather: {
      city: typeof weather.city === 'string' ? weather.city.trim().slice(0, 120) : '',
      latitude: finite(weather.latitude) ? weather.latitude : null,
      longitude: finite(weather.longitude) ? weather.longitude : null,
      units: weather.units === 'imperial' ? 'imperial' : 'metric',
    },
    clipboardPanel: {
      enabled: clipboardPanel.enabled !== false,
      background: clipboardPanel.background === 'glass' ? 'glass' : 'solid',
      historyEnabled: clipboardPanel.historyEnabled !== false,
      autoPaste: clipboardPanel.autoPaste !== false,
      klipyApiKey:
        typeof clipboardPanel.klipyApiKey === 'string'
          ? clipboardPanel.klipyApiKey.trim().slice(0, 200)
          : '',
    },
    widgets: nextWidgets,
    photoWidgets: sanitizePhotoWidgets(source.photoWidgets),
  };
}
