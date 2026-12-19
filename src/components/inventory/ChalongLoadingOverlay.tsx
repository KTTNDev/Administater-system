'use client';
import {LoaderCircle} from 'lucide-react';

interface Props {
  visible: boolean;
  label?: string;
  inline?: boolean;
  progress?: number;
}

/**
 * Lightweight, zero-blur, zero-delay status overlay.
 * Avoids artificial fade-out delays, backdrop blur, and 100ms timer intervals.
 */
export function ChalongLoadingOverlay({
  visible,
  label = 'กำลังโหลดข้อมูล…',
  inline = false,
}: Props) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="chalong-loading-overlay"
      style={{
        position: inline ? 'absolute' : 'fixed',
        inset: 0,
        zIndex: inline ? 20 : 1400,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'rgba(230, 235, 240, 0.72)',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          background: '#FFFFFF',
          border: '1px solid #CBD5E1',
          borderRadius: 10,
          padding: '10px 16px',
          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
          fontSize: '0.86rem',
          fontWeight: 600,
          color: '#0F172A',
        }}
      >
        <LoaderCircle size={16} strokeWidth={2} className="spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}
