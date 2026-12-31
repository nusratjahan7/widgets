import { isRecord } from '../config/values.js';
import { PHOTO_LIMITS, type PhotoCrop } from './types.js';

export const DEFAULT_PHOTO_CROP: PhotoCrop = { zoom: 1, x: 0, y: 0 };

export function clampCrop(raw: unknown): PhotoCrop {
  const source = isRecord(raw) ? raw : {};
  const zoomValue = typeof source.zoom === 'number' && Number.isFinite(source.zoom) ? source.zoom : 1;
  const zoom = Math.min(PHOTO_LIMITS.zoomMax, Math.max(PHOTO_LIMITS.zoomMin, zoomValue));
  const limit = 1 - 1 / zoom;
  const xValue = typeof source.x === 'number' && Number.isFinite(source.x) ? source.x : 0;
  const yValue = typeof source.y === 'number' && Number.isFinite(source.y) ? source.y : 0;
  return {
    zoom,
    x: Math.min(limit, Math.max(-limit, xValue)),
    y: Math.min(limit, Math.max(-limit, yValue)),
  };
}

export function cropTransformStyle(crop: PhotoCrop | undefined): string {
  const safe = clampCrop(crop);
  return `translate(${(safe.x * 50).toFixed(3)}%, ${(safe.y * 50).toFixed(3)}%) scale(${safe.zoom.toFixed(4)})`;
}
