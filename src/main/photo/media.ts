import { app, nativeImage, protocol } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  PHOTO_LIMITS,
  PHOTO_MEDIA_SCHEME,
  isValidPhotoImageId,
} from '../../shared/photo/types.js';

const ENTRY_PATTERN = /^([a-z0-9-]{8,64})\.(png|jpg)$/;
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

let schemeRegistered = false;

/** Must run before `app.whenReady()`. */
export function registerPhotoMediaScheme(): void {
  if (schemeRegistered) return;
  schemeRegistered = true;
  protocol.registerSchemesAsPrivileged([
    {
      scheme: PHOTO_MEDIA_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true },
    },
  ]);
}

export function photoMediaDir(): string {
  const dir = path.join(app.getPath('userData'), 'photo-media');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export interface PhotoFile {
  file: string;
  mime: 'image/png' | 'image/jpeg';
}

export function photoFilePath(imageId: string): PhotoFile | null {
  if (!isValidPhotoImageId(imageId)) return null;
  const dir = photoMediaDir();
  const png = path.join(dir, `${imageId}.png`);
  if (existsSync(png)) return { file: png, mime: 'image/png' };
  const jpg = path.join(dir, `${imageId}.jpg`);
  if (existsSync(jpg)) return { file: jpg, mime: 'image/jpeg' };
  return null;
}

export function photoImageExists(imageId: string): boolean {
  return photoFilePath(imageId) !== null;
}

/**
 * Copies one source image into the app's media folder, downscaling large
 * images so widget windows don't hold oversized bitmaps.
 */
export function importPhotoFile(sourcePath: string): string | null {
  try {
    const extension = path.extname(sourcePath).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(extension)) return null;

    const info = statSync(sourcePath);
    if (!info.isFile() || info.size <= 0 || info.size > PHOTO_LIMITS.maxSourceBytes) return null;

    let image = nativeImage.createFromPath(sourcePath);
    if (image.isEmpty()) return null;

    const size = image.getSize();
    if (size.width <= 0 || size.height <= 0) return null;

    const largest = Math.max(size.width, size.height);
    if (largest > PHOTO_LIMITS.maxEdge) {
      const scale = PHOTO_LIMITS.maxEdge / largest;
      image = image.resize({
        width: Math.max(1, Math.round(size.width * scale)),
        height: Math.max(1, Math.round(size.height * scale)),
        quality: 'good',
      });
    }

    const png = extension === '.png';
    const bytes = png ? image.toPNG() : image.toJPEG(85);
    const id = randomUUID();
    const target = path.join(photoMediaDir(), `${id}.${png ? 'png' : 'jpg'}`);
    writeFileSync(target, bytes);
    return id;
  } catch (error) {
    console.warn('[photo] import failed', error);
    return null;
  }
}

export function importPhotoFiles(sourcePaths: string[]): string[] {
  const ids: string[] = [];
  for (const sourcePath of sourcePaths) {
    if (typeof sourcePath !== 'string' || !sourcePath) continue;
    const id = importPhotoFile(sourcePath);
    if (id) ids.push(id);
  }
  return ids;
}

/** Deletes image files no longer referenced by any Photo widget. */
export function prunePhotoMedia(referenced: Set<string>): void {
  try {
    const dir = photoMediaDir();
    for (const entry of readdirSync(dir)) {
      const match = ENTRY_PATTERN.exec(entry);
      if (!match) continue;
      const id = match[1];
      if (!referenced.has(id)) {
        rmSync(path.join(dir, entry), { force: true });
      }
    }
  } catch (error) {
    console.warn('[photo] prune failed', error);
  }
}

/** Serves imported photo files to widget windows and Settings previews. */
export function servePhotoMedia(): void {
  protocol.handle(PHOTO_MEDIA_SCHEME, (request) => {
    const url = new URL(request.url);
    const base = path.basename(url.pathname);
    const id = base.replace(/\.(png|jpg)$/i, '');
    const resolved = photoFilePath(id);
    if (!resolved) return new Response('Not found', { status: 404 });
    try {
      const data = readFileSync(resolved.file);
      return new Response(data, {
        headers: {
          'content-type': resolved.mime,
          'cache-control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
