import type { SettingsSnapshot } from '../../shared/types';
import { WIDGETS, WIDGET_IDS } from '../../shared/widgets';
import { PhotoWidgetRow } from './PhotoWidgetRow';
import type { SettingsController } from './useSettings';
import { usePointerReorder } from './usePointerReorder';
import { WidgetRow } from './WidgetRow';

interface WidgetsTabProps {
  snapshot: SettingsSnapshot;
  controller: SettingsController;
  onCustomize(id: string): void;
}

function moveId(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return ids;
  const next = [...ids];
  const [id] = next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

export function WidgetsTab({ snapshot, controller, onCustomize }: WidgetsTabProps) {
  const states = snapshot.settings.widgets;
  const photoWidgets = snapshot.settings.photoWidgets;

  const { containerRef, draggingIndex, overIndex, handleProps } = usePointerReorder<HTMLDivElement>({
    axis: 'y',
    onReorder: (from, to) => {
      const next = moveId(
        photoWidgets.map((widget) => widget.id),
        from,
        to,
      );
      void controller.reorderPhotoWidgets(next);
    },
  });

  return (
    <>
      <header className="settings-header">
        <div>
          <h1 className="settings-title">Widgets</h1>
          <p className="settings-subtitle">Show, hide, and fine-tune the widgets on your desktop.</p>
        </div>
        <button type="button" className="settings-btn" onClick={() => void controller.reset()}>
          Reset to default
        </button>
      </header>

      <div className="settings-panel">
        {WIDGET_IDS.map((id) => (
          <WidgetRow
            key={id}
            id={id}
            title={WIDGETS[id].title}
            enabled={states[id]?.visible !== false}
            snapshot={snapshot}
            controller={controller}
            onCustomize={onCustomize}
          />
        ))}
      </div>

      <div className="settings-panel settings-photo-panel">
        <div className="settings-photo-head">
          <div className="min-w-0">
            <span className="settings-label">Photo widgets</span>
            <p className="settings-help">
              Mood-board image widgets. Add as many as you like, or drag to reorder.
            </p>
          </div>
          <button
            type="button"
            className="settings-btn settings-btn-primary"
            onClick={() => void controller.addPhotoWidget()}
          >
            Add photo widget
          </button>
        </div>

        {photoWidgets.length === 0 ? (
          <div className="settings-photo-empty">
            No photo widgets yet. Add one to start a mood board.
          </div>
        ) : (
          <div ref={containerRef} className="settings-photo-list">
            {photoWidgets.map((widget, index) => (
              <PhotoWidgetRow
                key={widget.id}
                widget={widget}
                index={index}
                title={`Photo ${index + 1}`}
                snapshot={snapshot}
                controller={controller}
                onCustomize={onCustomize}
                dragging={draggingIndex === index}
                over={draggingIndex !== null && overIndex === index && draggingIndex !== index}
                handleProps={handleProps(index)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
