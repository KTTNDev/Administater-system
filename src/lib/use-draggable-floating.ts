'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

export interface FloatingPos {
  x: number;
  y: number;
}

interface Options {
  storageKey: string;
  /** Minimum pointer travel (px) before treating interaction as a drag instead of a click */
  thresholdPx?: number;
  /** Margin kept from viewport edges (px) */
  edgePadding?: number;
  /** Optional fallback size before ref is measured */
  fallbackWidth?: number;
  fallbackHeight?: number;
}

const DEFAULT_THRESHOLD = 5;
const DEFAULT_EDGE = 8;

function clampToViewport(
  pos: FloatingPos,
  el: HTMLElement | null,
  edge: number,
  fallbackW: number,
  fallbackH: number,
): FloatingPos {
  if (typeof window === 'undefined') return pos;
  const rect = el?.getBoundingClientRect();
  const w = rect && rect.width > 0 ? rect.width : fallbackW;
  const h = rect && rect.height > 0 ? rect.height : fallbackH;
  const maxX = Math.max(edge, window.innerWidth - Math.min(w, window.innerWidth - edge * 2) - edge);
  const maxY = Math.max(edge, window.innerHeight - Math.min(h, window.innerHeight - edge * 2) - edge);
  return {
    x: Math.round(Math.max(edge, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(edge, Math.min(maxY, pos.y))),
  };
}

export function useDraggableFloatingPos<T extends HTMLElement = HTMLElement>(
  ref: RefObject<T | null>,
  {
    storageKey,
    thresholdPx = DEFAULT_THRESHOLD,
    edgePadding = DEFAULT_EDGE,
    fallbackWidth = 180,
    fallbackHeight = 44,
  }: Options,
) {
  const [pos, setPos] = useState<FloatingPos | null>(null);
  const [dragging, setDragging] = useState(false);

  const posRef = useRef<FloatingPos | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const persist = useCallback(
    (next: FloatingPos | null) => {
      try {
        if (next === null) localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota/privacy errors
      }
    },
    [storageKey],
  );

  // Restore saved position after mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<FloatingPos>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
        const clamped = clampToViewport({x: parsed.x, y: parsed.y}, ref.current, edgePadding, fallbackWidth, fallbackHeight);
        posRef.current = clamped;
        setPos(clamped);
      }
    } catch {
      // Ignore corrupt storage
    }
  }, [storageKey, ref, edgePadding, fallbackWidth, fallbackHeight]);

  // Keep inside viewport whenever window or element resizes (e.g. expanding a popup panel)
  useEffect(() => {
    const reclamp = () => {
      if (!posRef.current) return;
      const clamped = clampToViewport(posRef.current, ref.current, edgePadding, fallbackWidth, fallbackHeight);
      if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
        posRef.current = clamped;
        setPos(clamped);
      }
    };
    window.addEventListener('resize', reclamp);
    const el = ref.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(reclamp);
      observer.observe(el);
    }
    return () => {
      window.removeEventListener('resize', reclamp);
      observer?.disconnect();
    };
  }, [ref, edgePadding, fallbackWidth, fallbackHeight, pos !== null]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      const targetEl = ref.current;
      if (!targetEl) return;
      const rect = targetEl.getBoundingClientRect();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origX: rect.left,
        origY: rect.top,
        moved: false,
      };
    },
    [ref],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      if (!state.moved && Math.hypot(dx, dy) < thresholdPx) return;
      if (!state.moved) {
        state.moved = true;
        setDragging(true);
      }
      const next = clampToViewport(
        {x: state.origX + dx, y: state.origY + dy},
        ref.current,
        edgePadding,
        fallbackWidth,
        fallbackHeight,
      );
      posRef.current = next;
      setPos(next);
    },
    [ref, thresholdPx, edgePadding, fallbackWidth, fallbackHeight],
  );

  const finishDrag = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      const wasMoved = state.moved;
      dragStateRef.current = null;
      setDragging(false);
      if (wasMoved) {
        suppressNextClickRef.current = true;
        persist(posRef.current);
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    },
    [persist],
  );

  const onClickCapture = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (suppressNextClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressNextClickRef.current = false;
    }
  }, []);

  const resetPos = useCallback(() => {
    posRef.current = null;
    setPos(null);
    persist(null);
  }, [persist]);

  const style: CSSProperties | undefined = pos
    ? {
        left: pos.x,
        top: pos.y,
        right: 'auto',
        bottom: 'auto',
      }
    : undefined;

  return {
    pos,
    dragging,
    style,
    resetPos,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      onClickCapture,
    },
  };
}
