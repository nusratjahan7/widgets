import { useRef, useState, type PointerEvent } from 'react';

export interface ReorderHandleProps {
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
}

interface PointerReorderOptions {
  axis: 'x' | 'y';
  onReorder(from: number, to: number): void;
}

export function usePointerReorder<T extends HTMLElement>({ axis, onReorder }: PointerReorderOptions) {
  const containerRef = useRef<T | null>(null);
  const fromRef = useRef<number | null>(null);
  const toRef = useRef<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function nearestIndex(event: PointerEvent<HTMLElement>): number | null {
    const container = containerRef.current;
    if (!container) return null;
    const items = Array.from(container.querySelectorAll<HTMLElement>('[data-reorder-index]'));
    if (items.length === 0) return null;

    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const item of items) {
      const index = Number(item.dataset.reorderIndex);
      if (!Number.isFinite(index)) continue;
      const rect = item.getBoundingClientRect();
      const center = axis === 'x' ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const coordinate = axis === 'x' ? event.clientX : event.clientY;
      const distance = Math.abs(coordinate - center);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    return best;
  }

  function reset(): void {
    fromRef.current = null;
    toRef.current = null;
    setDraggingIndex(null);
    setOverIndex(null);
  }

  function handleProps(index: number): ReorderHandleProps {
    return {
      onPointerDown(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Synthetic or unsupported pointer events still reorder without capture.
        }
        fromRef.current = index;
        toRef.current = index;
        setDraggingIndex(index);
        setOverIndex(index);
      },
      onPointerMove(event) {
        if (fromRef.current === null) return;
        event.preventDefault();
        const target = nearestIndex(event);
        if (target !== null) {
          toRef.current = target;
          setOverIndex(target);
        }
      },
      onPointerUp(event) {
        const from = fromRef.current;
        const to = toRef.current;
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // ignore unsupported capture
        }
        reset();
        if (from !== null && to !== null && from !== to) onReorder(from, to);
      },
      onPointerCancel(event) {
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // ignore unsupported capture
        }
        reset();
      },
    };
  }

  return { containerRef, draggingIndex, overIndex, handleProps };
}
