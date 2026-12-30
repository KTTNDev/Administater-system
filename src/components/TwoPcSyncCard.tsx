'use client';

import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  FolderOpen,
  History,
  Laptop,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react';
import type {TwoPcSyncStatus} from '@/lib/two-pc-sync';
import {openFolderInExplorer} from '@/lib/open-folder-client';

function fmtDateTime(iso?: string): string {
  if (!iso) return '—';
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

function fmtSize(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TwoPcSyncCard() {
  const [status, setStatus] = useState<TwoPcSyncStatus | null>(null);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [syncFolder, setSyncFolder] = useState('');
  const [autoPushOnExit, setAutoPushOnExit] = useState(true);
  const [busy, setBusy] = useState<'load' | 'save' | 'push' | 'pull' | null>('load');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setBusy('load');
    setError('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {cache: 'no-store'});
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดสถานะไม่สำเร็จ');
      const data = json as TwoPcSyncStatus;
      setStatus(data);
      setDeviceLabel(data.config.deviceLabel);
      setSyncFolder(data.config.syncFolder);
      setAutoPushOnExit(data.config.autoPushOnExit);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดสถานะไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveConfig() {
    setBusy('save');
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'saveConfig',
          deviceLabel: deviceLabel.trim() || 'เครื่องนี้',
          syncFolder: syncFolder.trim(),
          autoPushOnExit,
          keepHistory: 10,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
      setStatus(json as TwoPcSyncStatus);
      setMessage(json.message || 'บันทึกการตั้งค่าแล้ว');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  }

  async function push(force = false) {
    setBusy('push');
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'push', force}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ส่งข้อมูลขึ้น Cloud ไม่สำเร็จ');
      setStatus(json as TwoPcSyncStatus);
      setMessage(json.message || 'ส่งข้อมูลขึ้น Cloud เรียบร้อยแล้ว');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งข้อมูลขึ้น Cloud ไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  }

  async function pull(historyFile?: string) {
    setBusy('pull');
    setError('');
    setMessage('');
    try {
      const res = await fetch('/api/settings/two-pc-sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'pull', historyFile}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ดึงข้อมูลจาก Cloud ไม่สำเร็จ');
      setMessage(json.message || 'ดึงข้อมูลเรียบร้อย กำลังรีเฟรชหน้า…');
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ดึงข้อมูลจาก Cloud ไม่สำเร็จ');
      setBusy(null);
    }
  }

  const badge = (() => {
    switch (status?.state) {
      case 'UP_TO_DATE':
        return {label: 'ตรงกับ Cloud ล่าสุด', dot: '#16A34A', bg: '#DCFCE7', text: '#166534'};
      case 'LOCAL_AHEAD':
        return {label: 'เครื่องนี้มีข้อมูลใหม่กว่า (รอส่งขึ้น Cloud)', dot: '#2563EB', bg: '#DBEAFE', text: '#1E40AF'};
      case 'CLOUD_NEWER':
        return {label: 'มีข้อมูลใหม่กว่าบน Cloud (พร้อมดึงมาใช้)', dot: '#087C68', bg: '#D1FAE5', text: '#065F46'};
      case 'CONFLICT':
        return {label: 'มีการแก้ไขทั้ง 2 เครื่อง (เลือกต้นฉบับ)', dot: '#D97706', bg: '#FEF3C7', text: '#92400E'};
      case 'CLOUD_EMPTY':
        return {label: 'ยังไม่มีข้อมูลบน Cloud (กดส่งครั้งแรก)', dot: '#64748B', bg: '#F1F5F9', text: '#334155'};
      case 'FOLDER_UNAVAILABLE':
        return {label: 'ไม่พบไดรฟ์ Google Drive', dot: '#DC2626', bg: '#FEE2E2', text: '#991B1B'};
      default:
        return {label: 'ยังไม่ตั้งค่า', dot: '#94A3B8', bg: '#F1F5F9', text: '#475569'};
    }
  })();

  return (
    <section
      style={{
        border: '1px solid var(--t-border-strong, #CBD5E1)',
        borderRadius: 12,
        padding: 16,
        background: 'var(--t-surface, #F2F4F7)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        marginBottom: 14,
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          <Laptop size={18} strokeWidth={1.75} color="#087C68" />
          <strong style={{fontSize: 15}}>ซิงก์งานข้าม 2 เครื่อง (Google Drive Sync)</strong>
        </div>
        <div style={{display: 'inline-flex', alignItems: 'center', gap: 8}}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              background: badge.bg,
              color: badge.text,
            }}
          >
            <span style={{width: 6, height: 6, borderRadius: 999, background: badge.dot}} />
            {badge.label}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy !== null}
            title="เช็คสถานะล่าสุด"
            style={{display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 9px', borderRadius: 7, fontSize: 12}}
          >
            <RefreshCw size={13} strokeWidth={1.75} />
            เช็คสถานะ
          </button>
        </div>
      </div>

      {status && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 10,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 9,
              background: 'var(--t-canvas, #E6EBF0)',
              border: '1px solid var(--t-border, #D8E0E8)',
              fontSize: 12.5,
            }}
          >
            <div style={{fontWeight: 700, marginBottom: 4}}>เครื่องนี้ ({status.config.deviceLabel})</div>
            <div>
              {status.local.stats.documents} เอกสาร · {status.local.stats.procurementCases} งานจัดซื้อ ·{' '}
              {fmtSize(status.local.dbBytes)}
            </div>
            <div style={{fontSize: 11.5, color: 'var(--t-muted, #64748B)', marginTop: 2}}>
              แก้ไขล่าสุด: {fmtDateTime(status.local.dbMtimeIso)}
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: 9,
              background: 'var(--t-canvas, #E6EBF0)',
              border: '1px solid var(--t-border, #D8E0E8)',
              fontSize: 12.5,
            }}
          >
            <div style={{fontWeight: 700, marginBottom: 4}}>
              บน Cloud {status.cloud ? `(จาก ${status.cloud.deviceLabel})` : ''}
            </div>
            {status.cloud ? (
              <>
                <div>
                  {status.cloud.stats.documents} เอกสาร · {status.cloud.stats.procurementCases} งานจัดซื้อ ·{' '}
                  {fmtSize(status.cloud.dbBytes)}
                </div>
                <div style={{fontSize: 11.5, color: 'var(--t-muted, #64748B)', marginTop: 2}}>
                  ส่งขึ้นเมื่อ: {fmtDateTime(status.cloud.pushedAt)}
                </div>
              </>
            ) : (
              <div style={{color: 'var(--t-muted, #64748B)'}}>ยังไม่มีไฟล์ซิงก์บน Cloud</div>
            )}
          </div>
        </div>
      )}

      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center'}}>
        <button
          type="button"
          disabled={busy !== null || !status?.folderAvailable}
          onClick={() => void push(status?.state === 'CONFLICT')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid #087C68',
            background: '#087C68',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: 13,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          {busy === 'push' ? <Loader2 size={14} className="spin" /> : <CloudUpload size={14} strokeWidth={1.75} />}
          {status?.state === 'CONFLICT' ? 'ส่งของเครื่องนี้ทับ Cloud' : 'ส่งงานขึ้น Cloud ตอนนี้'}
        </button>

        <button
          type="button"
          disabled={busy !== null || !status?.cloud}
          onClick={() => void pull()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid var(--t-border-strong, #CBD5E1)',
            background: '#FFFFFF',
            color: '#0F172A',
            fontWeight: 700,
            fontSize: 13,
            cursor: busy ? 'wait' : 'pointer',
          }}
        >
          {busy === 'pull' ? <Loader2 size={14} className="spin" /> : <CloudDownload size={14} strokeWidth={1.75} />}
          ดึงข้อมูลล่าสุดจาก Cloud
        </button>

        {syncFolder && (
          <button
            type="button"
            onClick={() => void openFolderInExplorer(syncFolder)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '7px 11px',
              borderRadius: 8,
              fontSize: 12.5,
            }}
          >
            <FolderOpen size={14} strokeWidth={1.75} />
            เปิดโฟลเดอร์ซิงก์
          </button>
        )}
      </div>

      {message && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12.5,
            color: '#065F46',
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={14} strokeWidth={2} />
          {message}
        </div>
      )}

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12.5,
            color: '#B91C1C',
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={14} strokeWidth={2} />
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
          paddingTop: 10,
          borderTop: '1px solid var(--t-border, #D8E0E8)',
        }}
      >
        <label style={{display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5}}>
          <span style={{fontWeight: 600}}>ชื่อเรียกเครื่องนี้ (เช่น เครื่องบ้าน / เครื่องที่ทำงาน)</span>
          <input
            type="text"
            value={deviceLabel}
            onChange={e => setDeviceLabel(e.target.value)}
            placeholder="เช่น เครื่องบ้าน (หลัก)"
            style={{padding: '7px 10px', borderRadius: 7, border: '1px solid var(--t-border-strong, #CBD5E1)'}}
          />
        </label>

        <label style={{display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5}}>
          <span style={{fontWeight: 600}}>โฟลเดอร์ซิงก์กลางบน Google Drive</span>
          <input
            type="text"
            value={syncFolder}
            onChange={e => setSyncFolder(e.target.value)}
            placeholder={status?.suggestedFolder || 'G:\\My Drive\\เทศบาลตำบลฉลอง\\WorkWorkWork-Sync'}
            style={{padding: '7px 10px', borderRadius: 7, border: '1px solid var(--t-border-strong, #CBD5E1)'}}
          />
        </label>
      </div>

      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'}}>
        <label style={{display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, cursor: 'pointer'}}>
          <input
            type="checkbox"
            checked={autoPushOnExit}
            onChange={e => setAutoPushOnExit(e.target.checked)}
          />
          <span>ส่งข้อมูลขึ้น Cloud อัตโนมัติทุกครั้งที่ปิดโปรแกรม (แนะนำ)</span>
        </label>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void saveConfig()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '6px 12px',
            borderRadius: 7,
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          {busy === 'save' ? <Loader2 size={13} className="spin" /> : <Save size={13} strokeWidth={1.75} />}
          บันทึกการตั้งค่า
        </button>
      </div>

      {status && status.history.length > 0 && (
        <details style={{paddingTop: 6, borderTop: '1px solid var(--t-border, #D8E0E8)'}}>
          <summary style={{cursor: 'pointer', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6}}>
            <History size={13} strokeWidth={1.75} />
            ประวัติไฟล์ซิงก์ย้อนหลัง ({status.history.length} รายการ)
          </summary>
          <div style={{display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8}}>
            {status.history.map(item => (
              <div
                key={item.fileName}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 8px',
                  borderRadius: 7,
                  background: 'var(--t-canvas, #E6EBF0)',
                  fontSize: 12,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                  {item.fileName} ({fmtSize(item.bytes)})
                </span>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void pull(item.fileName)}
                  style={{padding: '3px 8px', borderRadius: 6, fontSize: 11.5, flex: 'none'}}
                >
                  ย้อนกลับรุ่นนี้
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
