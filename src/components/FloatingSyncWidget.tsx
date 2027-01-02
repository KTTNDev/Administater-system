'use client';

import {useEffect, useRef, useState} from 'react';
import {usePathname} from 'next/navigation';
import {useDraggableFloatingPos} from '@/lib/use-draggable-floating';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderOpen,
  FolderSync,
  Loader2,
  Lock,
  Minimize2,
  Package,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import {openFolderInExplorer} from '@/lib/open-folder-client';
import {
  runBackgroundSync,
  useGlobalSyncStatus,
  type BackgroundSyncMode,
} from '@/lib/sync-status-store';

const DEFAULT_DOCS_FOLDER = 'G:\\My Drive\\เทศบาลตำบลฉลอง\\เอกสารสารบรรณ';

export function FloatingSyncWidget({placement = 'topbar'}: {placement?: 'topbar' | 'floating'}) {
  const pathname = usePathname();
  const sync = useGlobalSyncStatus();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [targetFolder, setTargetFolder] = useState(DEFAULT_DOCS_FOLDER);
  const [localError, setLocalError] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const isTopbar = placement === 'topbar';
  const syncDrag = useDraggableFloatingPos(wrapRef, {
    storageKey: 'sarabun-float-pos:sync-widget',
    fallbackWidth: 160,
    fallbackHeight: 40,
  });

  useEffect(() => {
    if (!open || !isTopbar) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, isTopbar]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const syncVp = () => setIsMobileViewport(mq.matches);
    syncVp();
    mq.addEventListener('change', syncVp);
    return () => mq.removeEventListener('change', syncVp);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/cases/mirror-backup', {cache: 'no-store'})
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!active || !d?.config?.targetFolder) return;
        setTargetFolder(d.config.targetFolder);
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/print') ||
    pathname?.startsWith('/m') ||
    pathname?.startsWith('/widget')
  ) {
    return null;
  }

  function handleStartSync(mode: BackgroundSyncMode) {
    setLocalError('');
    void runBackgroundSync(mode);
  }

  async function handleOpenFolder() {
    setLocalError('');
    const res = await openFolderInExplorer(targetFolder);
    if (!res.ok) setLocalError(res.error || 'เปิดโฟลเดอร์ไม่สำเร็จ');
  }

  const displayError = localError || sync.errorMsg;

  return (
    <div
      ref={wrapRef}
      className="no-print"
      style={
        isTopbar
          ? {
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
            }
          : {
              position: 'fixed',
              right: isMobileViewport ? 12 : 16,
              bottom: isMobileViewport ? 88 : 16,
              zIndex: 900,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 8,
              ...syncDrag.style,
            }
      }
    >
      {isTopbar && (
        <button
          type="button"
          className="topbar-compact-btn"
          aria-label="ซิงก์โฟลเดอร์กลาง"
          aria-expanded={open}
          title={
            sync.syncing
              ? `กำลังซิงก์ ${sync.stepIndex}/${sync.totalSteps} · ${sync.stepLabel}`
              : 'ซิงก์โฟลเดอร์กลาง'
          }
          onClick={() => setOpen(prev => !prev)}
          style={
            sync.syncing
              ? {
                  borderColor: '#1D4ED8',
                  background: '#EFF6FF',
                  color: '#1D4ED8',
                  fontVariantNumeric: 'tabular-nums',
                }
              : undefined
          }
        >
          {sync.syncing ? (
            <Loader2 size={14} strokeWidth={1.75} className="spin" />
          ) : (
            <FolderSync size={14} strokeWidth={1.75} />
          )}
          {sync.syncing ? (
            <span>{sync.stepIndex}/{sync.totalSteps}</span>
          ) : null}
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="ซิงก์ข้อมูลออกโฟลเดอร์กลาง"
          style={{
            ...(isTopbar
              ? {
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  zIndex: 1200,
                }
              : {}),
            width: 332,
            maxWidth: 'calc(100vw - 24px)',
            borderRadius: 14,
            background: 'var(--t-surface, #F2F4F7)',
            border: '1px solid var(--t-border-strong, #CBD5E1)',
            boxShadow: '0 14px 36px rgba(15, 23, 42, 0.18)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            onPointerDown={e => {
              if (isTopbar || (e.target as HTMLElement).closest('button')) return;
              syncDrag.dragHandlers.onPointerDown(e);
            }}
            onPointerMove={isTopbar ? undefined : syncDrag.dragHandlers.onPointerMove}
            onPointerUp={isTopbar ? undefined : syncDrag.dragHandlers.onPointerUp}
            onPointerCancel={isTopbar ? undefined : syncDrag.dragHandlers.onPointerCancel}
            title={isTopbar ? undefined : 'ลากเพื่อย้ายตำแหน่งหน้าต่างซิงก์'}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              cursor: isTopbar ? 'default' : syncDrag.dragging ? 'grabbing' : 'grab',
              userSelect: 'none',
            }}
          >
            <div style={{display: 'flex', alignItems: 'center', gap: 7}}>
              <FolderSync size={16} strokeWidth={1.75} color="var(--t-accent-strong, #05386B)" />
              <span style={{fontSize: 13.5, fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}>
                ซิงก์โฟลเดอร์กลาง
              </span>
            </div>
            <div style={{display: 'inline-flex', alignItems: 'center', gap: 2}}>
              {!isTopbar && (
                <button
                  type="button"
                  aria-label="ย่อปุ่มซิงก์"
                  title="ย่อเป็นไอคอนเล็ก"
                  onClick={() => {
                    setOpen(false);
                    setMinimized(true);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--t-muted, #64748B)',
                    cursor: 'pointer',
                    padding: 4,
                    borderRadius: 6,
                    display: 'inline-flex',
                  }}
                >
                  <Minimize2 size={14} strokeWidth={1.75} />
                </button>
              )}
              <button
                type="button"
                aria-label="ปิดหน้าต่างซิงก์"
                onClick={() => setOpen(false)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--t-muted, #64748B)',
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 6,
                  display: 'inline-flex',
                }}
              >
                <X size={15} strokeWidth={1.75} />
              </button>
            </div>
          </div>

          <div
            style={{
              fontSize: 11.5,
              color: 'var(--t-muted, #475569)',
              background: 'var(--t-surface, #FFFFFF)',
              border: '1px solid #D5DCE4',
              borderRadius: 8,
              padding: '6px 9px',
              wordBreak: 'break-all',
            }}
          >
            ปลายทาง: <code style={{color: 'var(--t-accent-strong, #05386B)'}}>{targetFolder}</code>
          </div>

          {sync.syncing && (
            <div
              role="status"
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--t-accent-soft-bg, #EFF6FF)',
                border: '1px solid #BFDBFE',
                color: '#1E3A8A',
                fontSize: 12,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 7,
              }}
            >
              <Lock size={13} strokeWidth={1.75} style={{flexShrink: 0, marginTop: 2}} />
              <span>
                กำลังซิงก์ขั้นตอน {sync.stepIndex}/{sync.totalSteps} ({sync.stepLabel}) · พับหน้าต่างไปทำงานอื่นต่อได้ (ล็อกปุ่มบันทึกชั่วคราวจนกว่าจะเสร็จ)
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={sync.syncing}
            onClick={() => handleStartSync('all')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: '9px 12px',
              borderRadius: 9,
              border: 'none',
              background: 'var(--t-primary-bg, #05386B)',
              color: 'var(--t-primary-text, #FFFFFF)',
              fontSize: 13,
              fontWeight: 700,
              cursor: sync.syncing ? 'wait' : 'pointer',
              opacity: sync.syncing ? 0.78 : 1,
            }}
          >
            {sync.syncing && sync.mode === 'all' ? (
              <Loader2 size={15} strokeWidth={1.75} className="spin" />
            ) : (
              <RefreshCw size={15} strokeWidth={1.75} />
            )}
            {sync.syncing && sync.mode === 'all'
              ? `กำลังซิงก์ ${sync.stepIndex}/${sync.totalSteps} · ${sync.stepLabel}...`
              : 'ซิงก์ทั้งหมดตอนนี้ (ครบทั้ง 7 ระบบ)'}
          </button>

          <div style={{display: 'flex', flexDirection: 'column', gap: 5}}>
            {([
              {mode: 'cases' as const, label: 'ซิงก์แฟ้มงานสารบรรณ', Icon: FolderKanban, color: 'var(--t-accent-strong, #1D4ED8)'},
              {mode: 'procurement' as const, label: 'ซิงก์จัดซื้อจัดจ้าง + ว 804/ว 119', Icon: FileSpreadsheet, color: '#0F766E'},
              {mode: 'plan-packs' as const, label: 'ซิงก์งานแผนพัฒนาท้องถิ่น (ผ.02/ผ.03)', Icon: ClipboardList, color: '#0369A1'},
              {mode: 'spending-plans' as const, label: 'ซิงก์แผนการใช้จ่ายเงินรวม รายไตรมาส', Icon: Wallet, color: '#0284C7'},
              {mode: 'documents' as const, label: 'ซิงก์เอกสารเดี่ยว (เอกสารของฉัน)', Icon: FileText, color: '#4338CA'},
              {mode: 'inventory' as const, label: 'ซิงก์รายงานครุภัณฑ์ (Excel 4 ชีต)', Icon: Package, color: 'var(--t-ok-text, #047857)'},
              {mode: 'db' as const, label: 'สำรองฐานข้อมูลลง Google Drive', Icon: DatabaseBackup, color: 'var(--t-accent-strong, #05386B)'},
            ]).map(({mode, label, Icon, color}) => (
              <button
                key={mode}
                type="button"
                disabled={sync.syncing}
                onClick={() => handleStartSync(mode)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--t-border, #CBD5E1)',
                  background: 'var(--t-surface-subtle, #FFFFFF)',
                  color: 'var(--t-ink, #1E293B)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: sync.syncing ? 'wait' : 'pointer',
                  textAlign: 'left',
                }}
              >
                {sync.syncing && sync.mode === mode ? (
                  <Loader2 size={14} strokeWidth={1.75} className="spin" />
                ) : (
                  <Icon size={14} strokeWidth={1.75} color={color} />
                )}
                <span>{label}</span>
              </button>
            ))}
          </div>

          {sync.statusLines.length > 0 && (
            <div
              role="status"
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--t-accent-soft-bg, #ECFDF5)',
                border: '1px solid #A7F3D0',
                color: 'var(--t-ok-text, #065F46)',
                fontSize: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {sync.statusLines.map((line, i) => (
                <div key={i} style={{display: 'flex', alignItems: 'flex-start', gap: 6}}>
                  <CheckCircle2 size={13} strokeWidth={1.75} style={{flexShrink: 0, marginTop: 2}} />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--t-danger-bg, #FEF2F2)',
                border: '1px solid #FECACA',
                color: 'var(--t-danger-text, #991B1B)',
                fontSize: 12,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
              }}
            >
              <AlertTriangle size={13} strokeWidth={1.75} style={{flexShrink: 0, marginTop: 2}} />
              <span>{displayError}</span>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingTop: 4,
              borderTop: '1px solid #D5DCE4',
            }}
          >
            <button
              type="button"
              onClick={handleOpenFolder}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                border: 'none',
                background: 'transparent',
                color: 'var(--t-accent-strong, #05386B)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                padding: '4px 2px',
              }}
            >
              <FolderOpen size={14} strokeWidth={1.75} />
              เปิดโฟลเดอร์ใน Explorer
            </button>
            {sync.lastSyncedAt && (
              <span style={{fontSize: 11, color: 'var(--t-muted, #64748B)', fontVariantNumeric: 'tabular-nums'}}>
                ล่าสุด {sync.lastSyncedAt} น.
              </span>
            )}
          </div>
        </div>
      )}

      {!isTopbar && (
        <button
          type="button"
          {...syncDrag.dragHandlers}
          onClick={() => {
            setMinimized(false);
            setOpen(prev => !prev);
          }}
          onDoubleClick={() => {
            syncDrag.resetPos();
          }}
          aria-expanded={open}
          title="ซิงก์แฟ้มงานและจัดซื้อจัดจ้างลงโฟลเดอร์กลาง (ลากเพื่อย้ายตำแหน่ง · ดับเบิลคลิกเพื่อรีเซ็ตกลับมุมขวาล่าง)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: minimized && !sync.syncing ? '9px' : '8px 13px',
            borderRadius: 999,
            border: `1px solid ${sync.syncing ? '#1D4ED8' : 'var(--t-primary-border, #05386B)'}`,
            background: sync.syncing ? '#1D4ED8' : 'var(--t-primary-bg, #05386B)',
            color: 'var(--t-primary-text, #FFFFFF)',
            fontSize: 12.5,
            fontWeight: 700,
            boxShadow: '0 8px 22px rgba(5, 56, 107, 0.25)',
            cursor: syncDrag.dragging ? 'grabbing' : 'grab',
            userSelect: 'none',
          }}
        >
          {sync.syncing ? (
            <Loader2 size={15} strokeWidth={1.75} className="spin" />
          ) : (
            <FolderSync size={15} strokeWidth={1.75} />
          )}
          {(!minimized || sync.syncing) && (
            <span style={{fontVariantNumeric: 'tabular-nums'}}>
              {sync.syncing
                ? `กำลังซิงก์ ${sync.stepIndex}/${sync.totalSteps} · ${sync.stepLabel}`
                : 'ซิงก์โฟลเดอร์'}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
