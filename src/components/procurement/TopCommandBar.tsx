import type {ReactNode} from 'react';
import {ArrowLeft, CalendarPlus, Copy, Database, Download, MoreHorizontal, RefreshCw, Save, Undo2} from 'lucide-react';
import {WorkspaceTopbarPortal} from '@/components/ui/WorkspaceTopbarPortal';
import {CORE_DOC_IDS} from '@/lib/procurement/core/document-ids';

export function TopCommandBar({
  procurementType,
  title,
  mode,
  saving,
  dirty,
  busy,
  locked = false,
  canDownloadSingleWord = true,
  linkedCount,
  extraControls,
  onSyncDrafts,
  onClone,
  onCloneNextMonth,
  onPdf,
  onWord,
  onArchiveLocal,
  onBack,
  onUndo,
  canUndo,
  onSave,
  onMaster,
}: {
  procurementType: 'BUY' | 'HIRE' | 'RENT';
  title: string;
  mode: string;
  saving: boolean;
  dirty: boolean;
  busy: boolean;
  locked?: boolean;
  canDownloadSingleWord?: boolean;
  linkedCount?: number;
  extraControls?: ReactNode;
  onSyncDrafts?: () => void;
  onClone: () => void;
  onCloneNextMonth?: () => void;
  onPdf: () => void;
  onWord: (single: boolean) => void;
  onArchiveLocal?: () => void;
  onBack: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onSave: () => void;
  onMaster: () => void;
}) {
  const hire = procurementType === 'HIRE',
    rent = procurementType === 'RENT';
  return (
    <WorkspaceTopbarPortal hideModuleTitle>
      <div className="pw-command-topbar" style={{display: 'flex', alignItems: 'center', gap: 7, width: '100%', minWidth: 0}}>
        <button
          type="button"
          className="topbar-compact-btn"
          onClick={onBack}
          disabled={busy}
          title="กลับรายการงานจัดซื้อจัดจ้าง"
          aria-label="กลับรายการงานจัดซื้อจัดจ้าง"
          style={{flexShrink: 0, padding: '4px 7px'}}
        >
          <ArrowLeft size={14} strokeWidth={1.75} />
        </button>

        <div style={{display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: '1 1 0', overflow: 'hidden'}}>
          <span
            className={`pw-type-badge ${hire ? 'pw-type-hire' : rent ? 'pw-type-rent' : 'pw-type-buy'}`}
            style={{flexShrink: 0, fontSize: 11, padding: '2px 7px'}}
          >
            {hire ? 'จัดจ้าง' : rent ? 'เช่า' : 'จัดซื้อ'}
          </span>
          <h1
            title={title || (hire ? 'งานจัดจ้างใหม่' : rent ? 'งานเช่าใหม่' : 'งานจัดซื้อใหม่')}
            style={{
              margin: 0,
              fontSize: 13.5,
              fontWeight: 700,
              lineHeight: 1.3,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0,
              color: 'var(--t-ink, #0F172A)',
            }}
          >
            {title || (hire ? 'งานจัดจ้างใหม่' : rent ? 'งานเช่าใหม่' : 'งานจัดซื้อใหม่')}
          </h1>
          <span
            data-testid="workflow-badge"
            title={`${mode}${typeof linkedCount === 'number' ? ` · ร่างแล้ว ${linkedCount}/${CORE_DOC_IDS.length}` : ''}`}
            style={{
              flexShrink: 0,
              fontSize: 11,
              color: 'var(--t-muted, #64748B)',
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {typeof linkedCount === 'number' ? `${linkedCount}/${CORE_DOC_IDS.length}` : mode}
          </span>
        </div>

        <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0}}>
          <span
            role="status"
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              color: locked ? '#B45309' : dirty ? '#B45309' : 'var(--t-muted, #64748B)',
              whiteSpace: 'nowrap',
            }}
          >
            {locked ? 'ล็อคอยู่' : saving ? 'บันทึก…' : dirty ? 'ยังไม่บันทึก' : 'บันทึกแล้ว'}
          </span>

          <button
            type="button"
            className="topbar-compact-btn is-primary"
            onClick={onSave}
            disabled={busy || locked}
            title="บันทึกและอัปเดตเอกสาร (Ctrl+S)"
          >
            <Save size={13.5} strokeWidth={1.75} />
            <span>บันทึก</span>
          </button>

          <details style={{position: 'relative', display: 'inline-flex', alignItems: 'center'}}>
            <summary
              className="topbar-compact-btn"
              style={{listStyle: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, height: 30}}
            >
              <Download size={13.5} strokeWidth={1.75} />
              <span>ส่งออก</span>
            </summary>
            <div style={{position: 'absolute', right: 0, top: 'calc(100% + 6px)', minWidth: 210, zIndex: 1200, background: 'var(--t-surface, #FFFFFF)', border: '1px solid var(--t-border-strong, #CBD5E1)', borderRadius: 10, boxShadow: '0 10px 28px rgba(15,23,42,0.14)', padding: 5, display: 'grid', gap: 2}}>
              <button
                type="button"
                disabled={busy}
                style={{textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onPdf();
                }}
              >
                ส่งออก PDF พร้อมพิมพ์
              </button>
              <button
                type="button"
                disabled={busy}
                style={{textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onWord(false);
                }}
              >
                Word ทั้งชุด (.zip รวมไฟล์แนบ)
              </button>
              <button
                type="button"
                disabled={busy || !canDownloadSingleWord}
                title={!canDownloadSingleWord ? 'เลือกฉบับที่ระบบสร้างเพื่อโหลด Word' : undefined}
                style={{textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onWord(true);
                }}
              >
                Word เฉพาะฉบับนี้ (.docx)
              </button>
              {onArchiveLocal && (
                <button
                  type="button"
                  disabled={busy}
                  style={{textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    onArchiveLocal();
                  }}
                >
                  จัดเก็บ Word ลงโฟลเดอร์เครื่อง
                </button>
              )}
            </div>
          </details>

          {extraControls}

          <details style={{position: 'relative', display: 'inline-flex', alignItems: 'center'}}>
            <summary
              className="topbar-compact-btn"
              aria-label="คำสั่งเพิ่มเติม"
              title="คำสั่งเพิ่มเติม"
              style={{listStyle: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 30, padding: '0 7px'}}
            >
              <MoreHorizontal size={14} strokeWidth={1.75} />
            </summary>
            <div style={{position: 'absolute', right: 0, top: 'calc(100% + 6px)', minWidth: 196, zIndex: 1200, background: 'var(--t-surface, #FFFFFF)', border: '1px solid var(--t-border-strong, #CBD5E1)', borderRadius: 10, boxShadow: '0 10px 28px rgba(15,23,42,0.14)', padding: 5, display: 'grid', gap: 2}}>
              {onSyncDrafts && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    onSyncDrafts();
                  }}
                  style={{display: 'inline-flex', alignItems: 'center', gap: 6, textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                >
                  <RefreshCw size={13} strokeWidth={1.75} />
                  <span>อัปเดตชุดร่าง ({linkedCount ?? 0}/{CORE_DOC_IDS.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onMaster();
                }}
                style={{display: 'inline-flex', alignItems: 'center', gap: 6, textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
              >
                <Database size={13} strokeWidth={1.75} />
                <span>ข้อมูลหลัก (ร้านค้า/บุคลากร)</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onClone();
                }}
                style={{display: 'inline-flex', alignItems: 'center', gap: 6, textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
              >
                <Copy size={13} strokeWidth={1.75} />
                <span>คัดลอกงาน</span>
              </button>
              {onCloneNextMonth && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    onCloneNextMonth();
                  }}
                  style={{display: 'inline-flex', alignItems: 'center', gap: 6, textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
                >
                  <CalendarPlus size={13} strokeWidth={1.75} />
                  <span>สร้างงวดเบิกเดือนถัดไป</span>
                </button>
              )}
              <button
                type="button"
                disabled={!canUndo || busy || locked}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  onUndo();
                }}
                style={{display: 'inline-flex', alignItems: 'center', gap: 6, textAlign: 'left', border: 'none', background: 'transparent', padding: '6px 9px', fontSize: 12, borderRadius: 6, cursor: 'pointer'}}
              >
                <Undo2 size={13} strokeWidth={1.75} />
                <span>ย้อนการแก้ไข</span>
              </button>
            </div>
          </details>
        </div>
      </div>
    </WorkspaceTopbarPortal>
  );
}
