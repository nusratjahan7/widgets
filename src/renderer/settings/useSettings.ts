import { useCallback, useEffect, useState } from 'react';
import type {
  PhotoImportResult,
  PhotoWidgetUpdate,
  SettingsPatch,
  SettingsSnapshot,
  WidgetUpdate,
  WidgetUpdateResult,
} from '../../shared/types';
import type { WidgetId } from '../../shared/widgets';
import { applyTheme } from '../lib/theme';

export interface SettingsController {
  snapshot: SettingsSnapshot | null;
  setSettings(patch: SettingsPatch): Promise<void>;
  toggle(id: WidgetId, enabled: boolean): Promise<void>;
  update(update: WidgetUpdate): Promise<WidgetUpdateResult>;
  reset(id?: WidgetId): Promise<void>;
  addPhotoWidget(): Promise<void>;
  duplicatePhotoWidget(instanceId: string): Promise<void>;
  removePhotoWidget(instanceId: string): Promise<void>;
  reorderPhotoWidgets(ids: string[]): Promise<void>;
  updatePhotoWidget(update: PhotoWidgetUpdate): Promise<WidgetUpdateResult>;
  pickPhotoImages(instanceId: string): Promise<PhotoImportResult>;
  importPhotoFiles(instanceId: string, paths: string[]): Promise<PhotoImportResult>;
}

export function useSettings(): SettingsController {
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);

  useEffect(() => {
    let alive = true;

    window.widgets
      .getSettings()
      .then((next) => {
        if (alive) setSnapshot(next);
      })
      .catch((error: unknown) => console.error('[settings] load failed', error));

    const off = window.widgets.onSettingsSnapshot((next) => setSnapshot(next));
    return () => {
      alive = false;
      off();
    };
  }, []);

  useEffect(() => {
    if (snapshot) applyTheme(snapshot.settings.theme, snapshot.resolvedTheme);
  }, [snapshot]);

  const setSettings = useCallback(async (patch: SettingsPatch) => {
    setSnapshot(await window.widgets.setSettings(patch));
  }, []);

  const toggle = useCallback(async (id: WidgetId, enabled: boolean) => {
    setSnapshot(await window.widgets.toggleWidget(id, enabled));
  }, []);

  const update = useCallback(async (payload: WidgetUpdate) => {
    const result = await window.widgets.updateWidget(payload);
    setSnapshot(result.snapshot);
    return result;
  }, []);

  const reset = useCallback(async (id?: WidgetId) => {
    setSnapshot(await window.widgets.resetWidgets(id));
  }, []);

  const addPhotoWidget = useCallback(async () => {
    setSnapshot(await window.widgets.addPhotoWidget());
  }, []);

  const duplicatePhotoWidget = useCallback(async (instanceId: string) => {
    setSnapshot(await window.widgets.duplicatePhotoWidget(instanceId));
  }, []);

  const removePhotoWidget = useCallback(async (instanceId: string) => {
    setSnapshot(await window.widgets.removePhotoWidget(instanceId));
  }, []);

  const reorderPhotoWidgets = useCallback(async (ids: string[]) => {
    setSnapshot(await window.widgets.reorderPhotoWidgets(ids));
  }, []);

  const updatePhotoWidget = useCallback(async (payload: PhotoWidgetUpdate) => {
    const result = await window.widgets.updatePhotoWidget(payload);
    setSnapshot(result.snapshot);
    return result;
  }, []);

  const pickPhotoImages = useCallback(async (instanceId: string) => {
    const result = await window.widgets.pickPhotoImages(instanceId);
    setSnapshot(result.snapshot);
    return result;
  }, []);

  const importPhotoFiles = useCallback(async (instanceId: string, paths: string[]) => {
    const result = await window.widgets.importPhotoFiles(instanceId, paths);
    setSnapshot(result.snapshot);
    return result;
  }, []);

  return {
    snapshot,
    setSettings,
    toggle,
    update,
    reset,
    addPhotoWidget,
    duplicatePhotoWidget,
    removePhotoWidget,
    reorderPhotoWidgets,
    updatePhotoWidget,
    pickPhotoImages,
    importPhotoFiles,
  };
}
