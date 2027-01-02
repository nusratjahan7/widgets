import type { GlassBackdrop } from '../../shared/types';

const BLUR_SATURATE = 1.7;
const BLUR_BRIGHTNESS = 1.03;
const MAX_BLUR = 40;
const HEX = /^#[0-9a-f]{6}$/i;

export function glassFill(accent: string, opacityPercent: number, tintPercent: number) {
  const hex = HEX.test(accent) ? accent : '#ffffff';
  const ar = parseInt(hex.slice(1, 3), 16);
  const ag = parseInt(hex.slice(3, 5), 16);
  const ab = parseInt(hex.slice(5, 7), 16);
  const tint = Math.min(1, Math.max(0, tintPercent / 100));
  const mix = (channel: number) => Math.round(channel * tint + 255 * (1 - tint));
  const r = mix(ar);
  const g = mix(ag);
  const b = mix(ab);
  const alpha = Math.min(0.5, Math.max(0, opacityPercent / 100));
  const strong = Math.min(0.55, alpha * 1.25 + 0.02);
  return {
    fill: `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`,
    fillStrong: `rgba(${r}, ${g}, ${b}, ${strong.toFixed(3)})`,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('backdrop image failed to load'));
    image.src = src;
  });
}

/**
 * Blurs the screenshot crop behind a glass widget on a padded canvas and
 * returns just the widget-sized portion, so edges stay fully blurred.
 */
export async function renderGlassBackdrop(
  backdrop: GlassBackdrop,
  width: number,
  height: number,
  blurPx = 24,
): Promise<string | null> {
  let image: HTMLImageElement;
  try {
    image = await loadImage(backdrop.image);
  } catch {
    return null;
  }

  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const { pad } = backdrop;
  const blur = Math.min(MAX_BLUR, Math.max(0, Math.round(blurPx)));

  const padded = document.createElement('canvas');
  padded.width = Math.max(1, Math.round(w + pad.left + pad.right));
  padded.height = Math.max(1, Math.round(h + pad.top + pad.bottom));
  const paddedCtx = padded.getContext('2d');
  if (!paddedCtx) return null;

  paddedCtx.imageSmoothingQuality = 'high';
  paddedCtx.filter = `blur(${blur}px) saturate(${BLUR_SATURATE}) brightness(${BLUR_BRIGHTNESS})`;
  paddedCtx.drawImage(image, 0, 0, padded.width, padded.height);

  const output = document.createElement('canvas');
  output.width = w;
  output.height = h;
  const ctx = output.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(padded, pad.left, pad.top, w, h, 0, 0, w, h);
  return output.toDataURL('image/jpeg', 0.9);
}
