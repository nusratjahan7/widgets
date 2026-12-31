import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { ResizeEdge } from '../../shared/types';
import { WIDGET_SHADOW_MARGIN } from '../../shared/config/common';
import { renderGlassBackdrop } from '../lib/glass';
import { useWidgetContext } from '../state/WidgetProvider';

interface WidgetFrameProps {
  children: ReactNode;
  className?: string;
  onActivate?: () => void;
  style?: CSSProperties;
}

const INTERACTIVE = 'button, input, a, [data-no-drag]';

const RESIZE_EDGES: readonly ResizeEdge[] = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];

const HEX = /^#[0-9a-f]{6}$/i;

function glassFill(accent: string, opacityPercent: number, tintPercent: number) {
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

function Gear() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.1" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WidgetFrame({ children, className = '', onActivate, style: extraStyle }: WidgetFrameProps) {
  const { context, preview, previewSize } = useWidgetContext();
  const previewWidth = preview && previewSize ? previewSize.width : null;
  const previewHeight = preview && previewSize ? previewSize.height : null;
  const start = useRef<{ x: number; y: number } | null>(null);
  const pending = useRef<{ x: number; y: number } | null>(null);
  const tap = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<number | null>(null);
  const resizing = useRef(false);
  const backdropRun = useRef(0);
  const dragBackdropTimer = useRef<number | null>(null);
  const [backdrop, setBackdrop] = useState<string | null>(null);

  const config = context.config;
  const accent = typeof config.accent === 'string' && config.accent !== 'auto' ? config.accent : null;
  const textColor =
    typeof config.textColor === 'string' && config.textColor !== 'auto' ? config.textColor : null;
  const opacity = typeof config.opacity === 'number' ? config.opacity : 1;
  const radius = typeof config.radius === 'number' ? config.radius : 26;
  const background =
    typeof config.background === 'string' && config.background !== 'auto'
      ? config.background
      : context.widgetBackground;
  const glass = context.glass;
  const blur = typeof glass?.blur === 'number' ? glass.blur : 24;
  const fill = glassFill(
    accent ?? context.theme.accent,
    typeof glass?.opacity === 'number' ? glass.opacity : 12,
    typeof glass?.tint === 'number' ? glass.tint : 0,
  );
  const isGlass = background === 'glass';

  const refreshBackdrop = useCallback(() => {
    const run = ++backdropRun.current;
    if (background !== 'glass') {
      setBackdrop(null);
      return;
    }

    window.widgets
      .getWidgetBackdrop(preview ? context.id : undefined)
      .then(async (crop) => {
        if (backdropRun.current !== run) return;
        if (!crop) {
          setBackdrop(null);
          return;
        }
        const next = await renderGlassBackdrop(
          crop,
          previewWidth ?? Math.max(1, window.innerWidth - WIDGET_SHADOW_MARGIN * 2),
          previewHeight ?? Math.max(1, window.innerHeight - WIDGET_SHADOW_MARGIN * 2),
          blur,
        );
        if (backdropRun.current === run) setBackdrop(next);
      })
      .catch(() => {
        if (backdropRun.current === run) setBackdrop(null);
      });
  }, [background, blur, preview, previewWidth, previewHeight, context.id]);

  useEffect(() => {
    refreshBackdrop();
    const offResume = window.widgets.onResume(refreshBackdrop);
    const offBackdrop = window.widgets.onBackdropChange(refreshBackdrop);
    return () => {
      backdropRun.current += 1;
      if (dragBackdropTimer.current !== null) {
        window.clearTimeout(dragBackdropTimer.current);
        dragBackdropTimer.current = null;
      }
      offResume();
      offBackdrop();
    };
  }, [context, refreshBackdrop]);

  const style = {
    ...extraStyle,
    ...(accent ? { '--accent': accent } : {}),
    ...(textColor ? { '--fg': textColor } : {}),
    ...(backdrop ? { '--glass-backdrop-image': `url("${backdrop}")` } : {}),
    ...(isGlass ? { '--glass-fill': fill.fill, '--glass-fill-strong': fill.fillStrong } : {}),
    '--widget-opacity': String(opacity),
    '--widget-radius': `${radius}px`,
  } as CSSProperties;

  function flush() {
    frame.current = null;
    const point = pending.current;
    if (point) window.widgets.dragTo(point.x, point.y);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest(INTERACTIVE)) return;

    tap.current = { x: event.screenX, y: event.screenY };
    if (context.locked) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.screenX, y: event.screenY };
    window.widgets.startDrag(event.screenX, event.screenY);
  }

  function scheduleDragBackdrop() {
    if (background !== 'glass' || dragBackdropTimer.current !== null) return;
    dragBackdropTimer.current = window.setTimeout(() => {
      dragBackdropTimer.current = null;
      refreshBackdrop();
    }, 120);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    pending.current = { x: event.screenX, y: event.screenY };
    if (frame.current === null) frame.current = requestAnimationFrame(flush);
    scheduleDragBackdrop();
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const tapStart = tap.current;
    tap.current = null;
    if (
      tapStart &&
      event.type === 'pointerup' &&
      Math.hypot(event.screenX - tapStart.x, event.screenY - tapStart.y) < 4
    ) {
      onActivate?.();
    }

    if (!start.current) return;
    start.current = null;
    pending.current = null;

    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    if (dragBackdropTimer.current !== null) {
      window.clearTimeout(dragBackdropTimer.current);
      dragBackdropTimer.current = null;
    }
    window.widgets.endDrag();
    refreshBackdrop();

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function onResizeStart(event: PointerEvent<HTMLDivElement>, edge: ResizeEdge) {
    if (event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizing.current = true;
    window.widgets.startResize(edge, event.screenX, event.screenY);
  }

  function onResizeMove(event: PointerEvent<HTMLDivElement>) {
    if (!resizing.current) return;
    event.preventDefault();
    window.widgets.resizeTo(event.screenX, event.screenY);
  }

  function onResizeEnd(event: PointerEvent<HTMLDivElement>) {
    if (!resizing.current) return;

    resizing.current = false;
    window.widgets.endResize();
    refreshBackdrop();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const card = (
    <div
      className={`card ${isGlass ? 'glass' : ''} ${className}`}
      data-bg={background}
      data-backdrop={backdrop ? 'true' : undefined}
      style={style}
      onPointerDown={preview ? undefined : onPointerDown}
      onPointerMove={preview ? undefined : onPointerMove}
      onPointerUp={preview ? undefined : onPointerEnd}
      onPointerCancel={preview ? undefined : onPointerEnd}
    >
      {!preview && (
        <button
          type="button"
          className="widget-gear"
          data-no-drag
          title="Widget settings"
          aria-label="Widget settings"
          onClick={() => void window.widgets.openSettings()}
        >
          <Gear />
        </button>
      )}
      {!preview &&
        !context.locked &&
        RESIZE_EDGES.map((edge) => (
          <div
            key={edge}
            className="resize-handle"
            data-edge={edge}
            data-no-drag
            onPointerDown={(event) => onResizeStart(event, edge)}
            onPointerMove={onResizeMove}
            onPointerUp={onResizeEnd}
            onPointerCancel={onResizeEnd}
          />
        ))}
      {children}
    </div>
  );

  return (
    <div className="widget-shell" style={{ padding: WIDGET_SHADOW_MARGIN }}>
      {card}
    </div>
  );
}
