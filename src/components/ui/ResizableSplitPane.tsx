'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {GripVertical, RotateCcw} from 'lucide-react';
import './resizable-split-pane.css';

export interface ResizableSplitPaneProps {
  /** LocalStorage key to persist the user's preferred split percentage */
  storageKey: string;
  /** Default left-pane percentage (0-100) */
  defaultShare?: number;
  /** Minimum left-pane percentage */
  minShare?: number;
  /** Maximum left-pane percentage */
  maxShare?: number;
  /** Minimum left-pane width in pixels (prevents form collapse on medium screens) */
  minLeftPx?: number;
  /** Minimum right-pane width in pixels (prevents preview collapse) */
  minRightPx?: number;
  /** Keep right pane sticky while scrolling the page (e.g. Procurement) */
  stickyRight?: boolean;
  /** Fill parent flex height with independent scrollbars (e.g. Case Folder) */
  fillHeight?: boolean;
  /** Extra class on root */
  className?: string;
  /** Extra class on left pane */
  leftClassName?: string;
  /** Extra class on right pane */
  rightClassName?: string;
  /** Accessible label for the separator */
  ariaLabel?: string;
  left: ReactNode;
  right: ReactNode;
}

export function ResizableSplitPane({
  storageKey,
  defaultShare = 55,
  minShare = 22,
  maxShare = 78,
  minLeftPx = 300,
  minRightPx = 300,
  stickyRight = false,
  fillHeight = false,
  className = '',
  leftClassName = '',
  rightClassName = '',
  ariaLabel = 'ปรับขนาดพื้นที่ฟอร์มและตัวอย่างเอกสาร',
  left,
  right,
}: ResizableSplitPaneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef(defaultShare);
  const [share, setShare] = useState(defaultShare);
  const [dragging, setDragging] = useState(false);

  const clampShare = useCallback(
    (value: number) => {
      let lo = minShare;
      let hi = maxShare;
      const boxWidth = rootRef.current?.getBoundingClientRect().width ?? 0;
      if (boxWidth > 0) {
        const pxLo = (minLeftPx / boxWidth) * 100;
        const pxHi = ((boxWidth - minRightPx) / boxWidth) * 100;
        if (pxLo < pxHi) {
          lo = Math.max(lo, pxLo);
          hi = Math.min(hi, pxHi);
        }
      }
      if (lo > hi) return defaultShare;
      return Math.min(hi, Math.max(lo, value));
    },
    [defaultShare, maxShare, minLeftPx, minRightPx, minShare],
  );

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed)) {
          const clamped = clampShare(parsed);
          currentRef.current = clamped;
          setShare(clamped);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, [storageKey, clampShare]);

  // Re-clamp when viewport resizes so neither pane ever gets crushed
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const clamped = clampShare(currentRef.current);
      if (Math.abs(clamped - currentRef.current) > 0.25) {
        currentRef.current = clamped;
        setShare(clamped);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [clampShare]);

  const applyShare = useCallback(
    (next: number, persist = false) => {
      const clamped = clampShare(next);
      currentRef.current = clamped;
      setShare(clamped);
      if (persist) {
        try {
          localStorage.setItem(storageKey, String(Math.round(clamped * 10) / 10));
        } catch {
          // Ignore storage access errors
        }
      }
    },
    [clampShare, storageKey],
  );

  const isModified = Math.abs(share - defaultShare) >= 1;

  const rootClass = [
    'rsp-root',
    stickyRight ? 'rsp-sticky-right' : '',
    fillHeight ? 'rsp-fill-height' : '',
    dragging ? 'is-resizing' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={rootRef}
      className={rootClass}
      style={{'--rsp-left-share': `${share}%`} as CSSProperties}
    >
      <div className={`rsp-pane rsp-pane-left${leftClassName ? ` ${leftClassName}` : ''}`}>
        {left}
      </div>

      <div className="rsp-divider">
        <div
          className="rsp-divider-track"
          role="separator"
          aria-label={ariaLabel}
          aria-orientation="vertical"
          aria-valuemin={Math.round(minShare)}
          aria-valuemax={Math.round(maxShare)}
          aria-valuenow={Math.round(share)}
          aria-valuetext={`พื้นที่ด้านซ้าย ${Math.round(share)} เปอร์เซ็นต์`}
          tabIndex={0}
          title="ลากเพื่อปรับสัดส่วนฟอร์มและตัวอย่าง (ดับเบิลคลิกเพื่อคืนค่าเริ่มต้น)"
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(true);
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const box = rootRef.current?.getBoundingClientRect();
            if (!box || box.width <= 0) return;
            applyShare(((event.clientX - box.left) / box.width) * 100);
          }}
          onPointerUp={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            event.currentTarget.releasePointerCapture(event.pointerId);
            setDragging(false);
            applyShare(currentRef.current, true);
          }}
          onLostPointerCapture={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onDoubleClick={() => applyShare(defaultShare, true)}
          onKeyDown={event => {
            const step = event.shiftKey ? 5 : 2;
            const next =
              event.key === 'ArrowLeft'
                ? currentRef.current - step
                : event.key === 'ArrowRight'
                  ? currentRef.current + step
                  : event.key === 'Home'
                    ? minShare
                    : event.key === 'End'
                      ? maxShare
                      : event.key === 'Enter'
                        ? defaultShare
                        : null;
            if (next === null) return;
            event.preventDefault();
            applyShare(next, true);
          }}
        >
          <span className="rsp-divider-grip" aria-hidden="true">
            <GripVertical size={12} strokeWidth={1.75} />
          </span>
          <button
            type="button"
            className={`rsp-divider-reset${isModified ? ' is-modified' : ''}`}
            title={`คืนสัดส่วนเดิม (${defaultShare}/${100 - defaultShare})`}
            aria-label="คืนสัดส่วนพื้นที่เดิม"
            onPointerDown={event => event.stopPropagation()}
            onClick={event => {
              event.stopPropagation();
              applyShare(defaultShare, true);
            }}
          >
            <RotateCcw size={11} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className={`rsp-pane rsp-pane-right${rightClassName ? ` ${rightClassName}` : ''}`}>
        {right}
      </div>
    </div>
  );
}
