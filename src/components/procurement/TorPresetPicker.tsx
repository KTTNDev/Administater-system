'use client';

import { useState } from 'react';
import { BookOpen, Plus, Replace } from 'lucide-react';
import { TOR_PRESETS } from '@/lib/procurement/presets/tor-presets';

interface TorPresetPickerProps {
  currentClauses: string[];
  onApply: (nextClauses: string[]) => void;
}

export function TorPresetPicker({ currentClauses, onApply }: TorPresetPickerProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const selected = TOR_PRESETS.find(p => p.id === selectedId);
  const nonEmptyCount = currentClauses.filter(c => c.trim().length > 0).length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: '8px 10px',
        borderRadius: 8,
        border: '1px dashed var(--t-border-strong, #CBD5E1)',
        background: 'var(--t-bg, #E6EBF0)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <BookOpen size={13} strokeWidth={1.75} style={{ color: 'var(--t-accent, #1F5B48)', flexShrink: 0 }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-text, #1E293B)' }}>
          คลังแม่แบบเงื่อนไข TOR (โหลด 1 คลิก)
        </span>
        <select
          aria-label="เลือกแม่แบบเงื่อนไข TOR"
          value={selectedId}
          onChange={e => setSelectedId(e.target.value)}
          style={{ flex: 1, minWidth: 200, height: 28, minHeight: 28, fontSize: 12 }}
        >
          <option value="">-- เลือกชุดเงื่อนไขมาตรฐาน --</option>
          {TOR_PRESETS.map(preset => (
            <option key={preset.id} value={preset.id}>
              {preset.label} ({preset.badge})
            </option>
          ))}
        </select>
        {selected && (
          <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                onApply([...currentClauses.filter(c => c.trim().length > 0), ...selected.clauses]);
                setSelectedId('');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, padding: '3px 9px', minHeight: 28 }}
            >
              <Plus size={12} strokeWidth={1.75} />
              {nonEmptyCount > 0 ? 'เพิ่มต่อท้าย' : 'โหลดเงื่อนไข'} ({selected.badge})
            </button>
            {nonEmptyCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onApply([...selected.clauses]);
                  setSelectedId('');
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, padding: '3px 9px', minHeight: 28 }}
              >
                <Replace size={12} strokeWidth={1.75} />
                แทนที่เดิม
              </button>
            )}
          </div>
        )}
      </div>
      {selected && (
        <small style={{ fontSize: 11.5, color: 'var(--t-text-muted, #475569)', lineHeight: 1.35 }}>
          {selected.description}
        </small>
      )}
    </div>
  );
}
