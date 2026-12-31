import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clampCrop } from '../../shared/photo/crop';
import { PHOTO_LIMITS, type PhotoCrop } from '../../shared/photo/types';
import { PhotoImage } from '../widgets/Photo/PhotoImage';

interface PhotoCropEditorProps {
  imageId: string;
  crop: PhotoCrop;
  onCommit(crop: PhotoCrop): void;
}

interface DragOrigin {
  startX: number;
  startY: number;
  crop: PhotoCrop;
  width: number;
  height: number;
}

export function PhotoCropEditor({ imageId, crop, onCommit }: PhotoCropEditorProps) {
  const [draft, setDraft] = useState<PhotoCrop>(() => clampCrop(crop));
  const draftRef = useRef(draft);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragOrigin | null>(null);
  const wheelTimer = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const next = clampCrop(crop);
    draftRef.current = next;
    setDraft(next);
  }, [imageId, crop.zoom, crop.x, crop.y]);

  useEffect(() => {
    return () => {
      if (wheelTimer.current !== null) window.clearTimeout(wheelTimer.current);
    };
  }, []);

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = draftRef.current;
      const factor = Math.exp(-event.deltaY * 0.0015);
      const next = clampCrop({
        zoom: current.zoom * factor,
        x: current.x,
        y: current.y,
      });
      draftRef.current = next;
      setDraft(next);
      if (wheelTimer.current !== null) window.clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        wheelTimer.current = null;
        commitRef.current(draftRef.current);
      }, 180);
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => node.removeEventListener('wheel', handleWheel);
  }, []);

  function applyDraft(next: PhotoCrop) {
    const safe = clampCrop(next);
    draftRef.current = safe;
    setDraft(safe);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or unsupported pointer events still drag without capture.
    }
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      crop: draftRef.current,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
    setDragging(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const origin = dragRef.current;
    if (!origin) return;
    const dx = ((event.clientX - origin.startX) * 2) / origin.width;
    const dy = ((event.clientY - origin.startY) * 2) / origin.height;
    applyDraft({
      zoom: origin.crop.zoom,
      x: origin.crop.x + dx,
      y: origin.crop.y + dy,
    });
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore unsupported capture
    }
    dragRef.current = null;
    setDragging(false);
    commitRef.current(draftRef.current);
  }

  function commitZoom() {
    commitRef.current(draftRef.current);
  }

  return (
    <>
      <div
        ref={surfaceRef}
        className="settings-photo-crop-surface"
        data-dragging={dragging}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <PhotoImage imageId={imageId} crop={draft} />
      </div>

      <div className="settings-photo-crop-slider">
        <span className="settings-help">Zoom</span>
        <input
          className="settings-range"
          type="range"
          min={PHOTO_LIMITS.zoomMin}
          max={PHOTO_LIMITS.zoomMax}
          step={0.01}
          value={draft.zoom}
          aria-label="Crop zoom"
          onChange={(event) =>
            applyDraft({ zoom: Number(event.target.value), x: draft.x, y: draft.y })
          }
          onPointerUp={commitZoom}
          onKeyUp={commitZoom}
          onBlur={commitZoom}
        />
        <span className="settings-value">{Math.round(draft.zoom * 100)}%</span>
      </div>
    </>
  );
}
