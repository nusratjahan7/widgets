import type { PhotoWidgetState } from '../../shared/photo/types';
import type { SettingsSnapshot } from '../../shared/types';
import type { ReorderHandleProps } from './usePointerReorder';
import type { SettingsController } from './useSettings';
import { WidgetPreview } from './WidgetPreview';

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

interface PhotoWidgetRowProps {
  widget: PhotoWidgetState;
  index: number;
  title: string;
  snapshot: SettingsSnapshot;
  controller: SettingsController;
  onCustomize(id: string): void;
  dragging: boolean;
  over: boolean;
  handleProps: ReorderHandleProps;
}

export function PhotoWidgetRow({
  widget,
  index,
  title,
  snapshot,
  controller,
  onCustomize,
  dragging,
  over,
  handleProps,
}: PhotoWidgetRowProps) {
  const enabled = widget.visible !== false;

  return (
    <div
      className="settings-entry settings-photo-entry"
      data-reorder-index={index}
      data-dragging={dragging}
      data-over={over}
    >
      <button
        type="button"
        className="settings-row-handle"
        aria-label={`Reorder ${title}`}
        title="Drag to reorder"
        {...handleProps}
      >
        <GripIcon />
      </button>

      <div className="min-w-0 flex-1">
        <div className="settings-label">{title}</div>
        <p className="settings-help">
          {enabled ? 'On desktop' : 'Hidden'} · {widget.images.length}{' '}
          {widget.images.length === 1 ? 'photo' : 'photos'}
        </p>
      </div>

      <WidgetPreview kind="photo" instanceId={widget.id} enabled={enabled} snapshot={snapshot} />

      <button type="button" className="settings-btn" onClick={() => onCustomize(widget.id)}>
        Customize
      </button>

      <button
        type="button"
        className="settings-icon-btn"
        aria-label={`Duplicate ${title}`}
        title="Duplicate"
        onClick={() => void controller.duplicatePhotoWidget(widget.id)}
      >
        <CopyIcon />
      </button>

      <button
        type="button"
        className="settings-icon-btn settings-icon-btn-danger"
        aria-label={`Remove ${title}`}
        title="Remove"
        onClick={() => void controller.removePhotoWidget(widget.id)}
      >
        <TrashIcon />
      </button>

      <button
        type="button"
        className="settings-switch"
        role="switch"
        aria-checked={enabled}
        aria-label={`Show ${title}`}
        data-on={enabled}
        onClick={() => void controller.updatePhotoWidget({ id: widget.id, visible: !enabled })}
      />
    </div>
  );
}
