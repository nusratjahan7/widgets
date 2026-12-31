import { useEffect, useState } from 'react';
import type { GlobalBackground } from '../../shared/config/common';
import { ACCENTS, ACCENT_NAMES } from '../../shared/palette';
import type { SettingsSnapshot, ThemeMode } from '../../shared/types';
import type { SettingsController } from './useSettings';

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: 'dark', label: 'Dark' },
  { mode: 'light', label: 'Light' },
  { mode: 'system', label: 'System' },
];

const BACKGROUNDS: { mode: GlobalBackground; label: string }[] = [
  { mode: 'glass', label: 'Glass' },
  { mode: 'solid', label: 'Solid' },
  { mode: 'transparent', label: 'Transparent' },
];

interface AppearanceTabProps {
  snapshot: SettingsSnapshot;
  controller: SettingsController;
}

interface SliderProps {
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onCommit(value: number): void;
}

function Slider({ label, description, value, min, max, step, unit, onCommit }: SliderProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    if (draft !== value) onCommit(draft);
  };

  return (
    <div className="settings-field">
      <div className="settings-field-head">
        <div>
          <span className="settings-label">{label}</span>
          <p className="settings-help">{description}</p>
        </div>
        <span className="settings-value">
          {draft}
          {unit}
        </span>
      </div>
      <div className="settings-controls">
        <input
          className="settings-range"
          type="range"
          min={min}
          max={max}
          step={step}
          value={draft}
          aria-label={label}
          onChange={(event) => setDraft(Number(event.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </div>
    </div>
  );
}

export function AppearanceTab({ snapshot, controller }: AppearanceTabProps) {
  const theme = snapshot.settings.theme;
  const widgetBackground = snapshot.settings.widgetBackground;
  const glass = snapshot.settings.glass ?? { blur: 24, opacity: 12, tint: 0 };

  return (
    <>
      <header className="settings-header">
        <div>
          <h1 className="settings-title">Appearance</h1>
          <p className="settings-subtitle">Theme and accent for the widgets and this window.</p>
        </div>
      </header>

      <div className="settings-panel px-4">
        <div className="settings-field">
          <span className="settings-label">Theme</span>
          <div className="settings-controls">
            <div className="settings-seg">
              {MODES.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  className="settings-seg-btn"
                  data-active={theme.mode === mode}
                  onClick={() => void controller.setSettings({ theme: { mode } })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="settings-field">
          <span className="settings-label">Widget background</span>
          <p className="settings-help">
            Applied to every widget whose Background option is set to App default.
          </p>
          <div className="settings-controls">
            <div className="settings-seg">
              {BACKGROUNDS.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  className="settings-seg-btn"
                  data-active={widgetBackground === mode}
                  onClick={() => void controller.setSettings({ widgetBackground: mode })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="settings-field">
          <span className="settings-label">Glass effect</span>
          <p className="settings-help">Controls the frosted backdrop behind glass widgets.</p>
        </div>

        <Slider
          label="Blur"
          description="Backdrop blur radius."
          value={glass.blur}
          min={0}
          max={40}
          step={1}
          unit="px"
          onCommit={(blur) => void controller.setSettings({ glass: { blur } })}
        />

        <Slider
          label="Opacity"
          description="White fill opacity over the blurred backdrop."
          value={glass.opacity}
          min={2}
          max={30}
          step={1}
          unit="%"
          onCommit={(opacity) => void controller.setSettings({ glass: { opacity } })}
        />

        <Slider
          label="Tint"
          description="Blends the accent color into the fill; 0% is pure white."
          value={glass.tint}
          min={0}
          max={100}
          step={5}
          unit="%"
          onCommit={(tint) => void controller.setSettings({ glass: { tint } })}
        />

        <div className="settings-field">
          <span className="settings-label">Accent</span>
          <p className="settings-help">Used by every widget unless a widget overrides it.</p>
          <div className="settings-controls settings-swatches">
            {ACCENTS.map((accent) => (
              <button
                key={accent}
                type="button"
                className="settings-swatch"
                data-active={theme.accent.toLowerCase() === accent}
                title={ACCENT_NAMES[accent] ?? accent}
                aria-label={ACCENT_NAMES[accent] ?? accent}
                style={{ background: accent }}
                onClick={() => void controller.setSettings({ theme: { accent } })}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
