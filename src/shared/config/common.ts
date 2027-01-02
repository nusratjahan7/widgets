import type { ConfigField, WidgetConfig } from './types.js';

export const SIZE_PRESETS = ['small', 'medium', 'large', 'custom'] as const;

export type SizePreset = (typeof SIZE_PRESETS)[number];

export const BACKGROUND_MODES = ['auto', 'solid', 'glass', 'transparent'] as const;

export type BackgroundMode = (typeof BACKGROUND_MODES)[number];

/** App-wide background applied to widgets set to App default. */
export const GLOBAL_BACKGROUNDS = ['glass', 'solid', 'transparent'] as const;

export type GlobalBackground = (typeof GLOBAL_BACKGROUNDS)[number];

export function isBackgroundMode(value: unknown): value is BackgroundMode {
  return typeof value === 'string' && (BACKGROUND_MODES as readonly string[]).includes(value);
}

export function isGlobalBackground(value: unknown): value is GlobalBackground {
  return typeof value === 'string' && (GLOBAL_BACKGROUNDS as readonly string[]).includes(value);
}

export const GLASS_LIMITS = {
  blur: { min: 0, max: 40 },
  opacity: { min: 2, max: 30 },
  tint: { min: 0, max: 100 },
} as const;

export const DEFAULT_GLASS = { blur: 24, opacity: 12, tint: 0 } as const;

/**
 * Transparent padding around each widget card so the outer drop shadow can
 * render. It is applied per side and shrinks to 0 where the card touches the
 * work-area edge, so widgets stay flush against every edge while keeping the
 * shadow everywhere else.
 */
export const WIDGET_SHADOW_MARGIN = 28;

export const SIZE_SCALES: Record<Exclude<SizePreset, 'custom'>, number> = {
  small: 0.85,
  medium: 1,
  large: 1.25,
};

export function isSizePreset(value: unknown): value is SizePreset {
  return typeof value === 'string' && (SIZE_PRESETS as readonly string[]).includes(value);
}

export interface SizePresetSpec {
  width: number;
  height: number;
  label?: string;
}

export interface SizeableDefinition {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  sizePresets?: Partial<Record<SizePreset, SizePresetSpec>>;
}

export function sizeForPreset(definition: SizeableDefinition, preset: SizePreset): { width: number; height: number } {
  const explicit = definition.sizePresets?.[preset];
  if (explicit) {
    return {
      width: Math.max(definition.minWidth, Math.round(explicit.width)),
      height: Math.max(definition.minHeight, Math.round(explicit.height)),
    };
  }
  if (preset === 'custom') return { width: definition.width, height: definition.height };
  const scale = SIZE_SCALES[preset];
  return {
    width: Math.max(definition.minWidth, Math.round(definition.width * scale)),
    height: Math.max(definition.minHeight, Math.round(definition.height * scale)),
  };
}

/** Cosmetic options shared by every widget. Rendered generically in Settings. */
export function cosmeticFields(overrides: Partial<WidgetConfig> = {}): ConfigField[] {
  return [
    {
      key: 'opacity',
      label: 'Opacity',
      type: 'number',
      default: 1,
      min: 0.2,
      max: 1,
      step: 0.05,
    },
    {
      key: 'background',
      label: 'Background',
      description: 'App default follows Appearance → Widget background.',
      type: 'select',
      default: 'auto',
      options: [
        { value: 'auto', label: 'App default' },
        { value: 'solid', label: 'Solid' },
        { value: 'glass', label: 'Glass' },
        { value: 'transparent', label: 'Transparent' },
      ],
    },
    {
      key: 'accent',
      label: 'Accent color',
      description: 'Leave on Auto to follow the app accent.',
      type: 'color',
      default: 'auto',
      allowAuto: true,
    },
    {
      key: 'textColor',
      label: 'Text color',
      description: 'Leave on Auto to follow the theme.',
      type: 'color',
      default: 'auto',
      allowAuto: true,
    },
    {
      key: 'radius',
      label: 'Corner radius',
      type: 'number',
      default: typeof overrides.radius === 'number' ? overrides.radius : 26,
      min: 0,
      max: 40,
      step: 1,
      unit: 'px',
    },
    {
      key: 'locked',
      label: 'Lock position',
      description: 'Prevent dragging and resizing this widget.',
      type: 'toggle',
      default: typeof overrides.locked === 'boolean' ? overrides.locked : false,
    },
  ];
}
