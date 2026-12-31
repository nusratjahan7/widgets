import type { ComponentType } from 'react';
import type { WidgetKind } from '../../shared/widgets';
import { AgendaWidget } from './Agenda/AgendaWidget';
import { CalendarWidget } from './Calendar/CalendarWidget';
import { ClockWidget } from './Clock/ClockWidget';
import { DateCardWidget } from './DateCard/DateCardWidget';
import { PhotoWidget } from './Photo/PhotoWidget';
import { ReminderWidget } from './Reminder/ReminderWidget';
import { RingsWidget } from './Rings/RingsWidget';
import { SystemStatsWidget } from './SystemStats/SystemStatsWidget';
import { WeatherWidget } from './Weather/WeatherWidget';

export const WIDGET_COMPONENTS: Record<WidgetKind, ComponentType> = {
  clock: ClockWidget,
  dateCard: DateCardWidget,
  calendar: CalendarWidget,
  systemStats: SystemStatsWidget,
  weather: WeatherWidget,
  reminder: ReminderWidget,
  rings: RingsWidget,
  agenda: AgendaWidget,
  photo: PhotoWidget,
};
