'use client';

import {useCallback, useEffect, useState} from 'react';
import {History, Loader2, Lock, RotateCcw, Unlock, X} from 'lucide-react';
import type {WorkLock, WorkModule, WorkRevisionSummary} from '@/lib/work-lock-history';
import {appConfirm} from './AppDialogProvider';

function fmtThaiStamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Bangkok',
    });
  } catch {
    return iso;
  }
}

const ACTION_META: Record<string, {label: string; bg: string; color: string}> = {
  SAVE: {label: 'บันทึกแก้ไข', bg: '#E0F2FE', color: '#0369A1'},
  LOCK: {label: 'ล็อคงาน', bg: '#FEF3C7', color: '#92400E'},
  UNLOCK: {label: 'ปลดล็อค', bg: '#E2E8F0', color: '#334155'},
  RESTORE: {label: 'ย้อนรุ่น', bg: '#EDE9FE', color: '#5B21B6'},
  SYNC: {label: 'อัปเดตร่าง', bg: '#DCFCE7', color: '#166534'},
};

export interface WorkLockHistoryBarProps {
  module: WorkModule;
  entityId: string | undefined;
  /** Increment or change this key whenever the entity is saved to refresh revision count */
  refreshKey?: string | number;
  /** Notify parent whenever lock state changes */
  onLockChange?: (lock: WorkLock | null) => void;
  /** Called right after restoring a previous revision so parent reloads latest data */
  onRestored?: () => void;
  compact?: boolean;
}

export function WorkLockHistoryBar({
  module,
  entityId,
  refreshKey,
  onLockChange,
  onRestored,
  compact = false,
}: WorkLockHistoryBarProps) {
  const [lock, setLock] = useState<WorkLock | null>(null);
  const [revisions, setRevisions] = useState<WorkRevisionSummary[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reasonPrompt, setReasonPrompt] = useState<'lock' | 'unlock' | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!entityId) {
      setLock(null);
      setRevisions([]);
      onLockChange?.(null);
      return;
    }
    try {
      const res = await fetch(
        `/api/work-lock-history?module=${encodeURIComponent(module)}&id=${encodeURIComponent(entityId)}`,
        {cache: 'no-store'},
      );
      if (!res.ok) return;
      const json = (await res.json()) as {lock: WorkLock | null; revisions: WorkRevisionSummary[]};
      setLock(json.lock ?? null);
      setRevisions(json.revisions ?? []);
      onLockChange?.(json.lock ?? null);
    } catch {
      // non-fatal
    }
  }, [entityId, module, onLockChange]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (!entityId) return null;

  async function submitLockAction(action: 'lock' | 'unlock') {
    if (!entityId || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/work-lock-history', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action, module, id: entityId, reason: reasonText.trim()}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
      setLock(json.lock ?? null);
      setRevisions(json.revisions ?? []);
      onLockChange?.(json.lock ?? null);
      setReasonPrompt(null);
      setReasonText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(rev: WorkRevisionSummary) {
    if (!entityId || busy) return;
    if (lock) {
      setError('กรุณาปลดล็อคงานก่อนย้อนกลับรุ่นเดิม');
      return;
    }
    const ok = await appConfirm({
      title: `ย้อนกลับข้อมูลไปรุ่น v${rev.version}?`,
      description: `ระบบจะบันทึกสถานะปัจจุบันเก็บไว้ในประวัติก่อน แล้วกู้คืนข้อมูลจากวันที่ ${fmtThaiStamp(rev.createdAt)} กลับมาแทน`,
      variant: 'warning',
      confirmLabel: 'ย้อนกลับรุ่นนี้',
      cancelLabel: 'ยกเลิก',
    });
    if (!ok) return;

    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/work-lock-history', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'restore', module, id: entityId, revisionId: rev.id}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ย้อนรุ่นไม่สำเร็จ');
      setRevisions(json.revisions ?? []);
      setDrawerOpen(false);
      onRestored?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ย้อนรุ่นไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  const btnStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: compact ? '4px 8px' : '6px 10px',
    borderRadius: 7,
    fontSize: compact ? 12 : 12.5,
    fontWeight: 600,
    cursor: busy ? 'wait' : 'pointer',
    whiteSpace: 'nowrap',
  };

  return (
    <>
      <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap'}}>
        <button
          type="button"
          disabled={busy}
          aria-label={lock ? 'ปลดล็อคงาน' : 'ล็อคงาน'}
          onClick={() => {
            setError('');
            setReasonText('');
            setReasonPrompt(lock ? 'unlock' : 'lock');
          }}
          title={
            lock
              ? `งานถูกล็อคเมื่อ ${fmtThaiStamp(lock.lockedAt)}${lock.reason ? ` (${lock.reason})` : ''} · คลิกเพื่อปลดล็อค`
              : 'ล็อคงานนี้ป้องกันการแก้ไขโดยไม่ตั้งใจ'
          }
          style={{
            ...btnStyle,
            border: `1px solid ${lock ? '#D97706' : 'var(--t-border-strong, #CBD5E1)'}`,
            background: lock ? '#FEF3C7' : 'var(--t-surface, #FFFFFF)',
            color: lock ? '#92400E' : 'var(--t-ink, #1E293B)',
          }}
        >
          {lock ? <Lock size={13} strokeWidth={2} /> : <Unlock size={13} strokeWidth={1.75} />}
          {(!compact || lock) && <span>{lock ? 'ล็อคอยู่' : 'ล็อคงาน'}</span>}
        </button>

        <button
          type="button"
          disabled={busy}
          aria-label={`ประวัติการแก้ไข${revisions.length > 0 ? ` (${revisions.length})` : ''}`}
          onClick={() => {
            setError('');
            void load();
            setDrawerOpen(true);
          }}
          title="ดูประวัติการแก้ไขและย้อนรุ่น"
          style={{
            ...btnStyle,
            border: '1px solid var(--t-border-strong, #CBD5E1)',
            background: 'var(--t-surface, #FFFFFF)',
            color: 'var(--t-ink, #1E293B)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <History size={13} strokeWidth={1.75} />
          {!compact ? (
            <span>ประวัติ{revisions.length > 0 ? ` (${revisions.length})` : ''}</span>
          ) : revisions.length > 0 ? (
            <span>{revisions.length}</span>
          ) : null}
        </button>
      </div>

      {/* Inline Lock / Unlock Confirmation Modal */}
      {reasonPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={reasonPrompt === 'lock' ? 'ยืนยันการล็อคงาน' : 'ยืนยันการปลดล็อคงาน'}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1050,
            background: 'rgba(15, 23, 42, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => !busy && setReasonPrompt(null)}
        >
          <div
            style={{
              width: 'min(420px, 100%)',
              borderRadius: 12,
              background: 'var(--t-surface, #F2F4F7)',
              border: '1px solid var(--t-border-strong, #CBD5E1)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: '0 18px 48px rgba(15, 23, 42, 0.22)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
              <strong style={{display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14.5}}>
                {reasonPrompt === 'lock' ? (
                  <Lock size={16} strokeWidth={2} color="#B45309" />
                ) : (
                  <Unlock size={16} strokeWidth={2} color="#087C68" />
                )}
                {reasonPrompt === 'lock' ? 'ล็อคงานป้องกันการแก้ไข?' : 'ปลดล็อคงานเพื่อแก้ไข?'}
              </strong>
              <button
                type="button"
                aria-label="ปิด"
                onClick={() => setReasonPrompt(null)}
                style={{border: 'none', background: 'transparent', cursor: 'pointer', padding: 4}}
              >
                <X size={15} />
              </button>
            </div>
            <label style={{display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5}}>
              <span>
                {reasonPrompt === 'lock'
                  ? 'หมายเหตุ (ไม่บังคับ)'
                  : 'เหตุผลในการปลดล็อค (บันทึกไว้ในประวัติ)'}
              </span>
              <input
                type="text"
                autoFocus
                value={reasonText}
                onChange={e => setReasonText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') void submitLockAction(reasonPrompt);
                }}
                placeholder={
                  reasonPrompt === 'lock'
                    ? 'เช่น ส่งเบิกจ่ายเสร็จสมบูรณ์แล้ว'
                    : 'เช่น แก้เลขคุมตรวจรับ / ปรับวันที่ส่งมอบ'
                }
                style={{
                  padding: '8px 10px',
                  borderRadius: 7,
                  border: '1px solid var(--t-border-strong, #CBD5E1)',
                  background: '#FFFFFF',
                  color: '#0F172A',
                  fontSize: 13,
                }}
              />
            </label>
            {error && <div style={{color: '#B91C1C', fontSize: 12, fontWeight: 600}}>{error}</div>}
            <div style={{display: 'flex', justifyContent: 'flex-end', gap: 8}}>
              <button
                type="button"
                disabled={busy}
                onClick={() => setReasonPrompt(null)}
                style={{padding: '7px 12px', borderRadius: 7, fontSize: 12.5}}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitLockAction(reasonPrompt)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 7,
                  border: 'none',
                  background: reasonPrompt === 'lock' ? '#B45309' : '#087C68',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: busy ? 'wait' : 'pointer',
                }}
              >
                {busy && <Loader2 size={13} className="spin" />}
                {reasonPrompt === 'lock' ? 'ยืนยันล็อคงาน' : 'ยืนยันปลดล็อค'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Change History Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ประวัติการแก้ไขงาน"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1040,
            background: 'rgba(15, 23, 42, 0.28)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            style={{
              width: 'min(480px, 100vw)',
              height: '100vh',
              background: 'var(--t-surface, #F2F4F7)',
              borderLeft: '1px solid var(--t-border-strong, #CBD5E1)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-12px 0 36px rgba(15, 23, 42, 0.16)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <header
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '13px 16px',
                borderBottom: '1px solid var(--t-border, #D8E0E8)',
                background: 'var(--t-canvas, #E6EBF0)',
              }}
            >
              <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                <History size={16} strokeWidth={1.75} color="#087C68" />
                <strong style={{fontSize: 14.5}}>ประวัติการแก้ไข ({revisions.length} รายการ)</strong>
              </div>
              <button
                type="button"
                aria-label="ปิดประวัติ"
                onClick={() => setDrawerOpen(false)}
                style={{border: 'none', background: 'transparent', cursor: 'pointer', padding: 4}}
              >
                <X size={16} />
              </button>
            </header>

            {error && (
              <div style={{padding: '8px 16px', background: '#FEE2E2', color: '#991B1B', fontSize: 12.5}}>
                {error}
              </div>
            )}

            <div style={{flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10}}>
              {revisions.length === 0 ? (
                <div style={{padding: 24, textAlign: 'center', color: 'var(--t-muted, #64748B)', fontSize: 13}}>
                  ยังไม่มีประวัติการแก้ไข (ระบบจะเริ่มบันทึกอัตโนมัติตั้งแต่การบันทึกครั้งถัดไป)
                </div>
              ) : (
                revisions.map((rev, idx) => {
                  const meta = ACTION_META[rev.action] ?? ACTION_META.SAVE;
                  return (
                    <article
                      key={rev.id}
                      style={{
                        borderRadius: 10,
                        border: '1px solid var(--t-border, #D8E0E8)',
                        background: '#FFFFFF',
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
                        <div style={{display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: meta.bg,
                              color: meta.color,
                            }}
                          >
                            {meta.label}
                          </span>
                          <span style={{fontSize: 11.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#334155'}}>
                            v{rev.version}
                          </span>
                          <span style={{fontSize: 11.5, color: '#64748B', fontVariantNumeric: 'tabular-nums'}}>
                            {fmtThaiStamp(rev.createdAt)}
                          </span>
                        </div>
                        {rev.hasSnapshot && idx > 0 && (
                          <button
                            type="button"
                            disabled={busy || Boolean(lock)}
                            title={lock ? 'ปลดล็อคก่อนย้อนรุ่น' : 'ย้อนกลับไปใช้ข้อมูลรุ่นนี้'}
                            onClick={() => void handleRestore(rev)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: '1px solid #CBD5E1',
                              background: '#F8FAFC',
                              color: '#0F172A',
                              fontSize: 11.5,
                              fontWeight: 600,
                              cursor: lock ? 'not-allowed' : 'pointer',
                              opacity: lock ? 0.5 : 1,
                            }}
                          >
                            <RotateCcw size={11} strokeWidth={1.75} />
                            ย้อนรุ่นนี้
                          </button>
                        )}
                      </div>

                      {rev.note && (
                        <div style={{fontSize: 12, color: '#334155', fontStyle: 'italic'}}>
                          “{rev.note}”
                        </div>
                      )}

                      {rev.changes.length > 0 && (
                        <ul
                          style={{
                            margin: 0,
                            padding: 0,
                            listStyle: 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            borderTop: '1px solid #F1F5F9',
                            paddingTop: 6,
                          }}
                        >
                          {rev.changes.map((ch, cIdx) => (
                            <li key={cIdx} style={{fontSize: 12, lineHeight: 1.45, color: '#1E293B'}}>
                              <strong>{ch.field}:</strong>{' '}
                              <span style={{color: '#94A3B8', textDecoration: 'line-through'}}>{ch.before}</span>
                              {' → '}
                              <span style={{color: '#0F766E', fontWeight: 600}}>{ch.after}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
