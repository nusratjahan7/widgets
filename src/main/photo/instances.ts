import { randomUUID } from 'node:crypto';
import { defaultConfig, sanitizeConfig } from '../../shared/config/values.js';
import {
  sanitizePhotoWidget,
  sanitizePhotoWidgets,
} from '../../shared/config/settings.js';
import { DEFAULT_PHOTO_CROP } from '../../shared/photo/crop.js';
import {
  PHOTO_LIMITS,
  PHOTO_WIDGET_ID,
  type PhotoWidgetState,
} from '../../shared/photo/types.js';
import type { WidgetBounds } from '../../shared/types.js';
import { WIDGETS } from '../../shared/widgets.js';
import { store } from '../settings.js';
import { photoImageExists, prunePhotoMedia } from './media.js';

function definition() {
  return WIDGETS[PHOTO_WIDGET_ID];
}

export function listPhotoWidgets(): PhotoWidgetState[] {
  return sanitizePhotoWidgets(store.get('photoWidgets'));
}

function persistPhotoWidgets(next: PhotoWidgetState[]): void {
  store.set('photoWidgets', next);
}

export function getPhotoWidget(id: string): PhotoWidgetState | undefined {
  return listPhotoWidgets().find((widget) => widget.id === id);
}

export function addPhotoWidget(bounds: WidgetBounds): PhotoWidgetState {
  const state: PhotoWidgetState = {
    id: `photo-${randomUUID()}`,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    visible: true,
    config: defaultConfig(definition().config),
    images: [],
  };
  persistPhotoWidgets([...listPhotoWidgets(), state]);
  return state;
}

export function duplicatePhotoWidget(id: string, bounds: WidgetBounds): PhotoWidgetState | undefined {
  const current = listPhotoWidgets();
  const index = current.findIndex((widget) => widget.id === id);
  if (index < 0) return undefined;

  const source = current[index];
  const copy: PhotoWidgetState = {
    ...source,
    id: `photo-${randomUUID()}`,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    config: { ...source.config },
    images: source.images.map((item) => ({ imageId: item.imageId, crop: { ...item.crop } })),
  };
  const next = [...current.slice(0, index + 1), copy, ...current.slice(index + 1)];
  persistPhotoWidgets(next);
  return copy;
}

export function removePhotoWidget(id: string): void {
  const current = listPhotoWidgets();
  const next = current.filter((widget) => widget.id !== id);
  if (next.length === current.length) return;
  persistPhotoWidgets(next);
  pruneAllPhotoMedia();
}

export function reorderPhotoWidgets(ids: string[]): PhotoWidgetState[] {
  const current = listPhotoWidgets();
  if (ids.length !== current.length) return current;

  const byId = new Map(current.map((widget) => [widget.id, widget]));
  const ordered: PhotoWidgetState[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const widget = byId.get(id);
    if (!widget || seen.has(id)) return current;
    seen.add(id);
    ordered.push(widget);
  }
  persistPhotoWidgets(ordered);
  return ordered;
}

interface PhotoWidgetPatch {
  config?: Record<string, unknown>;
  images?: unknown;
  visible?: boolean;
}

export function updatePhotoWidget(id: string, patch: PhotoWidgetPatch): PhotoWidgetState | undefined {
  const current = listPhotoWidgets();
  const index = current.findIndex((widget) => widget.id === id);
  if (index < 0) return undefined;

  const existing = current[index];
  const config = patch.config
    ? sanitizeConfig(definition().config, { ...existing.config, ...patch.config })
    : existing.config;

  const next = sanitizePhotoWidget({
    ...existing,
    config,
    ...(patch.images !== undefined ? { images: patch.images } : {}),
    ...(typeof patch.visible === 'boolean' ? { visible: patch.visible } : {}),
  });
  if (!next) return undefined;

  const list = [...current];
  list[index] = next;
  persistPhotoWidgets(list);
  if (patch.images !== undefined) pruneAllPhotoMedia();
  return next;
}

export function patchPhotoWidgetState(
  id: string,
  patch: Partial<PhotoWidgetState>,
): PhotoWidgetState | undefined {
  const current = listPhotoWidgets();
  const index = current.findIndex((widget) => widget.id === id);
  if (index < 0) return undefined;

  const next = sanitizePhotoWidget({ ...current[index], ...patch });
  if (!next) return undefined;
  const list = [...current];
  list[index] = next;
  persistPhotoWidgets(list);
  return next;
}

export function mergePhotoWidgetConfig(
  id: string,
  patch: Record<string, unknown>,
): PhotoWidgetState['config'] | undefined {
  return updatePhotoWidget(id, { config: patch })?.config;
}

export function appendPhotoImages(id: string, imageIds: string[]): PhotoWidgetState | undefined {
  if (imageIds.length === 0) return getPhotoWidget(id);
  const current = listPhotoWidgets();
  const index = current.findIndex((widget) => widget.id === id);
  if (index < 0) return undefined;

  const existing = current[index];
  const room = PHOTO_LIMITS.maxImagesPerWidget - existing.images.length;
  const additions = imageIds.slice(0, Math.max(0, room)).map((imageId) => ({
    imageId,
    crop: { ...DEFAULT_PHOTO_CROP },
  }));

  const next: PhotoWidgetState = { ...existing, images: [...existing.images, ...additions] };
  persistPhotoWidgets([...current.slice(0, index), next, ...current.slice(index + 1)]);
  return next;
}

export function pruneAllPhotoMedia(): void {
  const referenced = new Set<string>();
  for (const widget of listPhotoWidgets()) {
    for (const item of widget.images) referenced.add(item.imageId);
  }
  prunePhotoMedia(referenced);
}

/** Drops stale image references and media files after startup. */
export function reconcilePhotoMedia(): void {
  const current = listPhotoWidgets();
  let changed = false;
  const referenced = new Set<string>();

  const next = current.map((widget) => {
    const images = widget.images.filter((item) => photoImageExists(item.imageId));
    if (images.length !== widget.images.length) changed = true;
    for (const item of images) referenced.add(item.imageId);
    return images.length === widget.images.length ? widget : { ...widget, images };
  });

  if (changed) persistPhotoWidgets(next);
  prunePhotoMedia(referenced);
}
