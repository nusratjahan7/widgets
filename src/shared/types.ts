import type { GlobalBackground } from './config/common.js';
import type { WidgetConfig } from './config/types.js';
import type {
  ClipboardHistoryItem,
  ClipboardPanelSettings,
  ClipboardPanelStatus,
  PanelRecentItem,
  PanelUseRequest,
  PanelKeyInput,
  KlipySearchResult,
} from './clipboard-panel/types.js';
import type { PhotoItem, PhotoWidgetState } from './photo/types.js';
import type { WidgetId, WidgetKind } from './widgets.js';

export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type WeatherUnits = 'metric' | 'imperial';

export interface ThemeSettings {
  mode: ThemeMode;
  accent: string;
}

export interface WeatherSettings {
  city: string;
  latitude: number | null;
  longitude: number | null;
  units: WeatherUnits;
}

export interface WidgetBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Transparent shadow space around the visible card, per side. */
export interface WidgetPadding {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface GlassSettings {
  /** Backdrop blur radius in CSS pixels. */
  blur: number;
  /** White/tinted fill opacity in percent. */
  opacity: number;
  /** Accent tint mixed into the fill, 0 = pure white. */
  tint: number;
}

export interface WidgetState extends WidgetBounds {
  visible: boolean;
  config: WidgetConfig;
}

export type Settings = {
  theme: ThemeSettings;
  locked: boolean;
  autostart: boolean;
  keepDockIcon: boolean;
  widgetBackground: GlobalBackground;
  glass: GlassSettings;
  weather: WeatherSettings;
  clipboardPanel: ClipboardPanelSettings;
  widgets: Partial<Record<WidgetId, WidgetState>>;
  photoWidgets: PhotoWidgetState[];
};

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly';

export interface Reminder {
  id: string;
  title: string;
  date: string;
  start: string;
  end?: string;
  color: string;
  repeat: ReminderRepeat;
  leadMinutes?: number;
}

export interface ReminderDraft extends Omit<Reminder, 'id'> {
  id?: string;
}

export interface SystemStats {
  cpu: number;
  memory: number;
  disk: number;
  battery: number | null;
}

export interface HourlyWeather {
  time: string;
  temperature: number;
  code: number;
  isDay: boolean;
}

export interface WeatherSnapshot {
  city: string;
  temperature: number;
  apparent: number;
  high: number;
  low: number;
  code: number;
  isDay: boolean;
  units: WeatherUnits;
  updatedAt: number;
  hourly: HourlyWeather[];
}

export interface WidgetContext {
  id: string;
  kind: WidgetKind;
  theme: ThemeSettings;
  resolvedTheme: ResolvedTheme;
  /** Effective lock: the global setting OR this widget's own toggle. */
  locked: boolean;
  widgetBackground: GlobalBackground;
  glass: GlassSettings;
  weather: WeatherSettings;
  config: WidgetConfig;
  photos?: PhotoItem[];
}

export interface Appearance {
  theme: ThemeSettings;
  resolvedTheme: ResolvedTheme;
}

export interface CityResult {
  ok: boolean;
  name?: string;
  error?: string;
}

/** Screenshot crop behind a glass widget, with the blur-padding around it. */
export interface GlassBackdrop {
  image: string;
  pad: { left: number; top: number; right: number; bottom: number };
}

export interface SettingsSnapshot {
  settings: Settings;
  resolvedTheme: ResolvedTheme;
}

export interface SettingsPatch {
  theme?: Partial<ThemeSettings>;
  locked?: boolean;
  autostart?: boolean;
  keepDockIcon?: boolean;
  widgetBackground?: GlobalBackground;
  glass?: Partial<GlassSettings>;
  weather?: Partial<WeatherSettings>;
  clipboardPanel?: Partial<ClipboardPanelSettings>;
}

export interface WidgetUpdate {
  id: WidgetId;
  config?: Partial<WidgetConfig>;
  size?: { width: number; height: number };
}

export interface WidgetUpdateResult {
  ok: boolean;
  error?: string;
  snapshot: SettingsSnapshot;
}

export type UpdateState = 'idle' | 'checking' | 'available' | 'up-to-date' | 'error';

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  latestVersion?: string;
  url?: string;
  error?: string;
}

export interface PhotoWidgetUpdate {
  id: string;
  config?: Partial<WidgetConfig>;
  size?: { width: number; height: number };
  images?: PhotoItem[];
  visible?: boolean;
}

export interface PhotoImportResult {
  snapshot: SettingsSnapshot;
  added: number;
  failed: number;
  error?: string;
}

/** The API exposed to every renderer through the preload bridge. */
export interface WidgetApi {
  getContext(): Promise<WidgetContext>;
  onSettings(callback: (context: WidgetContext) => void): () => void;
  onResume(callback: (at: number) => void): () => void;
  onStats(callback: (stats: SystemStats) => void): () => void;
  getStats(): Promise<SystemStats>;
  onWeather(callback: (snapshot: WeatherSnapshot | null) => void): () => void;
  getReminders(): Promise<Reminder[]>;
  onReminders(callback: (reminders: Reminder[]) => void): () => void;
  saveReminder(draft: ReminderDraft): Promise<Reminder[]>;
  deleteReminder(id: string): Promise<Reminder[]>;
  openReminderEditor(): Promise<void>;
  getWeather(): Promise<WeatherSnapshot | null>;
  setWeatherCity(city: string): Promise<CityResult>;
  openCityEditor(): Promise<void>;
  getAppearance(): Promise<Appearance>;
  setTheme(theme: Partial<ThemeSettings>): Promise<void>;
  startDrag(screenX: number, screenY: number): void;
  dragTo(screenX: number, screenY: number): void;
  endDrag(): void;
  startResize(edge: ResizeEdge, screenX: number, screenY: number): void;
  resizeTo(screenX: number, screenY: number): void;
  endResize(): void;

  getSettings(): Promise<SettingsSnapshot>;
  setSettings(patch: SettingsPatch): Promise<SettingsSnapshot>;
  onSettingsSnapshot(callback: (snapshot: SettingsSnapshot) => void): () => void;
  toggleWidget(id: WidgetId, enabled: boolean): Promise<SettingsSnapshot>;
  updateWidget(update: WidgetUpdate): Promise<WidgetUpdateResult>;
  resetWidgets(id?: WidgetId): Promise<SettingsSnapshot>;
  reloadWidgets(): Promise<void>;
  addPhotoWidget(): Promise<SettingsSnapshot>;
  duplicatePhotoWidget(instanceId: string): Promise<SettingsSnapshot>;
  removePhotoWidget(instanceId: string): Promise<SettingsSnapshot>;
  reorderPhotoWidgets(ids: string[]): Promise<SettingsSnapshot>;
  updatePhotoWidget(update: PhotoWidgetUpdate): Promise<WidgetUpdateResult>;
  pickPhotoImages(instanceId: string): Promise<PhotoImportResult>;
  importPhotoFiles(instanceId: string, paths: string[]): Promise<PhotoImportResult>;
  getPathForFile(file: File): string;
  getWidgetBackdrop(id?: string): Promise<GlassBackdrop | null>;
  onBackdropChange(callback: () => void): () => void;
  getFramePadding(): Promise<WidgetPadding>;
  onFramePadding(callback: (padding: WidgetPadding) => void): () => void;
  openSettings(): Promise<void>;
  quitApp(): Promise<void>;
  getUpdateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<UpdateStatus>;
  onUpdateStatus(callback: (status: UpdateStatus) => void): () => void;
  openUpdatePage(): Promise<void>;

  toggleClipboardPanel(): Promise<void>;
  hideClipboardPanel(): void;
  onClipboardPanelKey(callback: (input: PanelKeyInput) => void): () => void;
  startPanelDrag(screenX: number, screenY: number): void;
  dragPanelTo(screenX: number, screenY: number): void;
  endPanelDrag(): void;
  onClipboardPanelShown(callback: () => void): () => void;
  getClipboardPanelStatus(): Promise<ClipboardPanelStatus>;
  getClipboardHistory(): Promise<ClipboardHistoryItem[]>;
  onClipboardHistory(callback: (items: ClipboardHistoryItem[]) => void): () => void;
  deleteClipboardItem(id: string): Promise<ClipboardHistoryItem[]>;
  clearClipboardHistory(): Promise<ClipboardHistoryItem[]>;
  pinClipboardItem(id: string, pinned: boolean): Promise<ClipboardHistoryItem[]>;
  useClipboardPanelItem(request: PanelUseRequest): Promise<void>;
  getPanelRecents(): Promise<PanelRecentItem[]>;
  onPanelRecents(callback: (items: PanelRecentItem[]) => void): () => void;
  searchKlipy(query: string): Promise<KlipySearchResult>;
  getPanelBackdrop(): Promise<GlassBackdrop | null>;
}
