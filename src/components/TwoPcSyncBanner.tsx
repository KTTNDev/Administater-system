'use client';

import {useCallback, useEffect, useState} from 'react';
import {usePathname} from 'next/navigation';
import {AlertTriangle, CloudDownload, CloudUpload, Loader2, X} from 'lucide-react';
import type {TwoPcSyncStatus} from '@/lib/two-pc-sync';

function formatThaiTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Bangkok',
    });
  } catch {
    return iso;
  }
}

export function TwoPcSyncBanner() {
  const pathname = usePathname();
  const [status, setStatus] = useState<TwoPcSyncStatus | null>(null);
  const [dismissedRev, setDismissedRev] = useState('');
  const [busy, setBusy] = useState<'pull' | 'push' | null>(null);
  const [error, setError] = useState('');

  const hidden =
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/print') ||
    pathname?.startsWith('/m') ||
    pathname?.startsWith('/widget');

  const checkStatus = useCallback(async () => {
    if (hidden) return;
    try {
      const res = await fetch('/api/settings/two-pc-sync', {cache: 'no-store'});
      if (!res.ok) return;
      const data = (await res.json()) as TwoPcSyncStatus;
      setStatus(data);
    } catch {
      // non-fatal
    }
  }, [hidden]);

  useEffect(() => {
    if (hidden) return;
    void checkStatus();
    const onFocus = () => void checkStatus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [hidden, checkStatus]);

  if (hidden || !status) return null;
  const needsAction = status.state === 'CLOUD_NEWER' || status.state === 'CONFLICT';
  const revKey = status.cloud?.revisionId || '';
  if (!needsAction || (revKey && dismissedRev === revKey)) return null;

  async function handlePull() {
    setBusy('pull');
    setError('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'pull'}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ดึงข้อมูลไม่สำเร็จ');
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ดึงข้อมูลไม่สำเร็จ');
      setBusy(null);
    }
  }

  async function handleForcePush() {
    setBusy('push');
    setError('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'push', force: true, reason: 'conflict-resolve'}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ส่งข้อมูลไม่สำเร็จ');
      setStatus(json as TwoPcSyncStatus);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  }

  const isConflict = status.state === 'CONFLICT';

  return (
    <div
      className="no-print"
      role="status"
      style={{
        position: 'fixed',
        top: 56,
        right: 16,
        zIndex: 910,
        maxWidth: 440,
        width: 'calc(100vw - 32px)',
        borderRadius: 12,
        padding: '11px 13px',
        background: isConflict ? '#FFFBEB' : '#F2F4F7',
        border: `1px solid ${isConflict ? '#F59E0B' : '#85C2AD'}`,
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.16)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        fontSize: 12.5,
        color: '#0F172A',
      }}
    >
      <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8}}>
        <div style={{display: 'flex', alignItems: 'flex-start', gap: 8}}>
          {isConflict ? (
            <AlertTriangle size={16} strokeWidth={1.75} color="#B45309" style={{marginTop: 2, flex: 'none'}} />
          ) : (
            <CloudDownload size={16} strokeWidth={1.75} color="#087C68" style={{marginTop: 2, flex: 'none'}} />
          )}
          <div style={{display: 'flex', flexDirection: 'column', gap: 2}}>
            <strong>
              {isConflict
                ? `พบข้อมูลแก้ไขทั้ง 2 เครื่อง (Cloud จาก "${status.cloud?.deviceLabel}")`
                : `พบข้อมูลล่าสุดจาก "${status.cloud?.deviceLabel}"`}
            </strong>
            <span style={{fontSize: 11.5, color: '#475569', fontVariantNumeric: 'tabular-nums'}}>
              อัปเดตเมื่อ {formatThaiTime(status.cloud?.pushedAt)} · {status.cloud?.stats.documents ?? 0} เอกสาร ·{' '}
              {status.cloud?.stats.procurementCases ?? 0} งานจัดซื้อ
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label="ซ่อนการแจ้งเตือนซิงก์"
          onClick={() => setDismissedRev(revKey || 'dismissed')}
          style={{
            border: 'none',
            background: 'transparent',
            color: '#64748B',
            cursor: 'pointer',
            padding: 2,
            display: 'inline-flex',
          }}
        >
          <X size={14} strokeWidth={1.75} />
        </button>
      </div>

      {error && (
        <div style={{fontSize: 11.5, color: '#B91C1C', fontWeight: 600}}>{error}</div>
      )}

      <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handlePull()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '6px 11px',
            borderRadius: 7,
            border: '1px solid #087C68',
            background: '#087C68',
            color: '#FFFFFF',
            fontSize: 12,
            fontWeight: 700,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          {busy === 'pull' ? (
            <Loader2 size={13} strokeWidth={1.75} className="spin" />
          ) : (
            <CloudDownload size={13} strokeWidth={1.75} />
          )}
          ดึงข้อมูลล่าสุดมาใช้
        </button>
        {isConflict && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleForcePush()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 11px',
              borderRadius: 7,
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#0F172A',
              fontSize: 12,
              fontWeight: 600,
              cursor: busy ? 'wait' : 'pointer',
            }}
          >
            {busy === 'push' ? (
              <Loader2 size={13} strokeWidth={1.75} className="spin" />
            ) : (
              <CloudUpload size={13} strokeWidth={1.75} />
            )}
            ส่งของเครื่องนี้ทับ Cloud
          </button>
        )}
      </div>
    </div>
  );
}
