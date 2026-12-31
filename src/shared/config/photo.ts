import type { WidgetConfigSchema } from './types.js';
import { PHOTO_LIMITS } from '../photo/types.js';

export const photoConfig: WidgetConfigSchema = {
  fields: [
    {
      key: 'interval',
      label: 'Slideshow interval',
      description: 'Seconds each photo stays on screen when the widget has multiple images.',
      type: 'number',
      default: PHOTO_LIMITS.defaultIntervalSec,
      min: 2,
      max: 60,
      step: 1,
      unit: 's',
    },
  ],
};
