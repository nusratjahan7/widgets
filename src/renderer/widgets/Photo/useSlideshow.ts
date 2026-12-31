import { useEffect, useRef, useState } from 'react';
import { PHOTO_LIMITS, type PhotoItem } from '../../../shared/photo/types';

export function useSlideshow(images: PhotoItem[], intervalSeconds: number) {
  const signature = images.map((item) => item.imageId).join('|');
  const count = images.length;
  const [index, setIndex] = useState(0);
  const active = count > 0 ? index % count : 0;
  const [leaving, setLeaving] = useState<number | null>(null);
  const previous = useRef(active);

  useEffect(() => {
    setIndex(0);
  }, [signature]);

  useEffect(() => {
    if (count < 2) return;
    const seconds = Number.isFinite(intervalSeconds)
      ? Math.min(60, Math.max(2, intervalSeconds))
      : PHOTO_LIMITS.defaultIntervalSec;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, seconds * 1000);
    return () => window.clearInterval(timer);
  }, [count, intervalSeconds]);

  useEffect(() => {
    if (previous.current === active) return;
    setLeaving(previous.current);
    previous.current = active;
    const timer = window.setTimeout(() => setLeaving(null), PHOTO_LIMITS.fadeMs + 40);
    return () => window.clearTimeout(timer);
  }, [active]);

  return { active, leaving };
}
