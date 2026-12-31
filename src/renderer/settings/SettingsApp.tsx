import { useState } from 'react';
import {
  PHOTO_WIDGET_ID,
  isPhotoWidgetId,
  type PhotoWidgetState,
} from '../../shared/photo/types';
import type { WidgetState } from '../../shared/types';
import {
  WIDGETS,
  isWidgetId,
  type WidgetDefinition,
  type WidgetKind,
} from '../../shared/widgets';
import { AppearanceTab } from './AppearanceTab';
import { ClipboardTab } from './ClipboardTab';
import { GeneralTab } from './GeneralTab';
import { Sidebar, type SettingsTab } from './Sidebar';
import { useSettings } from './useSettings';
import { WidgetCustomize } from './WidgetCustomize';
import { WidgetsTab } from './WidgetsTab';

function targetFor(
  snapshot: NonNullable<ReturnType<typeof useSettings>['snapshot']>,
  key: string,
): { kind: WidgetKind; definition: WidgetDefinition; state: WidgetState | PhotoWidgetState | undefined } | null {
  if (isPhotoWidgetId(key)) {
    const state = snapshot.settings.photoWidgets.find((widget) => widget.id === key);
    if (!state) return null;
    return { kind: PHOTO_WIDGET_ID, definition: WIDGETS[PHOTO_WIDGET_ID], state };
  }
  if (isWidgetId(key)) {
    return { kind: key, definition: WIDGETS[key], state: snapshot.settings.widgets[key] };
  }
  return null;
}

export function SettingsApp() {
  const controller = useSettings();
  const [tab, setTab] = useState<SettingsTab>('widgets');
  const [customizing, setCustomizing] = useState<string | null>(null);

  const { snapshot } = controller;

  if (!snapshot) return <div className="settings-root" />;

  const target = customizing ? targetFor(snapshot, customizing) : null;

  return (
    <div className="settings-root">
      <Sidebar
        tab={tab}
        onSelect={(next) => {
          setTab(next);
          setCustomizing(null);
        }}
      />

      <main className="settings-main">
        {customizing && target ? (
          <WidgetCustomize
            key={customizing}
            kind={target.kind}
            instanceId={customizing}
            definition={target.definition}
            state={target.state}
            onBack={() => setCustomizing(null)}
            controller={controller}
          />
        ) : tab === 'widgets' ? (
          <WidgetsTab snapshot={snapshot} controller={controller} onCustomize={setCustomizing} />
        ) : tab === 'clipboard' ? (
          <ClipboardTab snapshot={snapshot} controller={controller} />
        ) : tab === 'appearance' ? (
          <AppearanceTab snapshot={snapshot} controller={controller} />
        ) : (
          <GeneralTab snapshot={snapshot} controller={controller} />
        )}
      </main>
    </div>
  );
}
