import { execFile } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  desktopCapturer,
  nativeImage,
  nativeTheme,
  screen,
  type DesktopCapturerSource,
  type Display,
  type NativeImage,
} from 'electron';
import type { GlassBackdrop, WidgetBounds } from '../shared/types.js';
import { sessionIsX11 } from './x11.js';

/** Extra CSS pixels of backdrop kept around the widget so canvas blur edges stay inside the crop. */
const CROP_PAD = 128;
const WATCH_INTERVAL_MS = 4000;

const execFileAsync = promisify(execFile);
const WALLPAPER_SCHEMAS = ['org.cinnamon.desktop.background', 'org.gnome.desktop.background'];

interface DesktopShot extends ScreenFrame {}

interface WallpaperInfo {
  path: string;
  options: string;
}

export interface ScreenFrame {
  image: NativeImage;
  display: Display;
}

const shots = new Map<number, DesktopShot>();
let wallpaperSchema: string | null = null;
let signature: string | null = null;

async function gsetting(schema: string, key: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('gsettings', ['get', schema, key], { timeout: 2000 });
    const raw = stdout.trim();
    if (raw.length > 1 && raw.startsWith("'") && raw.endsWith("'")) {
      return raw.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\');
    }
    return raw;
  } catch {
    return null;
  }
}

async function wallpaperUri(schema: string): Promise<string | null> {
  if (schema === 'org.gnome.desktop.background' && nativeTheme.shouldUseDarkColors) {
    const dark = await gsetting(schema, 'picture-uri-dark');
    if (dark && dark.startsWith('file://')) return dark;
  }
  return gsetting(schema, 'picture-uri');
}

async function detectWallpaperSchema(): Promise<string | null> {
  if (wallpaperSchema) return wallpaperSchema;
  for (const schema of WALLPAPER_SCHEMAS) {
    const uri = await wallpaperUri(schema);
    if (uri && uri.startsWith('file://')) {
      wallpaperSchema = schema;
      return schema;
    }
  }
  return null;
}

async function currentWallpaper(): Promise<WallpaperInfo | null> {
  if (process.platform !== 'linux') return null;
  const schema = await detectWallpaperSchema();
  if (!schema) return null;

  const uri = await wallpaperUri(schema);
  if (!uri || !uri.startsWith('file://')) return null;
  try {
    const path = fileURLToPath(uri);
    if (!existsSync(path)) return null;
    const options = (await gsetting(schema, 'picture-options')) ?? 'zoom';
    return { path, options };
  } catch {
    return null;
  }
}

async function loadWallpaper(info: WallpaperInfo): Promise<NativeImage | null> {
  try {
    const image = nativeImage.createFromPath(info.path);
    return image.isEmpty() ? null : image;
  } catch {
    return null;
  }
}

function cropWallpaperToDisplays(
  image: NativeImage,
  options: string,
  displays: Display[],
): Map<number, DesktopShot> | null {
  const original = image.getSize();
  if (original.width === 0 || original.height === 0) return null;

  // Keep crops near display resolution so backdrop IPC payloads stay small.
  const maxDisplay = Math.max(
    ...displays.map((display) => Math.max(display.bounds.width, display.bounds.height)),
  );
  let source = image;
  let { width: iw, height: ih } = original;
  if (Math.max(iw, ih) > maxDisplay * 2) {
    const factor = (maxDisplay * 2) / Math.max(iw, ih);
    iw = Math.max(1, Math.round(iw * factor));
    ih = Math.max(1, Math.round(ih * factor));
    source = image.resize({ width: iw, height: ih, quality: 'good' });
  }

  const result = new Map<number, DesktopShot>();
  const add = (display: Display, x: number, y: number, width: number, height: number) => {
    const left = Math.max(0, Math.min(iw - 1, Math.round(x)));
    const top = Math.max(0, Math.min(ih - 1, Math.round(y)));
    const right = Math.max(left + 1, Math.min(iw, Math.round(x + width)));
    const bottom = Math.max(top + 1, Math.min(ih, Math.round(y + height)));
    const cropped = source.crop({ x: left, y: top, width: right - left, height: bottom - top });
    if (cropped.isEmpty()) return;
    const displayImage = cropped.resize({
      width: Math.max(1, Math.round(display.bounds.width)),
      height: Math.max(1, Math.round(display.bounds.height)),
      quality: 'good',
    });
    result.set(display.id, { image: displayImage, display });
  };

  if (options === 'zoom') {
    for (const display of displays) {
      const dw = display.bounds.width;
      const dh = display.bounds.height;
      const scale = Math.max(dw / iw, dh / ih);
      const offsetX = (dw - iw * scale) / 2;
      const offsetY = (dh - ih * scale) / 2;
      add(display, -offsetX / scale, -offsetY / scale, dw / scale, dh / scale);
    }
    return result.size > 0 ? result : null;
  }

  if (options === 'stretched') {
    for (const display of displays) add(display, 0, 0, iw, ih);
    return result.size > 0 ? result : null;
  }

  if (options === 'spanned') {
    const minX = Math.min(...displays.map((display) => display.bounds.x));
    const minY = Math.min(...displays.map((display) => display.bounds.y));
    const maxX = Math.max(...displays.map((display) => display.bounds.x + display.bounds.width));
    const maxY = Math.max(...displays.map((display) => display.bounds.y + display.bounds.height));
    const totalW = maxX - minX;
    const totalH = maxY - minY;
    for (const display of displays) {
      add(
        display,
        ((display.bounds.x - minX) / totalW) * iw,
        ((display.bounds.y - minY) / totalH) * ih,
        (display.bounds.width / totalW) * iw,
        (display.bounds.height / totalH) * ih,
      );
    }
    return result.size > 0 ? result : null;
  }

  return null;
}

function pickSource(displays: Display[], sources: DesktopCapturerSource[]): Map<number, DesktopCapturerSource> {
  const matched = new Map<number, DesktopCapturerSource>();
  const remaining = [...sources];

  for (const display of displays) {
    if (remaining.length === 0) break;
    const ratio = display.bounds.width / display.bounds.height;
    let best = 0;
    let bestDiff = Number.POSITIVE_INFINITY;

    remaining.forEach((source, index) => {
      const size = source.thumbnail.getSize();
      if (size.width === 0 || size.height === 0) return;
      const diff = Math.abs(size.width / size.height - ratio);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = index;
      }
    });

    const source = remaining.splice(best, 1)[0];
    if (source) matched.set(display.id, source);
  }

  return matched;
}

async function captureScreen(displays: Display[]): Promise<void> {
  if (!sessionIsX11()) return;
  try {
    const width = Math.max(...displays.map((display) => Math.round(display.bounds.width)));
    const height = Math.max(...displays.map((display) => Math.round(display.bounds.height)));
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height },
      fetchWindowIcons: false,
    });

    for (const [id, source] of pickSource(displays, sources)) {
      if (source.thumbnail.isEmpty()) continue;
      const display = displays.find((candidate) => candidate.id === id);
      if (display) shots.set(id, { image: source.thumbnail, display });
    }
  } catch (error) {
    console.warn('[backdrop] desktop capture unavailable:', error);
  }
}

async function captureNow(displays: Display[], allowScreenCapture: boolean): Promise<void> {
  const wallpaper = await currentWallpaper();
  if (wallpaper) {
    const image = await loadWallpaper(wallpaper);
    if (image) {
      const fromWallpaper = cropWallpaperToDisplays(image, wallpaper.options, displays);
      if (fromWallpaper) {
        shots.clear();
        for (const [id, shot] of fromWallpaper) shots.set(id, shot);
        return;
      }
    }
  }

  if (allowScreenCapture) await captureScreen(displays);
}

function signatureFor(displays: Display[], wallpaper: WallpaperInfo | null): string {
  let stamp = '';
  if (wallpaper) {
    try {
      stamp = String(statSync(wallpaper.path).mtimeMs);
    } catch {
      // ignore unreadable file metadata
    }
  }
  const displayKey = displays
    .map((display) => `${display.id}:${display.bounds.x},${display.bounds.y},${display.bounds.width},${display.bounds.height}`)
    .join(';');
  return `${wallpaper?.path ?? ''}|${wallpaper?.options ?? ''}|${stamp}|${displayKey}`;
}

/**
 * Grabs the desktop once before widget windows exist, so glass widgets can show
 * the real wallpaper behind them blurred (X11 cannot sample another window's
 * backdrop directly). Failure leaves the translucent CSS glass look in place.
 */
export async function captureDesktopBackdrop(): Promise<void> {
  if (process.platform !== 'linux') return;

  const displays = screen.getAllDisplays();
  if (displays.length === 0) return;

  const wallpaper = await currentWallpaper();
  signature = signatureFor(displays, wallpaper);
  await captureNow(displays, true);
}

/** Re-captures only when the wallpaper or display layout changed. */
export async function refreshDesktopBackdrop(): Promise<boolean> {
  if (process.platform !== 'linux') return false;

  const displays = screen.getAllDisplays();
  if (displays.length === 0) return false;

  const next = signatureFor(displays, await currentWallpaper());
  if (next === signature) return false;
  signature = next;

  await captureNow(displays, false);
  return true;
}

/** Polls the wallpaper (cheap: cached schema + file mtime) and notifies on change. */
export function startBackdropWatcher(onChange: () => void): void {
  if (process.platform !== 'linux') return;
  const timer = setInterval(() => {
    void refreshDesktopBackdrop()
      .then((changed) => {
        if (changed) onChange();
      })
      .catch(() => {});
  }, WATCH_INTERVAL_MS);
  timer.unref?.();
}

/** Captures what is currently on screen for the display containing `bounds`. */
export async function captureScreenFrame(bounds: WidgetBounds): Promise<ScreenFrame | null> {
  if (process.platform !== 'linux' || !sessionIsX11()) return null;
  const display = screen.getDisplayMatching(bounds);
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.max(1, Math.round(display.bounds.width)),
        height: Math.max(1, Math.round(display.bounds.height)),
      },
      fetchWindowIcons: false,
    });
    const matched = pickSource([display], sources);
    const source = matched.get(display.id) ?? sources[0];
    if (!source || source.thumbnail.isEmpty()) return null;

    const image = source.thumbnail.resize({
      width: Math.max(1, Math.round(display.bounds.width)),
      height: Math.max(1, Math.round(display.bounds.height)),
      quality: 'good',
    });
    return { image, display };
  } catch (error) {
    console.warn('[backdrop] live screen capture failed:', error);
    return null;
  }
}

/** Crops the captured desktop behind `bounds` and encodes it for the renderer. */
export function glassBackdropFromFrame(frame: ScreenFrame, bounds: WidgetBounds): GlassBackdrop | null {
  const size = frame.image.getSize();
  if (size.width === 0 || size.height === 0) return null;

  const { bounds: area } = frame.display;
  const scaleX = size.width / area.width;
  const scaleY = size.height / area.height;
  const left = bounds.x - area.x;
  const top = bounds.y - area.y;

  const cropLeft = Math.max(0, left - CROP_PAD);
  const cropTop = Math.max(0, top - CROP_PAD);
  const cropRight = Math.min(area.width, left + bounds.width + CROP_PAD);
  const cropBottom = Math.min(area.height, top + bounds.height + CROP_PAD);
  if (cropRight <= cropLeft || cropBottom <= cropTop) return null;

  const x = Math.max(0, Math.min(size.width - 1, Math.round(cropLeft * scaleX)));
  const y = Math.max(0, Math.min(size.height - 1, Math.round(cropTop * scaleY)));
  const width = Math.min(size.width - x, Math.max(1, Math.round((cropRight - cropLeft) * scaleX)));
  const height = Math.min(size.height - y, Math.max(1, Math.round((cropBottom - cropTop) * scaleY)));
  const cropped = frame.image.crop({ x, y, width, height });
  if (cropped.isEmpty()) return null;

  return {
    image: `data:image/jpeg;base64,${cropped.toJPEG(88).toString('base64')}`,
    pad: {
      left: Math.max(0, left - cropLeft),
      top: Math.max(0, top - cropTop),
      right: Math.max(0, cropRight - (left + bounds.width)),
      bottom: Math.max(0, cropBottom - (top + bounds.height)),
    },
  };
}

/** Crops the captured desktop behind `bounds` and encodes it for the renderer. */
export function glassBackdropForBounds(bounds: WidgetBounds): GlassBackdrop | null {
  const display = screen.getDisplayMatching(bounds);
  const shot = shots.get(display.id);
  if (!shot) return null;
  return glassBackdropFromFrame(shot, bounds);
}
