import type { WidgetConfig } from '../config/types.js';

export const PHOTO_MEDIA_SCHEME = 'photo-media';
export const PHOTO_WIDGET_ID = 'photo';

export const PHOTO_ID_PATTERN = /^[a-z0-9-]{8,64}$/;
export const PHOTO_INSTANCE_ID_PATTERN = /^photo-[a-z0-9-]{8,64}$/;

export const PHOTO_LIMITS = {
  maxEdge: 1920,
  maxSourceBytes: 25 * 1024 * 1024,
  maxImagesPerWidget: 100,
  zoomMin: 1,
  zoomMax: 4,
  defaultIntervalSec: 6,
  fadeMs: 600,
} as const;

export interface PhotoCrop {
  zoom: number;
  x: number;
  y: number;
}

export interface PhotoItem {
  imageId: string;
  crop: PhotoCrop;
}

export interface PhotoWidgetState {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  config: WidgetConfig;
  images: PhotoItem[];
}

export function isPhotoWidgetId(value: unknown): value is string {
  return typeof value === 'string' && PHOTO_INSTANCE_ID_PATTERN.test(value);
}

export function isValidPhotoImageId(value: unknown): value is string {
  return typeof value === 'string' && PHOTO_ID_PATTERN.test(value);
}

export function photoMediaUrl(imageId: string): string {
  return `${PHOTO_MEDIA_SCHEME}://images/${imageId}`;
}
