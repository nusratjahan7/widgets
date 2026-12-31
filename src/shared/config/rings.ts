import type { WidgetConfigSchema } from './types.js';

export const ringsConfig: WidgetConfigSchema = {
  fields: [
    { key: 'showBattery', label: 'Show battery', type: 'toggle', default: true },
    { key: 'showMemory', label: 'Show RAM', type: 'toggle', default: true },
    { key: 'showCpu', label: 'Show CPU', type: 'toggle', default: true },
    { key: 'showDisk', label: 'Show disk', type: 'toggle', default: true },
  ],
};
