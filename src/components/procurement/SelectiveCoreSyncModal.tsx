'use client';

import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  RefreshCw,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';

export interface SelectiveSyncItem {
  docId: string;
  index: number;
  title: string;
  linked: boolean;
  editedInCore: boolean;
  draftVersion?: number;
}

interface Props {
  open: boolean;
  items: SelectiveSyncItem[];
  busy?: boolean;
  onConfirm: (selectedDocIds: string[]) => Promise<void> | void;
  onClose: () => void;
}

export function SelectiveCoreSyncModal({
  open,
  items,
  busy,
  onConfirm,
  onClose,
}: Props) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const init: Record<string, boolean> = {};
    for (const item of items) {
      // Protect hand-edited Core drafts by default (unchecked), auto-select untouched or new docs!
      init[item.docId] = !item.editedInCore;
    }
    setSelected(init);
  }, [open, items]);

  const selectedIds = useMemo(
    () => items.filter(i => selected[i.docId]).map(i => i.docId),
    [items, selected],
  );
  const editedCount = useMemo(() => items.filter(i => i.editedInCore).length, [items]);
  const overwritingEditedCount = useMemo(
    () => items.filter(i => i.editedInCore && selected[i.docId]).length,
    [items, selected],
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="เลือกฉบับเอกสารที่ต้องการอัปเดต"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      onMouseDown={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        style={{
          width: 'min(95vw, 640px)',
          maxHeight: '84vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--t-canvas, #F2F4F7)',
          border: '1px solid #CBD5E1',
          borderRadius: 14,
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 16px',
            background: 'var(--t-surface, #FFFFFF)',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <strong style={{fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--t-ink, #0F172A)'}}>
            <ShieldCheck size={18} strokeWidth={1.75} color="#05386B" />
            เลือกฉบับที่ต้องการอัปเดตเนื้อหา
          </strong>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            style={{padding: '4px 6px'}}
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Body */}
        <div style={{padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10}}>
          {editedCount > 0 && (
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 9,
                background: 'var(--t-warn-bg, #FFFBEB)',
                border: '1px solid #FCD34D',
                color: 'var(--t-warn-text, #92400E)',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <AlertTriangle size={16} strokeWidth={1.75} style={{flexShrink: 0, marginTop: 1}} />
              <div>
                พบ <strong>{editedCount} ฉบับ</strong> ที่คุณแก้ไขเพิ่มเติมไว้เองในหน้าเขียนหนังสือ — ระบบ
                <strong>เอาติ๊กออกให้โดยอัตโนมัติ</strong> เพื่อไม่ให้ข้อมูลที่แก้ไว้หายไป (หากต้องการเขียนทับเฉพาะฉบับไหน ให้ติ๊กเลือกเอง)
              </div>
            </div>
          )}

          {/* Quick select bar */}
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6}}>
            <span style={{fontSize: 12.5, fontWeight: 600, color: 'var(--t-ink, #334155)', fontVariantNumeric: 'tabular-nums'}}>
              เลือกอัปเดต {selectedIds.length} / {items.length} ฉบับ
            </span>
            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
              <button
                type="button"
                style={{fontSize: 11.5, padding: '4px 8px'}}
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const i of items) next[i.docId] = !i.editedInCore;
                  setSelected(next);
                }}
              >
                เฉพาะฉบับที่ยังไม่แก้เอง
              </button>
              <button
                type="button"
                style={{fontSize: 11.5, padding: '4px 8px'}}
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const i of items) next[i.docId] = true;
                  setSelected(next);
                }}
              >
                เลือกทั้งหมด
              </button>
              <button
                type="button"
                style={{fontSize: 11.5, padding: '4px 8px'}}
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const i of items) next[i.docId] = false;
                  setSelected(next);
                }}
              >
                ไม่เลือก
              </button>
            </div>
          </div>

          {/* Checklist */}
          <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
            {items.map(item => {
              const isChecked = Boolean(selected[item.docId]);
              return (
                <button
                  key={item.docId}
                  type="button"
                  onClick={() =>
                    setSelected(prev => ({...prev, [item.docId]: !prev[item.docId]}))
                  }
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 11px',
                    borderRadius: 9,
                    border: `1px solid ${
                      item.editedInCore && isChecked
                        ? '#F59E0B'
                        : isChecked
                          ? '#93C5FD'
                          : '#CBD5E1'
                    }`,
                    background: isChecked ? '#FFFFFF' : '#F8FAFC',
                    opacity: isChecked ? 1 : 0.72,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1}}>
                    {isChecked ? (
                      <CheckSquare size={16} strokeWidth={1.75} color="#05386B" style={{flexShrink: 0}} />
                    ) : (
                      <Square size={16} strokeWidth={1.75} color="#64748B" style={{flexShrink: 0}} />
                    )}
                    <div style={{minWidth: 0, flex: 1}}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--t-ink, #0F172A)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.index}. {item.title}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '2px 8px',
                      borderRadius: 999,
                      flexShrink: 0,
                      fontVariantNumeric: 'tabular-nums',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      background: item.editedInCore
                        ? '#FEF3C7'
                        : !item.linked
                          ? '#DBEAFE'
                          : '#DCFCE7',
                      color: item.editedInCore
                        ? '#92400E'
                        : !item.linked
                          ? '#1E40AF'
                          : '#166534',
                    }}
                  >
                    {item.editedInCore ? (
                      <>
                        <AlertTriangle size={11} strokeWidth={2} />
                        แก้ไขในหน้าเขียนแล้ว (v{item.draftVersion ?? 2})
                      </>
                    ) : !item.linked ? (
                      'จะสร้างฉบับใหม่'
                    ) : (
                      <>
                        <CheckCircle2 size={11} strokeWidth={2} />
                        ยังไม่แก้เอง (ปลอดภัย)
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {overwritingEditedCount > 0 && (
            <div style={{fontSize: 12, color: 'var(--t-warn-text, #B45309)', fontWeight: 600}}>
              หมายเหตุ: คุณเลือกเขียนทับ {overwritingEditedCount} ฉบับที่เคยแก้ไขไว้ในหน้าเขียน (ลายเซ็น กล่องข้อความอิสระ และไฟล์แนบเดิมจะยังคงอยู่)
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '10px 16px',
            background: 'var(--t-surface, #FFFFFF)',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          <button type="button" disabled={busy} onClick={onClose}>
            ยกเลิก
          </button>
          <button
            type="button"
            className="pw-primary"
            disabled={busy || selectedIds.length === 0}
            onClick={() => void onConfirm(selectedIds)}
            style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontVariantNumeric: 'tabular-nums'}}
          >
            <RefreshCw size={14} strokeWidth={1.75} />
            {busy ? 'กำลังอัปเดต…' : `อัปเดตเฉพาะที่เลือก (${selectedIds.length} ฉบับ)`}
          </button>
        </div>
      </div>
    </div>
  );
}
