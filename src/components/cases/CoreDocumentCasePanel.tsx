'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  FolderOpen,
  FolderPlus,
  Link2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Variable,
  X,
} from 'lucide-react';
import type {Draft, SavedDraft} from '@/lib/document';
import {template} from '@/lib/templates';
import {makeUniqueVarKey} from '@/lib/cases/templatizer';
import type {CaseFolder, CaseVariableKind} from '@/lib/cases/types';
import {
  createBlankCaseFolder,
  currentFiscalYearBE,
  fetchCaseDomain,
  postCaseAction,
} from './client-api';

interface Props {
  draft: Draft;
  savedId?: string;
  allDocuments?: SavedDraft[];
  onChange: (patch: Partial<Draft>) => void;
  onOpenCaseFolder?: (source: {caseId: string; itemId?: string}) => void;
  onOpenSiblingDraft?: (draft: SavedDraft) => void;
  onCaseFolderLoaded?: (folder: CaseFolder | null) => void;
}

const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function CoreDocumentCasePanel({
  draft,
  savedId,
  allDocuments = [],
  onChange,
  onOpenCaseFolder,
  onOpenSiblingDraft,
  onCaseFolderLoaded,
}: Props) {
  const [folders, setFolders] = useState<CaseFolder[]>([]);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [expandedYears, setExpandedYears] = useState<Record<number, boolean>>({});
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newParentId, setNewParentId] = useState('');
  const [newStageTitle, setNewStageTitle] = useState('รอบที่ 1 ขออนุมัติโครงการและคำสั่ง');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [varPopoverOpen, setVarPopoverOpen] = useState(false);
  const [refPopoverOpen, setRefPopoverOpen] = useState(false);
  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarValue, setNewVarValue] = useState('');
  const [newVarKind, setNewVarKind] = useState<CaseVariableKind>('text');
  const [savingVar, setSavingVar] = useState(false);
  const [insertNotice, setInsertNotice] = useState('');
  const lastFocusedRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const lastSelectionRef = useRef<{start: number; end: number; text: string} | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const tokenBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [pickerOpen]);

  const loadFolders = useCallback(async () => {
    try {
      const payload = await fetchCaseDomain();
      setFolders(payload.record.data.folders);
      setVersion(payload.record.version);
    } catch {
      // Non-fatal if user is offline or unauthenticated
    }
  }, []);

  useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    if (!varPopoverOpen && !refPopoverOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (tokenBarRef.current && !tokenBarRef.current.contains(e.target as Node)) {
        setVarPopoverOpen(false);
        setRefPopoverOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVarPopoverOpen(false);
        setRefPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [varPopoverOpen, refPopoverOpen]);

  // Track last focused text input/textarea & selection inside DocumentForm so variable/@ref insert lands at cursor
  useEffect(() => {
    const captureElement = (el: EventTarget | null) => {
      if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) {
        if (!el.closest('[data-case-panel="true"]')) {
          lastFocusedRef.current = el;
          const start = el.selectionStart ?? el.value.length;
          const end = el.selectionEnd ?? el.value.length;
          lastSelectionRef.current = {start, end, text: el.value.slice(start, end)};
        }
      }
    };
    const onFocusIn = (e: FocusEvent) => captureElement(e.target);
    const onSelectionChange = () => captureElement(document.activeElement);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, []);

  const selectedCaseId = draft.caseFolderSource?.caseId ?? '';
  const activeFolder = useMemo(
    () => folders.find(f => f.id === selectedCaseId) ?? null,
    [folders, selectedCaseId],
  );

  useEffect(() => {
    onCaseFolderLoaded?.(activeFolder);
  }, [activeFolder, onCaseFolderLoaded]);

  const siblingDocs = useMemo(() => {
    if (!activeFolder) return [];
    const byId = new Map(allDocuments.map(d => [d.id, d]));
    const stageOrder = new Map(activeFolder.stages.map(s => [s.id, s.order]));
    return activeFolder.items
      .filter(i => i.kind === 'CORE_DOCUMENT')
      .sort((a, b) => {
        const sa = stageOrder.get(a.stageId) ?? 9999;
        const sb = stageOrder.get(b.stageId) ?? 9999;
        return sa !== sb ? sa - sb : a.order - b.order;
      })
      .map(i => ({
        item: i,
        doc: byId.get(i.documentId) ?? null,
      }))
      .filter((entry): entry is {item: typeof entry.item; doc: SavedDraft} => Boolean(entry.doc));
  }, [activeFolder, allDocuments]);

  const currentIdx = useMemo(
    () => (savedId ? siblingDocs.findIndex(s => s.doc.id === savedId) : -1),
    [siblingDocs, savedId],
  );

  function flashInsertNotice(label: string) {
    setInsertNotice(label);
    window.setTimeout(() => {
      setInsertNotice(prev => (prev === label ? '' : prev));
    }, 2600);
  }

  function insertToken(token: string, displayLabel?: string) {
    const el = lastFocusedRef.current;
    if (el && el.isConnected && !el.disabled && !el.readOnly) {
      const sel = lastSelectionRef.current;
      const start = sel ? Math.min(sel.start, el.value.length) : (el.selectionStart ?? el.value.length);
      const end = sel ? Math.min(sel.end, el.value.length) : (el.selectionEnd ?? el.value.length);
      const next = el.value.slice(0, start) + token + el.value.slice(end);
      // Trigger React controlled input change via native setter
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) {
        setter.call(el, next);
        el.dispatchEvent(new Event('input', {bubbles: true}));
        el.focus();
        const caret = start + token.length;
        el.setSelectionRange(caret, caret);
        lastSelectionRef.current = {start: caret, end: caret, text: ''};
        flashInsertNotice(displayLabel ? `แทรก ${displayLabel} แล้ว` : `แทรก ${token} แล้ว`);
        return;
      }
    }

    // Fallback: append directly into the primary body field of the draft
    if (draft.type === 'internal' && draft.bodyMode === 'structured') {
      const sep = draft.background && !draft.background.endsWith(' ') ? ' ' : '';
      onChange({background: `${draft.background}${sep}${token}`});
    } else if (draft.type === 'external' && token.startsWith('{{ref:') && !draft.reference) {
      onChange({reference: token});
    } else {
      const sep = draft.body && !draft.body.endsWith('\n') && !draft.body.endsWith(' ') ? ' ' : '';
      onChange({body: `${draft.body}${sep}${token}`});
    }
    flashInsertNotice(displayLabel ? `แทรก ${displayLabel} แล้ว` : `แทรก ${token} แล้ว`);
  }

  function suggestKeyFromThaiLabel(label: string, usedKeys: Set<string>): string {
    const l = label.trim();
    const map: Array<[RegExp, string]> = [
      [/โครงการ|เรื่อง/, 'projectName'],
      [/งบประมาณ|วงเงิน|จำนวนเงิน|ราคา/, 'budgetAmount'],
      [/วันที่|กำหนดการ/, 'eventDate'],
      [/สถานที่|ห้อง/, 'venue'],
      [/วิทยากร/, 'speakerName'],
      [/ผู้รับผิดชอบ|เจ้าหน้าที่/, 'officerName'],
      [/ปีงบ/, 'fiscalYear'],
      [/จำนวน|คน|ราย/, 'quantity'],
    ];
    for (const [re, base] of map) {
      if (re.test(l)) return makeUniqueVarKey(base, usedKeys);
    }
    return makeUniqueVarKey(l.replace(/[^A-Za-z0-9_]/g, '') || 'caseField', usedKeys);
  }

  async function handleQuickAddVariable() {
    if (!activeFolder || !newVarLabel.trim()) return;
    setSavingVar(true);
    setError('');
    try {
      const usedKeys = new Set(activeFolder.variables.map(v => v.key));
      const key = suggestKeyFromThaiLabel(newVarLabel, usedKeys);
      const updatedFolder: CaseFolder = {
        ...activeFolder,
        variables: [
          ...activeFolder.variables,
          {
            key,
            label: newVarLabel.trim(),
            value: newVarValue.trim(),
            kind: newVarKind,
          },
        ],
        updatedAt: new Date().toISOString(),
      };
      const res = await postCaseAction({
        action: 'upsertFolder',
        expectedVersion: version,
        folder: updatedFolder,
      });
      setFolders(res.record.data.folders);
      setVersion(res.record.version);
      const savedFolder = res.record.data.folders.find(f => f.id === activeFolder.id) ?? updatedFolder;
      onCaseFolderLoaded?.(savedFolder);
      setVarPopoverOpen(false);
      const label = newVarLabel.trim();
      setNewVarLabel('');
      setNewVarValue('');
      setNewVarKind('text');
      insertToken(`{{var.${key}}}`, label);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เพิ่มตัวแปรไม่สำเร็จ');
    } finally {
      setSavingVar(false);
    }
  }

  function handleSelectFolder(value: string) {
    setError('');
    setPickerOpen(false);
    setCreating(false);
    if (!value) {
      onChange({caseFolderSource: undefined});
      return;
    }
    const target = folders.find(f => f.id === value);
    if (!target) return;
    const firstStage = [...target.stages].sort((a, b) => a.order - b.order)[0];
    onChange({
      caseFolderSource: {
        caseId: target.id,
        itemId:
          draft.caseFolderSource?.caseId === target.id
            ? draft.caseFolderSource.itemId
            : `item-${crypto.randomUUID().slice(0, 8)}`,
        stageId: firstStage?.id ?? 'stage-1',
        folderName: target.title,
        docLabel: draft.subject || template(draft.type).name,
      },
    });
  }

  async function handleCreateNewFolder() {
    if (!newTitle.trim()) {
      setError('กรุณาระบุชื่อแฟ้มงานใหม่');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const parentObj = newParentId ? folders.find(f => f.id === newParentId) : undefined;
      const created = createBlankCaseFolder({
        title: newTitle.trim(),
        fiscalYearBE: parentObj?.fiscalYearBE ?? currentFiscalYearBE(),
        category: parentObj?.category || 'โครงการทั่วไป',
        ...(newParentId ? {parentFolderId: newParentId} : {}),
      });
      if (newStageTitle.trim() && created.stages[0]) {
        created.stages[0].title = newStageTitle.trim();
      }
      const res = await postCaseAction({
        action: 'upsertFolder',
        expectedVersion: version,
        folder: created,
      });
      setFolders(res.record.data.folders);
      setVersion(res.record.version);
      setCreating(false);
      setNewTitle('');
      setNewParentId('');
      onChange({
        caseFolderSource: {
          caseId: created.id,
          itemId: `item-${crypto.randomUUID().slice(0, 8)}`,
          stageId: created.stages[0].id,
          folderName: created.title,
          docLabel: draft.subject || template(draft.type).name,
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างแฟ้มงานใหม่ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  const activeFolders = useMemo(
    () => folders.filter(f => f.status !== 'ARCHIVED' || f.id === selectedCaseId),
    [folders, selectedCaseId],
  );

  // Group folders by Fiscal Year -> Root Project Folder -> Sub-Folders
  const groupedByYear = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const byId = new Map(activeFolders.map(f => [f.id, f]));
    const childrenByParent = new Map<string, CaseFolder[]>();
    const roots: CaseFolder[] = [];
    for (const f of activeFolders) {
      if (f.parentFolderId && byId.has(f.parentFolderId) && f.parentFolderId !== f.id) {
        const list = childrenByParent.get(f.parentFolderId) ?? [];
        list.push(f);
        childrenByParent.set(f.parentFolderId, list);
      } else {
        roots.push(f);
      }
    }

    const yearsMap = new Map<
      number,
      Array<{root: CaseFolder; children: CaseFolder[]; monthLabel: string}>
    >();

    for (const root of roots) {
      const allChildren = (childrenByParent.get(root.id) ?? []).sort((a, b) =>
        a.title.localeCompare(b.title, 'th'),
      );
      const rootMatches =
        !q ||
        [root.title, root.category, String(root.fiscalYearBE)].join(' ').toLowerCase().includes(q);
      const matchedChildren = q
        ? allChildren.filter(c =>
            [c.title, c.category, String(c.fiscalYearBE)].join(' ').toLowerCase().includes(q),
          )
        : allChildren;
      if (q && !rootMatches && matchedChildren.length === 0) continue;

      const d = new Date(root.createdAt || root.updatedAt);
      const monthLabel = Number.isNaN(d.getTime()) ? '' : THAI_MONTHS[d.getMonth()] ?? '';
      const entry = {
        root,
        children: rootMatches ? allChildren : matchedChildren,
        monthLabel,
      };
      const list = yearsMap.get(root.fiscalYearBE) ?? [];
      list.push(entry);
      yearsMap.set(root.fiscalYearBE, list);
    }

    return Array.from(yearsMap.entries())
      .sort(([a], [b]) => b - a)
      .map(([year, items]) => ({
        year,
        totalCount: items.reduce((s, it) => s + 1 + it.children.length, 0),
        items: items.sort((a, b) => b.root.updatedAt.localeCompare(a.root.updatedAt)),
      }));
  }, [activeFolders, pickerSearch]);

  const activeParentFolder = useMemo(
    () =>
      activeFolder?.parentFolderId
        ? folders.find(f => f.id === activeFolder.parentFolderId) ?? null
        : null,
    [activeFolder, folders],
  );

  const rootFoldersForCreate = useMemo(
    () => activeFolders.filter(f => !f.parentFolderId),
    [activeFolders],
  );

  // Auto-open latest fiscal year (or active folder's year) when picker opens
  function togglePicker() {
    setPickerOpen(prev => {
      const next = !prev;
      if (next && Object.keys(expandedYears).length === 0 && groupedByYear.length > 0) {
        const targetYear = activeFolder?.fiscalYearBE ?? groupedByYear[0].year;
        setExpandedYears({[targetYear]: true});
        if (activeFolder?.parentFolderId) {
          setExpandedParents({[activeFolder.parentFolderId]: true});
        }
      }
      return next;
    });
  }

  return (
    <section
      data-case-panel="true"
      aria-label="จัดเก็บเข้าแฟ้มงานสารบรรณ"
      style={{
        background: activeFolder ? 'var(--t-accent-soft-bg, #eff6ff)' : 'var(--t-surface, #f8fafc)',
        border: `1px solid ${activeFolder ? '#93c5fd' : '#cbd5e1'}`,
        borderRadius: 12,
        padding: '10px 14px',
        marginBottom: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div
          ref={pickerRef}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flex: '1 1 300px',
            fontSize: '0.86rem',
            fontWeight: 600,
            color: 'var(--t-ink, #1e293b)',
          }}
        >
          <FolderOpen size={16} style={{color: 'var(--t-accent-strong, #05386B)', flexShrink: 0}} />
          <span style={{whiteSpace: 'nowrap'}}>จัดเก็บเข้าแฟ้มงาน</span>

          <button
            type="button"
            aria-label="จัดเก็บเข้าแฟ้มงาน"
            aria-expanded={pickerOpen}
            onClick={togglePicker}
            style={{
              flex: 1,
              minWidth: 200,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '6px 10px',
              borderRadius: 8,
              border: `1px solid ${pickerOpen ? '#05386B' : '#cbd5e1'}`,
              background: 'var(--t-surface, #FFFFFF)',
              color: activeFolder ? '#0f172a' : '#64748b',
              fontSize: '0.84rem',
              fontWeight: activeFolder ? 600 : 400,
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
              {activeFolder
                ? `${activeParentFolder ? `${activeParentFolder.title} / ` : ''}${activeFolder.title} (ปีงบ ${activeFolder.fiscalYearBE})`
                : 'ไม่จัดเข้าแฟ้ม (เอกสารเดี่ยว)'}
            </span>
            <ChevronDown size={14} style={{flexShrink: 0, color: 'var(--t-muted, #64748b)'}} />
          </button>

          {pickerOpen && (
            <div
              role="listbox"
              aria-label="เลือกแฟ้มงานแยกตามปีงบประมาณ"
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                minWidth: 320,
                maxHeight: 360,
                zIndex: 80,
                background: 'var(--t-surface, #FFFFFF)',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                boxShadow: '0 14px 36px rgba(15, 23, 42, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              {/* Search Header */}
              <div
                style={{
                  padding: '8px 10px',
                  borderBottom: '1px solid #e2e8f0',
                  background: 'var(--t-canvas, #F2F4F7)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Search size={14} style={{color: 'var(--t-muted, #64748b)', flexShrink: 0}} />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={e => setPickerSearch(e.target.value)}
                  placeholder="ค้นหาชื่อแฟ้ม หรือปี พ.ศ...."
                  autoFocus
                  style={{
                    flex: 1,
                    border: 'none',
                    background: 'transparent',
                    fontSize: '0.82rem',
                    outline: 'none',
                    color: 'var(--t-ink, #0f172a)',
                  }}
                />
                {pickerSearch && (
                  <button
                    type="button"
                    onClick={() => setPickerSearch('')}
                    aria-label="ล้างคำค้นหา"
                    style={{border: 'none', background: 'transparent', padding: 2, cursor: 'pointer', color: 'var(--t-muted, #64748b)'}}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Tree List */}
              <div style={{overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 4}}>
                <button
                  type="button"
                  onClick={() => handleSelectFolder('')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '6px 8px',
                    border: 'none',
                    borderRadius: 6,
                    background: !selectedCaseId ? '#EFF6FF' : 'transparent',
                    color: !selectedCaseId ? '#05386B' : '#475569',
                    fontSize: '0.82rem',
                    fontWeight: !selectedCaseId ? 600 : 400,
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span>ไม่จัดเข้าแฟ้ม (เอกสารเดี่ยว)</span>
                  {!selectedCaseId && <Check size={14} />}
                </button>

                {groupedByYear.length === 0 ? (
                  <div style={{padding: '14px 8px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--t-muted, #64748b)'}}>
                    ไม่พบแฟ้มงานที่ตรงกับคำค้นหา
                  </div>
                ) : (
                  groupedByYear.map(group => {
                    const yearOpen = pickerSearch.trim().length > 0 || Boolean(expandedYears[group.year]);
                    return (
                      <div
                        key={group.year}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: 8,
                          overflow: 'hidden',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedYears(prev => ({...prev, [group.year]: !yearOpen}))
                          }
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '7px 9px',
                            border: 'none',
                            background: 'var(--t-canvas, #F2F4F7)',
                            color: 'var(--t-ink, #0f172a)',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{display: 'inline-flex', alignItems: 'center', gap: 6}}>
                            <span
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: 4,
                                border: '1px solid #cbd5e1',
                                background: 'var(--t-surface, #FFFFFF)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--t-accent-strong, #05386B)',
                              }}
                            >
                              {yearOpen ? <Minus size={11} strokeWidth={2.5} /> : <Plus size={11} strokeWidth={2.5} />}
                            </span>
                            <span>ปีงบประมาณ {group.year}</span>
                          </span>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              color: 'var(--t-muted, #475569)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {group.totalCount} แฟ้ม
                          </span>
                        </button>

                        {yearOpen && (
                          <div style={{padding: 4, display: 'flex', flexDirection: 'column', gap: 2, background: 'var(--t-surface, #FFFFFF)'}}>
                            {group.items.map(({root, children, monthLabel}) => {
                              const hasChildren = children.length > 0;
                              const parentOpen =
                                pickerSearch.trim().length > 0 || Boolean(expandedParents[root.id]);
                              const isRootSelected = selectedCaseId === root.id;
                              return (
                                <div key={root.id}>
                                  <div style={{display: 'flex', alignItems: 'center', gap: 4}}>
                                    {hasChildren ? (
                                      <button
                                        type="button"
                                        aria-label={parentOpen ? 'ซ่อนแฟ้มย่อย' : 'แสดงแฟ้มย่อย'}
                                        onClick={() =>
                                          setExpandedParents(prev => ({...prev, [root.id]: !parentOpen}))
                                        }
                                        style={{
                                          width: 20,
                                          height: 20,
                                          borderRadius: 4,
                                          border: '1px solid #cbd5e1',
                                          background: 'var(--t-canvas, #F2F4F7)',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          color: 'var(--t-ink, #334155)',
                                          flexShrink: 0,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        {parentOpen ? <Minus size={11} strokeWidth={2.2} /> : <Plus size={11} strokeWidth={2.2} />}
                                      </button>
                                    ) : (
                                      <span style={{width: 20, flexShrink: 0}} />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleSelectFolder(root.id)}
                                      style={{
                                        flex: 1,
                                        minWidth: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 6,
                                        padding: '5px 7px',
                                        border: 'none',
                                        borderRadius: 6,
                                        background: isRootSelected ? '#EFF6FF' : 'transparent',
                                        color: isRootSelected ? '#05386B' : '#0f172a',
                                        fontSize: '0.82rem',
                                        fontWeight: isRootSelected ? 700 : 500,
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                                        {root.title}
                                      </span>
                                      <span style={{display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0}}>
                                        {hasChildren && (
                                          <span style={{fontSize: '0.7rem', color: 'var(--t-muted, #64748b)', background: 'var(--t-canvas, #F2F4F7)', padding: '1px 5px', borderRadius: 4}}>
                                            {children.length} ย่อย
                                          </span>
                                        )}
                                        {monthLabel && (
                                          <span style={{fontSize: '0.7rem', color: 'var(--t-muted, #94a3b8)'}}>{monthLabel}</span>
                                        )}
                                        {isRootSelected && <Check size={13} color="#05386B" />}
                                      </span>
                                    </button>
                                  </div>

                                  {hasChildren && parentOpen && (
                                    <div style={{paddingLeft: 26, display: 'flex', flexDirection: 'column', gap: 2, marginTop: 2}}>
                                      {children.map(child => {
                                        const isChildSelected = selectedCaseId === child.id;
                                        return (
                                          <button
                                            key={child.id}
                                            type="button"
                                            onClick={() => handleSelectFolder(child.id)}
                                            style={{
                                              width: '100%',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'space-between',
                                              gap: 6,
                                              padding: '5px 7px',
                                              border: 'none',
                                              borderRadius: 6,
                                              background: isChildSelected ? 'var(--t-accent-soft-bg, #EFF6FF)' : 'var(--t-surface, #F8FAFC)',
                                              color: isChildSelected ? '#05386B' : '#334155',
                                              fontSize: '0.8rem',
                                              fontWeight: isChildSelected ? 700 : 400,
                                              textAlign: 'left',
                                              cursor: 'pointer',
                                            }}
                                          >
                                            <span style={{display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0}}>
                                              <CornerDownRight size={12} style={{color: 'var(--t-muted, #64748b)', flexShrink: 0}} />
                                              <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                                                {child.title}
                                              </span>
                                            </span>
                                            {isChildSelected && <Check size={13} color="#05386B" style={{flexShrink: 0}} />}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer: Create New Folder */}
              <div style={{padding: '6px 8px', borderTop: '1px solid #e2e8f0', background: 'var(--t-canvas, #F2F4F7)'}}>
                <button
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    setCreating(true);
                  }}
                  style={{
                    width: '100%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: '1px dashed #05386B',
                    background: 'var(--t-surface, #FFFFFF)',
                    color: 'var(--t-accent-strong, #05386B)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <FolderPlus size={14} />
                  สร้างแฟ้มงาน / แฟ้มย่อยใหม่
                </button>
              </div>
            </div>
          )}
        </div>

        {activeFolder && (
          <div style={{display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'}}>
            {onOpenCaseFolder && (
              <button
                type="button"
                className="secondary"
                style={{padding: '5px 10px', fontSize: '0.8rem'}}
                onClick={() =>
                  onOpenCaseFolder({
                    caseId: activeFolder.id,
                    itemId: draft.caseFolderSource?.itemId,
                  })
                }
              >
                <ArrowLeft size={14} />
                กลับไปดูลายแทงแฟ้ม
              </button>
            )}
            {siblingDocs.length > 1 && onOpenSiblingDraft && currentIdx >= 0 && (
              <div style={{display: 'inline-flex', gap: 4}}>
                <button
                  type="button"
                  className="secondary"
                  style={{padding: '5px 8px', fontSize: '0.78rem'}}
                  disabled={currentIdx <= 0}
                  title="เอกสารก่อนหน้าในแฟ้ม"
                  onClick={() => onOpenSiblingDraft(siblingDocs[currentIdx - 1].doc)}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="secondary"
                  style={{padding: '5px 8px', fontSize: '0.78rem'}}
                  disabled={currentIdx >= siblingDocs.length - 1}
                  title="เอกสารถัดไปในแฟ้ม"
                  onClick={() => onOpenSiblingDraft(siblingDocs[currentIdx + 1].doc)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {creating && (
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            background: 'var(--t-surface, #fff)',
            border: '1px solid #bfdbfe',
            borderRadius: 8,
            padding: 8,
          }}
        >
          <FolderPlus size={15} style={{color: 'var(--t-accent-strong, #05386B)'}} />
          <input
            aria-label="ชื่อแฟ้มงานใหม่"
            placeholder="ชื่อแฟ้มงาน / แฟ้มย่อยใหม่..."
            value={newTitle}
            onChange={e => setNewTitle(e.target.value)}
            style={{
              flex: '2 1 180px',
              padding: '6px 9px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: '0.84rem',
            }}
          />
          <select
            aria-label="แฟ้มโครงการหลัก (ถ้าเป็นแฟ้มย่อย)"
            value={newParentId}
            onChange={e => setNewParentId(e.target.value)}
            style={{
              flex: '1 1 160px',
              padding: '6px 9px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              background: 'var(--t-surface, #fff)',
              fontSize: '0.82rem',
            }}
          >
            <option value="">เป็นแฟ้มโครงการหลัก</option>
            {rootFoldersForCreate.map(f => (
              <option key={f.id} value={f.id}>
                แฟ้มย่อยใต้: {f.title}
              </option>
            ))}
          </select>
          <input
            aria-label="ชื่อรอบเสนอเซ็นแรก"
            placeholder="รอบเสนอเซ็นแรก"
            value={newStageTitle}
            onChange={e => setNewStageTitle(e.target.value)}
            style={{
              flex: '1 1 160px',
              padding: '6px 9px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: '0.84rem',
            }}
          />
          <button
            type="button"
            className="primary"
            disabled={busy}
            style={{padding: '6px 12px', fontSize: '0.82rem'}}
            onClick={() => void handleCreateNewFolder()}
          >
            {busy ? 'กำลังสร้าง…' : 'สร้างและผูกแฟ้ม'}
          </button>
          <button
            type="button"
            className="secondary"
            style={{padding: '6px 10px', fontSize: '0.82rem'}}
            onClick={() => {
              setCreating(false);
              setError('');
            }}
          >
            ยกเลิก
          </button>
        </div>
      )}

      {error && (
        <div style={{color: 'var(--t-danger-text, #b91c1c)', fontSize: '0.8rem'}} role="alert">
          {error}
        </div>
      )}

      {/* Case Context Toolbar: One-Click Variable & Live @ref Citation Inserter */}
      {activeFolder && (
        <div
          ref={tokenBarRef}
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            paddingTop: 6,
            borderTop: '1px dashed #93c5fd',
            fontSize: '0.8rem',
            position: 'relative',
          }}
        >
          {/* Variable Inserter Popover */}
          <div style={{position: 'relative'}}>
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                const nextOpen = !varPopoverOpen;
                setVarPopoverOpen(nextOpen);
                setRefPopoverOpen(false);
                if (nextOpen && lastSelectionRef.current?.text.trim()) {
                  setNewVarValue(lastSelectionRef.current.text.trim());
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 7,
                border: `1px solid ${varPopoverOpen ? '#2563eb' : '#93c5fd'}`,
                background: varPopoverOpen ? '#dbeafe' : '#ffffff',
                color: '#1e3a8a',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <Variable size={14} strokeWidth={1.75} />
              <span>แทรกตัวแปรแฟ้ม ({activeFolder.variables.length})</span>
              <ChevronDown size={13} strokeWidth={1.75} />
            </button>

            {varPopoverOpen && (
              <div
                role="dialog"
                aria-label="แทรกตัวแปรแฟ้ม"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 4px)',
                  left: 0,
                  width: 'min(92vw, 370px)',
                  zIndex: 85,
                  background: 'var(--t-surface, #ffffff)',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                  boxShadow: '0 14px 36px rgba(15, 23, 42, 0.16)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    padding: '8px 10px',
                    background: 'var(--t-canvas, #f2f4f7)',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <strong style={{fontSize: '0.8rem', color: 'var(--t-ink, #0f172a)', display: 'inline-flex', alignItems: 'center', gap: 5}}>
                    <Sparkles size={13} strokeWidth={1.75} color="#2563eb" />
                    คลิกเพื่อแทรกที่ตำแหน่งเคอร์เซอร์
                  </strong>
                  <button
                    type="button"
                    aria-label="ปิดหน้าต่างตัวแปร"
                    onClick={() => setVarPopoverOpen(false)}
                    style={{border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--t-muted, #64748b)', padding: 2}}
                  >
                    <X size={14} strokeWidth={1.75} />
                  </button>
                </div>

                <div style={{maxHeight: 210, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 4}}>
                  {activeFolder.variables.length === 0 ? (
                    <div style={{padding: '10px 8px', fontSize: '0.78rem', color: 'var(--t-muted, #64748b)', textAlign: 'center'}}>
                      ยังไม่มีตัวแปรในแฟ้มนี้ เพิ่มได้ทันทีด้านล่าง
                    </div>
                  ) : (
                    activeFolder.variables.map(v => (
                      <button
                        key={v.key}
                        type="button"
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => {
                          insertToken(`{{var.${v.key}}}`, v.label);
                          setVarPopoverOpen(false);
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 8px',
                          borderRadius: 7,
                          border: '1px solid #e2e8f0',
                          background: 'var(--t-surface-subtle, #f8fafc)',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{minWidth: 0, flex: 1}}>
                          <div style={{fontSize: '0.8rem', fontWeight: 600, color: 'var(--t-ink, #0f172a)'}}>
                            {v.label}
                          </div>
                          <div
                            style={{
                              fontSize: '0.74rem',
                              color: v.value ? '#334155' : '#b45309',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {v.value || 'ยังไม่กรอกค่า'}
                          </div>
                        </div>
                        <code
                          style={{
                            fontSize: '0.7rem',
                            color: 'var(--t-accent-strong, #1d4ed8)',
                            background: 'var(--t-accent-soft-bg, #eff6ff)',
                            padding: '2px 6px',
                            borderRadius: 5,
                            flexShrink: 0,
                          }}
                        >
                          {`{{var.${v.key}}}`}
                        </code>
                      </button>
                    ))
                  )}
                </div>

                {/* Inline Quick-Create Variable */}
                <div
                  style={{
                    padding: 8,
                    borderTop: '1px solid #e2e8f0',
                    background: 'var(--t-canvas, #f2f4f7)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{fontSize: '0.76rem', fontWeight: 600, color: 'var(--t-ink, #334155)'}}>
                    สร้างตัวแปรใหม่แล้วแทรกทันที
                  </div>
                  <div style={{display: 'flex', gap: 5}}>
                    <input
                      type="text"
                      aria-label="ชื่อตัวแปรใหม่"
                      value={newVarLabel}
                      onChange={e => setNewVarLabel(e.target.value)}
                      placeholder="ชื่อตัวแปร เช่น สถานที่จัดงาน"
                      style={{
                        flex: 1,
                        padding: '5px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: 'var(--t-surface, #ffffff)',
                        fontSize: '0.78rem',
                      }}
                    />
                    <select
                      aria-label="ชนิดตัวแปรใหม่"
                      value={newVarKind}
                      onChange={e => setNewVarKind(e.target.value as CaseVariableKind)}
                      style={{
                        padding: '5px 6px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: 'var(--t-surface, #ffffff)',
                        fontSize: '0.76rem',
                      }}
                    >
                      <option value="text">ข้อความ</option>
                      <option value="money">จำนวนเงิน</option>
                      <option value="date">วันที่</option>
                      <option value="number">ตัวเลข</option>
                    </select>
                  </div>
                  <div style={{display: 'flex', gap: 5}}>
                    <input
                      type={newVarKind === 'date' ? 'date' : 'text'}
                      aria-label="ค่าของตัวแปรใหม่"
                      value={newVarValue}
                      onChange={e => setNewVarValue(e.target.value)}
                      placeholder="ค่าเริ่มต้นของแฟ้มนี้ (เว้นว่างได้)"
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleQuickAddVariable();
                        }
                      }}
                      style={{
                        flex: 1,
                        padding: '5px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: 'var(--t-surface, #ffffff)',
                        fontSize: '0.78rem',
                      }}
                    />
                    <button
                      type="button"
                      disabled={savingVar || !newVarLabel.trim()}
                      onClick={() => void handleQuickAddVariable()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '5px 10px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'var(--t-primary-bg, #05386B)',
                        color: '#ffffff',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: savingVar || !newVarLabel.trim() ? 'not-allowed' : 'pointer',
                        opacity: savingVar || !newVarLabel.trim() ? 0.5 : 1,
                      }}
                    >
                      <Plus size={13} strokeWidth={2} />
                      {savingVar ? 'บันทึก…' : 'เพิ่มและแทรก'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Cross-Document Reference Inserter Popover */}
          <div style={{position: 'relative'}}>
            {(() => {
              const otherDocs = siblingDocs.filter(s => s.doc.id !== savedId);
              const externalSlots = activeFolder.items.filter(i => i.kind === 'EXTERNAL_FILE_SLOT');
              const totalRefTargets = otherDocs.length + externalSlots.length;
              return (
                <>
                  <button
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => {
                      setRefPopoverOpen(prev => !prev);
                      setVarPopoverOpen(false);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 7,
                      border: `1px solid ${refPopoverOpen ? '#7c3aed' : '#c4b5fd'}`,
                      background: refPopoverOpen ? '#ede9fe' : '#ffffff',
                      color: '#5b21b6',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <Link2 size={14} strokeWidth={1.75} />
                    <span>อ้างถึงฉบับอื่นในแฟ้ม ({totalRefTargets})</span>
                    <ChevronDown size={13} strokeWidth={1.75} />
                  </button>

                  {refPopoverOpen && (
                    <div
                      role="dialog"
                      aria-label="อ้างถึงเอกสารฉบับอื่นในแฟ้ม"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 4px)',
                        left: 0,
                        width: 'min(94vw, 440px)',
                        zIndex: 85,
                        background: 'var(--t-surface, #ffffff)',
                        border: '1px solid #cbd5e1',
                        borderRadius: 10,
                        boxShadow: '0 14px 36px rgba(15, 23, 42, 0.16)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          padding: '8px 10px',
                          background: 'var(--t-canvas, #f2f4f7)',
                          borderBottom: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <strong style={{fontSize: '0.8rem', color: 'var(--t-ink, #0f172a)', display: 'inline-flex', alignItems: 'center', gap: 5}}>
                          <Link2 size={13} strokeWidth={1.75} color="#7c3aed" />
                          อ้างถึงเลขหนังสืออัตโนมัติ (อัปเดตตามฉบับจริง)
                        </strong>
                        <button
                          type="button"
                          aria-label="ปิดหน้าต่างอ้างอิง"
                          onClick={() => setRefPopoverOpen(false)}
                          style={{border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--t-muted, #64748b)', padding: 2}}
                        >
                          <X size={14} strokeWidth={1.75} />
                        </button>
                      </div>

                      <div style={{maxHeight: 280, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 5}}>
                        {totalRefTargets === 0 ? (
                          <div style={{padding: '12px 8px', fontSize: '0.78rem', color: 'var(--t-muted, #64748b)', textAlign: 'center'}}>
                            ยังไม่มีเอกสารฉบับอื่นในแฟ้มนี้
                          </div>
                        ) : (
                          <>
                            {otherDocs.map(({doc}) => (
                              <div
                                key={doc.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  padding: '7px 8px',
                                  borderRadius: 7,
                                  border: '1px solid #e2e8f0',
                                  background: 'var(--t-surface-subtle, #f8fafc)',
                                }}
                              >
                                <div style={{minWidth: 0, flex: 1}}>
                                  <div
                                    style={{
                                      fontSize: '0.8rem',
                                      fontWeight: 600,
                                      color: 'var(--t-ink, #0f172a)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {doc.subject || template(doc.type).name}
                                  </div>
                                  <div style={{fontSize: '0.72rem', color: 'var(--t-muted, #475569)', fontVariantNumeric: 'tabular-nums'}}>
                                    {template(doc.type).name} · เลขที่ {doc.number || 'รอออกเลข'}
                                    {doc.date ? ` · ${doc.date}` : ''}
                                  </div>
                                </div>
                                <div style={{display: 'flex', gap: 4, flexShrink: 0}}>
                                  <button
                                    type="button"
                                    onMouseDown={e => e.preventDefault()}
                                    onClick={() => {
                                      insertToken(`{{ref:${doc.id}:full}}`, `อ้างเต็ม (${doc.subject || template(doc.type).name})`);
                                      setRefPopoverOpen(false);
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                      border: '1px solid #c4b5fd',
                                      background: '#f5f3ff',
                                      color: '#5b21b6',
                                      fontSize: '0.74rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    อ้างเต็ม
                                  </button>
                                  <button
                                    type="button"
                                    onMouseDown={e => e.preventDefault()}
                                    onClick={() => {
                                      insertToken(`{{ref:${doc.id}:short}}`, `เลขที่ (${doc.number || 'รอออกเลข'})`);
                                      setRefPopoverOpen(false);
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                      border: '1px solid #cbd5e1',
                                      background: 'var(--t-surface, #ffffff)',
                                      color: 'var(--t-ink, #334155)',
                                      fontSize: '0.74rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    เฉพาะเลขที่
                                  </button>
                                </div>
                              </div>
                            ))}

                            {externalSlots.map(slot => (
                              <div
                                key={slot.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  padding: '7px 8px',
                                  borderRadius: 7,
                                  border: '1px solid #e2e8f0',
                                  background: 'var(--t-surface-subtle, #f8fafc)',
                                }}
                              >
                                <div style={{minWidth: 0, flex: 1}}>
                                  <div
                                    style={{
                                      fontSize: '0.8rem',
                                      fontWeight: 600,
                                      color: 'var(--t-ink, #0f172a)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {slot.title}
                                  </div>
                                  <div style={{fontSize: '0.72rem', color: 'var(--t-muted, #475569)', fontVariantNumeric: 'tabular-nums'}}>
                                    เอกสารภายนอก · เลขที่ {slot.externalDocNo || 'รอระบุ'}
                                  </div>
                                </div>
                                <div style={{display: 'flex', gap: 4, flexShrink: 0}}>
                                  <button
                                    type="button"
                                    onMouseDown={e => e.preventDefault()}
                                    onClick={() => {
                                      insertToken(`{{ref:${slot.id}:full}}`, `อ้างเต็ม (${slot.title})`);
                                      setRefPopoverOpen(false);
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                      border: '1px solid #c4b5fd',
                                      background: '#f5f3ff',
                                      color: '#5b21b6',
                                      fontSize: '0.74rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    อ้างเต็ม
                                  </button>
                                  <button
                                    type="button"
                                    onMouseDown={e => e.preventDefault()}
                                    onClick={() => {
                                      insertToken(`{{ref:${slot.id}:short}}`, `เลขที่ (${slot.title})`);
                                      setRefPopoverOpen(false);
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                      border: '1px solid #cbd5e1',
                                      background: 'var(--t-surface, #ffffff)',
                                      color: 'var(--t-ink, #334155)',
                                      fontSize: '0.74rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    เฉพาะเลขที่
                                  </button>
                                </div>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {activeFolder.stages.length > 1 && (
            <label style={{display: 'inline-flex', alignItems: 'center', gap: 5, margin: 0}}>
              <span>รอบ:</span>
              <select
                aria-label="รอบเสนอเซ็นในแฟ้ม"
                value={draft.caseFolderSource?.stageId ?? activeFolder.stages[0]?.id ?? ''}
                onChange={e =>
                  onChange({
                    caseFolderSource: {
                      ...draft.caseFolderSource!,
                      stageId: e.target.value,
                    },
                  })
                }
                style={{
                  padding: '4px 8px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: 'var(--t-surface, #fff)',
                  fontSize: '0.8rem',
                }}
              >
                {[...activeFolder.stages]
                  .sort((a, b) => a.order - b.order)
                  .map(s => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </select>
            </label>
          )}

          {insertNotice && (
            <span
              role="status"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '3px 8px',
                borderRadius: 999,
                background: '#dcfce7',
                color: 'var(--t-ok-text, #166534)',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              <Check size={12} strokeWidth={2.2} />
              {insertNotice}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
