import { useState, type DragEvent } from 'react';
import { PHOTO_LIMITS } from '../../../shared/photo/types';
import { WidgetFrame } from '../../components/WidgetFrame';
import { useWidgetContext } from '../../state/WidgetProvider';
import { PhotoImage } from './PhotoImage';
import { useSlideshow } from './useSlideshow';

function PhotoGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.4" />
      <circle cx="8.6" cy="9.6" r="1.5" />
      <path d="M4.5 17l4.8-4.2 3.4 2.9 2.8-2.5 4 3.8" />
    </svg>
  );
}

function hasFiles(event: DragEvent<HTMLDivElement>): boolean {
  return Array.from(event.dataTransfer.types).includes('Files');
}

export function PhotoWidget() {
  const { context, preview } = useWidgetContext();
  const images = context.photos ?? [];
  const interval =
    typeof context.config.interval === 'number'
      ? context.config.interval
      : PHOTO_LIMITS.defaultIntervalSec;
  const { active, leaving } = useSlideshow(images, interval);
  const [dropOver, setDropOver] = useState(false);
  const [importing, setImporting] = useState(false);

  function onDragEnter(event: DragEvent<HTMLDivElement>) {
    if (preview || !hasFiles(event)) return;
    event.preventDefault();
    setDropOver(true);
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (preview || !hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropOver(true);
  }

  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    if (preview) return;
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDropOver(false);
  }

  async function onDrop(event: DragEvent<HTMLDivElement>) {
    if (preview) return;
    event.preventDefault();
    event.stopPropagation();
    setDropOver(false);

    const files = Array.from(event.dataTransfer.files);
    const paths = files
      .map((file) => {
        try {
          return window.widgets.getPathForFile(file);
        } catch {
          return '';
        }
      })
      .filter((item) => item.length > 0);
    if (paths.length === 0) return;

    setImporting(true);
    try {
      await window.widgets.importPhotoFiles(context.id, paths);
    } catch (error) {
      console.error('[photo] drop import failed', error);
    } finally {
      setImporting(false);
    }
  }

  const current = images[active];
  const outgoing = leaving !== null ? images[leaving] : null;

  return (
    <WidgetFrame className="photo-card">
      <div
        className="photo-root"
        onDragEnter={preview ? undefined : onDragEnter}
        onDragOver={preview ? undefined : onDragOver}
        onDragLeave={preview ? undefined : onDragLeave}
        onDrop={preview ? undefined : onDrop}
      >
        {images.length > 0 && current ? (
          <div className="photo-slides">
            {outgoing && leaving !== active && (
              <div
                key={`leave-${leaving}-${outgoing.imageId}`}
                className="photo-slide photo-slide-leave"
              >
                <PhotoImage imageId={outgoing.imageId} crop={outgoing.crop} />
              </div>
            )}
            <div
              key={`show-${active}-${current.imageId}`}
              className="photo-slide photo-slide-enter"
            >
              <PhotoImage imageId={current.imageId} crop={current.crop} />
            </div>
          </div>
        ) : (
          <div className="photo-empty">
            <PhotoGlyph />
            <span className="photo-empty-text">Drop photos here</span>
          </div>
        )}

        {(dropOver || importing) && (
          <div className="photo-drop-overlay">
            {importing ? 'Adding photos…' : 'Drop to add photos'}
          </div>
        )}
      </div>
    </WidgetFrame>
  );
}
