'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {
  Archive,
  BellRing,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  ChevronRight,
  Database,
  FolderOpen,
  FolderSync,
  LayoutGrid,
  List,
  MoreHorizontal,
  PanelRight,
  PencilLine,
  PieChart,
  Plus,
  Route,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {WorkspaceTopbarPortal} from '@/components/ui/WorkspaceTopbarPortal';
import '@/components/cases/cases-explorer.css';
import {BudgetSummaryCard} from './BudgetSummaryCard';
import {ProcurementMirrorModal} from './modals/ProcurementMirrorModal';
import {defaultCaseTracker,type CaseWorkStatus,type StoredCase} from '@/lib/procurement/workspace/model';
import {
  CASE_SORT_OPTIONS,
  collectDueWorkflowReminders,
  deriveCaseFiscalYear,
  deriveCaseMonthKey,
  FISCAL_MONTH_ORDER,
  formatThaiMonthYear,
  formatThaiShortDate,
  getExportDateState,
  NOTE_QUICK_CHIPS,
  sortCases,
  summarizeCaseNumbers,
  WORK_STATUS_LIST,
  WORK_STATUS_MAP,
  type CaseSortMode,
} from '@/lib/procurement/workspace/tracker';
import {procurementJson} from '@/lib/procurement/storage/client-request';
import {formAmounts,money} from './fields';

const TYPE_META: Record<'BUY' | 'HIRE' | 'RENT', {label: string; color: string; bg: string}> = {
  BUY: {label: 'จัดซื้อ', color: '#0369A1', bg: '#E0F2FE'},
  HIRE: {label: 'จัดจ้าง', color: '#047857', bg: '#DCFCE7'},
  RENT: {label: 'เช่า', color: '#B45309', bg: '#FEF3C7'},
};

const STATUS_DOT_COLOR: Record<CaseWorkStatus, string> = {
  PREPARING_APPROVAL: '#64748B',
  ROUTING_SIGNATURES: '#D97706',
  ACCRUAL_DEBT: '#0284C7',
  PAYMENT_VOUCHER: '#7C3AED',
  COMPLETED: '#16A34A',
};

export function ProcurementCaseList({
  cases,
  error,
  busy,
  onStartNew,
  onOpenCirculars,
  onOpenAiImport,
  onOpen,
  onOpenWorkflow,
  onQuickSave,
  onOpenMaster,
  onOpenArchive,
  onOpenSample,
  children,
}:{
  cases:StoredCase[];
  error:string;
  busy:boolean;
  onStartNew:(type:'BUY'|'HIRE'|'RENT')=>void;
  onOpenCirculars?:()=>void;
  onOpenAiImport?:()=>void;
  onOpen:(record:StoredCase)=>void;
  onOpenWorkflow?:(record:StoredCase)=>void;
  onQuickSave:(record:StoredCase)=>Promise<void>;
  onOpenMaster:()=>void;
  onOpenArchive:()=>void;
  onOpenSample:(kind:'1520'|'22890'|'hire')=>void;
  children?:ReactNode;
}){
  const [typeFilter,setTypeFilter]=useState<'ALL'|'BUY'|'HIRE'|'RENT'>('ALL');
  const [yearFilter,setYearFilter]=useState<string>('ALL');
  const [monthFilter,setMonthFilter]=useState<string>('ALL');
  const [statusFilter,setStatusFilter]=useState<'ALL'|CaseWorkStatus>('ALL');
  const [sortMode,setSortMode]=useState<CaseSortMode>('ORDER');
  const [search,setSearch]=useState('');
  const [viewMode,setViewMode]=useState<'grid'|'list'>('grid');
  const [inspectorOpen,setInspectorOpen]=useState(true);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [newMenuOpen,setNewMenuOpen]=useState(false);
  const [moreMenuOpen,setMoreMenuOpen]=useState(false);
  const [cardMenuId,setCardMenuId]=useState<string|null>(null);

  const [showBudgetSummary,setShowBudgetSummary]=useState(false);
  const [showMirrorModal,setShowMirrorModal]=useState(false);
  const [editingId,setEditingId]=useState<string|null>(null);
  const [draftStatus,setDraftStatus]=useState<CaseWorkStatus>('PREPARING_APPROVAL');
  const [draftMonth,setDraftMonth]=useState('');
  const [draftExportDate,setDraftExportDate]=useState('');
  const [draftSortOrder,setDraftSortOrder]=useState('');
  const [draftNote,setDraftNote]=useState('');
  const [savingNote,setSavingNote]=useState(false);
  const [updatingId,setUpdatingId]=useState<string|null>(null);
  const [sendingDigest,setSendingDigest]=useState(false);
  const [noteMessage,setNoteMessage]=useState('');

  useEffect(() => {
    const closeMenus = () => {
      setNewMenuOpen(false);
      setMoreMenuOpen(false);
      setCardMenuId(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const dueReminders=useMemo(()=>collectDueWorkflowReminders(cases),[cases]);

  async function sendDailyDigestToLine(){
    if(sendingDigest||busy)return;
    setSendingDigest(true);
    setNoteMessage('');
    try{
      const res=await procurementJson<{ok:boolean;message:string}>(
        '/api/procurement/reminders',
        {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'DAILY_DIGEST'})},
        'ส่งแจ้งเตือน LINE ไม่สำเร็จ',
      );
      setNoteMessage(res.message);
    }catch(e){
      setNoteMessage(e instanceof Error?e.message:'ส่งแจ้งเตือน LINE ไม่สำเร็จ');
    }finally{
      setSendingDigest(false);
    }
  }

  const caseAmount=(r:StoredCase)=>formAmounts(r.caseInput.items,r.caseInput.vendor.isVatRegistered).grandTotal||0;

  const fiscalYears=useMemo(()=>{
    const map=new Map<number,number>();
    for(const item of cases){
      const fy=deriveCaseFiscalYear(item);
      map.set(fy,(map.get(fy)??0)+1);
    }
    return Array.from(map.entries()).sort((a,b)=>b[0]-a[0]);
  },[cases]);

  const statusCounts=useMemo(()=>{
    const map=new Map<CaseWorkStatus,number>();
    for(const item of cases){
      const st=item.tracker?.status??'PREPARING_APPROVAL';
      map.set(st,(map.get(st)??0)+1);
    }
    return map;
  },[cases]);

  const typeCounts=useMemo(()=>{
    const c={BUY:0,HIRE:0,RENT:0};
    for(const item of cases){
      const t=item.caseInput.procurementType;
      if(t==='BUY'||t==='HIRE'||t==='RENT')c[t]++;
    }
    return c;
  },[cases]);

  const yearScoped=useMemo(
    ()=>yearFilter==='ALL'?cases:cases.filter(r=>String(deriveCaseFiscalYear(r))===yearFilter),
    [cases,yearFilter],
  );

  const monthOptions=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const item of yearScoped){
      const key=deriveCaseMonthKey(item);
      if(key)counts.set(key,(counts.get(key)??0)+1);
    }
    return Array.from(counts.entries()).sort(([a],[b])=>{
      if(yearFilter!=='ALL'){
        const idxA=FISCAL_MONTH_ORDER.indexOf(a.slice(5,7) as typeof FISCAL_MONTH_ORDER[number]);
        const idxB=FISCAL_MONTH_ORDER.indexOf(b.slice(5,7) as typeof FISCAL_MONTH_ORDER[number]);
        if(idxA!==idxB)return idxB-idxA;
      }
      return b.localeCompare(a);
    });
  },[yearScoped,yearFilter]);

  const shown=useMemo(()=>{
    const q=search.trim().toLowerCase();
    const filtered=yearScoped.filter(r=>{
      if(monthFilter!=='ALL'&&deriveCaseMonthKey(r)!==monthFilter)return false;
      if(statusFilter!=='ALL'&&(r.tracker?.status??'PREPARING_APPROVAL')!==statusFilter)return false;
      if(typeFilter!=='ALL'&&r.caseInput.procurementType!==typeFilter)return false;
      if(q){
        const hay=[
          r.caseInput.projectTitleShort,
          r.caseInput.vendor.shopName,
          r.caseInput.budgetLine.categoryGroup,
          r.caseInput.budgetLine.categoryType,
          r.caseInput.purposeText,
          r.caseInput.docs.laasContractNo,
          r.caseInput.docs.egpProjectNo,
          r.tracker?.note,
        ].filter(Boolean).join(' ').toLowerCase();
        if(!hay.includes(q))return false;
      }
      return true;
    });
    return sortCases(filtered,sortMode,caseAmount);
  },[yearScoped,monthFilter,statusFilter,typeFilter,search,sortMode]);

  const totalAmountShown=useMemo(()=>shown.reduce((n,r)=>n+caseAmount(r),0),[shown]);

  const selectedCase=useMemo(()=>{
    if(selectedId){
      const found=shown.find(c=>c.caseInput.id===selectedId);
      if(found)return found;
    }
    return shown[0]??null;
  },[shown,selectedId]);

  const hasActiveFilter=yearFilter!=='ALL'||monthFilter!=='ALL'||statusFilter!=='ALL'||typeFilter!=='ALL'||!!search.trim();

  function clearFilters(){
    setYearFilter('ALL');
    setMonthFilter('ALL');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setSearch('');
  }

  function openNoteEditor(r:StoredCase){
    if(editingId===r.caseInput.id){setEditingId(null);return;}
    const tr=r.tracker??defaultCaseTracker();
    setEditingId(r.caseInput.id);
    setDraftStatus(tr.status);
    setDraftMonth(tr.workMonth??'');
    setDraftExportDate(tr.exportSignDate??'');
    setDraftSortOrder(tr.sortOrder!=null?String(tr.sortOrder):'');
    setDraftNote(tr.note??'');
    setNoteMessage('');
  }

  function appendChip(text:string){
    setDraftNote(prev=>{
      const trimmed=prev.trim();
      if(!trimmed)return text;
      if(trimmed.includes(text))return trimmed;
      return `${trimmed} · ${text}`;
    });
  }

  async function saveQuickNote(r:StoredCase){
    setSavingNote(true);
    setNoteMessage('');
    try{
      const parsedOrder=draftSortOrder.trim()?Math.max(1,Math.min(99999,Math.floor(Number(draftSortOrder)))):null;
      const updated:StoredCase={
        ...structuredClone(r),
        tracker:{
          status:draftStatus,
          workMonth:draftMonth.trim(),
          exportSignDate:draftExportDate.trim(),
          hardDeadline:r.tracker?.hardDeadline??'',
          sortOrder:Number.isFinite(parsedOrder)?parsedOrder:null,
          note:draftNote.trim(),
          workflowReminders:r.tracker?.workflowReminders??[],
        },
      };
      await onQuickSave(updated);
      setEditingId(null);
      setNoteMessage('บันทึกขั้นตอน กำหนดส่ง และโน้ตเรียบร้อยแล้ว');
    }finally{
      setSavingNote(false);
    }
  }

  async function handleInlineStatusChange(r:StoredCase,nextStatus:CaseWorkStatus){
    if(updatingId||busy)return;
    setUpdatingId(r.caseInput.id);
    setNoteMessage('');
    try{
      const cur=r.tracker??defaultCaseTracker();
      const updated:StoredCase={
        ...structuredClone(r),
        tracker:{...cur,status:nextStatus},
      };
      await onQuickSave(updated);
      setNoteMessage(`อัปเดตขั้นตอนงานเป็น “${WORK_STATUS_MAP[nextStatus].label}” แล้ว`);
    }finally{
      setUpdatingId(null);
    }
  }

  const editingCase = useMemo(
    () => (editingId ? cases.find(c => c.caseInput.id === editingId) ?? null : null),
    [cases, editingId],
  );

  useEffect(() => {
    if (!editingCase) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingNote) {
        e.preventDefault();
        setEditingId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingCase, savingNote]);

  const selectedSummary = useMemo(
    () => (selectedCase ? summarizeCaseNumbers(selectedCase) : null),
    [selectedCase],
  );

  return (
    <div className="cfe-root">
      <WorkspaceTopbarPortal hideModuleTitle>
        <div className="cfe-topbar-bar">
          <div className="cfe-breadcrumb" role="navigation" aria-label="เส้นทางจัดซื้อจัดจ้าง">
            <button
              type="button"
              className={`cfe-crumb-btn${!hasActiveFilter ? ' is-current' : ''}`}
              onClick={clearFilters}
            >
              <ShoppingBag size={14} strokeWidth={1.75} />
              <span>จัดซื้อจัดจ้าง</span>
            </button>
            {yearFilter !== 'ALL' && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                <button
                  type="button"
                  className="cfe-crumb-btn is-current"
                  onClick={() => setMonthFilter('ALL')}
                >
                  ปีงบ {yearFilter}
                </button>
              </>
            )}
            {typeFilter !== 'ALL' && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                <span className="cfe-crumb-btn is-current">{TYPE_META[typeFilter].label}</span>
              </>
            )}
            {statusFilter !== 'ALL' && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} className="cfe-crumb-sep" />
                <span className="cfe-crumb-btn is-current">{WORK_STATUS_MAP[statusFilter].shortLabel}</span>
              </>
            )}
          </div>

          <div className="cfe-topbar-actions">
            <div className="cfe-menu-anchor">
              <button
                type="button"
                className="cfe-btn-primary"
                onClick={e => {
                  e.stopPropagation();
                  setNewMenuOpen(v => !v);
                  setMoreMenuOpen(false);
                }}
              >
                <Plus size={14} strokeWidth={2} />
                <span>สร้างงานใหม่</span>
              </button>
              {newMenuOpen && (
                <div className="cfe-dropdown" onClick={e => e.stopPropagation()}>
                  <button type="button" onClick={() => { setNewMenuOpen(false); onStartNew('BUY'); }}>
                    <ShoppingBag size={14} strokeWidth={1.75} />
                    <span>เริ่มงานจัดซื้อ</span>
                  </button>
                  <button type="button" onClick={() => { setNewMenuOpen(false); onStartNew('HIRE'); }}>
                    <Briefcase size={14} strokeWidth={1.75} />
                    <span>เริ่มงานจัดจ้าง</span>
                  </button>
                  <button type="button" onClick={() => { setNewMenuOpen(false); onStartNew('RENT'); }}>
                    <Building2 size={14} strokeWidth={1.75} />
                    <span>เริ่มงานเช่า</span>
                  </button>
                  {onOpenAiImport && (
                    <>
                      <div className="cfe-dropdown-sep" />
                      <button type="button" onClick={() => { setNewMenuOpen(false); onOpenAiImport(); }}>
                        <Sparkles size={14} strokeWidth={1.75} />
                        <span>สร้างจากไฟล์ (AI)</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="cfe-view-toggle" role="group" aria-label="รูปแบบการแสดงผล">
              <button
                type="button"
                className={viewMode === 'grid' ? 'is-active' : ''}
                title="มุมมองโฟลเดอร์ (Grid)"
                aria-label="มุมมองโฟลเดอร์"
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid size={14} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={viewMode === 'list' ? 'is-active' : ''}
                title="มุมมองรายการ (List)"
                aria-label="มุมมองรายการ"
                onClick={() => setViewMode('list')}
              >
                <List size={14} strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              className={`cfe-icon-btn${inspectorOpen ? ' is-active' : ''}`}
              title={inspectorOpen ? 'ซ่อนแผงรายละเอียด' : 'แสดงแผงรายละเอียด'}
              aria-label="สลับแผงรายละเอียด"
              onClick={() => setInspectorOpen(v => !v)}
            >
              <PanelRight size={14} strokeWidth={1.75} />
            </button>

            <div className="cfe-menu-anchor">
              <button
                type="button"
                className="cfe-icon-btn"
                title="เครื่องมือเพิ่มเติม"
                aria-label="เครื่องมือเพิ่มเติม"
                onClick={e => {
                  e.stopPropagation();
                  setMoreMenuOpen(v => !v);
                  setNewMenuOpen(false);
                }}
              >
                <MoreHorizontal size={15} strokeWidth={1.75} />
              </button>
              {moreMenuOpen && (
                <div className="cfe-dropdown" onClick={e => e.stopPropagation()}>
                  {onOpenCirculars && (
                    <button type="button" onClick={() => { setMoreMenuOpen(false); onOpenCirculars(); }}>
                      <BookOpen size={14} strokeWidth={1.75} />
                      <span>หนังสือเวียน (ว 804 / ว 119)</span>
                    </button>
                  )}
                  <button type="button" onClick={() => { setMoreMenuOpen(false); setShowBudgetSummary(v => !v); }}>
                    <PieChart size={14} strokeWidth={1.75} />
                    <span>{showBudgetSummary ? 'ซ่อนสรุปงบประมาณ' : 'สรุปงบประมาณ'}</span>
                  </button>
                  <button type="button" onClick={() => { setMoreMenuOpen(false); setShowMirrorModal(true); }}>
                    <FolderSync size={14} strokeWidth={1.75} />
                    <span>สำรองเป็นโฟลเดอร์ (Word/PDF)</span>
                  </button>
                  <button type="button" onClick={() => { setMoreMenuOpen(false); onOpenMaster(); }}>
                    <Database size={14} strokeWidth={1.75} />
                    <span>ข้อมูลหลัก / ร้านค้า</span>
                  </button>
                  <button type="button" onClick={() => { setMoreMenuOpen(false); onOpenArchive(); }}>
                    <Archive size={14} strokeWidth={1.75} />
                    <span>เอกสารที่จัดเก็บเดิม</span>
                  </button>
                  <div className="cfe-dropdown-sep" />
                  <button type="button" onClick={() => { setMoreMenuOpen(false); onOpenSample('1520'); }}>
                    <ShoppingBag size={14} strokeWidth={1.75} />
                    <span>ทดลองตัวอย่างจัดซื้อ (1,520)</span>
                  </button>
                  <button type="button" onClick={() => { setMoreMenuOpen(false); onOpenSample('hire'); }}>
                    <Briefcase size={14} strokeWidth={1.75} />
                    <span>ทดลองตัวอย่างจัดจ้าง</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </WorkspaceTopbarPortal>

      {(error || noteMessage || showBudgetSummary || dueReminders.length > 0) && (
        <div className="cfe-banner-stack">
          {error && <div role="alert" className="pw-banner pw-error" style={{margin: 0}}>{error}</div>}
          {noteMessage && <div role="status" className="pw-banner pw-info" style={{margin: 0}}>{noteMessage}</div>}
          {showBudgetSummary && <BudgetSummaryCard onClose={() => setShowBudgetSummary(false)} />}
          {dueReminders.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 8,
                background: 'var(--t-warn-bg, #FFFBEB)',
                border: '1px solid var(--t-warn-border, #FDE68A)',
                fontSize: 12,
                flexWrap: 'wrap',
              }}
            >
              <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0}}>
                <BellRing size={13} strokeWidth={2} color="#B45309" />
                <strong style={{color: '#92400E'}}>แจ้งเตือนออกเลข ({dueReminders.length}):</strong>
                {dueReminders.slice(0, 3).map(rem => {
                  const targetCase = cases.find(c => c.caseInput.id === rem.caseId);
                  return (
                    <button
                      key={`${rem.caseId}-${rem.stage}`}
                      type="button"
                      className="cfe-btn-ghost"
                      style={{height: 24, fontSize: 11.5, padding: '0 7px'}}
                      onClick={() => { if (targetCase) (onOpenWorkflow ?? onOpen)(targetCase); }}
                    >
                      <span>{rem.projectTitle} · ช่วง {rem.stage} (ค้าง {rem.missingDocs.length})</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="cfe-btn-ghost"
                style={{height: 24, fontSize: 11.5}}
                disabled={busy || sendingDigest}
                onClick={() => void sendDailyDigestToLine()}
              >
                <Send size={12} strokeWidth={1.75} />
                <span>{sendingDigest ? 'กำลังส่ง…' : 'ส่งเข้า LINE'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {showMirrorModal && <ProcurementMirrorModal onClose={() => setShowMirrorModal(false)} />}

      <div className="cfe-body">
        {/* Left Explorer Tree Rail */}
        <aside className="cfe-rail" aria-label="หมวดหมู่จัดซื้อจัดจ้าง">
          <div className="cfe-rail-group">
            <button
              type="button"
              className={`cfe-rail-item${!hasActiveFilter ? ' is-active' : ''}`}
              onClick={clearFilters}
            >
              <span className="cfe-rail-item-left">
                <FolderOpen size={14} strokeWidth={1.75} />
                <span className="cfe-rail-item-label">งานทั้งหมด</span>
              </span>
              <span className="cfe-rail-count">{cases.length}</span>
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
                  onClick={() => {
                    setYearFilter(prev => (prev === String(fy) ? 'ALL' : String(fy)));
                    setMonthFilter('ALL');
                  }}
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
            <div className="cfe-rail-heading">ประเภทงาน</div>
            {(['BUY', 'HIRE', 'RENT'] as const).map(t => (
              <button
                key={t}
                type="button"
                className={`cfe-rail-item${typeFilter === t ? ' is-active' : ''}`}
                onClick={() => setTypeFilter(prev => (prev === t ? 'ALL' : t))}
              >
                <span className="cfe-rail-item-left">
                  <Tag size={13} strokeWidth={1.75} />
                  <span className="cfe-rail-item-label">{TYPE_META[t].label}</span>
                </span>
                <span className="cfe-rail-count">{typeCounts[t]}</span>
              </button>
            ))}
          </div>

          <div className="cfe-rail-group">
            <div className="cfe-rail-heading">ขั้นตอนงาน</div>
            {WORK_STATUS_LIST.map(s => (
              <button
                key={s.value}
                type="button"
                className={`cfe-rail-item${statusFilter === s.value ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(prev => (prev === s.value ? 'ALL' : s.value))}
              >
                <span className="cfe-rail-item-left">
                  <span
                    className="cfe-status-dot"
                    style={{background: STATUS_DOT_COLOR[s.value]}}
                  />
                  <span className="cfe-rail-item-label">{s.shortLabel}</span>
                </span>
                <span className="cfe-rail-count">{statusCounts.get(s.value) ?? 0}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Center Drive Canvas */}
        <section className="cfe-main" aria-label="รายการงานจัดซื้อจัดจ้าง">
          <div className="cfe-toolbar">
            <div className="cfe-search-wrap">
              <Search size={13} strokeWidth={1.75} className="cfe-search-icon" />
              <input
                type="search"
                aria-label="ค้นหางานจัดซื้อจัดจ้าง"
                placeholder="ค้นหาชื่องาน, คู่ค้า, หมวดงบ หรือโน้ต..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            {monthOptions.length > 0 && (
              <select
                aria-label="กรองตามเดือน"
                value={monthFilter}
                onChange={e => setMonthFilter(e.target.value)}
                style={{width: 'auto', minWidth: 120}}
              >
                <option value="ALL">ทุกเดือน</option>
                {monthOptions.map(([key, count]) => (
                  <option key={key} value={key}>
                    {formatThaiMonthYear(key, true)} ({count})
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="เรียงลำดับงาน"
              value={sortMode}
              onChange={e => setSortMode(e.target.value as CaseSortMode)}
              style={{width: 'auto', minWidth: 130}}
            >
              {CASE_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            <span className="cfe-toolbar-meta">
              {shown.length} งาน · {money(totalAmountShown)} บาท
            </span>

            {hasActiveFilter && (
              <button type="button" className="cfe-btn-ghost" onClick={clearFilters}>
                ล้างตัวกรอง
              </button>
            )}
          </div>

          <div className="cfe-canvas">
            {shown.length === 0 ? (
              <div className="cfe-empty">
                <ShoppingBag size={36} strokeWidth={1.5} style={{opacity: 0.45}} />
                <h3>{cases.length === 0 ? 'ยังไม่มีงานจัดซื้อจัดจ้าง' : 'ไม่พบงานที่ตรงกับตัวกรอง'}</h3>
                <p>{cases.length === 0 ? 'เริ่มสร้างงานจัดซื้อ จัดจ้าง หรือเช่าใหม่ได้จากปุ่มด้านบน' : 'ลองเปลี่ยนเงื่อนไขหรือล้างตัวกรอง'}</p>
                <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center'}}>
                  {hasActiveFilter ? (
                    <button type="button" className="cfe-btn-ghost" onClick={clearFilters}>ล้างตัวกรอง</button>
                  ) : (
                    <>
                      <button type="button" className="cfe-btn-primary" onClick={() => onStartNew('BUY')}>+ จัดซื้อ</button>
                      <button type="button" className="cfe-btn-ghost" onClick={() => onStartNew('HIRE')}>+ จัดจ้าง</button>
                      <button type="button" className="cfe-btn-ghost" onClick={() => onStartNew('RENT')}>+ เช่า</button>
                    </>
                  )}
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="cfe-grid">
                {shown.map(r => {
                  const isSelected = selectedCase?.caseInput.id === r.caseInput.id;
                  const typeInfo = TYPE_META[r.caseInput.procurementType] ?? TYPE_META.BUY;
                  const st = r.tracker?.status ?? 'PREPARING_APPROVAL';
                  const stInfo = WORK_STATUS_MAP[st];
                  const nums = summarizeCaseNumbers(r);
                  const amt = caseAmount(r);
                  const fy = deriveCaseFiscalYear(r);
                  const expState = getExportDateState(r.tracker?.exportSignDate ?? '', st);

                  return (
                    <div
                      key={r.caseInput.id}
                      className={`cfe-card${isSelected ? ' is-selected' : ''}`}
                      onClick={() => setSelectedId(r.caseInput.id)}
                      onDoubleClick={() => onOpen(r)}
                    >
                      <div className="cfe-card-top">
                        <div className="cfe-card-icon-wrap">
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 7px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 700,
                              background: typeInfo.bg,
                              color: typeInfo.color,
                            }}
                          >
                            {typeInfo.label}
                          </span>
                          <span
                            className="cfe-status-dot"
                            style={{background: STATUS_DOT_COLOR[st]}}
                            title={stInfo.label}
                          />
                        </div>

                        <div className="cfe-menu-anchor">
                          <button
                            type="button"
                            className="cfe-card-more"
                            aria-label="ตัวเลือกเพิ่มเติม"
                            onClick={e => {
                              e.stopPropagation();
                              setCardMenuId(prev => (prev === r.caseInput.id ? null : r.caseInput.id));
                            }}
                          >
                            <MoreHorizontal size={14} strokeWidth={1.75} />
                          </button>
                          {cardMenuId === r.caseInput.id && (
                            <div className="cfe-dropdown" onClick={e => e.stopPropagation()}>
                              <button type="button" onClick={() => { setCardMenuId(null); onOpen(r); }}>
                                <FolderOpen size={13} strokeWidth={1.75} />
                                <span>เปิดหน้าทำงาน</span>
                              </button>
                              {onOpenWorkflow && (
                                <button type="button" onClick={() => { setCardMenuId(null); onOpenWorkflow(r); }}>
                                  <Route size={13} strokeWidth={1.75} />
                                  <span>ลายแทงออกเลข</span>
                                </button>
                              )}
                              <button type="button" onClick={() => { setCardMenuId(null); openNoteEditor(r); }}>
                                <PencilLine size={13} strokeWidth={1.75} />
                                <span>ตั้งสถานะ / โน้ต</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="cfe-card-title" title={r.caseInput.projectTitleShort}>
                        {r.caseInput.projectTitleShort || '(ไม่ระบุชื่อเรื่อง)'}
                      </div>

                      <div className="cfe-card-sub" title={r.caseInput.vendor.shopName}>
                        {r.caseInput.vendor.shopName || 'ยังไม่ระบุคู่ค้า'} · ปีงบ {fy}
                      </div>

                      <div className="cfe-card-foot">
                        <span
                          className="cfe-card-pill"
                          style={{fontWeight: 700, color: 'var(--t-ink, #0F172A)'}}
                        >
                          {money(amt)} ฿
                        </span>
                        <span className="cfe-card-pill">
                          เลข {nums.filled}/{nums.total}
                        </span>
                        {expState === 'OVERDUE' && (
                          <span className="cfe-card-pill" style={{background: '#FEE2E2', color: '#B91C1C'}}>
                            เลยกำหนด
                          </span>
                        )}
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
                      <th>เรื่อง / คู่ค้า</th>
                      <th style={{width: 72}}>ประเภท</th>
                      <th style={{width: 112, textAlign: 'right'}}>วงเงิน (บาท)</th>
                      <th style={{width: 76, textAlign: 'center'}}>เลขหนังสือ</th>
                      <th style={{width: 146}}>ขั้นตอน</th>
                      <th style={{width: 76, textAlign: 'right'}}>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(r => {
                      const isSelected = selectedCase?.caseInput.id === r.caseInput.id;
                      const typeInfo = TYPE_META[r.caseInput.procurementType] ?? TYPE_META.BUY;
                      const st = r.tracker?.status ?? 'PREPARING_APPROVAL';
                      const nums = summarizeCaseNumbers(r);
                      const amt = caseAmount(r);
                      return (
                        <tr
                          key={r.caseInput.id}
                          className={isSelected ? 'is-selected' : ''}
                          onClick={() => setSelectedId(r.caseInput.id)}
                          onDoubleClick={() => onOpen(r)}
                        >
                          <td>
                            <div className="cfe-list-name-cell">
                              <span
                                className="cfe-status-dot"
                                style={{background: STATUS_DOT_COLOR[st]}}
                              />
                              <div style={{minWidth: 0}}>
                                <div className="cfe-list-title">{r.caseInput.projectTitleShort || '(ไม่ระบุชื่อเรื่อง)'}</div>
                                <div className="cfe-list-sub">{r.caseInput.vendor.shopName || 'ยังไม่ระบุคู่ค้า'}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 7px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                background: typeInfo.bg,
                                color: typeInfo.color,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {typeInfo.label}
                            </span>
                          </td>
                          <td style={{textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, whiteSpace: 'nowrap'}}>
                            {money(amt)}
                          </td>
                          <td style={{textAlign: 'center', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                            {nums.filled}/{nums.total}
                          </td>
                          <td onClick={e => e.stopPropagation()}>
                            <select
                              aria-label={`ขั้นตอนของ ${r.caseInput.projectTitleShort}`}
                              value={st}
                              disabled={updatingId === r.caseInput.id || busy}
                              onChange={e => void handleInlineStatusChange(r, e.target.value as CaseWorkStatus)}
                              style={{height: 26, fontSize: 11.5, padding: '0 6px'}}
                            >
                              {WORK_STATUS_LIST.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.shortLabel}</option>
                              ))}
                            </select>
                          </td>
                          <td style={{textAlign: 'right', whiteSpace: 'nowrap'}} onClick={e => e.stopPropagation()}>
                            <div style={{display: 'inline-flex', gap: 4}}>
                              {onOpenWorkflow && (
                                <button
                                  type="button"
                                  className="cfe-icon-btn"
                                  style={{width: 26, height: 26}}
                                  title="ลายแทงออกเลข"
                                  onClick={() => onOpenWorkflow(r)}
                                >
                                  <Route size={13} strokeWidth={1.75} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="cfe-icon-btn"
                                style={{width: 26, height: 26}}
                                title="โน้ตและกำหนดส่ง"
                                onClick={() => openNoteEditor(r)}
                              >
                                <PencilLine size={13} strokeWidth={1.75} />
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

        {/* Right Quick-Peek Inspector */}
        {inspectorOpen && (
          <aside className="cfe-inspector" aria-label="รายละเอียดงานจัดซื้อจัดจ้าง">
            {selectedCase ? (
              <>
                <div className="cfe-inspector-head">
                  <div className="cfe-inspector-title-row">
                    <span
                      style={{
                        display: 'inline-flex',
                        padding: '2px 7px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        background: (TYPE_META[selectedCase.caseInput.procurementType] ?? TYPE_META.BUY).bg,
                        color: (TYPE_META[selectedCase.caseInput.procurementType] ?? TYPE_META.BUY).color,
                        flexShrink: 0,
                      }}
                    >
                      {(TYPE_META[selectedCase.caseInput.procurementType] ?? TYPE_META.BUY).label}
                    </span>
                    <h3 className="cfe-inspector-title">{selectedCase.caseInput.projectTitleShort}</h3>
                  </div>

                  <div className="cfe-inspector-actions">
                    <button
                      type="button"
                      className="cfe-btn-primary"
                      style={{flex: 1, justifyContent: 'center'}}
                      onClick={() => onOpen(selectedCase)}
                    >
                      <FolderOpen size={13} strokeWidth={1.75} />
                      <span>เปิดทำงาน</span>
                    </button>
                    {onOpenWorkflow && (
                      <button
                        type="button"
                        className="cfe-btn-ghost"
                        onClick={() => onOpenWorkflow(selectedCase)}
                        title="เปิดหน้าลายแทงออกเลข"
                      >
                        <Route size={13} strokeWidth={1.75} />
                        <span>ออกเลข</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="cfe-icon-btn"
                      onClick={() => openNoteEditor(selectedCase)}
                      title="ตั้งสถานะ / โน้ต"
                    >
                      <PencilLine size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <div className="cfe-inspector-body">
                  <div className="cfe-meta-grid">
                    <div className="cfe-meta-row">
                      <span>วงเงิน</span>
                      <strong style={{fontVariantNumeric: 'tabular-nums'}}>{money(caseAmount(selectedCase))} บาท</strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>คู่ค้า</span>
                      <strong>{selectedCase.caseInput.vendor.shopName || '—'}</strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>ปีงบ / เดือน</span>
                      <strong>
                        {deriveCaseFiscalYear(selectedCase)} · {formatThaiMonthYear(deriveCaseMonthKey(selectedCase), true)}
                      </strong>
                    </div>
                    <div className="cfe-meta-row">
                      <span>เลขหนังสือ</span>
                      <strong style={{fontVariantNumeric: 'tabular-nums'}}>
                        {selectedSummary ? `${selectedSummary.filled}/${selectedSummary.total} ฉบับ` : '—'}
                      </strong>
                    </div>
                    {selectedCase.tracker?.exportSignDate && (
                      <div className="cfe-meta-row">
                        <span>กำหนดเสนอเซ็น</span>
                        <strong>{formatThaiShortDate(selectedCase.tracker.exportSignDate)}</strong>
                      </div>
                    )}
                  </div>

                  <div className="cfe-inspector-section">
                    <div className="cfe-inspector-sec-head">
                      <span>ขั้นตอนงาน</span>
                    </div>
                    <select
                      aria-label="เปลี่ยนขั้นตอนงาน"
                      value={selectedCase.tracker?.status ?? 'PREPARING_APPROVAL'}
                      disabled={updatingId === selectedCase.caseInput.id || busy}
                      onChange={e => void handleInlineStatusChange(selectedCase, e.target.value as CaseWorkStatus)}
                    >
                      {WORK_STATUS_LIST.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  {selectedSummary && selectedSummary.missingDocIds.length > 0 && (
                    <div className="cfe-inspector-section">
                      <div className="cfe-inspector-sec-head">
                        <span>เอกสารที่ยังไม่ได้ออกเลข ({selectedSummary.missingDocIds.length})</span>
                      </div>
                      <div style={{display: 'flex', flexWrap: 'wrap', gap: 4}}>
                        {selectedSummary.missingDocIds.map(id => (
                          <span
                            key={id}
                            className="cfe-card-pill"
                            style={{fontVariantNumeric: 'tabular-nums'}}
                          >
                            เอกสาร {id}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedCase.tracker?.note && (
                    <div className="cfe-inspector-section">
                      <div className="cfe-inspector-sec-head">
                        <span>บันทึกช่วยจำ</span>
                      </div>
                      <p className="cfe-inspector-desc">{selectedCase.tracker.note}</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="cfe-inspector-empty">
                <ShoppingBag size={28} strokeWidth={1.5} style={{opacity: 0.4}} />
                <span>เลือกงานเพื่อดูรายละเอียด</span>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Quick Note / Status Modal */}
      {editingCase &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pw-modal-backdrop"
            role="presentation"
            onMouseDown={e => {
              if (e.target === e.currentTarget && !savingNote) setEditingId(null);
            }}
          >
            <div
              className="pw-modal pw-note-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`บันทึกขั้นตอนและโน้ต: ${editingCase.caseInput.projectTitleShort}`}
            >
              <div className="pw-modal-head">
                <div className="pw-modal-title-group">
                  <div className="pw-modal-eyebrow">
                    <CalendarClock size={13} strokeWidth={1.75} />
                    <span>ขั้นตอน · กำหนดส่ง · บันทึกช่วยจำ</span>
                  </div>
                  <h3>{editingCase.caseInput.projectTitleShort}</h3>
                </div>
                <button
                  type="button"
                  className="pw-modal-close"
                  aria-label="ปิดหน้าต่าง"
                  disabled={savingNote}
                  onClick={() => setEditingId(null)}
                >
                  <X size={16} strokeWidth={1.75} />
                </button>
              </div>

              <div className="pw-note-drawer-body">
                <div className="pw-note-grid">
                  <label className="pw-note-month">
                    <span>ขั้นตอนงาน</span>
                    <select
                      aria-label="เลือกขั้นตอนงาน"
                      value={draftStatus}
                      onChange={e => setDraftStatus(e.target.value as CaseWorkStatus)}
                    >
                      {WORK_STATUS_LIST.map(s => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="pw-note-month">
                    <span>วันกำหนด Export เสนอเซ็น</span>
                    <input
                      type="date"
                      aria-label="วันกำหนด Export เอกสารเพื่อเสนอเซ็น"
                      value={draftExportDate}
                      onChange={e => setDraftExportDate(e.target.value)}
                    />
                  </label>

                  <label className="pw-note-month">
                    <span>ลำดับงาน</span>
                    <input
                      type="number"
                      min={1}
                      max={99999}
                      placeholder="อัตโนมัติ"
                      aria-label="ลำดับงานในทะเบียนคุม"
                      value={draftSortOrder}
                      onChange={e => setDraftSortOrder(e.target.value)}
                    />
                  </label>

                  <label className="pw-note-month">
                    <span>เดือนดำเนินงาน</span>
                    <input
                      type="month"
                      aria-label="เดือนที่ดำเนินงาน"
                      value={draftMonth}
                      onChange={e => setDraftMonth(e.target.value)}
                    />
                  </label>
                </div>

                <label className="pw-field">
                  <span>บันทึกช่วยจำ (Note)</span>
                  <textarea
                    rows={4}
                    autoFocus
                    aria-label="บันทึกช่วยจำงาน"
                    placeholder="จดบันทึกความคืบหน้า เลขที่จองแล้ว หรือเอกสารที่ยังขาด…"
                    value={draftNote}
                    onChange={e => setDraftNote(e.target.value)}
                  />
                </label>

                <div className="pw-chips" aria-label="ข้อความบันทึกช่วยจำด่วน">
                  {NOTE_QUICK_CHIPS.map(chip => (
                    <button key={chip} type="button" onClick={() => appendChip(chip)}>
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="pw-row pw-note-drawer-foot" style={{justifyContent: 'flex-end', marginTop: 8}}>
                  <button type="button" disabled={savingNote} onClick={() => setEditingId(null)}>
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    className="pw-primary"
                    disabled={busy || savingNote}
                    onClick={() => void saveQuickNote(editingCase)}
                  >
                    {savingNote ? 'กำลังบันทึก…' : 'บันทึกโน้ตและสถานะ'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {children}
    </div>
  );
}
