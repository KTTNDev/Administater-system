'use client';
import {useEffect, useMemo, useState} from 'react';
import {
  CheckSquare,
  Copy,
  FilePlus2,
  FolderPlus,
  Layers,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Variable,
  X,
} from 'lucide-react';
import type {SavedDraft} from '@/lib/document';
import {template, templates, type DocumentType} from '@/lib/templates';
import type {CaseBlueprint, CaseFolder} from '@/lib/cases/types';
import {currentFiscalYearBE} from '../client-api';

export interface ExtraDocDraftInput {
  id: string;
  templateId: DocumentType;
  subject: string;
  stageId?: string;
}

interface Props {
  blueprints: CaseBlueprint[];
  existingFolders: CaseFolder[];
  draftsById?: Record<string, SavedDraft>;
  initialParentFolderId?: string;
  initialMode?: 'blank' | 'blueprint' | 'clone';
  initialCloneFolderId?: string;
  busy?: boolean;
  onCreateBlank: (input: {
    title: string;
    fiscalYearBE: number;
    category: string;
    description: string;
    parentFolderId?: string;
  }) => Promise<void>;
  onCreateFromBlueprint: (input: {
    blueprintId: string;
    title: string;
    fiscalYearBE: number;
    selectedItemIds?: string[];
    variableValues?: Record<string, string>;
    extraDocs?: Array<{templateId: DocumentType; subject: string; stageId?: string}>;
  }) => Promise<void>;
  onSafeClone: (input: {
    folderId: string;
    title: string;
    fiscalYearBE: number;
    selectedItemIds?: string[];
    variableValues?: Record<string, string>;
  }) => Promise<void>;
  onClose: () => void;
}

export function NewCaseFromBlueprintModal({
  blueprints,
  existingFolders,
  draftsById = {},
  initialParentFolderId,
  initialMode,
  initialCloneFolderId,
  busy,
  onCreateBlank,
  onCreateFromBlueprint,
  onSafeClone,
  onClose,
}: Props) {
  const parentFolderDefault = initialParentFolderId
    ? existingFolders.find(f => f.id === initialParentFolderId)
    : undefined;
  const [mode, setMode] = useState<'blank' | 'blueprint' | 'clone'>(initialMode ?? 'blank');
  const [title, setTitle] = useState('');
  const [fiscalYearBE, setFiscalYearBE] = useState(
    parentFolderDefault?.fiscalYearBE ?? currentFiscalYearBE(),
  );
  const [category, setCategory] = useState(parentFolderDefault?.category || 'โครงการ');
  const [parentFolderId, setParentFolderId] = useState(initialParentFolderId ?? '');
  const [description, setDescription] = useState('');
  const [blueprintId, setBlueprintId] = useState(blueprints[0]?.id ?? '');
  const [cloneFolderId, setCloneFolderId] = useState(
    initialCloneFolderId ?? existingFolders[0]?.id ?? '',
  );
  const [localError, setLocalError] = useState('');

  // Phase 2: Selective item checklist, single-form variable intake & mix-in extra docs
  const [selectedBpItems, setSelectedBpItems] = useState<Record<string, boolean>>({});
  const [bpVarValues, setBpVarValues] = useState<Record<string, string>>({});
  const [extraDocs, setExtraDocs] = useState<ExtraDocDraftInput[]>([]);
  const [extraType, setExtraType] = useState<DocumentType>('internal');
  const [extraSubject, setExtraSubject] = useState('');
  const [extraStageId, setExtraStageId] = useState('');

  const [selectedCloneItems, setSelectedCloneItems] = useState<Record<string, boolean>>({});
  const [cloneVarValues, setCloneVarValues] = useState<Record<string, string>>({});

  const rootFolders = existingFolders.filter(f => !f.parentFolderId);

  const selectedBlueprint = useMemo(
    () => blueprints.find(b => b.id === blueprintId) ?? null,
    [blueprints, blueprintId],
  );
  const selectedCloneFolder = useMemo(
    () => existingFolders.find(f => f.id === cloneFolderId) ?? null,
    [existingFolders, cloneFolderId],
  );

  useEffect(() => {
    if (!selectedBlueprint) {
      setSelectedBpItems({});
      setBpVarValues({});
      setExtraStageId('');
      return;
    }
    const nextSel: Record<string, boolean> = {};
    for (const item of selectedBlueprint.items) nextSel[item.id] = true;
    setSelectedBpItems(nextSel);

    const nextVars: Record<string, string> = {};
    for (const v of selectedBlueprint.variables) nextVars[v.key] = v.value ?? '';
    setBpVarValues(nextVars);
    setExtraStageId(selectedBlueprint.stages[0]?.id ?? '');
    setExtraDocs([]);
  }, [selectedBlueprint]);

  useEffect(() => {
    if (!selectedCloneFolder) {
      setSelectedCloneItems({});
      setCloneVarValues({});
      return;
    }
    const nextSel: Record<string, boolean> = {};
    for (const item of selectedCloneFolder.items) nextSel[item.id] = true;
    setSelectedCloneItems(nextSel);

    const nextVars: Record<string, string> = {};
    for (const v of selectedCloneFolder.variables) nextVars[v.key] = v.value ?? '';
    setCloneVarValues(nextVars);
  }, [selectedCloneFolder]);

  const bpStageMap = useMemo(
    () => new Map((selectedBlueprint?.stages ?? []).map(s => [s.id, s.title])),
    [selectedBlueprint],
  );
  const cloneStageMap = useMemo(
    () => new Map((selectedCloneFolder?.stages ?? []).map(s => [s.id, s.title])),
    [selectedCloneFolder],
  );

  const bpSelectedCount = useMemo(
    () => (selectedBlueprint ? selectedBlueprint.items.filter(i => selectedBpItems[i.id]).length : 0),
    [selectedBlueprint, selectedBpItems],
  );
  const cloneSelectedCount = useMemo(
    () =>
      selectedCloneFolder
        ? selectedCloneFolder.items.filter(i => selectedCloneItems[i.id]).length
        : 0,
    [selectedCloneFolder, selectedCloneItems],
  );

  function handleAddExtraDoc() {
    const subj = extraSubject.trim() || template(extraType).name;
    setExtraDocs(prev => [
      ...prev,
      {
        id: `extra-${Date.now().toString(36)}-${prev.length}`,
        templateId: extraType,
        subject: subj,
        stageId: extraStageId || selectedBlueprint?.stages[0]?.id,
      },
    ]);
    setExtraSubject('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (!title.trim()) {
      setLocalError('กรุณาระบุชื่อแฟ้มงาน / โครงการ');
      return;
    }
    try {
      if (mode === 'blank') {
        await onCreateBlank({
          title: title.trim(),
          fiscalYearBE,
          category,
          description,
          ...(parentFolderId ? {parentFolderId} : {}),
        });
      } else if (mode === 'blueprint') {
        if (!selectedBlueprint) {
          setLocalError('กรุณาเลือกแม่แบบแฟ้มงาน');
          return;
        }
        const chosenIds = selectedBlueprint.items
          .filter(i => selectedBpItems[i.id])
          .map(i => i.id);
        if (chosenIds.length === 0 && extraDocs.length === 0) {
          setLocalError('กรุณาเลือกเอกสารอย่างน้อย 1 รายการ หรือเพิ่มหนังสือในรอบนี้');
          return;
        }
        await onCreateFromBlueprint({
          blueprintId: selectedBlueprint.id,
          title: title.trim(),
          fiscalYearBE,
          selectedItemIds: chosenIds,
          variableValues: bpVarValues,
          extraDocs: extraDocs.map(({templateId, subject, stageId}) => ({
            templateId,
            subject,
            stageId,
          })),
        });
      } else {
        if (!selectedCloneFolder) {
          setLocalError('กรุณาเลือกแฟ้มงานต้นฉบับ');
          return;
        }
        const chosenIds = selectedCloneFolder.items
          .filter(i => selectedCloneItems[i.id])
          .map(i => i.id);
        if (selectedCloneFolder.items.length > 0 && chosenIds.length === 0) {
          setLocalError('กรุณาเลือกเอกสารที่ต้องการคัดลอกอย่างน้อย 1 รายการ');
          return;
        }
        await onSafeClone({
          folderId: selectedCloneFolder.id,
          title: title.trim(),
          fiscalYearBE,
          selectedItemIds: chosenIds.length > 0 ? chosenIds : undefined,
          variableValues: cloneVarValues,
        });
      }
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'สร้างแฟ้มงานไม่สำเร็จ');
    }
  }

  const isWideMode = mode === 'blueprint' || mode === 'clone';

  return (
    <div className="cf-modal-backdrop" role="dialog" aria-modal="true" aria-label="สร้างแฟ้มงานสารบรรณใหม่">
      <form
        className="cf-modal"
        style={isWideMode ? {maxWidth: 760, width: 'min(95vw, 760px)'} : undefined}
        onSubmit={handleSubmit}
      >
        <div className="cf-modal-head">
          <h2>
            <FolderPlus size={18} strokeWidth={1.75} style={{display: 'inline', marginRight: 6}} />
            สร้างแฟ้มงานสารบรรณใหม่
          </h2>
          <button type="button" className="cf-btn cf-btn-sm" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div className="cf-modal-body" style={{maxHeight: '75vh', overflowY: 'auto'}}>
          <div className="cf-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'blank'}
              className={`cf-tab ${mode === 'blank' ? 'is-active' : ''}`}
              onClick={() => setMode('blank')}
            >
              <FolderPlus size={14} strokeWidth={1.75} style={{display: 'inline', marginRight: 4}} />
              แฟ้มงานใหม่
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'blueprint'}
              className={`cf-tab ${mode === 'blueprint' ? 'is-active' : ''}`}
              onClick={() => setMode('blueprint')}
            >
              <Layers size={14} strokeWidth={1.75} style={{display: 'inline', marginRight: 4}} />
              จากแม่แบบ ({blueprints.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'clone'}
              className={`cf-tab ${mode === 'clone' ? 'is-active' : ''}`}
              onClick={() => setMode('clone')}
            >
              <Copy size={14} strokeWidth={1.75} style={{display: 'inline', marginRight: 4}} />
              คัดลอกแฟ้มเดิม ({existingFolders.length})
            </button>
          </div>

          {localError && <div className="cf-error">{localError}</div>}

          <div className="cf-form-grid">
            <div className="cf-field cf-wide">
              <label htmlFor="cf-new-name">ชื่อแฟ้มงาน / โครงการ</label>
              <input
                id="cf-new-name"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="เช่น โครงการอบรมพัฒนาศักยภาพผู้สูงอายุ ประจำปี 2570"
              />
            </div>

            <div className="cf-field">
              <label htmlFor="cf-new-fy">ปีงบประมาณ (พ.ศ.)</label>
              <input
                id="cf-new-fy"
                type="number"
                min={2560}
                max={2650}
                style={{fontVariantNumeric: 'tabular-nums'}}
                value={fiscalYearBE}
                onChange={e => setFiscalYearBE(Number(e.target.value) || currentFiscalYearBE())}
              />
            </div>

            {mode === 'blank' && (
              <>
                <div className="cf-field">
                  <label htmlFor="cf-new-category">หมวดหมู่งาน</label>
                  <input
                    id="cf-new-category"
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    placeholder="โครงการ / สวัสดิการ / คำสั่ง-ประกาศ"
                  />
                </div>
                <div className="cf-field cf-wide">
                  <label htmlFor="cf-new-parent">อยู่ภายใต้แฟ้มโครงการหลัก (สำหรับสร้างแฟ้มย่อย)</label>
                  <select
                    id="cf-new-parent"
                    value={parentFolderId}
                    onChange={e => setParentFolderId(e.target.value)}
                  >
                    <option value="">-- สร้างเป็นแฟ้มโครงการหลัก (ระดับบนสุด) --</option>
                    {rootFolders.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.title} (พ.ศ. {f.fiscalYearBE})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="cf-field cf-wide">
                  <label htmlFor="cf-new-desc">รายละเอียดเพิ่มเติม</label>
                  <textarea
                    id="cf-new-desc"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="บันทึกสรุปขอบเขตงานหรือหมายเหตุภายใน..."
                  />
                </div>
              </>
            )}

            {mode === 'blueprint' && (
              <div className="cf-field cf-wide">
                <label htmlFor="cf-new-bp">เลือกแม่แบบชุดงาน</label>
                {blueprints.length === 0 ? (
                  <div className="cf-empty">
                    ยังไม่มีแม่แบบชุดงาน กด &ldquo;บันทึกเป็นแม่แบบ&rdquo; จากแฟ้มงานเดิมที่เสร็จแล้วเพื่อสร้างแม่แบบได้ทันที
                  </div>
                ) : (
                  <select
                    id="cf-new-bp"
                    value={blueprintId}
                    onChange={e => setBlueprintId(e.target.value)}
                  >
                    {blueprints.map(bp => (
                      <option key={bp.id} value={bp.id}>
                        {bp.title} ({bp.items.length} รายการ · {bp.variables.length} ตัวแปร)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {mode === 'clone' && (
              <div className="cf-field cf-wide">
                <label htmlFor="cf-new-clone">เลือกแฟ้มงานต้นฉบับ (ล้างเลขที่หนังสือ วันที่ และไฟล์แนบเดิมอัตโนมัติ)</label>
                {existingFolders.length === 0 ? (
                  <div className="cf-empty">ยังไม่มีแฟ้มงานต้นฉบับ</div>
                ) : (
                  <select
                    id="cf-new-clone"
                    value={cloneFolderId}
                    onChange={e => setCloneFolderId(e.target.value)}
                  >
                    {existingFolders.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.title} (พ.ศ. {f.fiscalYearBE} · {f.items.length} รายการ)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* ── BLUEPRINT MODE: Single-Form Variable Intake + Selective Docs + Extra Docs ── */}
          {mode === 'blueprint' && selectedBlueprint && (
            <div style={{display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14}}>
              {selectedBlueprint.variables.length > 0 && (
                <div
                  style={{
                    background: 'var(--bg-muted, #f2f4f7)',
                    border: '1px solid var(--border, #d5dce4)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <strong style={{fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6}}>
                      <Variable size={15} strokeWidth={1.75} />
                      กรอกข้อมูลกลางของรอบนี้ครั้งเดียว ({selectedBlueprint.variables.length} ตัวแปร)
                    </strong>
                    <button
                      type="button"
                      className="cf-btn cf-btn-xs"
                      onClick={() => {
                        const cleared: Record<string, string> = {};
                        for (const v of selectedBlueprint.variables) cleared[v.key] = '';
                        setBpVarValues(cleared);
                      }}
                    >
                      <RotateCcw size={12} strokeWidth={1.75} />
                      ล้างค่า
                    </button>
                  </div>
                  <div className="cf-form-grid">
                    {selectedBlueprint.variables.map(v => (
                      <div key={v.key} className="cf-field">
                        <label
                          htmlFor={`bp-var-${v.key}`}
                          style={{display: 'flex', justifyContent: 'space-between', gap: 6}}
                        >
                          <span>{v.label}</span>
                          <code style={{fontSize: 11, opacity: 0.65}}>{`{{var.${v.key}}}`}</code>
                        </label>
                        <input
                          id={`bp-var-${v.key}`}
                          type={v.kind === 'date' ? 'date' : 'text'}
                          style={{
                            fontVariantNumeric:
                              v.kind === 'money' || v.kind === 'number' ? 'tabular-nums' : undefined,
                          }}
                          value={bpVarValues[v.key] ?? ''}
                          onChange={e =>
                            setBpVarValues(prev => ({...prev, [v.key]: e.target.value}))
                          }
                          placeholder={
                            v.kind === 'money'
                              ? 'เช่น 150,000.00'
                              : v.kind === 'number'
                                ? 'เช่น 2'
                                : `ระบุ${v.label}`
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Selective document checklist */}
              <div
                style={{
                  background: 'var(--bg-muted, #f2f4f7)',
                  border: '1px solid var(--border, #d5dce4)',
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <strong style={{fontSize: 13, fontVariantNumeric: 'tabular-nums'}}>
                    เลือกเอกสารที่จะสร้างในรอบนี้ ({bpSelectedCount} / {selectedBlueprint.items.length} รายการ)
                  </strong>
                  <div style={{display: 'flex', gap: 6}}>
                    <button
                      type="button"
                      className="cf-btn cf-btn-xs"
                      onClick={() => {
                        const all: Record<string, boolean> = {};
                        for (const i of selectedBlueprint.items) all[i.id] = true;
                        setSelectedBpItems(all);
                      }}
                    >
                      เลือกทั้งหมด
                    </button>
                    <button
                      type="button"
                      className="cf-btn cf-btn-xs"
                      onClick={() => {
                        const none: Record<string, boolean> = {};
                        for (const i of selectedBlueprint.items) none[i.id] = false;
                        setSelectedBpItems(none);
                      }}
                    >
                      ไม่เลือก
                    </button>
                  </div>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto'}}>
                  {selectedBlueprint.items.map(item => {
                    const checked = Boolean(selectedBpItems[item.id]);
                    const stageLabel = bpStageMap.get(item.stageId) ?? '';
                    const badge =
                      item.kind === 'CORE_DOCUMENT'
                        ? template(item.draftTemplate.type).name
                        : item.kind === 'EXTERNAL_FILE_SLOT'
                          ? 'เอกสารภายนอก'
                          : 'เชื่อมโยงโมดูล';
                    const itemTitle =
                      item.kind === 'CORE_DOCUMENT'
                        ? item.draftTemplate.subject || badge
                        : item.kind === 'EXTERNAL_FILE_SLOT'
                          ? item.title
                          : item.title || item.targetModule;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setSelectedBpItems(prev => ({...prev, [item.id]: !prev[item.id]}))
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border, #d5dce4)',
                          background: checked ? 'var(--bg-card, #ffffff)' : 'transparent',
                          opacity: checked ? 1 : 0.6,
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        {checked ? (
                          <CheckSquare size={16} strokeWidth={1.75} style={{flexShrink: 0, color: 'var(--accent, #2563eb)'}} />
                        ) : (
                          <Square size={16} strokeWidth={1.75} style={{flexShrink: 0}} />
                        )}
                        <span className="cf-badge" style={{flexShrink: 0, fontSize: 11}}>
                          {badge}
                        </span>
                        <span style={{flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                          {itemTitle}
                        </span>
                        {stageLabel && (
                          <span style={{fontSize: 11, opacity: 0.65, flexShrink: 0}}>
                            {stageLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mix-in Extra Core Documents */}
              <div
                style={{
                  background: 'var(--bg-muted, #f2f4f7)',
                  border: '1px solid var(--border, #d5dce4)',
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <strong style={{fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8}}>
                  <FilePlus2 size={15} strokeWidth={1.75} />
                  เพิ่มหนังสือเพิ่มเฉพาะรอบนี้ ({extraDocs.length})
                </strong>
                <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                  <select
                    aria-label="ประเภทหนังสือที่เพิ่ม"
                    value={extraType}
                    onChange={e => setExtraType(e.target.value as DocumentType)}
                    style={{flex: '0 0 180px'}}
                  >
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="ชื่อเรื่องหนังสือที่เพิ่ม"
                    value={extraSubject}
                    onChange={e => setExtraSubject(e.target.value)}
                    placeholder="ชื่อเรื่อง เช่น คำสั่งแต่งตั้งคณะกรรมการ..."
                    style={{flex: '1 1 200px'}}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddExtraDoc();
                      }
                    }}
                  />
                  {selectedBlueprint.stages.length > 1 && (
                    <select
                      aria-label="ขั้นตอนของหนังสือที่เพิ่ม"
                      value={extraStageId}
                      onChange={e => setExtraStageId(e.target.value)}
                      style={{flex: '0 0 150px'}}
                    >
                      {selectedBlueprint.stages.map(st => (
                        <option key={st.id} value={st.id}>
                          {st.title}
                        </option>
                      ))}
                    </select>
                  )}
                  <button type="button" className="cf-btn cf-btn-sm" onClick={handleAddExtraDoc}>
                    <Plus size={14} strokeWidth={1.75} />
                    เพิ่ม
                  </button>
                </div>

                {extraDocs.length > 0 && (
                  <div style={{display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8}}>
                    {extraDocs.map(ed => (
                      <div
                        key={ed.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: 'var(--bg-card, #ffffff)',
                          border: '1px solid var(--border, #d5dce4)',
                        }}
                      >
                        <span className="cf-badge" style={{fontSize: 11}}>
                          {template(ed.templateId).name}
                        </span>
                        <span style={{flex: 1, fontSize: 13}}>{ed.subject}</span>
                        {ed.stageId && bpStageMap.get(ed.stageId) && (
                          <span style={{fontSize: 11, opacity: 0.65}}>
                            {bpStageMap.get(ed.stageId)}
                          </span>
                        )}
                        <button
                          type="button"
                          className="cf-btn cf-btn-xs cf-btn-danger"
                          aria-label="ลบหนังสือที่เพิ่ม"
                          onClick={() => setExtraDocs(prev => prev.filter(x => x.id !== ed.id))}
                        >
                          <Trash2 size={12} strokeWidth={1.75} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── CLONE MODE: Single-Form Variable Intake + Selective Docs ── */}
          {mode === 'clone' && selectedCloneFolder && (
            <div style={{display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14}}>
              {selectedCloneFolder.variables.length > 0 && (
                <div
                  style={{
                    background: 'var(--bg-muted, #f2f4f7)',
                    border: '1px solid var(--border, #d5dce4)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <strong style={{fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6}}>
                      <Variable size={15} strokeWidth={1.75} />
                      ปรับค่าตัวแปรสำหรับแฟ้มใหม่ ({selectedCloneFolder.variables.length} ตัวแปร)
                    </strong>
                    <button
                      type="button"
                      className="cf-btn cf-btn-xs"
                      onClick={() => {
                        const cleared: Record<string, string> = {};
                        for (const v of selectedCloneFolder.variables) cleared[v.key] = '';
                        setCloneVarValues(cleared);
                      }}
                    >
                      <RotateCcw size={12} strokeWidth={1.75} />
                      ล้างค่าเดิมทั้งหมด
                    </button>
                  </div>
                  <div className="cf-form-grid">
                    {selectedCloneFolder.variables.map(v => (
                      <div key={v.key} className="cf-field">
                        <label
                          htmlFor={`clone-var-${v.key}`}
                          style={{display: 'flex', justifyContent: 'space-between', gap: 6}}
                        >
                          <span>{v.label}</span>
                          <code style={{fontSize: 11, opacity: 0.65}}>{`{{var.${v.key}}}`}</code>
                        </label>
                        <input
                          id={`clone-var-${v.key}`}
                          type={v.kind === 'date' ? 'date' : 'text'}
                          style={{
                            fontVariantNumeric:
                              v.kind === 'money' || v.kind === 'number' ? 'tabular-nums' : undefined,
                          }}
                          value={cloneVarValues[v.key] ?? ''}
                          onChange={e =>
                            setCloneVarValues(prev => ({...prev, [v.key]: e.target.value}))
                          }
                          placeholder={`ระบุ${v.label}`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedCloneFolder.items.length > 0 && (
                <div
                  style={{
                    background: 'var(--bg-muted, #f2f4f7)',
                    border: '1px solid var(--border, #d5dce4)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 8,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <strong style={{fontSize: 13, fontVariantNumeric: 'tabular-nums'}}>
                      เลือกเอกสารที่จะคัดลอก ({cloneSelectedCount} / {selectedCloneFolder.items.length} รายการ)
                    </strong>
                    <div style={{display: 'flex', gap: 6}}>
                      <button
                        type="button"
                        className="cf-btn cf-btn-xs"
                        onClick={() => {
                          const all: Record<string, boolean> = {};
                          for (const i of selectedCloneFolder.items) all[i.id] = true;
                          setSelectedCloneItems(all);
                        }}
                      >
                        เลือกทั้งหมด
                      </button>
                      <button
                        type="button"
                        className="cf-btn cf-btn-xs"
                        onClick={() => {
                          const none: Record<string, boolean> = {};
                          for (const i of selectedCloneFolder.items) none[i.id] = false;
                          setSelectedCloneItems(none);
                        }}
                      >
                        ไม่เลือก
                      </button>
                    </div>
                  </div>
                  <div style={{display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto'}}>
                    {selectedCloneFolder.items.map(item => {
                      const checked = Boolean(selectedCloneItems[item.id]);
                      const stageLabel = cloneStageMap.get(item.stageId) ?? '';
                      const draft = item.kind === 'CORE_DOCUMENT' ? draftsById[item.documentId] : undefined;
                      const badge =
                        item.kind === 'CORE_DOCUMENT'
                          ? draft
                            ? template(draft.type).name
                            : 'หนังสือราชการ'
                          : item.kind === 'EXTERNAL_FILE_SLOT'
                            ? 'เอกสารภายนอก'
                            : 'เชื่อมโยงโมดูล';
                      const itemTitle =
                        item.kind === 'CORE_DOCUMENT'
                          ? draft?.subject || item.documentId
                          : item.kind === 'EXTERNAL_FILE_SLOT'
                            ? item.title
                            : item.title || item.targetModule;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setSelectedCloneItems(prev => ({...prev, [item.id]: !prev[item.id]}))
                          }
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: '1px solid var(--border, #d5dce4)',
                            background: checked ? 'var(--bg-card, #ffffff)' : 'transparent',
                            opacity: checked ? 1 : 0.6,
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          {checked ? (
                            <CheckSquare size={16} strokeWidth={1.75} style={{flexShrink: 0, color: 'var(--accent, #2563eb)'}} />
                          ) : (
                            <Square size={16} strokeWidth={1.75} style={{flexShrink: 0}} />
                          )}
                          <span className="cf-badge" style={{flexShrink: 0, fontSize: 11}}>
                            {badge}
                          </span>
                          <span style={{flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                            {itemTitle}
                          </span>
                          {stageLabel && (
                            <span style={{fontSize: 11, opacity: 0.65, flexShrink: 0}}>
                              {stageLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="cf-modal-foot">
          <button type="button" className="cf-btn" onClick={onClose}>
            ยกเลิก
          </button>
          <button type="submit" className="cf-btn cf-btn-primary" disabled={busy}>
            {busy
              ? 'กำลังสร้าง…'
              : mode === 'blueprint'
                ? `สร้างแฟ้มงาน (${bpSelectedCount + extraDocs.length} รายการ)`
                : mode === 'clone'
                  ? `คัดลอกแฟ้มงาน (${cloneSelectedCount} รายการ)`
                  : 'สร้างแฟ้มงาน'}
          </button>
        </div>
      </form>
    </div>
  );
}
