'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Equal,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderSync,
  LayoutGrid,
  List,
  Loader2,
  PanelRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  createDefaultSpendingPlan,
  createWorkUnit,
  getQuarterMeta,
  sumSpendingPlan,
  sumWorkUnit,
  type StoredSpendingPlan,
} from '@/lib/spending-plans/schema';
import type {SpendingPlanCoreBinding} from '@/lib/spending-plans/storage';
import {getDocuments} from '@/app/actions';
import {WorkspaceTopbarPortal} from '@/components/ui/WorkspaceTopbarPortal';
import '@/components/cases/cases-explorer.css';
import type {SavedDraft} from '@/lib/document';
import {useSaveShortcut} from '@/lib/save-shortcut';
import {isBackgroundSyncRunning, runBackgroundSync} from '@/lib/sync-status-store';
import {BackgroundActivityPill} from '../ui/BackgroundActivityPill';
import {SafeDeleteDialog} from '../ui/SafeDeleteDialog';
import {WorkspaceLoading} from '../workspace-loading';

interface PlanEntry {
  plan: StoredSpendingPlan;
  bindings: SpendingPlanCoreBinding[];
}

export interface SpendingPlansWorkspaceProps {
  organization?: string;
  department?: string;
  phone?: string;
  requestedPlan?: {planId: string; docKey?: string} | null;
  onRequestedPlanHandled?: () => void;
  onDirty?: (dirty: boolean) => void;
  onBusy?: (busy: boolean) => void;
  onOpenDocument?: (doc: SavedDraft) => boolean;
  onDraftsChanged?: (docs: SavedDraft[]) => void;
}

const fmtNum = (n: number) =>
  n === 0
    ? '0'
    : n.toLocaleString('en-US', {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
      });

const CARD: React.CSSProperties = {
  background: 'var(--t-canvas, #F2F4F7)',
  border: '1px solid #CBD5E1',
  borderRadius: 12,
  padding: 16,
};

const INPUT: React.CSSProperties = {
  width: '100%',
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid #CBD5E1',
  background: 'var(--t-surface, #FFFFFF)',
  color: 'var(--t-ink, #0F172A)',
  fontSize: 13.5,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};

const NUM_INPUT: React.CSSProperties = {
  ...INPUT,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
  padding: '6px 8px',
};

const LABEL: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--t-ink, #334155)',
  marginBottom: 4,
};

export function SpendingPlansWorkspace({
  organization,
  department,
  phone,
  requestedPlan,
  onRequestedPlanHandled,
  onDirty,
  onBusy,
  onOpenDocument,
  onDraftsChanged,
}: SpendingPlansWorkspaceProps) {
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<PlanEntry[]>([]);
  const [activePlan, setActivePlan] = useState<StoredSpendingPlan | null>(null);
  const [activeBindings, setActiveBindings] = useState<SpendingPlanCoreBinding[]>([]);
  const [activeUnitIdx, setActiveUnitIdx] = useState(0);
  const [baseline, setBaseline] = useState('');
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [syncingMirror, setSyncingMirror] = useState(false);
  const [toast, setToast] = useState<{text: string; error?: boolean} | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoredSpendingPlan | null>(null);
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [quarterFilter, setQuarterFilter] = useState<number | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  const dirty = activePlan ? JSON.stringify(activePlan.planInput) !== baseline : false;
  const busy = saving || generating || syncingMirror;

  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/spending-plans', {cache: 'no-store'});
      if (!res.ok) throw new Error('โหลดรายการแผนการใช้จ่ายเงินรวมไม่สำเร็จ');
      const data = (await res.json()) as {plans: PlanEntry[]};
      setEntries(data.plans || []);
    } catch (e) {
      setToast({
        text: e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ',
        error: true,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!requestedPlan?.planId || loading) return;
    const found = entries.find(e => e.plan.planInput.id === requestedPlan.planId);
    if (found) {
      setActivePlan(found.plan);
      setActiveBindings(found.bindings);
      setBaseline(JSON.stringify(found.plan.planInput));
      if (requestedPlan.docKey && requestedPlan.docKey.startsWith('unit:')) {
        const uid = requestedPlan.docKey.slice(5);
        const idx = found.plan.planInput.workUnits.findIndex(u => u.id === uid);
        setActiveUnitIdx(idx >= 0 ? idx : 0);
      } else {
        setActiveUnitIdx(0);
      }
      onRequestedPlanHandled?.();
    }
  }, [requestedPlan, entries, loading, onRequestedPlanHandled]);

  const openEntry = (entry: PlanEntry) => {
    setActivePlan(entry.plan);
    setActiveBindings(entry.bindings);
    setBaseline(JSON.stringify(entry.plan.planInput));
    setActiveUnitIdx(0);
  };

  const handleCreateNew = () => {
    const id = `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const fresh = createDefaultSpendingPlan(id, {
      organization,
      divisionName: department,
      phone,
    });
    setActivePlan(fresh);
    setActiveBindings([]);
    setBaseline('');
    setActiveUnitIdx(0);
  };

  const handleCloneNextQuarter = (source: StoredSpendingPlan) => {
    const id = `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const src = source.planInput;
    const nextQ = ((src.quarter % 4) + 1) as 1 | 2 | 3 | 4;
    const nextFy = src.quarter === 4 ? src.fiscalYearBE + 1 : src.fiscalYearBE;
    const nowIso = new Date().toISOString();
    const cloned: StoredSpendingPlan = {
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      planInput: {
        ...src,
        id,
        fiscalYearBE: nextFy,
        quarter: nextQ,
        memoNo: '',
        memoDate: nowIso.slice(0, 10),
        dueDate: '',
        workUnits: src.workUnits.map((u, idx) => ({
          id: `wu-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          workName: u.workName,
          rows: u.rows.map(r => ({...r})),
          note: u.note,
        })),
      },
    };
    setActivePlan(cloned);
    setActiveBindings([]);
    setBaseline('');
    setActiveUnitIdx(0);
    setToast({text: `คัดลอกข้อมูลไปไตรมาส ${nextQ}/${nextFy} แล้ว — ตรวจยอดแล้วกดบันทึกได้เลย`});
  };

  const updateInput = (patch: Partial<StoredSpendingPlan['planInput']>) => {
    setActivePlan(prev => (prev ? {...prev, planInput: {...prev.planInput, ...patch}} : prev));
  };

  const updateActiveUnit = (
    updater: (
      u: StoredSpendingPlan['planInput']['workUnits'][number],
    ) => StoredSpendingPlan['planInput']['workUnits'][number],
  ) => {
    setActivePlan(prev => {
      if (!prev) return prev;
      const units = prev.planInput.workUnits.map((u, i) => (i === activeUnitIdx ? updater(u) : u));
      return {...prev, planInput: {...prev.planInput, workUnits: units}};
    });
  };

  const persistPlan = useCallback(
    async (planToSave: StoredSpendingPlan): Promise<PlanEntry | null> => {
      if (isBackgroundSyncRunning()) {
        setToast({
          text: 'กำลังซิงก์โฟลเดอร์อยู่ กรุณารอซิงก์เสร็จก่อนบันทึก',
          error: true,
        });
        return null;
      }
      setSaving(true);
      try {
        const isExisting = entries.some(e => e.plan.planInput.id === planToSave.planInput.id);
        const res = await fetch('/api/spending-plans', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            plan: planToSave,
            expectedVersion: isExisting ? planToSave.version : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'บันทึกไม่สำเร็จ');
        const entry: PlanEntry = {plan: data.plan, bindings: data.bindings || []};
        setActivePlan(entry.plan);
        setActiveBindings(entry.bindings);
        setBaseline(JSON.stringify(entry.plan.planInput));
        setEntries(prev => [
          entry,
          ...prev.filter(e => e.plan.planInput.id !== entry.plan.planInput.id),
        ]);
        return entry;
      } catch (e) {
        setToast({text: e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', error: true});
        return null;
      } finally {
        setSaving(false);
      }
    },
    [entries],
  );

  const handleSave = useCallback(async () => {
    if (!activePlan || saving || generating) return;
    const saved = await persistPlan(activePlan);
    if (saved) setToast({text: 'บันทึกแผนการใช้จ่ายเงินรวมเรียบร้อยแล้ว'});
  }, [activePlan, saving, generating, persistPlan]);

  const saveRef = useRef(handleSave);
  saveRef.current = handleSave;
  useSaveShortcut(() => {
    void saveRef.current();
  }, Boolean(activePlan));

  const handleGenerateCoreDocs = async (mode: 'create' | 'sync') => {
    if (!activePlan || busy) return;
    let current = activePlan;
    if (dirty || !entries.some(e => e.plan.planInput.id === activePlan.planInput.id)) {
      const saved = await persistPlan(activePlan);
      if (!saved) return;
      current = saved.plan;
    }
    setGenerating(true);
    try {
      const res = await fetch('/api/spending-plans/core-drafts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          planId: current.planInput.id,
          planVersion: current.version,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'สร้างเอกสารไม่สำเร็จ');
      const bindings = data as SpendingPlanCoreBinding[];
      setActiveBindings(bindings);
      setEntries(prev =>
        prev.map(e =>
          e.plan.planInput.id === current.planInput.id ? {plan: current, bindings} : e,
        ),
      );
      const allDocs = await getDocuments();
      onDraftsChanged?.(allDocs);
      setToast({
        text:
          mode === 'create'
            ? `สร้างเอกสารครบชุด ${bindings.length} ฉบับเรียบร้อยแล้ว`
            : `ซิงก์อัปเดตเอกสารทั้งชุด ${bindings.length} ฉบับเรียบร้อยแล้ว`,
      });
    } catch (e) {
      setToast({text: e instanceof Error ? e.message : 'สร้างเอกสารไม่สำเร็จ', error: true});
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenCoreDraft = async (coreDraftId: string) => {
    if (!onOpenDocument) return;
    try {
      const allDocs = await getDocuments();
      onDraftsChanged?.(allDocs);
      const found = allDocs.find(d => d.id === coreDraftId);
      if (!found) {
        setToast({text: 'ไม่พบร่างเอกสาร กรุณากดสร้างเอกสารใหม่', error: true});
        return;
      }
      onOpenDocument(found);
    } catch {
      setToast({text: 'เปิดเอกสารไม่สำเร็จ', error: true});
    }
  };

  const handleSyncMirror = async (planId?: string) => {
    if (syncingMirror) return;
    if (!planId) {
      void runBackgroundSync('spending-plans');
      setToast({text: 'เริ่มซิงก์แผนการใช้จ่ายเงินรวมเบื้องหลังแล้ว'});
      return;
    }
    setSyncingMirror(true);
    try {
      const res = await fetch('/api/spending-plans/mirror-backup', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'syncNow', planId}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ซิงก์โฟลเดอร์ไม่สำเร็จ');
      setToast({text: data.message || 'ซิงก์โฟลเดอร์เรียบร้อยแล้ว'});
    } catch (e) {
      setToast({text: e instanceof Error ? e.message : 'ซิงก์โฟลเดอร์ไม่สำเร็จ', error: true});
    } finally {
      setSyncingMirror(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.planInput.id;
    setDeleteTarget(null);
    try {
      const res = await fetch(`/api/spending-plans?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('ลบไม่สำเร็จ');
      setEntries(prev => prev.filter(e => e.plan.planInput.id !== id));
      if (activePlan?.planInput.id === id) {
        setActivePlan(null);
        setActiveBindings([]);
      }
      setToast({text: 'ลบรายงานแผนการใช้จ่ายเงินรวมแล้ว'});
    } catch (e) {
      setToast({text: e instanceof Error ? e.message : 'ลบไม่สำเร็จ', error: true});
    }
  };

  const activeInput = activePlan?.planInput;
  const qMeta = useMemo(
    () =>
      activeInput
        ? getQuarterMeta(activeInput.quarter, activeInput.fiscalYearBE)
        : null,
    [activeInput?.quarter, activeInput?.fiscalYearBE],
  );
  const activeUnit = activeInput?.workUnits[activeUnitIdx] ?? activeInput?.workUnits[0];
  const unitSum = useMemo(() => (activeUnit ? sumWorkUnit(activeUnit) : null), [activeUnit]);
  const planSum = useMemo(() => (activeInput ? sumSpendingPlan(activeInput) : null), [activeInput]);

  if (loading) {
    return <WorkspaceLoading label="กำลังโหลดรายงานแผนการใช้จ่ายเงินรวม…" />;
  }

  if (!activePlan) {
    const fiscalYears = Array.from(
      entries.reduce((m, e) => {
        const fy = e.plan.planInput.fiscalYearBE;
        m.set(fy, (m.get(fy) ?? 0) + 1);
        return m;
      }, new Map<number, number>()),
    ).sort((a, b) => b[0] - a[0]);

    const visibleEntries = entries.filter(e => {
      const p = e.plan.planInput;
      if (yearFilter !== 'ALL' && String(p.fiscalYearBE) !== yearFilter) return false;
      if (quarterFilter !== 'ALL' && p.quarter !== quarterFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${p.divisionName} ไตรมาส ${p.quarter} ${p.fiscalYearBE}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const selectedEntry =
      (selectedPlanId ? visibleEntries.find(e => e.plan.planInput.id === selectedPlanId) : null) ??
      visibleEntries[0] ??
      null;
    const hasFilter = yearFilter !== 'ALL' || quarterFilter !== 'ALL' || !!search.trim();
    const clearFilters = () => {
      setYearFilter('ALL');
      setQuarterFilter('ALL');
      setSearch('');
    };

    return (
      <div className="cfe-root">
        <BackgroundActivityPill
          visible={saving || generating || syncingMirror}
          label={syncingMirror ? 'กำลังซิงก์ไฟล์ลงโฟลเดอร์กลาง…' : 'กำลังบันทึกข้อมูล…'}
        />
        {toast && (
          <div
            role="status"
            style={{
              position: 'fixed',
              top: 64,
              right: 20,
              zIndex: 950,
              padding: '10px 14px',
              borderRadius: 10,
              background: toast.error ? '#FEF2F2' : '#ECFDF5',
              border: `1px solid ${toast.error ? '#FECACA' : '#A7F3D0'}`,
              color: toast.error ? '#991B1B' : '#065F46',
              fontSize: 13,
              fontWeight: 600,
              boxShadow: '0 8px 24px rgba(15,23,42,0.14)',
            }}
          >
            {toast.text}
          </div>
        )}
        <SafeDeleteDialog
          open={Boolean(deleteTarget)}
          title="ยืนยันการลบรายงานแผนการใช้จ่ายเงินรวม"
          itemName={
            deleteTarget
              ? `ไตรมาส ${deleteTarget.planInput.quarter}/${deleteTarget.planInput.fiscalYearBE} (${deleteTarget.planInput.divisionName})`
              : ''
          }
          description="ข้อมูลรายงานแผนการใช้จ่ายเงินรวมนี้จะถูกลบออกจากรายการ"
          confirmLabel="ลบรายงาน"
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            void handleConfirmDelete();
          }}
        />

        <WorkspaceTopbarPortal hideModuleTitle>
          <div className="cfe-topbar-bar">
            <div className="cfe-breadcrumb" role="navigation" aria-label="เส้นทางแผนการใช้จ่ายเงินรวม">
              <button
                type="button"
                className={`cfe-crumb-btn${!hasFilter ? ' is-current' : ''}`}
                onClick={clearFilters}
              >
                <Wallet size={14} strokeWidth={1.75} />
                <span>แผนการใช้จ่ายเงินรวม</span>
              </button>
              {yearFilter !== 'ALL' && (
                <>
                  <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                  <span className="cfe-crumb-btn is-current">ปีงบ {yearFilter}</span>
                </>
              )}
              {quarterFilter !== 'ALL' && (
                <>
                  <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                  <span className="cfe-crumb-btn is-current">ไตรมาส {quarterFilter}</span>
                </>
              )}
            </div>

            <div className="cfe-topbar-actions">
              <button type="button" className="cfe-btn-primary" onClick={handleCreateNew}>
                <Plus size={14} strokeWidth={2} />
                <span>สร้างไตรมาสใหม่</span>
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
            </div>
          </div>
        </WorkspaceTopbarPortal>

        <div className="cfe-body">
          <aside className="cfe-rail" aria-label="หมวดหมู่แผนการใช้จ่ายเงิน">
            <div className="cfe-rail-group">
              <button
                type="button"
                className={`cfe-rail-item${!hasFilter ? ' is-active' : ''}`}
                onClick={clearFilters}
              >
                <span className="cfe-rail-item-left">
                  <FolderOpen size={14} strokeWidth={1.75} />
                  <span className="cfe-rail-item-label">รายงานทั้งหมด</span>
                </span>
                <span className="cfe-rail-count">{entries.length}</span>
              </button>
            </div>

            {fiscalYears.length > 0 && (
              <div className="cfe-rail-group">
                <div className="cfe-rail-heading">ปีงบประมาณ</div>
                {fiscalYears.map(([fy, count]) => (
                  <button
                    key={fy}
                    type="button"
                    className={`cfe-rail-item${yearFilter === String(fy) ? ' is-active' : ''}`}
                    onClick={() => setYearFilter(prev => (prev === String(fy) ? 'ALL' : String(fy)))}
                  >
                    <span className="cfe-rail-item-left">
                      <Calendar size={13} strokeWidth={1.75} />
                      <span className="cfe-rail-item-label">ปีงบประมาณ {fy}</span>
                    </span>
                    <span className="cfe-rail-count">{count}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">ไตรมาส</div>
              {[1, 2, 3, 4].map(q => {
                const count = entries.filter(e => e.plan.planInput.quarter === q).length;
                return (
                  <button
                    key={q}
                    type="button"
                    className={`cfe-rail-item${quarterFilter === q ? ' is-active' : ''}`}
                    onClick={() => setQuarterFilter(prev => (prev === q ? 'ALL' : q))}
                  >
                    <span className="cfe-rail-item-left">
                      <span className="cfe-status-dot" style={{background: '#0284C7'}} />
                      <span className="cfe-rail-item-label">ไตรมาส {q}</span>
                    </span>
                    <span className="cfe-rail-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="cfe-main" aria-label="รายการแผนการใช้จ่ายเงินรวม">
            <div className="cfe-toolbar">
              <div className="cfe-search-wrap">
                <Search size={13} strokeWidth={1.75} className="cfe-search-icon" />
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="ค้นหาหน่วยงาน, ไตรมาส หรือปีงบประมาณ..."
                />
              </div>
              <span className="cfe-toolbar-meta">{visibleEntries.length} รายการ</span>
              {hasFilter && (
                <button type="button" className="cfe-btn-ghost" onClick={clearFilters}>
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            <div className="cfe-canvas">
              {visibleEntries.length === 0 ? (
                <div className="cfe-empty">
                  <Wallet size={36} strokeWidth={1.5} style={{opacity: 0.45}} />
                  <h3>ยังไม่มีรายงานแผนการใช้จ่ายเงินรวม</h3>
                  <button type="button" className="cfe-btn-primary" onClick={handleCreateNew}>
                    <Plus size={14} /> สร้างรายงานไตรมาสใหม่
                  </button>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="cfe-grid">
                  {visibleEntries.map(entry => {
                    const p = entry.plan.planInput;
                    const q = getQuarterMeta(p.quarter, p.fiscalYearBE);
                    const totals = sumSpendingPlan(p);
                    const expectedDocs = 2 + p.workUnits.length;
                    const syncedDocs = entry.bindings.length;
                    const isSelected = selectedEntry?.plan.planInput.id === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`cfe-card${isSelected ? ' is-selected' : ''}`}
                        onClick={() => setSelectedPlanId(p.id)}
                        onDoubleClick={() => openEntry(entry)}
                      >
                        <div className="cfe-card-top">
                          <div className="cfe-card-icon-wrap">
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 6,
                                background: 'var(--t-primary-bg, #05386B)',
                                color: '#FFFFFF',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              Q{p.quarter}/{p.fiscalYearBE}
                            </span>
                            <span
                              className="cfe-status-dot"
                              style={{background: syncedDocs >= expectedDocs ? '#059669' : '#D97706'}}
                            />
                          </div>
                          <button
                            type="button"
                            className="cfe-card-more"
                            aria-label="ลบรายงาน"
                            onClick={e => {
                              e.stopPropagation();
                              setDeleteTarget(entry.plan);
                            }}
                          >
                            <Trash2 size={13} strokeWidth={1.75} />
                          </button>
                        </div>

                        <div className="cfe-card-title">{p.divisionName || 'กองสวัสดิการสังคม'}</div>
                        <div className="cfe-card-sub">
                          ไตรมาส {p.quarter}/{p.fiscalYearBE} ({q.shortRangeLabel})
                        </div>

                        <div className="cfe-card-foot">
                          <span className="cfe-card-pill" style={{fontWeight: 700}}>
                            {fmtNum(totals.total)} ฿
                          </span>
                          <span className="cfe-card-pill">
                            {syncedDocs}/{expectedDocs} ฉบับ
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
                        <th>หน่วยงาน / ช่วงเดือน</th>
                        <th style={{width: 96}}>ไตรมาส</th>
                        <th style={{width: 72, textAlign: 'center'}}>งาน</th>
                        <th style={{width: 120, textAlign: 'right'}}>รวมเงิน (บาท)</th>
                        <th style={{width: 82, textAlign: 'center'}}>เอกสาร</th>
                        <th style={{width: 96, textAlign: 'right'}}>จัดการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEntries.map(entry => {
                        const p = entry.plan.planInput;
                        const q = getQuarterMeta(p.quarter, p.fiscalYearBE);
                        const totals = sumSpendingPlan(p);
                        const expectedDocs = 2 + p.workUnits.length;
                        const syncedDocs = entry.bindings.length;
                        const isSelected = selectedEntry?.plan.planInput.id === p.id;
                        return (
                          <tr
                            key={p.id}
                            className={isSelected ? 'is-selected' : ''}
                            onClick={() => setSelectedPlanId(p.id)}
                            onDoubleClick={() => openEntry(entry)}
                          >
                            <td>
                              <div className="cfe-list-name-cell">
                                <span
                                  className="cfe-status-dot"
                                  style={{background: syncedDocs >= expectedDocs ? '#059669' : '#D97706'}}
                                />
                                <div style={{minWidth: 0}}>
                                  <div className="cfe-list-title">{p.divisionName || 'กองสวัสดิการสังคม'}</div>
                                  <div className="cfe-list-sub">{q.shortRangeLabel}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                              Q{p.quarter}/{p.fiscalYearBE}
                            </td>
                            <td style={{textAlign: 'center', fontVariantNumeric: 'tabular-nums'}}>{p.workUnits.length}</td>
                            <td style={{textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, whiteSpace: 'nowrap'}}>
                              {fmtNum(totals.total)}
                            </td>
                            <td style={{textAlign: 'center', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                              {syncedDocs}/{expectedDocs}
                            </td>
                            <td style={{textAlign: 'right', whiteSpace: 'nowrap'}} onClick={e => e.stopPropagation()}>
                              <div style={{display: 'inline-flex', gap: 4}}>
                                <button
                                  type="button"
                                  className="cfe-icon-btn"
                                  style={{width: 26, height: 26}}
                                  title="คัดลอกไปไตรมาสถัดไป"
                                  onClick={() => handleCloneNextQuarter(entry.plan)}
                                >
                                  <Copy size={12} strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  className="cfe-icon-btn"
                                  style={{width: 26, height: 26, color: 'var(--t-danger-text, #DC2626)'}}
                                  title="ลบรายงาน"
                                  onClick={() => setDeleteTarget(entry.plan)}
                                >
                                  <Trash2 size={12} strokeWidth={1.75} />
                                </button>
                              </div>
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
            <aside className="cfe-inspector" aria-label="รายละเอียดรายงานแผนการใช้จ่ายเงิน">
              {selectedEntry ? (
                (() => {
                  const p = selectedEntry.plan.planInput;
                  const q = getQuarterMeta(p.quarter, p.fiscalYearBE);
                  const totals = sumSpendingPlan(p);
                  const expectedDocs = 2 + p.workUnits.length;
                  return (
                    <>
                      <div className="cfe-inspector-head">
                        <div className="cfe-inspector-title-row">
                          <span className="cfe-card-pill" style={{fontWeight: 700, flexShrink: 0}}>
                            Q{p.quarter}/{p.fiscalYearBE}
                          </span>
                          <h3 className="cfe-inspector-title">{p.divisionName || 'กองสวัสดิการสังคม'}</h3>
                        </div>
                        <div className="cfe-inspector-actions">
                          <button
                            type="button"
                            className="cfe-btn-primary"
                            style={{flex: 1, justifyContent: 'center'}}
                            onClick={() => openEntry(selectedEntry)}
                          >
                            <FolderOpen size={13} strokeWidth={1.75} />
                            <span>เปิดแก้ไข</span>
                          </button>
                          <button
                            type="button"
                            className="cfe-btn-ghost"
                            title="คัดลอกไปไตรมาสถัดไป"
                            onClick={() => handleCloneNextQuarter(selectedEntry.plan)}
                          >
                            <Copy size={13} strokeWidth={1.75} />
                            <span>ไตรมาสถัดไป</span>
                          </button>
                        </div>
                      </div>
                      <div className="cfe-inspector-body">
                        <div className="cfe-meta-grid">
                          <div className="cfe-meta-row">
                            <span>ช่วงเดือน</span>
                            <strong>{q.shortRangeLabel}</strong>
                          </div>
                          <div className="cfe-meta-row">
                            <span>ยอดรวม</span>
                            <strong style={{fontVariantNumeric: 'tabular-nums'}}>{fmtNum(totals.total)} บาท</strong>
                          </div>
                          <div className="cfe-meta-row">
                            <span>จำนวนงาน</span>
                            <strong>{p.workUnits.length} งาน</strong>
                          </div>
                          <div className="cfe-meta-row">
                            <span>เอกสารที่สร้าง</span>
                            <strong style={{fontVariantNumeric: 'tabular-nums'}}>
                              {selectedEntry.bindings.length}/{expectedDocs} ฉบับ
                            </strong>
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="cfe-inspector-empty">
                  <Wallet size={28} strokeWidth={1.5} style={{opacity: 0.4}} />
                  <span>เลือกรายงานเพื่อดูรายละเอียด</span>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        padding: '18px 22px 48px',
        maxWidth: 1240,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <BackgroundActivityPill
        visible={saving || generating || syncingMirror}
        label={
          generating
            ? 'กำลังสร้างชุดเอกสารแผนการใช้จ่ายเงินรวม…'
            : syncingMirror
              ? 'กำลังซิงก์ไฟล์ลงโฟลเดอร์กลาง…'
              : 'กำลังบันทึกข้อมูล…'
        }
      />

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 64,
            right: 20,
            zIndex: 950,
            padding: '10px 14px',
            borderRadius: 10,
            background: toast.error ? '#FEF2F2' : '#ECFDF5',
            border: `1px solid ${toast.error ? '#FECACA' : '#A7F3D0'}`,
            color: toast.error ? '#991B1B' : '#065F46',
            fontSize: 13,
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(15,23,42,0.14)',
          }}
        >
          {toast.text}
        </div>
      )}

      <SafeDeleteDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบรายงานแผนการใช้จ่ายเงินรวม"
        itemName={
          deleteTarget
            ? `ไตรมาส ${deleteTarget.planInput.quarter}/${deleteTarget.planInput.fiscalYearBE} (${deleteTarget.planInput.divisionName})`
            : ''
        }
        description="ข้อมูลรายงานแผนการใช้จ่ายเงินรวมนี้จะถูกลบออกจากรายการ"
        confirmLabel="ลบรายงาน"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />

      {activeInput &&
        qMeta &&
        activeUnit &&
        unitSum &&
        planSum && (
          <>
            {/* Sticky Action Header -> Portaled cleanly into Dynamic Topbar */}
            <WorkspaceTopbarPortal hideModuleTitle>
              <div style={{display: 'flex', alignItems: 'center', gap: 7, width: '100%', minWidth: 0}}>
                <button
                  type="button"
                  className="topbar-compact-btn"
                  aria-label="กลับรายการทั้งหมด"
                  title="กลับรายการทั้งหมด"
                  style={{flexShrink: 0, padding: '4px 7px'}}
                  onClick={() => {
                    if (dirty && !confirm('มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการกลับหน้ารายการหรือไม่?')) {
                      return;
                    }
                    setActivePlan(null);
                    setActiveBindings([]);
                  }}
                >
                  <ArrowLeft size={14} strokeWidth={1.75} />
                </button>

                <div style={{display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: '1 1 0', overflow: 'hidden'}}>
                  <strong
                    title={`แผนการใช้จ่ายเงินรวม ไตรมาส ${activeInput.quarter}/${activeInput.fiscalYearBE} (${qMeta.rangeLabel})`}
                    style={{fontSize: 13, fontWeight: 700, color: 'var(--t-ink, #0F172A)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0}}
                  >
                    แผนใช้จ่าย Q{activeInput.quarter}/{activeInput.fiscalYearBE}
                  </strong>
                  <span style={{fontSize: 11, color: 'var(--t-muted, #64748B)', whiteSpace: 'nowrap', flexShrink: 0, fontVariantNumeric: 'tabular-nums'}}>
                    {activeInput.workUnits.length} งาน
                  </span>
                </div>

                <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0}}>
                  <button
                    type="button"
                    className={`topbar-compact-btn${dirty ? ' is-primary' : ''}`}
                    disabled={busy}
                    title="บันทึก (Ctrl+S)"
                    onClick={() => void handleSave()}
                  >
                    {saving ? (
                      <Loader2 size={13.5} strokeWidth={1.75} className="spin" />
                    ) : (
                      <Save size={13.5} strokeWidth={1.75} />
                    )}
                    <span>บันทึก</span>
                  </button>

                  <button
                    type="button"
                    className="topbar-compact-btn is-primary"
                    disabled={busy}
                    title={activeBindings.length > 0 ? 'ซิงก์อัปเดตเอกสารทั้งชุด' : 'สร้างเอกสารครบชุด'}
                    onClick={() =>
                      void handleGenerateCoreDocs(activeBindings.length > 0 ? 'sync' : 'create')
                    }
                    style={{fontVariantNumeric: 'tabular-nums'}}
                  >
                    {generating ? (
                      <Loader2 size={13.5} strokeWidth={1.75} className="spin" />
                    ) : activeBindings.length > 0 ? (
                      <RefreshCw size={13.5} strokeWidth={1.75} />
                    ) : (
                      <FileSpreadsheet size={13.5} strokeWidth={1.75} />
                    )}
                    <span>{activeBindings.length > 0 ? `ซิงก์ (${2 + activeInput.workUnits.length})` : `สร้าง (${2 + activeInput.workUnits.length})`}</span>
                  </button>

                  {activeBindings.length > 0 && (
                    <button
                      type="button"
                      className="topbar-compact-btn"
                      disabled={busy}
                      aria-label="ซิงก์โฟลเดอร์"
                      title="ซิงก์โฟลเดอร์กลาง"
                      style={{padding: '4px 7px'}}
                      onClick={() => void handleSyncMirror(activeInput.id)}
                    >
                      <FolderSync size={13.5} strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            </WorkspaceTopbarPortal>

            {/* Generated Core Documents Strip */}
            {activeBindings.length > 0 && (
              <div style={{...CARD, display: 'flex', flexDirection: 'column', gap: 10}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                  <div style={{display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}>
                    <CheckCircle2 size={16} strokeWidth={1.75} color="#0D9488" />
                    เอกสารชุดพร้อมพิมพ์ / ส่งออก ({activeBindings.length} ฉบับ)
                  </div>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10}}>
                  {activeBindings.map(b => {
                    const matchedUnit = b.doc_key.startsWith('unit:')
                      ? activeInput.workUnits.find(u => u.id === b.doc_key.slice(5))
                      : undefined;
                    const docLabel =
                      b.doc_key === 'memo'
                        ? 'บันทึกข้อความ ขอส่งรายงานแผนการใช้จ่ายเงินรวม (ต้นฉบับ)'
                        : b.doc_key === 'memo-copy'
                          ? 'บันทึกข้อความ ขอส่งรายงานแผนการใช้จ่ายเงินรวม (สำเนาคู่ฉบับ)'
                          : matchedUnit
                            ? `แผนการใช้จ่ายเงินรวม — ${matchedUnit.workName}`
                            : b.draft?.subject || b.doc_key;
                    return (
                      <div
                        key={b.doc_key}
                        style={{
                          background: 'var(--t-surface, #FFFFFF)',
                          border: '1px solid #CBD5E1',
                          borderRadius: 10,
                          padding: '10px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{display: 'flex', alignItems: 'flex-start', gap: 7}}>
                          {b.doc_key === 'memo' || b.doc_key === 'memo-copy' ? (
                            <FileText size={15} strokeWidth={1.75} color="#05386B" style={{flexShrink: 0, marginTop: 2}} />
                          ) : (
                            <FileSpreadsheet size={15} strokeWidth={1.75} color="#0D9488" style={{flexShrink: 0, marginTop: 2}} />
                          )}
                          <div style={{fontSize: 13, fontWeight: 600, color: 'var(--t-ink, #0F172A)', lineHeight: 1.35}}>
                            {docLabel}
                          </div>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', gap: 6}}>
                          <button
                            type="button"
                            onClick={() => void handleOpenCoreDraft(b.draft_id)}
                            style={{
                              flex: 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5,
                              padding: '6px 8px',
                              borderRadius: 7,
                              border: 'none',
                              background: 'var(--t-primary-bg, #05386B)',
                              color: '#FFFFFF',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <ExternalLink size={12} strokeWidth={1.75} />
                            เปิดแก้ไข / พรีวิว A4
                          </button>
                          <a
                            href={`/api/documents/${b.draft_id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 8px',
                              borderRadius: 7,
                              border: '1px solid #CBD5E1',
                              background: 'var(--t-surface-subtle, #F8FAFC)',
                              color: 'var(--t-ink, #0F172A)',
                              fontSize: 12,
                              fontWeight: 600,
                              textDecoration: 'none',
                            }}
                          >
                            <Download size={12} strokeWidth={1.75} />
                            PDF
                          </a>
                          <a
                            href={`/api/documents/${b.draft_id}/word`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 8px',
                              borderRadius: 7,
                              border: '1px solid #CBD5E1',
                              background: 'var(--t-surface-subtle, #F8FAFC)',
                              color: 'var(--t-ink, #0F172A)',
                              fontSize: 12,
                              fontWeight: 600,
                              textDecoration: 'none',
                            }}
                          >
                            <Download size={12} strokeWidth={1.75} />
                            Word
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Header Metadata Card */}
            <div style={{...CARD, display: 'flex', flexDirection: 'column', gap: 14}}>
              <div style={{fontSize: 14, fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}>
                ข้อมูลบันทึกข้อความและรอบไตรมาส
              </div>

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12}}>
                <div>
                  <label style={LABEL}>ปีงบประมาณ พ.ศ.</label>
                  <input
                    type="number"
                    min={2500}
                    max={2700}
                    style={{...INPUT, fontVariantNumeric: 'tabular-nums'}}
                    value={activeInput.fiscalYearBE}
                    onChange={e =>
                      updateInput({fiscalYearBE: Math.max(2500, Number(e.target.value) || 2569)})
                    }
                  />
                </div>

                <div style={{gridColumn: 'span 2'}}>
                  <label style={LABEL}>ไตรมาส ({qMeta.rangeLabel})</label>
                  <div style={{display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6}}>
                    {([1, 2, 3, 4] as const).map(q => {
                      const selected = activeInput.quarter === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => updateInput({quarter: q})}
                          style={{
                            padding: '7px 8px',
                            borderRadius: 8,
                            border: `1px solid ${selected ? 'var(--t-primary-border, #05386B)' : 'var(--t-border-strong, #CBD5E1)'}`,
                            background: selected ? 'var(--t-primary-bg, #05386B)' : 'var(--t-secondary-bg, #FFFFFF)',
                            color: selected ? 'var(--t-primary-text, #FFFFFF)' : 'var(--t-ink, #0F172A)',
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          ไตรมาส {q}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label style={LABEL}>เลขที่หนังสือ (ที่)</label>
                  <input
                    type="text"
                    placeholder="เช่น ภก 52906/..."
                    style={INPUT}
                    value={activeInput.memoNo}
                    onChange={e => updateInput({memoNo: e.target.value})}
                  />
                </div>

                <div>
                  <label style={LABEL}>วันที่บันทึกข้อความ</label>
                  <input
                    type="date"
                    style={INPUT}
                    value={activeInput.memoDate}
                    onChange={e => updateInput({memoDate: e.target.value})}
                  />
                </div>

                <div>
                  <label style={LABEL}>กำหนดส่งกองคลัง (ภายในวันที่)</label>
                  <input
                    type="date"
                    style={INPUT}
                    value={activeInput.dueDate}
                    onChange={e => updateInput({dueDate: e.target.value})}
                  />
                </div>
              </div>

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12}}>
                <div>
                  <label style={LABEL}>หน่วยงาน (อปท.)</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.organization}
                    onChange={e => updateInput({organization: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>กอง / สำนัก</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.divisionName}
                    onChange={e => updateInput({divisionName: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>งาน / ฝ่าย</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.sectionName}
                    onChange={e => updateInput({sectionName: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>โทรศัพท์</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.phone}
                    onChange={e => updateInput({phone: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>เรียน (ผู้รับบันทึก)</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.recipient}
                    onChange={e => updateInput({recipient: e.target.value})}
                  />
                </div>
              </div>

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12}}>
                <div>
                  <label style={LABEL}>ผู้รายงาน (ลงนามซ้าย)</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.reporterName}
                    onChange={e => updateInput({reporterName: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>ตำแหน่งผู้รายงาน</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.reporterPosition}
                    onChange={e => updateInput({reporterPosition: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>หัวหน้าหน่วยงาน (ลงนามขวา / บันทึกข้อความ)</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.directorName}
                    onChange={e => updateInput({directorName: e.target.value})}
                  />
                </div>
                <div>
                  <label style={LABEL}>ตำแหน่งหัวหน้าหน่วยงาน</label>
                  <input
                    type="text"
                    style={INPUT}
                    value={activeInput.directorPosition}
                    onChange={e => updateInput({directorPosition: e.target.value})}
                  />
                </div>
              </div>
            </div>

            {/* Work-Unit Tabs + 11-Row Numeric Table */}
            <div style={{...CARD, display: 'flex', flexDirection: 'column', gap: 14}}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6}}>
                  {activeInput.workUnits.map((u, idx) => {
                    const active = idx === activeUnitIdx;
                    const s = sumWorkUnit(u);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setActiveUnitIdx(idx)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '7px 12px',
                          borderRadius: 9,
                          border: `1px solid ${active ? 'var(--t-primary-border, #05386B)' : 'var(--t-border-strong, #CBD5E1)'}`,
                          background: active ? 'var(--t-primary-bg, #05386B)' : 'var(--t-secondary-bg, #FFFFFF)',
                          color: active ? 'var(--t-primary-text, #FFFFFF)' : 'var(--t-ink, #0F172A)',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <span>
                          {idx + 1}. {u.workName}
                        </span>
                        <span
                          style={{
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: active ? 'rgba(255,255,255,0.18)' : '#E2E8F0',
                            color: active ? 'var(--t-primary-text, #FFFFFF)' : 'var(--t-ink, #334155)',
                            fontSize: 11.5,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {fmtNum(s.total)}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = activeInput.workUnits.length;
                      const created = createWorkUnit(`งานใหม่ ${nextIdx + 1}`);
                      updateInput({workUnits: [...activeInput.workUnits, created]});
                      setActiveUnitIdx(nextIdx);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '7px 11px',
                      borderRadius: 9,
                      border: '1px dashed #64748B',
                      background: 'transparent',
                      color: 'var(--t-accent-strong, #05386B)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={14} strokeWidth={2} />
                    เพิ่มงานใหม่
                  </button>
                </div>
              </div>

              {/* Active Work Unit Name + Delete */}
              <div style={{display: 'flex', alignItems: 'flex-end', gap: 10}}>
                <div style={{flex: 1}}>
                  <label style={LABEL}>ชื่องาน (บรรทัดที่ 5 บนหัวตาราง A4)</label>
                  <input
                    type="text"
                    style={{...INPUT, fontWeight: 600}}
                    value={activeUnit.workName}
                    onChange={e => updateActiveUnit(u => ({...u, workName: e.target.value}))}
                  />
                </div>
                {activeInput.workUnits.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextUnits = activeInput.workUnits.filter((_, i) => i !== activeUnitIdx);
                      updateInput({workUnits: nextUnits});
                      setActiveUnitIdx(Math.max(0, activeUnitIdx - 1));
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '7px 11px',
                      borderRadius: 8,
                      border: '1px solid #FECACA',
                      background: 'var(--t-surface, #FFFFFF)',
                      color: 'var(--t-danger-text, #DC2626)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                    ลบงานนี้
                  </button>
                )}
              </div>

              {/* 11-Row Numeric Table */}
              <div style={{overflowX: 'auto'}}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    background: 'var(--t-surface, #FFFFFF)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '1px solid #CBD5E1',
                  }}
                >
                  <thead>
                    <tr style={{background: 'var(--t-desk-bg, #E2E8F0)', color: 'var(--t-ink, #0F172A)', fontSize: 12.5}}>
                      <th style={{padding: '8px 8px', width: 52, textAlign: 'center', borderBottom: '1px solid #CBD5E1'}}>
                        ลำดับ
                      </th>
                      <th style={{padding: '8px 10px', textAlign: 'left', borderBottom: '1px solid #CBD5E1'}}>
                        รายการ
                      </th>
                      <th style={{padding: '8px 8px', width: 135, textAlign: 'right', borderBottom: '1px solid #CBD5E1'}}>
                        เดือน {qMeta.months[0]}
                      </th>
                      <th style={{padding: '8px 8px', width: 135, textAlign: 'right', borderBottom: '1px solid #CBD5E1'}}>
                        เดือน {qMeta.months[1]}
                      </th>
                      <th style={{padding: '8px 8px', width: 135, textAlign: 'right', borderBottom: '1px solid #CBD5E1'}}>
                        เดือน {qMeta.months[2]}
                      </th>
                      <th style={{padding: '8px 10px', width: 130, textAlign: 'right', borderBottom: '1px solid #CBD5E1'}}>
                        รวม (บาท)
                      </th>
                      <th style={{padding: '8px 6px', width: 44, textAlign: 'center', borderBottom: '1px solid #CBD5E1'}} title="คัดลอกยอดเดือนแรกให้ครบ 3 เดือน">
                        เท่ากัน
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeUnit.rows.map((row, rowIdx) => {
                      const rowTotal =
                        Math.round(((row.m1 || 0) + (row.m2 || 0) + (row.m3 || 0)) * 100) / 100;
                      const setField = (field: 'm1' | 'm2' | 'm3', raw: string) => {
                        const parsed = raw.trim() === '' ? 0 : Number(raw.replace(/,/g, ''));
                        const val = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
                        updateActiveUnit(u => ({
                          ...u,
                          rows: u.rows.map((r, i) => (i === rowIdx ? {...r, [field]: val} : r)),
                        }));
                      };
                      return (
                        <tr
                          key={row.order}
                          style={{
                            borderBottom: '1px solid #E2E8F0',
                            background: rowIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                          }}
                        >
                          <td
                            style={{
                              padding: '6px 8px',
                              textAlign: 'center',
                              fontSize: 13,
                              color: 'var(--t-muted, #475569)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {row.order}
                          </td>
                          <td style={{padding: '5px 8px'}}>
                            <input
                              type="text"
                              style={{...INPUT, padding: '5px 8px', borderColor: 'transparent', background: 'transparent'}}
                              value={row.label}
                              onChange={e =>
                                updateActiveUnit(u => ({
                                  ...u,
                                  rows: u.rows.map((r, i) =>
                                    i === rowIdx ? {...r, label: e.target.value} : r,
                                  ),
                                }))
                              }
                            />
                          </td>
                          <td style={{padding: '5px 6px'}}>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`${row.label} เดือน ${qMeta.months[0]}`}
                              style={NUM_INPUT}
                              value={row.m1 === 0 ? '' : row.m1}
                              placeholder="0"
                              onChange={e => setField('m1', e.target.value)}
                            />
                          </td>
                          <td style={{padding: '5px 6px'}}>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`${row.label} เดือน ${qMeta.months[1]}`}
                              style={NUM_INPUT}
                              value={row.m2 === 0 ? '' : row.m2}
                              placeholder="0"
                              onChange={e => setField('m2', e.target.value)}
                            />
                          </td>
                          <td style={{padding: '5px 6px'}}>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`${row.label} เดือน ${qMeta.months[2]}`}
                              style={NUM_INPUT}
                              value={row.m3 === 0 ? '' : row.m3}
                              placeholder="0"
                              onChange={e => setField('m3', e.target.value)}
                            />
                          </td>
                          <td
                            style={{
                              padding: '6px 10px',
                              textAlign: 'right',
                              fontSize: 13.5,
                              fontWeight: rowTotal > 0 ? 700 : 400,
                              color: rowTotal > 0 ? '#0F172A' : '#94A3B8',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {fmtNum(rowTotal)}
                          </td>
                          <td style={{padding: '5px 6px', textAlign: 'center'}}>
                            <button
                              type="button"
                              title="คัดลอกยอดเดือนแรกให้เท่ากันทั้ง 3 เดือน"
                              onClick={() =>
                                updateActiveUnit(u => ({
                                  ...u,
                                  rows: u.rows.map((r, i) =>
                                    i === rowIdx ? {...r, m2: r.m1, m3: r.m1} : r,
                                  ),
                                }))
                              }
                              style={{
                                padding: '5px 7px',
                                borderRadius: 6,
                                border: '1px solid #CBD5E1',
                                background: 'var(--t-surface-subtle, #F8FAFC)',
                                color: 'var(--t-ink, #334155)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <Equal size={13} strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{background: 'var(--t-accent-soft-bg, #EFF6FF)', fontWeight: 700, color: 'var(--t-accent-strong, #05386B)', fontSize: 13.5}}>
                      <td colSpan={2} style={{padding: '9px 12px', textAlign: 'center'}}>
                        รวม ({activeUnit.workName})
                      </td>
                      <td style={{padding: '9px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}>
                        {fmtNum(unitSum.m1)}
                      </td>
                      <td style={{padding: '9px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}>
                        {fmtNum(unitSum.m2)}
                      </td>
                      <td style={{padding: '9px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}>
                        {fmtNum(unitSum.m3)}
                      </td>
                      <td style={{padding: '9px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums'}}>
                        {fmtNum(unitSum.total)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Note */}
              <div>
                <label style={LABEL}>หมายเหตุ (แสดงใต้ตารางของงานนี้)</label>
                <textarea
                  rows={2}
                  placeholder="ปล่อยว่างได้ (ระบบจะพิมพ์เส้นประ 2 บรรทัดให้อัตโนมัติ)"
                  style={{...INPUT, resize: 'vertical'}}
                  value={activeUnit.note}
                  onChange={e => updateActiveUnit(u => ({...u, note: e.target.value}))}
                />
              </div>

              {/* Grand Total Bar across all work units */}
              <div
                style={{
                  background: 'var(--t-surface, #FFFFFF)',
                  border: '1px solid #CBD5E1',
                  borderRadius: 10,
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <div style={{fontSize: 13, fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}>
                  สรุปรวมทุกงานของกอง ({activeInput.workUnits.length} งาน)
                </div>
                <div style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, fontSize: 13}}>
                  <span style={{color: 'var(--t-muted, #475569)'}}>
                    {qMeta.months[0]}: <strong style={{color: 'var(--t-ink, #0F172A)'}}>{fmtNum(planSum.m1)}</strong>
                  </span>
                  <span style={{color: 'var(--t-muted, #475569)'}}>
                    {qMeta.months[1]}: <strong style={{color: 'var(--t-ink, #0F172A)'}}>{fmtNum(planSum.m2)}</strong>
                  </span>
                  <span style={{color: 'var(--t-muted, #475569)'}}>
                    {qMeta.months[2]}: <strong style={{color: 'var(--t-ink, #0F172A)'}}>{fmtNum(planSum.m3)}</strong>
                  </span>
                  <span style={{color: 'var(--t-accent-strong, #05386B)', fontWeight: 700}}>
                    รวมทั้งไตรมาส: {fmtNum(planSum.total)} บาท
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
    </div>
  );
}
