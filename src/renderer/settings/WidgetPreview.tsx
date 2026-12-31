import { WIDGET_SHADOW_MARGIN } from '../../shared/config/common';
import { defaultConfig } from '../../shared/config/values';
import { PHOTO_WIDGET_ID, type PhotoWidgetState } from '../../shared/photo/types';
import type { SettingsSnapshot, WidgetContext } from '../../shared/types';
import { WIDGETS, type WidgetId, type WidgetKind } from '../../shared/widgets';
import { WidgetProvider } from '../state/WidgetProvider';
import { WIDGET_COMPONENTS } from '../widgets/registry';

const PREVIEW_WIDTH = 146;
const PREVIEW_HEIGHT = 90;

interface WidgetPreviewProps {
  kind: WidgetKind;
  instanceId: string;
  enabled: boolean;
  snapshot: SettingsSnapshot;
}

export function WidgetPreview({ kind, instanceId, enabled, snapshot }: WidgetPreviewProps) {
  const definition = WIDGETS[kind];
  const state =
    kind === PHOTO_WIDGET_ID
      ? snapshot.settings.photoWidgets.find((widget) => widget.id === instanceId)
      : snapshot.settings.widgets[instanceId as WidgetId];
  const config = state?.config ?? defaultConfig(definition.config);
  const width = Math.max(1, state?.width ?? definition.width);
  const height = Math.max(1, state?.height ?? definition.height);
  const windowWidth = width + WIDGET_SHADOW_MARGIN * 2;
  const windowHeight = height + WIDGET_SHADOW_MARGIN * 2;

  const context: WidgetContext = {
    id: instanceId,
    kind,
    theme: snapshot.settings.theme,
    resolvedTheme: snapshot.resolvedTheme,
    locked: snapshot.settings.locked || config.locked === true,
    widgetBackground: snapshot.settings.widgetBackground,
    glass: snapshot.settings.glass,
    weather: snapshot.settings.weather,
    config,
    ...(kind === PHOTO_WIDGET_ID
      ? { photos: (state as PhotoWidgetState | undefined)?.images ?? [] }
      : {}),
  };

  const scale = Math.min(PREVIEW_WIDTH / width, PREVIEW_HEIGHT / height);
  const Widget = WIDGET_COMPONENTS[kind];

  return (
    <div className="settings-preview">
      <div
        className="settings-preview-stage"
        data-hidden={!enabled}
        style={{ width: windowWidth, height: windowHeight, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <WidgetProvider id={instanceId} kind={kind} context={context} previewSize={{ width, height }}>
          <Widget />
        </WidgetProvider>
      </div>
    </div>
  );
}
