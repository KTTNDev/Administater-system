'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import type { FieldDocMapping } from '@/lib/procurement/field-doc-map';

interface DelayedFieldHintProps {
  mapping: FieldDocMapping;
  /** Intentional hover hold duration before showing tooltip (ms). Defaults to 500ms. */
  delayMs?: number;
}

export function DelayedFieldHint({ mapping, delayMs = 500 }: DelayedFieldHintProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const showWithPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipW = 290;
    const estimatedH = 110;
    const above = rect.top > estimatedH + 16;
    const rawLeft = rect.left + rect.width / 2 - tooltipW / 2;
    const left = Math.max(12, Math.min(window.innerWidth - tooltipW - 12, rawLeft));
    const top = above ? rect.top - 8 : rect.bottom + 8;
    setPos({ top, left, above });
    setOpen(true);
  };

  const handleEnter = () => {
    clearTimer();
    timerRef.current = setTimeout(showWithPosition, delayMs);
  };

  const handleLeave = () => {
    clearTimer();
    setOpen(false);
  };

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        role="button"
        aria-label="ดูว่าข้อมูลนี้ไปแสดงในเอกสารใดบ้าง"
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        onFocus={handleEnter}
        onBlur={handleLeave}
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 16,
          height: 16,
          borderRadius: 999,
          color: open ? 'var(--t-accent, #1F5B48)' : 'var(--t-text-muted, #64748B)',
          opacity: open ? 1 : 0.48,
          cursor: 'help',
          flexShrink: 0,
          verticalAlign: 'middle',
        }}
      >
        <Info size={12.5} strokeWidth={1.85} />
      </span>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              transform: pos.above ? 'translateY(-100%)' : 'none',
              width: 290,
              zIndex: 9999,
              pointerEvents: 'none',
              padding: '9px 11px',
              borderRadius: 9,
              border: '1px solid var(--t-border-strong, #CBD5E1)',
              background: 'var(--t-surface, #F2F4F7)',
              color: 'var(--t-text, #1E293B)',
              boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
              fontSize: 12,
              lineHeight: 1.45,
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--t-text-muted, #475569)',
                marginBottom: 5,
              }}
            >
              แสดงผลในเอกสาร
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              {mapping.docs.map(docId => (
                <span
                  key={docId}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '1px 6px',
                    borderRadius: 5,
                    fontSize: 11,
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    background: 'var(--t-accent-soft, rgba(31, 91, 72, 0.11))',
                    color: 'var(--t-accent, #1F5B48)',
                    border: '1px solid rgba(31, 91, 72, 0.2)',
                  }}
                >
                  ข้อ {docId}
                </span>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--t-text, #1E293B)' }}>
              {mapping.where}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
