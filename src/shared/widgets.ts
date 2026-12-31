import { agendaConfig } from './config/agenda.js';
import { calendarConfig } from './config/calendar.js';
import { clockConfig } from './config/clock.js';
import { cosmeticFields, type SizePresetSpec } from './config/common.js';
import { dateCardConfig } from './config/dateCard.js';
import { photoConfig } from './config/photo.js';
import { reminderConfig } from './config/reminder.js';
import { ringsConfig } from './config/rings.js';
import { systemStatsConfig } from './config/systemStats.js';
import type { WidgetConfig, WidgetConfigSchema } from './config/types.js';
import { weatherConfig } from './config/weather.js';
import { PHOTO_WIDGET_ID } from './photo/types.js';

export const WIDGET_IDS = [
  'clock',
  'dateCard',
  'calendar',
  'systemStats',
  'weather',
  'reminder',
  'rings',
  'agenda',
] as const;

export type WidgetId = (typeof WIDGET_IDS)[number];

export type WidgetKind = WidgetId | typeof PHOTO_WIDGET_ID;

export interface WidgetDefinition {
  id: WidgetKind;
  title: string;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  sizePresets?: Partial<Record<'small' | 'medium' | 'large' | 'custom', SizePresetSpec>>;
  /** Common cosmetic fields first, then the widget's own fields. */
  config: WidgetConfigSchema;
  commonFieldCount: number;
}

type BaseDefinition = Omit<WidgetDefinition, 'id' | 'config' | 'commonFieldCount'>;

function withConfig(
  base: BaseDefinition & { id: WidgetKind },
  specific: WidgetConfigSchema,
  cosmeticOverrides?: Partial<WidgetConfig>,
): WidgetDefinition {
  const common = cosmeticFields(cosmeticOverrides);
  return {
    ...base,
    config: { fields: [...common, ...specific.fields] },
    commonFieldCount: common.length,
  };
}

export const WIDGETS: Record<WidgetKind, WidgetDefinition> = {
  clock: withConfig(
    { id: 'clock', title: 'Clock', width: 320, height: 180, minWidth: 220, minHeight: 140 },
    clockConfig,
  ),
  dateCard: withConfig(
    { id: 'dateCard', title: 'Date', width: 320, height: 320, minWidth: 200, minHeight: 200 },
    dateCardConfig,
  ),
  calendar: withConfig(
    { id: 'calendar', title: 'Calendar', width: 300, height: 300, minWidth: 250, minHeight: 250 },
    calendarConfig,
  ),
  systemStats: withConfig(
    { id: 'systemStats', title: 'System', width: 260, height: 260, minWidth: 190, minHeight: 190 },
    systemStatsConfig,
  ),
  weather: withConfig(
    { id: 'weather', title: 'Weather', width: 340, height: 200, minWidth: 220, minHeight: 150 },
    weatherConfig,
  ),
  reminder: withConfig(
    { id: 'reminder', title: 'Reminders', width: 320, height: 320, minWidth: 240, minHeight: 240 },
    reminderConfig,
  ),
  rings: withConfig(
    { id: 'rings', title: 'Rings', width: 420, height: 180, minWidth: 260, minHeight: 140 },
    ringsConfig,
  ),
  agenda: withConfig(
    { id: 'agenda', title: 'Agenda', width: 420, height: 200, minWidth: 300, minHeight: 160 },
    agendaConfig,
  ),
  [PHOTO_WIDGET_ID]: withConfig(
    {
      id: PHOTO_WIDGET_ID,
      title: 'Photo',
      width: 360,
      height: 220,
      minWidth: 160,
      minHeight: 160,
      sizePresets: {
        small: { width: 200, height: 200, label: 'Small square' },
        medium: { width: 360, height: 220, label: 'Wide rectangle' },
        large: { width: 360, height: 360, label: 'Large square' },
      },
    },
    photoConfig,
    { radius: 22 },
  ),
};

export function isWidgetId(value: unknown): value is WidgetId {
  return typeof value === 'string' && (WIDGET_IDS as readonly string[]).includes(value);
}

export function isWidgetKind(value: unknown): value is WidgetKind {
  return value === PHOTO_WIDGET_ID || isWidgetId(value);
}
