'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookCheck, Check, CheckCircle2, Eye, EyeOff, SpellCheck2, X } from 'lucide-react';

export interface ActiveTypoPopup {
  wrong: string;
  suggestions: string[];
  reason: string;
  /** Viewport coordinates computed from iframe rect + scale */
  x: number;
  y: number;
}

export interface SpellcheckSummaryItem {
  wrong: string;
  suggestions: string[];
  reason: string;
}

const IGNORE_STORAGE_KEY = 'sarabun_spellcheck_ignore_v1';

export function loadIgnoredSpellWords(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(IGNORE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((w): w is string => typeof w === 'string') : [];
  } catch {
    return [];
  }
}

export function addIgnoredSpellWord(word: string): string[] {
  const current = loadIgnoredSpellWords();
  const next = Array.from(new Set([...current, word]));
  try {
    window.localStorage.setItem(IGNORE_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

interface SpellcheckToolbarPillProps {
  enabled: boolean;
  count: number;
  busy?: boolean;
  variant?: 'light' | 'dark';
  onToggleEnabled: () => void;
}

export function SpellcheckToolbarPill({
  enabled,
  count,
  busy,
  variant = 'light',
  onToggleEnabled,
}: SpellcheckToolbarPillProps) {
  const hasTypos = enabled && count > 0;
  const isDark = variant === 'dark';
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onToggleEnabled}
      title={
        enabled
          ? hasTypos
            ? `พบคำที่อาจสะกดผิด ${count} จุด · คลิกที่คำขีดเส้นแดงบนกระดาษ A4 เพื่อแก้ได้ทันที (คลิกปุ่มนี้เพื่อซ่อนไฮไลท์)`
            : 'ตรวจคำผิดอัตโนมัติเปิดอยู่ · ไม่พบคำผิด (คลิกเพื่อปิด)'
          : 'คลิกเพื่อเปิดการตรวจคำผิดแบบเรียลไทม์บนตัวอย่าง A4'
      }
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11.5,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        padding: '3px 9px',
        borderRadius: 999,
        whiteSpace: 'nowrap',
        border: hasTypos
          ? isDark
            ? '1px solid rgba(248, 113, 113, 0.65)'
            : '1px solid rgba(220, 38, 38, 0.45)'
          : enabled
            ? isDark
              ? '1px solid rgba(52, 211, 153, 0.35)'
              : '1px solid var(--t-border-strong, #CBD5E1)'
            : isDark
              ? '1px dashed rgba(148, 163, 184, 0.45)'
              : '1px dashed var(--t-border-strong, #CBD5E1)',
        background: hasTypos
          ? isDark
            ? 'rgba(220, 38, 38, 0.25)'
            : 'rgba(220, 38, 38, 0.09)'
          : isDark
            ? 'rgba(255, 255, 255, 0.06)'
            : 'var(--t-surface, #F2F4F7)',
        color: hasTypos
          ? isDark
            ? '#FCA5A5'
            : '#B91C1C'
          : enabled
            ? isDark
              ? '#6EE7B7'
              : 'var(--t-accent, #1F5B48)'
            : isDark
              ? '#9CA3AF'
              : 'var(--t-text-muted, #64748B)',
        cursor: 'pointer',
      }}
    >
      {!enabled ? (
        <>
          <EyeOff size={12.5} strokeWidth={1.75} />
          ตรวจคำผิด: ปิด
        </>
      ) : hasTypos ? (
        <>
          <SpellCheck2 size={13} strokeWidth={1.85} />
          พบคำผิด {count} จุด
        </>
      ) : (
        <>
          <CheckCircle2 size={12.5} strokeWidth={1.75} />
          ไม่พบคำผิด
          <Eye size={11.5} strokeWidth={1.75} style={{ opacity: 0.65 }} />
        </>
      )}
    </button>
  );
}

interface SpellcheckPopoverProps {
  typo: ActiveTypoPopup | null;
  busy?: boolean;
  onReplace: (wrong: string, replacement: string) => void;
  onIgnore: (wrong: string) => void;
  onClose: () => void;
}

export function SpellcheckPopover({
  typo,
  busy,
  onReplace,
  onIgnore,
  onClose,
}: SpellcheckPopoverProps) {
  const [customVal, setCustomVal] = useState('');

  useEffect(() => {
    setCustomVal(typo?.suggestions[0] ?? typo?.wrong ?? '');
  }, [typo]);

  useEffect(() => {
    if (!typo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [typo, onClose]);

  if (!typo || typeof document === 'undefined') return null;

  const popW = 288;
  const left = Math.max(12, Math.min(window.innerWidth - popW - 12, typo.x - popW / 2));
  const showAbove = typo.y > window.innerHeight - 230;
  const top = showAbove ? Math.max(12, typo.y - 12) : Math.min(window.innerHeight - 210, typo.y + 8);

  return createPortal(
    <>
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9998,
          background: 'transparent',
        }}
      />
      <div
        role="dialog"
        aria-label="แก้ไขคำผิด"
        style={{
          position: 'fixed',
          left,
          top,
          transform: showAbove ? 'translateY(-100%)' : 'none',
          width: popW,
          zIndex: 9999,
          padding: '10px 12px',
          borderRadius: 10,
          border: '1px solid var(--t-border-strong, #CBD5E1)',
          background: 'var(--t-surface, #F2F4F7)',
          color: 'var(--t-text, #1E293B)',
          boxShadow: '0 10px 28px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          fontSize: 12.5,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: '#B91C1C' }}>
            <SpellCheck2 size={14} strokeWidth={1.85} />
            <span>{typo.wrong}</span>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่างแก้คำผิด"
            onClick={onClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 22,
              height: 22,
              padding: 0,
              borderRadius: 6,
              border: 'none',
              background: 'transparent',
              color: 'var(--t-text-muted, #64748B)',
              cursor: 'pointer',
            }}
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>

        {typo.reason && (
          <div style={{ fontSize: 11.5, color: 'var(--t-text-muted, #475569)', marginTop: -4 }}>
            {typo.reason}
          </div>
        )}

        {typo.suggestions.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--t-text-muted, #64748B)' }}>
              คลิกเพื่อแทนที่ด้วยคำที่ถูกต้อง:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {typo.suggestions.map(sug => (
                <button
                  key={sug}
                  type="button"
                  disabled={busy}
                  onClick={() => onReplace(typo.wrong, sug)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 10px',
                    borderRadius: 7,
                    border: '1px solid var(--t-accent, #1F5B48)',
                    background: 'var(--t-accent, #1F5B48)',
                    color: '#FFFFFF',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Check size={13} strokeWidth={2} />
                  {sug}
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          <input
            type="text"
            aria-label="พิมพ์คำที่ต้องการแทนที่เอง"
            value={customVal}
            onChange={e => setCustomVal(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && customVal.trim() && !busy) {
                onReplace(typo.wrong, customVal.trim());
              }
            }}
            placeholder="หรือพิมพ์คำแก้เอง..."
            style={{
              flex: 1,
              minWidth: 0,
              height: 28,
              padding: '0 8px',
              fontSize: 12,
              borderRadius: 6,
              border: '1px solid var(--t-border-strong, #CBD5E1)',
              background: '#FFFFFF',
              color: '#0F172A',
            }}
          />
          <button
            type="button"
            disabled={busy || !customVal.trim() || customVal.trim() === typo.wrong}
            onClick={() => onReplace(typo.wrong, customVal.trim())}
            style={{
              height: 28,
              padding: '0 10px',
              borderRadius: 6,
              border: '1px solid var(--t-border-strong, #CBD5E1)',
              background: 'var(--t-bg, #E6EBF0)',
              color: 'var(--t-text, #1E293B)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            แทนที่
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => onIgnore(typo.wrong)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '4px 8px',
            borderRadius: 6,
            border: '1px dashed var(--t-border-strong, #CBD5E1)',
            background: 'transparent',
            color: 'var(--t-text-muted, #475569)',
            fontSize: 11.5,
            cursor: 'pointer',
          }}
        >
          <BookCheck size={12.5} strokeWidth={1.75} />
          ข้ามคำนี้ (เพิ่มลงคลังคำถูก)
        </button>
      </div>
    </>,
    document.body,
  );
}
