import type { WidgetConfigSchema } from './types.js';

export const agendaConfig: WidgetConfigSchema = {
  fields: [
    { key: 'hour12', label: '12-hour time', type: 'toggle', default: true },
    { key: 'showTomorrow', label: 'Show tomorrow', type: 'toggle', default: true },
  ],
};
