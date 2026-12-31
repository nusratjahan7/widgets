import { useEffect, useState, type DragEvent } from 'react';
import { DEFAULT_PHOTO_CROP } from '../../shared/photo/crop';
import {
  PHOTO_LIMITS,
  photoMediaUrl,
  type PhotoCrop,
  type PhotoItem,
} from '../../shared/photo/types';
import type { SettingsController } from './useSettings';
import { PhotoCropEditor } from './PhotoCropEditor';
import { usePointerReorder } from './usePointerReorder';

interface PhotoOptionsProps {
  instanceId: string;
  photos: PhotoItem[];
  controller: SettingsController;
  onError(message: string | null): void;
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="1.8" />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 7h15M9 7V4.6h6V7M7 7l.8 13h8.4L17 7M10 10.5v6M14 10.5v6" />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="17" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="17" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function draggedPaths(event: DragEvent<HTMLElement>): string[] {
  if (!Array.from(event.dataTransfer.types).includes('Files')) return [];
  return Array.from(event.dataTransfer.files)
    .map((file) => {
      try {
        return window.widgets.getPathForFile(file);
      } catch {
        return '';
      }
    })
    .filter((item) => item.length > 0);
}

export function PhotoOptions({ instanceId, photos, controller, onError }: PhotoOptionsProps) {
  const [selected, setSelected] = useState(0);
  const [dropOver, setDropOver] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelected((prev) => (prev >= photos.length ? Math.max(0, photos.length - 1) : prev));
  }, [photos.length]);

  async function updateImages(next: PhotoItem[]) {
    onError(null);
    const result = await controller.updatePhotoWidget({ id: instanceId, images: next });
    onError(result.error ?? null);
  }

  async function importPaths(paths: string[]) {
    if (paths.length === 0) return;
    setBusy(true);
    onError(null);
    try {
      const result = await controller.importPhotoFiles(instanceId, paths);
      if (result.error) onError(result.error);
      else if (result.failed > 0) {
        onError(`${result.failed} image${result.failed === 1 ? '' : 's'} could not be imported.`);
      }
    } catch (error) {
      console.error('[settings] photo import failed', error);
      onError('Could not import those images.');
    } finally {
      setBusy(false);
    }
  }

  async function pickImages() {
    setBusy(true);
    onError(null);
    try {
      const result = await controller.pickPhotoImages(instanceId);
      if (result.error) onError(result.error);
      else if (result.failed > 0) {
        onError(`${result.failed} image${result.failed === 1 ? '' : 's'} could not be imported.`);
      }
    } catch (error) {
      console.error('[settings] photo picker failed', error);
      onError('Could not import those images.');
    } finally {
      setBusy(false);
    }
  }

  function reorderImages(from: number, to: number) {
    const next = moveItem(photos, from, to);
    if (next === photos) return;
    setSelected((prev) => {
      if (prev === from) return to;
      if (from < prev && to >= prev) return prev - 1;
      if (from > prev && to <= prev) return prev + 1;
      return prev;
    });
    void updateImages(next);
  }

  const { containerRef, draggingIndex, overIndex, handleProps } = usePointerReorder<HTMLDivElement>({
    axis: 'x',
    onReorder: reorderImages,
  });

  function duplicateImage(index: number) {
    if (photos.length >= PHOTO_LIMITS.maxImagesPerWidget) {
      onError(`You can add up to ${PHOTO_LIMITS.maxImagesPerWidget} photos per widget.`);
      return;
    }
    const item = photos[index];
    if (!item) return;
    const next = [
      ...photos.slice(0, index + 1),
      { imageId: item.imageId, crop: { ...item.crop } },
      ...photos.slice(index + 1),
    ];
    setSelected(index + 1);
    void updateImages(next);
  }

  function removeImage(index: number) {
    const next = photos.filter((_, itemIndex) => itemIndex !== index);
    setSelected((prev) => {
      if (prev > index) return prev - 1;
      if (prev === index) return Math.max(0, Math.min(next.length - 1, index));
      return prev;
    });
    void updateImages(next);
  }

  function commitCrop(crop: PhotoCrop) {
    const currentItem = photos[selected];
    if (!currentItem) return;
    const next = photos.map((item, index) =>
      index === selected ? { ...item, crop: { ...crop } } : item,
    );
    void updateImages(next);
  }

  function onDragEnterOver(event: DragEvent<HTMLElement>) {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    setDropOver(true);
  }

  function onDragLeave(event: DragEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDropOver(false);
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDropOver(false);
    void importPaths(draggedPaths(event));
  }

  const selectedItem = photos[selected];

  return (
    <div className="settings-field">
      <div className="settings-field-head">
        <div>
          <span className="settings-label">Photos</span>
          <p className="settings-help">
            Add PNG or JPEG images with the button, or drop them here. Drag the handle to reorder.
          </p>
        </div>
        <span className="settings-value">
          {photos.length}/{PHOTO_LIMITS.maxImagesPerWidget}
        </span>
      </div>

      <div className="settings-controls">
        <div
          ref={containerRef}
          className="settings-photo-strip"
          data-over={dropOver}
          onDragEnter={onDragEnterOver}
          onDragOver={onDragEnterOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          {photos.map((item, index) => (
            <div
              key={`${index}-${item.imageId}`}
              className="settings-photo-tile"
              data-reorder-index={index}
              data-active={index === selected}
              data-dragging={draggingIndex === index}
              data-over={draggingIndex !== null && overIndex === index && draggingIndex !== index}
            >
              <button
                type="button"
                className="settings-photo-thumb"
                title={`Photo ${index + 1}`}
                aria-label={`Select photo ${index + 1}`}
                onClick={() => setSelected(index)}
              >
                <img src={photoMediaUrl(item.imageId)} alt="" draggable={false} />
              </button>

              <button
                type="button"
                className="settings-photo-handle"
                aria-label={`Reorder photo ${index + 1}`}
                title="Drag to reorder"
                {...handleProps(index)}
              >
                <GripIcon />
              </button>

              <span className="settings-photo-index">{index + 1}</span>

              <div className="settings-photo-actions">
                <button
                  type="button"
                  className="settings-photo-tile-btn"
                  aria-label={`Duplicate photo ${index + 1}`}
                  title="Duplicate"
                  onClick={(event) => {
                    event.stopPropagation();
                    duplicateImage(index);
                  }}
                >
                  <CopyIcon />
                </button>
                <button
                  type="button"
                  className="settings-photo-tile-btn"
                  aria-label={`Remove photo ${index + 1}`}
                  title="Remove"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeImage(index);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="settings-photo-add"
            disabled={busy || photos.length >= PHOTO_LIMITS.maxImagesPerWidget}
            onClick={() => void pickImages()}
          >
            <PlusIcon />
            <span>{busy ? 'Adding…' : 'Add photos'}</span>
          </button>
        </div>
      </div>

      {selectedItem && (
        <div className="settings-photo-crop">
          <div className="settings-photo-crop-head">
            <div>
              <span className="settings-label">Crop</span>
              <p className="settings-help">Drag to pan, scroll or slide to zoom.</p>
            </div>
            <button
              type="button"
              className="settings-btn"
              onClick={() => commitCrop(DEFAULT_PHOTO_CROP)}
            >
              Reset
            </button>
          </div>
          <PhotoCropEditor
            key={`${selected}-${selectedItem.imageId}`}
            imageId={selectedItem.imageId}
            crop={selectedItem.crop}
            onCommit={commitCrop}
          />
        </div>
      )}
    </div>
  );
}
