'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  FolderPlus,
  FolderSync,
  LayoutGrid,
  List,
  LoaderCircle,
  PanelRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {SavedDraft} from '@/lib/document';
import {WorkspaceTopbarPortal} from '@/components/ui/WorkspaceTopbarPortal';
import '@/components/cases/cases-explorer.css';
import {
  formatBudgetCell,
  parseBudgetCell,
  planActionLabel,
  planChangeBannerPrefix,
  type PlanActionMode,
  type PlanFormKind,
  type PlanRowData,
} from '@/lib/plan-defaults';
import {
  ALL_WORK_PLANS,
  CHALONG_STRATEGIES,
  NATIONAL_STRATEGIES,
  NESDP13_MILESTONES,
  OFFICIAL_LAO_WORK_PLANS,
  P03_ASSET_CATEGORIES,
  P03_STRATEGIES,
  PHUKET_LOCAL_STRATEGIES,
  PHUKET_PROVINCE_STRATEGIES,
  SDG_GOALS,
  matchChalongStrategy,
  matchLocalProvinceId,
  matchNationalId,
  matchNesdpId,
  matchP03AssetCategory,
  matchProvinceId,
} from '@/lib/plan-strategies';
import {
  createDefaultPlanPack,
  createPlanPackItem,
  planPackRegulationSummary,
  planPackTotalBudget,
  type PlanPackInput,
  type PlanPackItemInput,
  type StoredPlanPack,
} from '@/lib/plan-packs/schema';
import {procurementFetch, procurementJson} from '@/lib/procurement/storage/client-request';
import {useSaveShortcut} from '@/lib/save-shortcut';
import {isBackgroundSyncRunning, runBackgroundSync} from '@/lib/sync-status-store';
import {WorkspaceLoading} from '../workspace-loading';
import {SafeDeleteDialog} from '../ui/SafeDeleteDialog';
import {BackgroundActivityPill} from '../ui/BackgroundActivityPill';

interface CoreBindingClient {
  id: string;
  pack_id: string;
  doc_role: 'memo' | 'form';
  draft_id: string;
  source_version: number;
  synced_at: string;
  draft: SavedDraft | null;
}

interface PackRowWithBindings {
  pack: StoredPlanPack;
  bindings: CoreBindingClient[];
}

interface Props {
  organization: string;
  department: string;
  phone: string;
  requestedPack?: {packId: string; docRole?: 'memo' | 'form'} | null;
  onRequestedPackHandled?: () => void;
  onDirty?: (dirty: boolean) => void;
  onBusy?: (busy: boolean) => void;
  onOpenDocument: (draft: SavedDraft) => boolean | void;
  onOpenCaseFolder?: (folderId: string) => void;
  onDraftsChanged?: (drafts: SavedDraft[]) => void;
}

const cardStyle: React.CSSProperties = {
  background: 'var(--t-canvas, #F2F4F7)',
  border: '1px solid #CBD5E1',
  borderRadius: 12,
  padding: 14,
};

const pillBtn = (active: boolean): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '6px 12px',
  borderRadius: 8,
  border: `1px solid ${active ? 'var(--t-primary-border, #05386B)' : 'var(--t-border-strong, #CBD5E1)'}`,
  background: active ? 'var(--t-primary-bg, #05386B)' : 'var(--t-secondary-bg, #FFFFFF)',
  color: active ? 'var(--t-primary-text, #FFFFFF)' : 'var(--t-ink, #1E293B)',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid #CBD5E1',
  background: 'var(--t-surface, #FFFFFF)',
  fontSize: 13.5,
  color: 'var(--t-ink, #0F172A)',
};

const labelStyle: React.CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 12.5,
  fontWeight: 600,
  color: 'var(--t-ink, #334155)',
};

const FUNDING_PRESETS = [
  'งบประมาณรายจ่ายประจำปี 2570',
  'งบประมาณรายจ่ายประจำปี 2569',
  'งบประมาณรายจ่ายเพิ่มเติม',
  'เงินสะสม',
  'เงินอุดหนุนเฉพาะกิจ',
];

function fmtDateThaiShort(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '-';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${d} ${months[m - 1]} ${y + 543}`;
}

export function PlanPacksWorkspace({
  organization,
  department,
  phone,
  requestedPack,
  onRequestedPackHandled,
  onDirty,
  onBusy,
  onOpenDocument,
  onOpenCaseFolder,
  onDraftsChanged,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PackRowWithBindings[]>([]);
  const [modeFilter, setModeFilter] = useState<'all' | PlanActionMode>('all');
  const [formFilter, setFormFilter] = useState<'all' | PlanFormKind>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);

  // Editor state
  const [activePack, setActivePack] = useState<StoredPlanPack | null>(null);
  const [activeBindings, setActiveBindings] = useState<CoreBindingClient[]>([]);
  const [baselineJson, setBaselineJson] = useState('');
  const [showAllOptions, setShowAllOptions] = useState(false);

  const [busy, setBusy] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StoredPlanPack | null>(null);

  const dirty = useMemo(
    () => (activePack ? JSON.stringify(activePack.packInput) !== baselineJson : false),
    [activePack, baselineJson],
  );

  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

  useEffect(() => {
    onBusy?.(busy || exportingKey !== null);
  }, [busy, exportingKey, onBusy]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await procurementJson<{packs: PackRowWithBindings[]}>(
        '/api/plan-packs',
        {cache: 'no-store'},
        'โหลดรายการงานแผนพัฒนาท้องถิ่นไม่สำเร็จ',
      );
      setRows(data.packs || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Handle return from Core Editor
  useEffect(() => {
    if (!requestedPack || loading) return;
    const found = rows.find(r => r.pack.packInput.id === requestedPack.packId);
    if (found) {
      setActivePack(structuredClone(found.pack));
      setActiveBindings(found.bindings);
      setBaselineJson(JSON.stringify(found.pack.packInput));
    }
    onRequestedPackHandled?.();
  }, [requestedPack, loading, rows, onRequestedPackHandled]);

  function openPack(row: PackRowWithBindings) {
    setActivePack(structuredClone(row.pack));
    setActiveBindings(row.bindings);
    setBaselineJson(JSON.stringify(row.pack.packInput));
    setNotice('');
    setError('');
  }

  function startNewPack(formKind: PlanFormKind = 'p03', actionMode: PlanActionMode = 'add') {
    const id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `planpack-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const fresh = createDefaultPlanPack(id, {organization, department, phone});
    const badge = formKind === 'p03' ? 'แบบ ผ.03' : 'แบบ ผ.02';
    const act = planActionLabel(actionMode);
    fresh.packInput.formKind = formKind;
    fresh.packInput.actionMode = actionMode;
    fresh.packInput.title = `${act}${formKind === 'p03' ? 'บัญชีครุภัณฑ์' : 'โครงการพัฒนา'} (${badge}) ครั้งที่ 1/2570`;
    fresh.packInput.items = [createPlanPackItem(formKind, fresh.packInput.department, actionMode)];
    setActivePack(fresh);
    setActiveBindings([]);
    setBaselineJson('');
    setNotice('');
    setError('');
  }

  function patchInput(patch: Partial<PlanPackInput>) {
    setActivePack(prev => (prev ? {...prev, packInput: {...prev.packInput, ...patch}} : prev));
  }

  const persistPack = useCallback(async (silent = false): Promise<StoredPlanPack | null> => {
    if (!activePack) return null;
    if (isBackgroundSyncRunning()) {
      setError('กำลังซิงก์โฟลเดอร์อยู่ กรุณารอซิงก์เสร็จก่อนบันทึกครับ');
      return null;
    }
    setBusy(true);
    setError('');
    if (!silent) setNotice('');
    try {
      const isExisting = rows.some(r => r.pack.packInput.id === activePack.packInput.id);
      const res = await procurementJson<{pack: StoredPlanPack; bindings: CoreBindingClient[]}>(
        '/api/plan-packs',
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            pack: activePack,
            expectedVersion: isExisting ? activePack.version : undefined,
          }),
        },
        'บันทึกชุดงานไม่สำเร็จ',
      );
      setActivePack(res.pack);
      setActiveBindings(res.bindings);
      setBaselineJson(JSON.stringify(res.pack.packInput));
      setRows(prev => [
        {pack: res.pack, bindings: res.bindings},
        ...prev.filter(r => r.pack.packInput.id !== res.pack.packInput.id),
      ]);
      if (!silent) setNotice('บันทึกชุดงานแผนพัฒนาท้องถิ่นเรียบร้อยแล้ว');
      return res.pack;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
      return null;
    } finally {
      setBusy(false);
    }
  }, [activePack, rows]);

  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => {
    void persistPack(false);
  };
  useSaveShortcut(() => saveRef.current(), activePack !== null && !busy);

  async function handleGenerateOrSync(mode: 'create' | 'sync') {
    if (!activePack) return;
    if (isBackgroundSyncRunning()) {
      setError('กำลังซิงก์โฟลเดอร์อยู่ กรุณารอซิงก์เสร็จก่อนครับ');
      return;
    }
    setError('');
    setNotice('');
    let current = activePack;
    const isExisting = rows.some(r => r.pack.packInput.id === activePack.packInput.id);
    if (!isExisting || dirty) {
      const saved = await persistPack(true);
      if (!saved) return;
      current = saved;
    }

    setBusy(true);
    try {
      const bindings = await procurementJson<CoreBindingClient[]>(
        '/api/plan-packs/core-drafts',
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            packId: current.packInput.id,
            packVersion: current.version,
            mode,
          }),
        },
        'สร้างเอกสารชุด 2 ฉบับไม่สำเร็จ',
      );
      setActiveBindings(bindings);
      setRows(prev =>
        prev.map(r =>
          r.pack.packInput.id === current.packInput.id ? {...r, bindings} : r,
        ),
      );
      const savedDrafts = bindings.map(b => b.draft).filter((d): d is SavedDraft => Boolean(d));
      if (savedDrafts.length) onDraftsChanged?.(savedDrafts);
      setNotice(
        mode === 'sync'
          ? 'ซิงก์อัปเดตเอกสารทั้ง 2 ฉบับ (บันทึกข้อความ + แบบ ผ.02/ผ.03) ให้ตรงกันเรียบร้อยแล้ว'
          : 'สร้างเอกสารครบ 2 ฉบับ (บันทึกข้อความ + แบบ ผ.02/ผ.03) เรียบร้อยแล้ว — เปิดแก้ไขหรือส่งออก PDF/Word ได้ทันที',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างเอกสารไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkCaseFolder() {
    if (!activePack) return;
    let current = activePack;
    const isExisting = rows.some(r => r.pack.packInput.id === activePack.packInput.id);
    if (!isExisting || dirty) {
      const saved = await persistPack(true);
      if (!saved) return;
      current = saved;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await procurementJson<{
        ok: boolean;
        folderId: string;
        alreadyLinked: boolean;
        pack: StoredPlanPack;
      }>(
        '/api/plan-packs/link-case',
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({packId: current.packInput.id}),
        },
        'สร้างแฟ้มงานสารบรรณไม่สำเร็จ',
      );
      setActivePack(res.pack);
      setBaselineJson(JSON.stringify(res.pack.packInput));
      setRows(prev =>
        prev.map(r =>
          r.pack.packInput.id === res.pack.packInput.id ? {...r, pack: res.pack} : r,
        ),
      );
      setNotice(
        res.alreadyLinked
          ? 'ชุดงานนี้เชื่อมกับแฟ้มงานสารบรรณอยู่แล้ว'
          : 'สร้างแฟ้มงานสารบรรณพร้อมแนบเอกสาร 2 ฉบับเรียบร้อยแล้ว',
      );
      if (onOpenCaseFolder && !res.alreadyLinked) {
        onOpenCaseFolder(res.folderId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งเข้าแฟ้มงานไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleExportDraft(draft: SavedDraft, format: 'pdf' | 'word') {
    const key = `${draft.id}:${format}`;
    setExportingKey(key);
    setError('');
    try {
      const res = await procurementFetch(`/api/documents/${draft.id}/${format}`, {}, 120000);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'ส่งออกเอกสารไม่สำเร็จ');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${draft.subject || 'เอกสารแผนพัฒนา'}.${format === 'word' ? 'docx' : 'pdf'}`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งออกเอกสารไม่สำเร็จ');
    } finally {
      setExportingKey(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.packInput.id;
    setDeleteTarget(null);
    setBusy(true);
    setError('');
    try {
      await procurementJson<{ok: boolean}>(
        `/api/plan-packs?id=${encodeURIComponent(id)}`,
        {method: 'DELETE'},
        'ลบชุดงานไม่สำเร็จ',
      );
      setRows(prev => prev.filter(r => r.pack.packInput.id !== id));
      if (activePack?.packInput.id === id) {
        setActivePack(null);
        setActiveBindings([]);
      }
      setNotice('ลบชุดงานแผนพัฒนาท้องถิ่นเรียบร้อยแล้ว');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ลบชุดงานไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (modeFilter !== 'all' && r.pack.packInput.actionMode !== modeFilter) return false;
      if (q) {
        const p = r.pack.packInput;
        const hay = [p.title, p.roundNo, p.department, ...p.items.map(i => i.current.name)]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, modeFilter, search]);

  if (loading) {
    return (
      <main className="page-main workspace-page" style={{padding: 18}}>
        <WorkspaceLoading />
      </main>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* LIST VIEW (3-Pane Drive / Explorer UI)                                   */
  /* ------------------------------------------------------------------------ */
  if (!activePack) {
    const visiblePacks = filteredList.filter(r => formFilter === 'all' || r.pack.packInput.formKind === formFilter);
    const selectedRow =
      (selectedPackId ? visiblePacks.find(r => r.pack.packInput.id === selectedPackId) : null) ??
      visiblePacks[0] ??
      null;
    const p02Count = rows.filter(r => r.pack.packInput.formKind === 'p02').length;
    const p03Count = rows.filter(r => r.pack.packInput.formKind === 'p03').length;
    const addCount = rows.filter(r => r.pack.packInput.actionMode === 'add').length;
    const changeCount = rows.filter(r => r.pack.packInput.actionMode === 'change').length;
    const editCount = rows.filter(r => r.pack.packInput.actionMode === 'edit').length;
    const hasFilter = modeFilter !== 'all' || formFilter !== 'all' || !!search.trim();
    const clearPackFilters = () => {
      setModeFilter('all');
      setFormFilter('all');
      setSearch('');
    };

    return (
      <div className="cfe-root">
        <SafeDeleteDialog
          open={!!deleteTarget}
          title="ยืนยันการลบชุดงานแผนพัฒนาท้องถิ่น"
          itemName={deleteTarget?.packInput.title || 'ชุดงาน'}
          description="จะลบข้อมูลชุดงานนี้ (ร่างเอกสารที่สร้างไว้แล้วใน 'เอกสารของฉัน' จะยังคงอยู่)"
          confirmLabel="ลบชุดงาน"
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />

        <WorkspaceTopbarPortal hideModuleTitle>
          <div className="cfe-topbar-bar">
            <div className="cfe-breadcrumb" role="navigation" aria-label="เส้นทางงานแผนพัฒนาท้องถิ่น">
              <button
                type="button"
                className={`cfe-crumb-btn${!hasFilter ? ' is-current' : ''}`}
                onClick={clearPackFilters}
              >
                <ClipboardList size={14} strokeWidth={1.75} />
                <span>แผนพัฒนาท้องถิ่น</span>
              </button>
              {formFilter !== 'all' && (
                <>
                  <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                  <span className="cfe-crumb-btn is-current">
                    {formFilter === 'p03' ? 'แบบ ผ.03 (ครุภัณฑ์)' : 'แบบ ผ.02 (โครงการ)'}
                  </span>
                </>
              )}
              {modeFilter !== 'all' && (
                <>
                  <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                  <span className="cfe-crumb-btn is-current">{planActionLabel(modeFilter)}</span>
                </>
              )}
            </div>

            <div className="cfe-topbar-actions">
              <button type="button" className="cfe-btn-ghost" onClick={() => startNewPack('p02', 'add')}>
                <Plus size={13} strokeWidth={2} />
                <span>ผ.02 โครงการ</span>
              </button>
              <button type="button" className="cfe-btn-primary" onClick={() => startNewPack('p03', 'add')}>
                <Plus size={13} strokeWidth={2} />
                <span>ผ.03 ครุภัณฑ์</span>
              </button>

              <div className="cfe-view-toggle" role="group" aria-label="รูปแบบการแสดงผล">
                <button
                  type="button"
                  className={viewMode === 'grid' ? 'is-active' : ''}
                  title="มุมมองโฟลเดอร์ (Grid)"
                  onClick={() => setViewMode('grid')}
                >
                  <LayoutGrid size={14} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className={viewMode === 'list' ? 'is-active' : ''}
                  title="มุมมองรายการ (List)"
                  onClick={() => setViewMode('list')}
                >
                  <List size={14} strokeWidth={1.75} />
                </button>
              </div>

              <button
                type="button"
                className={`cfe-icon-btn${inspectorOpen ? ' is-active' : ''}`}
                title="สลับแผงรายละเอียด"
                onClick={() => setInspectorOpen(v => !v)}
              >
                <PanelRight size={14} strokeWidth={1.75} />
              </button>

              <button
                type="button"
                className="cfe-icon-btn"
                title="ซิงก์ลงโฟลเดอร์กลาง"
                onClick={() => void runBackgroundSync('plan-packs')}
              >
                <FolderSync size={14} strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </WorkspaceTopbarPortal>

        {(error || notice) && (
          <div className="cfe-banner-stack">
            {error && (
              <div role="alert" style={{padding: '8px 12px', borderRadius: 8, background: 'var(--t-danger-bg, #FEF2F2)', border: '1px solid #FECACA', color: 'var(--t-danger-text, #B91C1C)', fontSize: 12.5}}>
                <AlertTriangle size={14} strokeWidth={1.75} style={{marginRight: 6, verticalAlign: -2}} />
                {error}
              </div>
            )}
            {notice && (
              <div role="status" style={{padding: '8px 12px', borderRadius: 8, background: 'var(--t-accent-soft-bg, #ECFDF5)', border: '1px solid #A7F3D0', color: 'var(--t-ok-text, #065F46)', fontSize: 12.5}}>
                <CheckCircle2 size={14} strokeWidth={1.75} style={{marginRight: 6, verticalAlign: -2}} />
                {notice}
              </div>
            )}
          </div>
        )}

        <div className="cfe-body">
          <aside className="cfe-rail" aria-label="หมวดหมู่งานแผนพัฒนาท้องถิ่น">
            <div className="cfe-rail-group">
              <button
                type="button"
                className={`cfe-rail-item${!hasFilter ? ' is-active' : ''}`}
                onClick={clearPackFilters}
              >
                <span className="cfe-rail-item-left">
                  <FolderOpen size={14} strokeWidth={1.75} />
                  <span className="cfe-rail-item-label">ชุดงานทั้งหมด</span>
                </span>
                <span className="cfe-rail-count">{rows.length}</span>
              </button>
            </div>

            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">แบบฟอร์ม</div>
              <button
                type="button"
                className={`cfe-rail-item${formFilter === 'p02' ? ' is-active' : ''}`}
                onClick={() => setFormFilter(prev => (prev === 'p02' ? 'all' : 'p02'))}
              >
                <span className="cfe-rail-item-left">
                  <FileText size={13} strokeWidth={1.75} />
                  <span className="cfe-rail-item-label">แบบ ผ.02 (โครงการ)</span>
                </span>
                <span className="cfe-rail-count">{p02Count}</span>
              </button>
              <button
                type="button"
                className={`cfe-rail-item${formFilter === 'p03' ? ' is-active' : ''}`}
                onClick={() => setFormFilter(prev => (prev === 'p03' ? 'all' : 'p03'))}
              >
                <span className="cfe-rail-item-left">
                  <ClipboardList size={13} strokeWidth={1.75} />
                  <span className="cfe-rail-item-label">แบบ ผ.03 (ครุภัณฑ์)</span>
                </span>
                <span className="cfe-rail-count">{p03Count}</span>
              </button>
            </div>

            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">ลักษณะการดำเนินการ</div>
              {([
                {key: 'add' as const, label: 'เพิ่มเติม (ข้อ 22)', color: '#10B981', count: addCount},
                {key: 'change' as const, label: 'เปลี่ยนแปลง (ข้อ 22/1)', color: '#F59E0B', count: changeCount},
                {key: 'edit' as const, label: 'แก้ไข (ข้อ 21)', color: '#64748B', count: editCount},
              ]).map(m => (
                <button
                  key={m.key}
                  type="button"
                  className={`cfe-rail-item${modeFilter === m.key ? ' is-active' : ''}`}
                  onClick={() => setModeFilter(prev => (prev === m.key ? 'all' : m.key))}
                >
                  <span className="cfe-rail-item-left">
                    <span className="cfe-status-dot" style={{background: m.color}} />
                    <span className="cfe-rail-item-label">{m.label}</span>
                  </span>
                  <span className="cfe-rail-count">{m.count}</span>
                </button>
              ))}
            </div>
          </aside>

          <section className="cfe-main" aria-label="รายการชุดงานแผนพัฒนาท้องถิ่น">
            <div className="cfe-toolbar">
              <div className="cfe-search-wrap">
                <Search size={13} strokeWidth={1.75} className="cfe-search-icon" />
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อชุดงาน / โครงการ / ครุภัณฑ์..."
                />
              </div>
              <span className="cfe-toolbar-meta">{visiblePacks.length} ชุดงาน</span>
              {hasFilter && (
                <button type="button" className="cfe-btn-ghost" onClick={clearPackFilters}>
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            <div className="cfe-canvas">
              {visiblePacks.length === 0 ? (
                <div className="cfe-empty">
                  <ClipboardList size={36} strokeWidth={1.5} style={{opacity: 0.45}} />
                  <h3>ยังไม่มีชุดงานแผนพัฒนาท้องถิ่น</h3>
                  <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center'}}>
                    <button type="button" className="cfe-btn-primary" onClick={() => startNewPack('p03', 'add')}>
                      <Plus size={13} /> สร้างชุด ผ.03 (ครุภัณฑ์)
                    </button>
                    <button type="button" className="cfe-btn-ghost" onClick={() => startNewPack('p02', 'add')}>
                      <Plus size={13} /> สร้างชุด ผ.02 (โครงการ)
                    </button>
                  </div>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="cfe-grid">
                  {visiblePacks.map(row => {
                    const p = row.pack.packInput;
                    const reg = planPackRegulationSummary(p.actionMode);
                    const total = planPackTotalBudget(p);
                    const memoReady = row.bindings.some(b => b.doc_role === 'memo' && b.draft);
                    const formReady = row.bindings.some(b => b.doc_role === 'form' && b.draft);
                    const outOfSync = row.bindings.some(b => b.source_version < row.pack.version);
                    const isSelected = selectedRow?.pack.packInput.id === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`cfe-card${isSelected ? ' is-selected' : ''}`}
                        onClick={() => setSelectedPackId(p.id)}
                        onDoubleClick={() => openPack(row)}
                      >
                        <div className="cfe-card-top">
                          <div className="cfe-card-icon-wrap">
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 6,
                                background: p.formKind === 'p03' ? '#E0F2FE' : '#EEF2FF',
                                color: 'var(--t-accent-strong, #05386B)',
                              }}
                            >
                              {p.formKind === 'p03' ? 'ผ.03' : 'ผ.02'}
                            </span>
                            <span
                              className="cfe-status-dot"
                              style={{
                                background: memoReady && formReady ? (outOfSync ? '#F59E0B' : '#10B981') : '#94A3B8',
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            className="cfe-card-more"
                            aria-label="ลบชุดงาน"
                            onClick={e => {
                              e.stopPropagation();
                              setDeleteTarget(row.pack);
                            }}
                          >
                            <Trash2 size={13} strokeWidth={1.75} />
                          </button>
                        </div>

                        <div className="cfe-card-title" title={p.title}>{p.title}</div>
                        <div className="cfe-card-sub">
                          {reg.shortLabel} ({reg.clause}){p.roundNo ? ` · ครั้งที่ ${p.roundNo}` : ''}
                        </div>

                        <div className="cfe-card-foot">
                          <span className="cfe-card-pill" style={{fontWeight: 700}}>
                            {total.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ฿
                          </span>
                          <span className="cfe-card-pill">
                            {p.items.length} {p.formKind === 'p03' ? 'รายการ' : 'โครงการ'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="cfe-list-wrap">
                  <table className="cfe-list-table">
                    <thead>
                      <tr>
                        <th>ชื่อชุดงาน</th>
                        <th style={{width: 72}}>แบบฟอร์ม</th>
                        <th style={{width: 120}}>ลักษณะ</th>
                        <th style={{width: 118, textAlign: 'right'}}>งบรวม (บาท)</th>
                        <th style={{width: 96}}>วันที่</th>
                        <th style={{width: 66, textAlign: 'right'}}>จัดการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visiblePacks.map(row => {
                        const p = row.pack.packInput;
                        const reg = planPackRegulationSummary(p.actionMode);
                        const total = planPackTotalBudget(p);
                        const memoReady = row.bindings.some(b => b.doc_role === 'memo' && b.draft);
                        const formReady = row.bindings.some(b => b.doc_role === 'form' && b.draft);
                        const outOfSync = row.bindings.some(b => b.source_version < row.pack.version);
                        const isSelected = selectedRow?.pack.packInput.id === p.id;
                        return (
                          <tr
                            key={p.id}
                            className={isSelected ? 'is-selected' : ''}
                            onClick={() => setSelectedPackId(p.id)}
                            onDoubleClick={() => openPack(row)}
                          >
                            <td>
                              <div className="cfe-list-name-cell">
                                <span
                                  className="cfe-status-dot"
                                  style={{
                                    background: memoReady && formReady ? (outOfSync ? '#F59E0B' : '#10B981') : '#94A3B8',
                                  }}
                                />
                                <div style={{minWidth: 0}}>
                                  <div className="cfe-list-title">{p.title}</div>
                                  <div className="cfe-list-sub">{p.department} · {p.items.length} {p.formKind === 'p03' ? 'รายการ' : 'โครงการ'}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="cfe-card-pill">{p.formKind === 'p03' ? 'ผ.03' : 'ผ.02'}</span>
                            </td>
                            <td style={{whiteSpace: 'nowrap'}}>{reg.shortLabel}</td>
                            <td style={{textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, whiteSpace: 'nowrap'}}>
                              {total.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                            </td>
                            <td style={{whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'}}>{fmtDateThaiShort(p.memoDate)}</td>
                            <td style={{textAlign: 'right'}} onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                className="cfe-icon-btn"
                                style={{width: 26, height: 26, color: 'var(--t-danger-text, #DC2626)'}}
                                aria-label="ลบชุดงาน"
                                onClick={() => setDeleteTarget(row.pack)}
                              >
                                <Trash2 size={13} strokeWidth={1.75} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {inspectorOpen && (
            <aside className="cfe-inspector" aria-label="รายละเอียดชุดงานแผนพัฒนา">
              {selectedRow ? (
                <>
                  <div className="cfe-inspector-head">
                    <div className="cfe-inspector-title-row">
                      <span className="cfe-card-pill" style={{fontWeight: 700, flexShrink: 0}}>
                        {selectedRow.pack.packInput.formKind === 'p03' ? 'ผ.03' : 'ผ.02'}
                      </span>
                      <h3 className="cfe-inspector-title">{selectedRow.pack.packInput.title}</h3>
                    </div>
                    <div className="cfe-inspector-actions">
                      <button
                        type="button"
                        className="cfe-btn-primary"
                        style={{flex: 1, justifyContent: 'center'}}
                        onClick={() => openPack(selectedRow)}
                      >
                        <FolderOpen size={13} strokeWidth={1.75} />
                        <span>เปิดจัดการ</span>
                      </button>
                      <button
                        type="button"
                        className="cfe-icon-btn"
                        style={{color: 'var(--t-danger-text, #DC2626)'}}
                        title="ลบชุดงาน"
                        onClick={() => setDeleteTarget(selectedRow.pack)}
                      >
                        <Trash2 size={13} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                  <div className="cfe-inspector-body">
                    <div className="cfe-meta-grid">
                      <div className="cfe-meta-row">
                        <span>งบรวม</span>
                        <strong style={{fontVariantNumeric: 'tabular-nums'}}>
                          {planPackTotalBudget(selectedRow.pack.packInput).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} บาท
                        </strong>
                      </div>
                      <div className="cfe-meta-row">
                        <span>หน่วยงาน</span>
                        <strong>{selectedRow.pack.packInput.department || '—'}</strong>
                      </div>
                      <div className="cfe-meta-row">
                        <span>จำนวน</span>
                        <strong>
                          {selectedRow.pack.packInput.items.length} {selectedRow.pack.packInput.formKind === 'p03' ? 'รายการ' : 'โครงการ'}
                        </strong>
                      </div>
                      <div className="cfe-meta-row">
                        <span>วันที่บันทึก</span>
                        <strong>{fmtDateThaiShort(selectedRow.pack.packInput.memoDate)}</strong>
                      </div>
                    </div>

                    <div className="cfe-inspector-section">
                      <div className="cfe-inspector-sec-head">
                        <span>เอกสารในชุด ({selectedRow.bindings.filter(b => b.draft).length}/2)</span>
                      </div>
                      {selectedRow.bindings.filter(b => b.draft).length === 0 ? (
                        <p className="cfe-inspector-desc">ยังไม่สร้างเอกสาร 2 ฉบับ — เปิดจัดการเพื่อสร้าง</p>
                      ) : (
                        <div className="cfe-inspector-list">
                          {selectedRow.bindings.map(b =>
                            b.draft ? (
                              <button
                                key={b.id}
                                type="button"
                                className="cfe-inspector-doc-row"
                                onClick={() => onOpenDocument(b.draft!)}
                              >
                                <FileText size={13} strokeWidth={1.75} />
                                <span>{b.doc_role === 'memo' ? 'บันทึกข้อความเสนอ' : selectedRow.pack.packInput.formKind === 'p03' ? 'แบบ ผ.03' : 'แบบ ผ.02'}</span>
                              </button>
                            ) : null,
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="cfe-inspector-empty">
                  <ClipboardList size={28} strokeWidth={1.5} style={{opacity: 0.4}} />
                  <span>เลือกชุดงานเพื่อดูรายละเอียด</span>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* EDITOR VIEW                                                              */
  /* ------------------------------------------------------------------------ */
  const p = activePack.packInput;
  const isP03 = p.formKind === 'p03';
  const isCompare = p.actionMode === 'change' || p.actionMode === 'edit';
  const reg = planPackRegulationSummary(p.actionMode);
  const memoBinding = activeBindings.find(b => b.doc_role === 'memo');
  const formBinding = activeBindings.find(b => b.doc_role === 'form');
  const hasBothDrafts = Boolean(memoBinding?.draft && formBinding?.draft);
  const needsSync =
    hasBothDrafts &&
    (dirty ||
      (memoBinding?.source_version ?? 0) < activePack.version ||
      (formBinding?.source_version ?? 0) < activePack.version);

  // Cascade filters for ผ.02
  const natId = matchNationalId(p.nationalStrategy);
  const nesdpId = matchNesdpId(p.nesdpMilestone);
  const provId = matchProvinceId(p.provinceStrategy);
  const localProvId = matchLocalProvinceId(p.localProvinceStrategy);
  const chalongMatch = matchChalongStrategy(p.municipalityStrategy);

  const filteredNesdp = !showAllOptions && natId
    ? NESDP13_MILESTONES.filter(m => m.nationalIds.includes(natId))
    : NESDP13_MILESTONES;
  const filteredSdgs = !showAllOptions && (nesdpId || natId)
    ? SDG_GOALS.filter(g => (nesdpId ? g.nesdpIds.includes(nesdpId) : natId ? g.nationalIds.includes(natId) : true))
    : SDG_GOALS;
  const filteredProvince = !showAllOptions && natId
    ? PHUKET_PROVINCE_STRATEGIES.filter(pr => pr.nationalIds.includes(natId))
    : PHUKET_PROVINCE_STRATEGIES;
  const filteredLocalProvince = !showAllOptions && (provId || natId)
    ? PHUKET_LOCAL_STRATEGIES.filter(
        lp => (!natId || lp.nationalIds.includes(natId)) && (!provId || lp.provinceIds.includes(provId)),
      )
    : PHUKET_LOCAL_STRATEGIES;
  const filteredChalong = !showAllOptions && (localProvId || natId)
    ? CHALONG_STRATEGIES.filter(
        cs => (!localProvId || cs.localProvinceIds.includes(localProvId)) && (!natId || cs.nationalIds.includes(natId)),
      )
    : CHALONG_STRATEGIES;
  const filteredSubStrategies = !showAllOptions && chalongMatch
    ? chalongMatch.subStrategies
    : Array.from(new Set(CHALONG_STRATEGIES.flatMap(s => s.subStrategies)));
  const filteredWorkPlans = !showAllOptions && chalongMatch ? chalongMatch.workPlans : ALL_WORK_PLANS;

  // Cascade filters for ผ.03
  const p03CategoryMatch = matchP03AssetCategory(p.assetCategory);
  const filteredP03Strategies = !showAllOptions && p03CategoryMatch
    ? P03_STRATEGIES.filter(s => p03CategoryMatch.strategyIds.includes(s.id))
    : P03_STRATEGIES;
  const filteredP03WorkPlans = !showAllOptions && p03CategoryMatch
    ? p03CategoryMatch.workPlans
    : OFFICIAL_LAO_WORK_PLANS;

  function handleSelectP03Category(val: string) {
    const matched = matchP03AssetCategory(val);
    const patch: Partial<PlanPackInput> = {assetCategory: val};
    if (matched && !showAllOptions) {
      const validStrats = P03_STRATEGIES.filter(s => matched.strategyIds.includes(s.id)).map(s => s.label);
      if (!p.assetStrategy || !validStrats.includes(p.assetStrategy)) {
        patch.assetStrategy = validStrats[0] || '';
      }
      if (p.assetWorkPlan && !matched.workPlans.includes(p.assetWorkPlan)) {
        patch.assetWorkPlan = matched.workPlans[0] || '';
      }
    }
    patchInput(patch);
  }

  function updateItem(idx: number, patch: Partial<PlanPackItemInput>) {
    patchInput({
      items: p.items.map((it, i) => (i === idx ? {...it, ...patch} : it)),
    });
  }

  function updateItemRow(idx: number, side: 'current' | 'oldData', patch: Partial<PlanRowData>) {
    patchInput({
      items: p.items.map((it, i) => (i === idx ? {...it, [side]: {...it[side], ...patch}} : it)),
    });
  }

  function addItem() {
    patchInput({
      items: [...p.items, createPlanPackItem(p.formKind, p.department || 'กองสวัสดิการสังคม', p.actionMode)],
    });
  }

  function removeItem(idx: number) {
    if (p.items.length <= 1) return;
    patchInput({items: p.items.filter((_, i) => i !== idx)});
  }

  const yearTotals = [0, 1, 2, 3, 4].map(yi =>
    p.items.reduce((sum, it) => {
      const vals = [it.current.y1, it.current.y2, it.current.y3, it.current.y4, it.current.y5];
      return sum + parseBudgetCell(vals[yi] || '');
    }, 0),
  );
  const grandTotal = yearTotals.reduce((a, b) => a + b, 0);

  return (
    <main className="page-main workspace-page" style={{padding: 18, display: 'grid', gap: 14, alignContent: 'start'}}>
      <BackgroundActivityPill
        visible={busy || exportingKey !== null}
        label={exportingKey?.endsWith(':pdf') ? 'กำลังสร้างไฟล์ PDF…' : exportingKey?.endsWith(':word') ? 'กำลังสร้างไฟล์ Word (.docx)…' : 'กำลังบันทึกชุดงานแผนฯ…'}
      />
      {/* Top Action Bar -> Portaled cleanly into Dynamic Topbar */}
      <WorkspaceTopbarPortal hideModuleTitle>
        <div style={{display: 'flex', alignItems: 'center', gap: 7, width: '100%', minWidth: 0}}>
          <button
            type="button"
            className="topbar-compact-btn"
            disabled={busy}
            aria-label="กลับรายการชุดแผน"
            title="กลับรายการชุดแผน"
            style={{flexShrink: 0, padding: '4px 7px'}}
            onClick={() => {
              if (dirty && !confirm('มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการกลับหน้ารายการหรือไม่?')) return;
              setActivePack(null);
              setActiveBindings([]);
            }}
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
          </button>

          <div style={{display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: '1 1 0', overflow: 'hidden'}}>
            <strong
              title={p.title}
              style={{fontSize: 13, fontWeight: 700, color: 'var(--t-ink, #0F172A)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0}}
            >
              {p.title || 'ชุดงานแผนพัฒนาท้องถิ่น'}
            </strong>
            <span
              style={{
                flexShrink: 0,
                fontSize: 11,
                fontWeight: 600,
                padding: '1px 7px',
                borderRadius: 999,
                background: dirty ? '#FEF3C7' : '#ECFDF5',
                color: dirty ? '#B45309' : '#047857',
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {dirty ? 'ยังไม่บันทึก' : `v${activePack.version}`}
            </span>
          </div>

          <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0}}>
            <button
              type="button"
              className="topbar-compact-btn"
              disabled={busy}
              title="บันทึกชุดงาน (Ctrl+S)"
              onClick={() => void persistPack(false)}
            >
              {busy ? <LoaderCircle size={13.5} className="spin" /> : <Save size={13.5} strokeWidth={1.75} />}
              <span>บันทึก</span>
            </button>

            <button
              type="button"
              className="topbar-compact-btn is-primary"
              disabled={busy}
              title={hasBothDrafts ? 'อัปเดตเอกสาร 2 ฉบับ' : 'สร้างเอกสารครบ 2 ฉบับ'}
              onClick={() => void handleGenerateOrSync(hasBothDrafts ? 'sync' : 'create')}
            >
              {busy ? (
                <LoaderCircle size={13.5} className="spin" />
              ) : hasBothDrafts ? (
                <RefreshCw size={13.5} strokeWidth={1.75} />
              ) : (
                <FileText size={13.5} strokeWidth={1.75} />
              )}
              <span>{hasBothDrafts ? (needsSync ? 'ซิงก์ 2 ฉบับ' : 'อัปเดต 2 ฉบับ') : 'สร้าง 2 ฉบับ'}</span>
            </button>

            {p.linkedCaseFolderId && onOpenCaseFolder ? (
              <button
                type="button"
                className="topbar-compact-btn"
                disabled={busy}
                title="เปิดแฟ้มงานสารบรรณ"
                onClick={() => onOpenCaseFolder(p.linkedCaseFolderId!)}
              >
                <FolderOpen size={13.5} strokeWidth={1.75} />
                <span>แฟ้มงาน</span>
              </button>
            ) : (
              <button
                type="button"
                className="topbar-compact-btn"
                disabled={busy}
                title="ส่งเข้าแฟ้มงานสารบรรณ"
                onClick={() => void handleLinkCaseFolder()}
              >
                <FolderPlus size={13.5} strokeWidth={1.75} />
                <span>เข้าแฟ้ม</span>
              </button>
            )}

            <button
              type="button"
              className="topbar-compact-btn"
              disabled={busy || !hasBothDrafts}
              aria-label="ซิงก์ลงโฟลเดอร์กลาง"
              title="ซิงก์ลงโฟลเดอร์กลาง"
              style={{padding: '4px 7px'}}
              onClick={() => void runBackgroundSync('plan-packs')}
            >
              <FolderSync size={13.5} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </WorkspaceTopbarPortal>

      {error && (
        <div role="alert" style={{padding: '10px 12px', borderRadius: 10, background: 'var(--t-danger-bg, #FEF2F2)', border: '1px solid #FECACA', color: 'var(--t-danger-text, #B91C1C)', fontSize: 13}}>
          <AlertTriangle size={15} strokeWidth={1.75} style={{marginRight: 6, verticalAlign: -2}} />
          {error}
        </div>
      )}
      {notice && (
        <div role="status" style={{padding: '10px 12px', borderRadius: 10, background: 'var(--t-accent-soft-bg, #ECFDF5)', border: '1px solid #A7F3D0', color: 'var(--t-ok-text, #065F46)', fontSize: 13}}>
          <CheckCircle2 size={15} strokeWidth={1.75} style={{marginRight: 6, verticalAlign: -2}} />
          {notice}
        </div>
      )}

      {/* 2-Document Synced Strip */}
      <section style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10}}>
        {([
          {
            role: 'memo' as const,
            badge: 'ฉบับที่ 1 · A4 แนวตั้ง',
            title: 'บันทึกข้อความขออนุมัติจัดทำร่างแผนฯ',
            sub: `อ้างระเบียบ มท. ${reg.clause} + ตาราง ${p.items.length} ${isP03 ? 'รายการ' : 'โครงการ'}`,
            binding: memoBinding,
          },
          {
            role: 'form' as const,
            badge: 'ฉบับที่ 2 · A4 แนวนอน',
            title: `${isP03 ? 'แบบ ผ.03 (บัญชีครุภัณฑ์)' : 'แบบ ผ.02 (รายละเอียดโครงการ)'}`,
            sub: `${planActionLabel(p.actionMode)} ครั้งที่ ${p.roundNo || '-'} · งบรวม ${grandTotal.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} บาท`,
            binding: formBinding,
          },
        ]).map(card => (
          <div
            key={card.role}
            style={{
              ...cardStyle,
              background: 'var(--t-surface, #FFFFFF)',
              borderLeft: `4px solid ${card.binding?.draft ? '#0D9488' : '#94A3B8'}`,
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
              <span style={{fontSize: 11.5, fontWeight: 700, color: 'var(--t-accent-strong, #05386B)'}}>{card.badge}</span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: card.binding?.draft ? '#047857' : '#64748B',
                }}
              >
                <span style={{width: 6, height: 6, borderRadius: 999, background: card.binding?.draft ? '#10B981' : '#94A3B8'}} />
                {card.binding?.draft ? `พร้อมใช้งาน (v${card.binding.draft.version})` : 'รอสร้างเอกสาร'}
              </span>
            </div>
            <div>
              <div style={{fontSize: 14.5, fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}>{card.title}</div>
              <div style={{fontSize: 12.5, color: 'var(--t-muted, #475569)', fontVariantNumeric: 'tabular-nums'}}>{card.sub}</div>
            </div>
            {card.binding?.draft && (
              <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
                <button
                  type="button"
                  style={pillBtn(true)}
                  onClick={() => onOpenDocument(card.binding!.draft!)}
                >
                  <ExternalLink size={13} strokeWidth={1.75} />
                  เปิดแก้ไข / ดูตัวอย่าง
                </button>
                <button
                  type="button"
                  style={pillBtn(false)}
                  disabled={exportingKey !== null}
                  onClick={() => void handleExportDraft(card.binding!.draft!, 'pdf')}
                >
                  {exportingKey === `${card.binding.draft.id}:pdf` ? (
                    <LoaderCircle size={13} className="spin" />
                  ) : (
                    <ArrowDownToLine size={13} strokeWidth={1.75} />
                  )}
                  PDF
                </button>
                <button
                  type="button"
                  style={pillBtn(false)}
                  disabled={exportingKey !== null}
                  onClick={() => void handleExportDraft(card.binding!.draft!, 'word')}
                >
                  {exportingKey === `${card.binding.draft.id}:word` ? (
                    <LoaderCircle size={13} className="spin" />
                  ) : (
                    <FileText size={13} strokeWidth={1.75} />
                  )}
                  Word
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Section 1: Plan Mode & Memo Header */}
      <section style={{...cardStyle, display: 'grid', gap: 12}}>
        <strong style={{fontSize: 15, color: 'var(--t-ink, #0F172A)'}}>1. ข้อมูลชุดงานและส่วนหัวบันทึกข้อความ</strong>

        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10}}>
          <div style={{display: 'grid', gap: 6}}>
            <span style={{fontSize: 12.5, fontWeight: 600, color: 'var(--t-ink, #334155)'}}>ประเภทการดำเนินการ</span>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
              {([
                ['add', 'เพิ่มเติม (ข้อ 22)'],
                ['change', 'เปลี่ยนแปลง (ข้อ 22/1)'],
                ['edit', 'แก้ไข (ข้อ 21)'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  style={pillBtn(p.actionMode === m)}
                  onClick={() => patchInput({actionMode: m})}
                >
                  {label}
                </button>
              ))}
            </div>
            <div style={{fontSize: 12, color: 'var(--t-muted, #475569)'}}>{reg.authority}</div>
          </div>

          <div style={{display: 'grid', gap: 6, alignContent: 'start'}}>
            <span style={{fontSize: 12.5, fontWeight: 600, color: 'var(--t-ink, #334155)'}}>แบบฟอร์มแนบท้าย (A4 แนวนอน)</span>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 6}}>
              <button
                type="button"
                style={pillBtn(!isP03)}
                onClick={() => patchInput({formKind: 'p02'})}
              >
                แบบ ผ.02 (โครงการพัฒนา)
              </button>
              <button
                type="button"
                style={pillBtn(isP03)}
                onClick={() => patchInput({formKind: 'p03'})}
              >
                แบบ ผ.03 (บัญชีครุภัณฑ์)
              </button>
            </div>
          </div>
        </div>

        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10}}>
          <label style={{...labelStyle, gridColumn: '1 / -1'}}>
            ชื่อชุดงาน (ใช้แสดงในรายการและตั้งชื่อโฟลเดอร์)
            <input
              style={inputStyle}
              value={p.title}
              onChange={e => patchInput({title: e.target.value})}
              placeholder="เช่น เพิ่มเติมเครื่องขยายเสียงเคลื่อนที่ (ผ.03) ครั้งที่ 1/2570"
            />
          </label>
          <label style={labelStyle}>
            ช่วงปีแผนพัฒนาท้องถิ่น (พ.ศ.)
            <input style={inputStyle} value={p.planPeriod} onChange={e => patchInput({planPeriod: e.target.value})} />
          </label>
          <label style={labelStyle}>
            ครั้งที่ / ปี (ที่ขอจัดทำร่าง)
            <input style={inputStyle} value={p.roundNo} onChange={e => patchInput({roundNo: e.target.value})} placeholder="1/2570" />
          </label>
          <label style={labelStyle}>
            {p.actionMode === 'add' ? 'ฉบับเพิ่มเติมล่าสุดที่มีอยู่เดิม' : 'ฉบับแผนฯ เดิมที่ขอเปลี่ยนแปลง/แก้ไข'}
            <input
              style={inputStyle}
              value={p.latestExistingEdition}
              onChange={e => patchInput({latestExistingEdition: e.target.value})}
              placeholder="เช่น ครั้งที่ 2/2569"
            />
          </label>
          <label style={labelStyle}>
            เลขที่บันทึกข้อความ
            <input style={inputStyle} value={p.memoNo} onChange={e => patchInput({memoNo: e.target.value})} placeholder="เช่น ภก 52906/..." />
          </label>
          <label style={labelStyle}>
            วันที่บันทึกข้อความ
            <input type="date" style={inputStyle} value={p.memoDate} onChange={e => patchInput({memoDate: e.target.value})} />
          </label>
          <label style={labelStyle}>
            กอง / สำนัก เจ้าของเรื่อง
            <input style={inputStyle} value={p.department} onChange={e => patchInput({department: e.target.value})} />
          </label>
          <label style={labelStyle}>
            เทศบาล / อปท.
            <input style={inputStyle} value={p.organization} onChange={e => patchInput({organization: e.target.value})} />
          </label>
          <label style={labelStyle}>
            โทร.
            <input style={inputStyle} value={p.phone} onChange={e => patchInput({phone: e.target.value})} />
          </label>
          <label style={labelStyle}>
            เรียน
            <input style={inputStyle} value={p.recipient} onChange={e => patchInput({recipient: e.target.value})} />
          </label>
          <label style={labelStyle}>
            ผู้ลงนามเสนอ (ชื่อ-สกุล)
            <input style={inputStyle} value={p.signer} onChange={e => patchInput({signer: e.target.value})} placeholder="เช่น นางกุลวดี ส่งแสง" />
          </label>
          <label style={labelStyle}>
            ตำแหน่งผู้ลงนาม
            <input style={inputStyle} value={p.signerPosition} onChange={e => patchInput({signerPosition: e.target.value})} />
          </label>
        </div>

        <div style={{display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6}}>
          {p.years.map((yr, idx) => (
            <label key={idx} style={labelStyle}>
              ปีงบฯ ช่อง {idx + 1}
              <input
                style={{...inputStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums'}}
                value={yr}
                onChange={e => {
                  const next = [...p.years] as [string, string, string, string, string];
                  next[idx] = e.target.value;
                  patchInput({years: next});
                }}
              />
            </label>
          ))}
        </div>
      </section>

      {/* Section 2: Strategy (ผ.02) or Asset Category (ผ.03) */}
      <section style={{...cardStyle, display: 'grid', gap: 10}}>
        <div style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
          <strong style={{fontSize: 15, color: 'var(--t-ink, #0F172A)'}}>
            {isP03
              ? '2. ประเภทครุภัณฑ์และกลยุทธ์ แบบ ผ.03 (มท 0808.2/ว 1095 · กรองสอดคล้องอัตโนมัติ)'
              : '2. ความเชื่อมโยงยุทธศาสตร์ ก.–จ. แบบ ผ.02 (กรองสอดคล้องอัตโนมัติ)'}
          </strong>
          <label style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer', color: 'var(--t-ink, #334155)'}}>
            <input
              type="checkbox"
              checked={showAllOptions}
              onChange={e => setShowAllOptions(e.target.checked)}
              style={{width: 14, height: 14}}
            />
            แสดงตัวเลือกทั้งหมด (ไม่กรอง)
          </label>
        </div>

        {isP03 ? (
          <div style={{display: 'grid', gap: 10}}>
            <label style={labelStyle}>
              1. ประเภทครุภัณฑ์
              <select
                style={inputStyle}
                value={P03_ASSET_CATEGORIES.some(c => c.label === p.assetCategory) ? p.assetCategory : ''}
                onChange={e => {
                  if (e.target.value) handleSelectP03Category(e.target.value);
                }}
              >
                <option value="">-- เลือกประเภทครุภัณฑ์ตามระเบียบ (19 ประเภท) --</option>
                {P03_ASSET_CATEGORIES.map(c => (
                  <option key={c.id} value={c.label}>
                    {c.label} ({c.examples})
                  </option>
                ))}
              </select>
              <input
                style={inputStyle}
                value={p.assetCategory}
                onChange={e => handleSelectP03Category(e.target.value)}
                placeholder="เลือกด้านบน หรือพิมพ์แก้ไขเพิ่มเติมได้"
              />
            </label>
            <label style={labelStyle}>
              1.1 กลยุทธ์ ({filteredP03Strategies.length}/{P03_STRATEGIES.length} ที่เกี่ยวข้อง)
              <select
                style={inputStyle}
                value={filteredP03Strategies.some(s => s.label === p.assetStrategy) ? p.assetStrategy : ''}
                onChange={e => {
                  if (e.target.value) patchInput({assetStrategy: e.target.value});
                }}
              >
                <option value="">-- เลือกกลยุทธ์ที่สอดคล้อง --</option>
                {filteredP03Strategies.map(s => (
                  <option key={s.id} value={s.label}>{s.label}</option>
                ))}
              </select>
              <input
                style={inputStyle}
                value={p.assetStrategy}
                onChange={e => patchInput({assetStrategy: e.target.value})}
              />
            </label>
            <label style={labelStyle}>
              (1) แผนงาน ({filteredP03WorkPlans.length}/{OFFICIAL_LAO_WORK_PLANS.length} ที่เกี่ยวข้อง)
              <select
                style={inputStyle}
                value={filteredP03WorkPlans.includes(p.assetWorkPlan) ? p.assetWorkPlan : ''}
                onChange={e => {
                  if (e.target.value) patchInput({assetWorkPlan: e.target.value});
                }}
              >
                <option value="">-- เลือกแผนงานมาตรฐาน อปท. --</option>
                {filteredP03WorkPlans.map(wp => (
                  <option key={wp} value={wp}>{wp}</option>
                ))}
              </select>
              <input
                style={inputStyle}
                value={p.assetWorkPlan}
                onChange={e => patchInput({assetWorkPlan: e.target.value})}
              />
            </label>
          </div>
        ) : (
          <div style={{display: 'grid', gap: 10}}>
            <label style={labelStyle}>
              ก. ยุทธศาสตร์ชาติ 20 ปี ยุทธศาสตร์ที่
              <select
                style={inputStyle}
                value={NATIONAL_STRATEGIES.some(o => o.label === p.nationalStrategy) ? p.nationalStrategy : ''}
                onChange={e => {
                  if (e.target.value) patchInput({nationalStrategy: e.target.value});
                }}
              >
                <option value="">-- เลือกยุทธศาสตร์ชาติ 20 ปี (6 ด้าน) --</option>
                {NATIONAL_STRATEGIES.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.nationalStrategy} onChange={e => patchInput({nationalStrategy: e.target.value})} />
            </label>
            <label style={labelStyle}>
              ข. แผนพัฒนาเศรษฐกิจและสังคมแห่งชาติ ฉบับที่ 13 หมุดหมายที่ ({filteredNesdp.length}/{NESDP13_MILESTONES.length})
              <select
                style={inputStyle}
                value={filteredNesdp.some(o => o.label === p.nesdpMilestone) ? p.nesdpMilestone : ''}
                onChange={e => {
                  if (e.target.value) patchInput({nesdpMilestone: e.target.value});
                }}
              >
                <option value="">-- เลือกหมุดหมายแผนฯ 13 --</option>
                {filteredNesdp.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.nesdpMilestone} onChange={e => patchInput({nesdpMilestone: e.target.value})} />
            </label>
            <label style={labelStyle}>
              ค. SDGs เป้าหมายที่ ({filteredSdgs.length}/{SDG_GOALS.length})
              <select
                style={inputStyle}
                value={filteredSdgs.some(o => o.label === p.sdgGoal) ? p.sdgGoal : ''}
                onChange={e => {
                  if (e.target.value) patchInput({sdgGoal: e.target.value});
                }}
              >
                <option value="">-- เลือกเป้าหมาย SDGs --</option>
                {filteredSdgs.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.sdgGoal} onChange={e => patchInput({sdgGoal: e.target.value})} />
            </label>
            <label style={labelStyle}>
              ง. ยุทธศาสตร์จังหวัดภูเก็ต ({filteredProvince.length}/{PHUKET_PROVINCE_STRATEGIES.length})
              <select
                style={inputStyle}
                value={filteredProvince.some(o => o.label === p.provinceStrategy) ? p.provinceStrategy : ''}
                onChange={e => {
                  if (e.target.value) patchInput({provinceStrategy: e.target.value});
                }}
              >
                <option value="">-- เลือกยุทธศาสตร์จังหวัดภูเก็ต --</option>
                {filteredProvince.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.provinceStrategy} onChange={e => patchInput({provinceStrategy: e.target.value})} />
            </label>
            <label style={labelStyle}>
              จ. ยุทธศาสตร์ อปท. จังหวัดภูเก็ต ({filteredLocalProvince.length}/{PHUKET_LOCAL_STRATEGIES.length})
              <select
                style={inputStyle}
                value={filteredLocalProvince.some(o => o.label === p.localProvinceStrategy) ? p.localProvinceStrategy : ''}
                onChange={e => {
                  if (e.target.value) patchInput({localProvinceStrategy: e.target.value});
                }}
              >
                <option value="">-- เลือกยุทธศาสตร์ อปท. จังหวัดภูเก็ต --</option>
                {filteredLocalProvince.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.localProvinceStrategy} onChange={e => patchInput({localProvinceStrategy: e.target.value})} />
            </label>
            <label style={labelStyle}>
              {p.actionMode === 'edit' ? '(ของเดิม) ยุทธศาสตร์เทศบาลที่' : 'ยุทธศาสตร์เทศบาลที่'} ({filteredChalong.length}/{CHALONG_STRATEGIES.length})
              <select
                style={inputStyle}
                value={filteredChalong.some(o => o.label === p.municipalityStrategy) ? p.municipalityStrategy : ''}
                onChange={e => {
                  if (e.target.value) patchInput({municipalityStrategy: e.target.value});
                }}
              >
                <option value="">-- เลือกยุทธศาสตร์เทศบาล --</option>
                {filteredChalong.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
              </select>
              <input style={inputStyle} value={p.municipalityStrategy} onChange={e => patchInput({municipalityStrategy: e.target.value})} />
            </label>
            {p.actionMode === 'edit' && (
              <label style={labelStyle}>
                (ขอแก้ไขเป็น) ยุทธศาสตร์เทศบาลที่
                <select
                  style={inputStyle}
                  value={CHALONG_STRATEGIES.some(o => o.label === p.municipalityStrategyNew) ? p.municipalityStrategyNew : ''}
                  onChange={e => {
                    if (e.target.value) patchInput({municipalityStrategyNew: e.target.value});
                  }}
                >
                  <option value="">-- เลือกยุทธศาสตร์เทศบาลใหม่ --</option>
                  {CHALONG_STRATEGIES.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}
                </select>
                <input style={inputStyle} value={p.municipalityStrategyNew} onChange={e => patchInput({municipalityStrategyNew: e.target.value})} />
              </label>
            )}
            <label style={labelStyle}>
              1.1 กลยุทธ์
              <select
                style={inputStyle}
                value={filteredSubStrategies.includes(p.strategySub) ? p.strategySub : ''}
                onChange={e => {
                  if (e.target.value) patchInput({strategySub: e.target.value});
                }}
              >
                <option value="">-- เลือกกลยุทธ์ที่สอดคล้อง --</option>
                {filteredSubStrategies.map(sub => <option key={sub} value={sub}>{sub}</option>)}
              </select>
              <input style={inputStyle} value={p.strategySub} onChange={e => patchInput({strategySub: e.target.value})} />
            </label>
            <label style={labelStyle}>
              (1) แผนงาน
              <select
                style={inputStyle}
                value={filteredWorkPlans.includes(p.workPlan) ? p.workPlan : ''}
                onChange={e => {
                  if (e.target.value) patchInput({workPlan: e.target.value});
                }}
              >
                <option value="">-- เลือกแผนงานที่สอดคล้อง --</option>
                {filteredWorkPlans.map(wp => <option key={wp} value={wp}>{wp}</option>)}
              </select>
              <input style={inputStyle} value={p.workPlan} onChange={e => patchInput({workPlan: e.target.value})} />
            </label>
          </div>
        )}
      </section>

      {/* Section 3: Shared Items (Feeds BOTH Memo 4-col Table AND ผ.02/ผ.03 Landscape Table) */}
      <section style={{...cardStyle, display: 'grid', gap: 12}}>
        <div style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
          <strong style={{fontSize: 15, color: 'var(--t-ink, #0F172A)'}}>
            3. รายการ{isP03 ? 'ครุภัณฑ์' : 'โครงการ'} ({p.items.length} รายการ · ใช้ร่วมกันทั้งบันทึกข้อความและแบบ {isP03 ? 'ผ.03' : 'ผ.02'})
          </strong>
          <button type="button" style={pillBtn(true)} onClick={addItem}>
            <Plus size={14} strokeWidth={1.75} />
            เพิ่มรายการ
          </button>
        </div>

        {p.items.map((item, idx) => (
          <div
            key={item.id}
            style={{
              background: 'var(--t-surface, #FFFFFF)',
              border: '1px solid #CBD5E1',
              borderRadius: 10,
              padding: 12,
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
              <strong style={{fontSize: 13.5, color: 'var(--t-accent-strong, #05386B)'}}>
                รายการที่ {idx + 1}
              </strong>
              {p.items.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  style={{...pillBtn(false), color: 'var(--t-danger-text, #B91C1C)', borderColor: '#FECACA', padding: '4px 8px', fontSize: 12}}
                >
                  <Trash2 size={13} /> ลบรายการ
                </button>
              )}
            </div>

            {/* Memo-specific Reason + Funding/Note */}
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, padding: 10, borderRadius: 8, background: 'var(--t-surface-subtle, #F8FAFC)', border: '1px solid #E2E8F0'}}>
              <label style={{...labelStyle, gridColumn: '1 / -1'}}>
                {isP03 ? 'ชื่อครุภัณฑ์ (แสดงทั้งในบันทึกข้อความและแบบ ผ.03)' : 'ชื่อโครงการ (แสดงทั้งในบันทึกข้อความและแบบ ผ.02)'}
                <input
                  style={inputStyle}
                  value={item.current.name}
                  onChange={e => updateItemRow(idx, 'current', {name: e.target.value})}
                  placeholder={isP03 ? 'เช่น จัดซื้อชุดเครื่องขยายเสียงเคลื่อนที่พร้อมไมโครโฟนไร้สาย' : 'เช่น โครงการส่งเสริมพัฒนาคุณภาพชีวิตผู้สูงอายุ'}
                />
              </label>
              <label style={{...labelStyle, gridColumn: '1 / -1'}}>
                เหตุผล / ความจำเป็น (คอลัมน์ 3 ในบันทึกข้อความ)
                <textarea
                  rows={3}
                  style={{...inputStyle, resize: 'vertical'}}
                  value={item.reason}
                  onChange={e => updateItem(idx, {reason: e.target.value})}
                  placeholder="ระบุปัญหา ความจำเป็น และประโยชน์ที่ประชาชนจะได้รับ..."
                />
              </label>
              <label style={{...labelStyle, gridColumn: '1 / -1'}}>
                {reg.col4Label} (คอลัมน์ 4 ในบันทึกข้อความ)
                <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                  {p.actionMode === 'add' &&
                    FUNDING_PRESETS.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => updateItem(idx, {fundingOrNote: preset})}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 6,
                          border: '1px solid #CBD5E1',
                          background: item.fundingOrNote === preset ? 'var(--t-primary-bg, #05386B)' : 'var(--t-secondary-bg, #FFFFFF)',
                          color: item.fundingOrNote === preset ? 'var(--t-primary-text, #FFFFFF)' : 'var(--t-ink, #334155)',
                          fontSize: 11.5,
                          cursor: 'pointer',
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                </div>
                <input
                  style={inputStyle}
                  value={item.fundingOrNote}
                  onChange={e => updateItem(idx, {fundingOrNote: e.target.value})}
                  placeholder={p.actionMode === 'add' ? 'เช่น งบประมาณรายจ่ายประจำปี 2570' : 'เช่น เปลี่ยนแปลงรายละเอียด/วงเงิน'}
                />
              </label>
            </div>

            {/* Old Data Block (for Change / Edit comparison tables) */}
            {isCompare && (
              <div style={{display: 'grid', gap: 8, padding: 10, borderRadius: 8, background: 'var(--t-warn-bg, #FFFBEB)', border: '1px solid #FDE68A'}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8}}>
                  <strong style={{fontSize: 12.5, color: 'var(--t-warn-text, #92400E)'}}>ข้อมูลของเดิมในแผนฯ (สำหรับตารางเปรียบเทียบ ผ.02/ผ.03)</strong>
                  <button
                    type="button"
                    style={{...pillBtn(false), padding: '4px 9px', fontSize: 12}}
                    onClick={() => updateItem(idx, {current: structuredClone(item.oldData)})}
                  >
                    <Copy size={12} /> คัดลอกของเดิม → {planChangeBannerPrefix(p.actionMode)}
                  </button>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 6}}>
                  <label style={labelStyle}>
                    เดิม หน้าที่
                    <input style={inputStyle} value={item.oldRefPage} onChange={e => updateItem(idx, {oldRefPage: e.target.value})} />
                  </label>
                  <label style={labelStyle}>
                    เดิม ลำดับที่
                    <input style={inputStyle} value={item.oldRefOrder} onChange={e => updateItem(idx, {oldRefOrder: e.target.value})} />
                  </label>
                  <label style={labelStyle}>
                    อ้างอิงฉบับเดิม
                    <input style={inputStyle} value={item.oldRefEdition} onChange={e => updateItem(idx, {oldRefEdition: e.target.value})} placeholder="เพิ่มเติม ครั้งที่ 1/2569" />
                  </label>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8}}>
                  <label style={labelStyle}>
                    ชื่อเดิม
                    <input style={inputStyle} value={item.oldData.name} onChange={e => updateItemRow(idx, 'oldData', {name: e.target.value})} />
                  </label>
                  <label style={labelStyle}>
                    เป้าหมายเดิม
                    <textarea rows={2} style={inputStyle} value={item.oldData.target} onChange={e => updateItemRow(idx, 'oldData', {target: e.target.value})} />
                  </label>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6}}>
                  {(['y1', 'y2', 'y3', 'y4', 'y5'] as const).map((k, yi) => (
                    <label key={k} style={labelStyle}>
                      งบเดิม {p.years[yi]}
                      <input
                        style={{...inputStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}
                        value={item.oldData[k]}
                        onChange={e => updateItemRow(idx, 'oldData', {[k]: e.target.value})}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Current / New Plan Row Fields */}
            <div style={{display: 'grid', gap: 8}}>
              {isCompare && (
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 6}}>
                  <label style={labelStyle}>
                    ใหม่ หน้าที่
                    <input style={inputStyle} value={item.newRefPage} onChange={e => updateItem(idx, {newRefPage: e.target.value})} />
                  </label>
                  <label style={labelStyle}>
                    ใหม่ ลำดับที่
                    <input style={inputStyle} value={item.newRefOrder} onChange={e => updateItem(idx, {newRefOrder: e.target.value})} />
                  </label>
                  <label style={labelStyle}>
                    ครั้งที่ฉบับใหม่
                    <input style={inputStyle} value={item.newRefEdition} onChange={e => updateItem(idx, {newRefEdition: e.target.value})} placeholder={p.roundNo} />
                  </label>
                </div>
              )}

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8}}>
                {!isP03 && (
                  <label style={labelStyle}>
                    วัตถุประสงค์ (ผ.02)
                    <textarea rows={2} style={inputStyle} value={item.current.objective} onChange={e => updateItemRow(idx, 'current', {objective: e.target.value})} />
                  </label>
                )}
                <label style={labelStyle}>
                  เป้าหมาย ({isP03 ? 'ผลผลิตของครุภัณฑ์' : 'ผลผลิตของโครงการ'})
                  <textarea rows={2} style={inputStyle} value={item.current.target} onChange={e => updateItemRow(idx, 'current', {target: e.target.value})} />
                </label>
                {!isP03 && (
                  <label style={labelStyle}>
                    ตัวชี้วัด (KPI)
                    <textarea rows={2} style={inputStyle} value={item.current.kpi} onChange={e => updateItemRow(idx, 'current', {kpi: e.target.value})} />
                  </label>
                )}
                <label style={labelStyle}>
                  ผลที่คาดว่าจะได้รับ
                  <textarea rows={2} style={inputStyle} value={item.current.outcome} onChange={e => updateItemRow(idx, 'current', {outcome: e.target.value})} />
                </label>
                <label style={labelStyle}>
                  หน่วยงานรับผิดชอบหลัก
                  <input style={inputStyle} value={item.current.agency} onChange={e => updateItemRow(idx, 'current', {agency: e.target.value})} />
                </label>
              </div>

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6}}>
                {(['y1', 'y2', 'y3', 'y4', 'y5'] as const).map((k, yi) => (
                  <label key={k} style={labelStyle}>
                    งบปี {p.years[yi]} (บาท)
                    <input
                      style={{...inputStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}
                      value={item.current[k]}
                      onChange={e => updateItemRow(idx, 'current', {[k]: e.target.value})}
                      placeholder="-"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        ))}

        {/* Summary Strip & Footer Note */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 8,
            padding: 10,
            borderRadius: 8,
            background: 'var(--t-canvas, #E6EBF0)',
            fontVariantNumeric: 'tabular-nums',
            fontSize: 12.5,
          }}
        >
          {p.years.map((yr, i) => (
            <div key={i}>
              <div style={{color: 'var(--t-muted, #475569)'}}>รวมปี {yr}</div>
              <strong style={{color: 'var(--t-ink, #0F172A)'}}>{yearTotals[i] ? formatBudgetCell(yearTotals[i]) : '-'}</strong>
            </div>
          ))}
          <div>
            <div style={{color: 'var(--t-accent-strong, #05386B)', fontWeight: 600}}>รวมงบทั้ง 5 ปี</div>
            <strong style={{color: 'var(--t-accent-strong, #05386B)', fontSize: 14}}>{grandTotal.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} บาท</strong>
          </div>
        </div>

        <label style={labelStyle}>
          หมายเหตุท้ายตาราง (แสดงใต้ตารางแบบ {isP03 ? 'ผ.03' : 'ผ.02'})
          <input
            style={inputStyle}
            value={p.note}
            onChange={e => patchInput({note: e.target.value})}
            placeholder="ระบุหมายเหตุเพิ่มเติม (ถ้ามี)"
          />
        </label>
      </section>
    </main>
  );
}
