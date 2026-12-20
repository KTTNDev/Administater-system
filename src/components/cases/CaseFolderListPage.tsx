'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  FileText,
  FolderOpen,
  FolderPlus,
  FolderSync,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {SavedDraft} from '@/lib/document';
import type {DocumentType} from '@/lib/templates';
import type {CaseFolderStatus} from '@/lib/cases/types';
import {
  createBlankCaseFolder,
  fetchCaseDomain,
  importPortableArchive,
  postCaseAction,
  type CaseDomainPayload,
} from './client-api';
import {CaseFolderWorkspace} from './CaseFolderWorkspace';
import {NewCaseFromBlueprintModal} from './modals/NewCaseFromBlueprintModal';
import {QuickBlankWordModal} from './modals/QuickBlankWordModal';
import {CaseFolderMirrorModal} from './modals/CaseFolderMirrorModal';
import {BackgroundActivityPill} from '../ui/BackgroundActivityPill';
import {SafeDeleteDialog} from '../ui/SafeDeleteDialog';
import {WorkspaceLoading} from '../workspace-loading';
import './cases-workspace.css';

const STATUS_LABELS: Record<CaseFolderStatus, string> = {
  ACTIVE: 'กำลังดำเนินการ',
  COMPLETED: 'เสร็จสิ้น',
  ARCHIVED: 'เก็บเข้าคลัง',
};

interface Props {
  requestedCase?: {folderId: string; itemId?: string} | null;
  onRequestedCaseHandled?: () => void;
  onOpenDocument?: (draft: SavedDraft) => boolean | void;
  onOpenCircularCase?: (source: {
    caseId: string;
    returnToCaseFolder?: {folderId: string; folderTitle: string; itemId?: string};
  }) => void;
  onOpenProcurementCase?: (source: {
    caseId: string;
    returnToCaseFolder?: {folderId: string; folderTitle: string; itemId?: string};
  }) => void;
  onDraftsChanged?: (drafts: SavedDraft[]) => void;
  onDirty?: (dirty: boolean) => void;
  onBusy?: (busy: boolean) => void;
}

export function CaseFolderListPage({
  requestedCase,
  onRequestedCaseHandled,
  onOpenDocument,
  onOpenCircularCase,
  onOpenProcurementCase,
  onDraftsChanged,
  onDirty,
  onBusy,
}: Props) {
  const [payload, setPayload] = useState<CaseDomainPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showNewModal, setShowNewModal] = useState(false);
  const [showMirrorModal, setShowMirrorModal] = useState(false);
  const [newModalParentId, setNewModalParentId] = useState<string | undefined>(undefined);
  const [newModalMode, setNewModalMode] = useState<'blank' | 'blueprint' | 'clone'>('blank');
  const [newModalCloneFolderId, setNewModalCloneFolderId] = useState<string | undefined>(undefined);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [showQuickWord, setShowQuickWord] = useState(false);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<{id: string; title: string} | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const versionRef = useRef<number | undefined>(undefined);
  const onDraftsChangedRef = useRef(onDraftsChanged);
  onDraftsChangedRef.current = onDraftsChanged;

  useEffect(() => {
    onBusy?.(busy);
    return () => onBusy?.(false);
  }, [busy, onBusy]);

  const reload = useCallback(async () => {
    setError('');
    try {
      const next = await fetchCaseDomain();
      versionRef.current = next.record.version;
      setPayload(next);
      onDraftsChangedRef.current?.(Object.values(next.draftsById));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดข้อมูลแฟ้มงานสารบรรณไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!requestedCase) return;
    setActiveFolderId(requestedCase.folderId);
    setActiveItemId(requestedCase.itemId);
    onRequestedCaseHandled?.();
  }, [requestedCase, onRequestedCaseHandled]);

  const runAction = useCallback(
    async (actionBody: Record<string, unknown>, successMsg?: string): Promise<CaseDomainPayload> => {
      setBusy(true);
      setError('');
      try {
        const next = await postCaseAction({
          ...actionBody,
          expectedVersion: versionRef.current,
        });
        versionRef.current = next.record.version;
        setPayload(next);
        onDraftsChangedRef.current?.(Object.values(next.draftsById));
        if (successMsg) setNotice(successMsg);
        return next;
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ';
        setError(msg);
        if (msg.includes('ถูกแก้ไขจากหน้าต่างอื่น')) {
          void reload();
        }
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );

  const folders = payload?.record.data.folders ?? [];
  const blueprints = payload?.record.data.blueprints ?? [];

  const availableYears = useMemo(
    () => Array.from(new Set(folders.map(f => f.fiscalYearBE))).sort((a, b) => b - a),
    [folders],
  );

  const filteredFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...folders]
      .filter(f => (yearFilter === 'ALL' ? true : String(f.fiscalYearBE) === yearFilter))
      .filter(f => (statusFilter === 'ALL' ? true : f.status === statusFilter))
      .filter(f =>
        !q
          ? true
          : [f.title, f.category, f.description, String(f.fiscalYearBE)]
              .join(' ')
              .toLowerCase()
              .includes(q),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [folders, yearFilter, statusFilter, search]);

  const orderedRows = useMemo(() => {
    const byId = new Map(filteredFolders.map(f => [f.id, f]));
    const childrenByParent = new Map<string, typeof filteredFolders>();
    const roots: typeof filteredFolders = [];
    for (const f of filteredFolders) {
      if (f.parentFolderId && byId.has(f.parentFolderId) && f.parentFolderId !== f.id) {
        const list = childrenByParent.get(f.parentFolderId) ?? [];
        list.push(f);
        childrenByParent.set(f.parentFolderId, list);
      } else {
        roots.push(f);
      }
    }
    const forceExpand = search.trim().length > 0;
    const result: Array<{
      folder: (typeof filteredFolders)[number];
      depth: number;
      childCount: number;
      isCollapsed: boolean;
    }> = [];
    for (const root of roots) {
      const children = (childrenByParent.get(root.id) ?? []).sort((a, b) =>
        a.title.localeCompare(b.title, 'th'),
      );
      const isCollapsed = !forceExpand && !expandedParents[root.id];
      result.push({folder: root, depth: 0, childCount: children.length, isCollapsed});
      if (!isCollapsed) {
        for (const child of children) {
          result.push({folder: child, depth: 1, childCount: 0, isCollapsed: false});
        }
      }
    }
    return result;
  }, [filteredFolders, expandedParents, search]);

  function toggleParentExpand(parentId: string) {
    setExpandedParents(prev => ({...prev, [parentId]: !prev[parentId]}));
  }

  const activeFolder = useMemo(
    () => (activeFolderId ? folders.find(f => f.id === activeFolderId) ?? null : null),
    [activeFolderId, folders],
  );

  const activeParentFolder = useMemo(
    () =>
      activeFolder?.parentFolderId
        ? folders.find(f => f.id === activeFolder.parentFolderId) ?? null
        : null,
    [activeFolder, folders],
  );

  const activeChildFolders = useMemo(
    () =>
      activeFolder
        ? folders
            .filter(f => f.parentFolderId === activeFolder.id)
            .sort((a, b) => a.title.localeCompare(b.title, 'th'))
        : [],
    [activeFolder, folders],
  );

  async function handleCreateBlank(input: {
    title: string;
    fiscalYearBE: number;
    category: string;
    description: string;
    parentFolderId?: string;
  }) {
    const created = createBlankCaseFolder(input);
    const next = await runAction(
      {action: 'upsertFolder', folder: created},
      `สร้างแฟ้ม "${created.title}" แล้ว`,
    );
    setActiveFolderId(next.createdId ?? created.id);
  }

  async function handleCreateFromBlueprint(input: {
    blueprintId: string;
    title: string;
    fiscalYearBE: number;
    selectedItemIds?: string[];
    variableValues?: Record<string, string>;
    extraDocs?: Array<{templateId: DocumentType; subject: string; stageId?: string}>;
  }) {
    const next = await runAction(
      {action: 'instantiateBlueprint', ...input},
      `สร้างแฟ้ม "${input.title}" จากแม่แบบแล้ว`,
    );
    if (next.createdId) setActiveFolderId(next.createdId);
  }

  async function handleSafeClone(input: {
    folderId: string;
    title?: string;
    fiscalYearBE?: number;
    selectedItemIds?: string[];
    variableValues?: Record<string, string>;
  }) {
    const next = await runAction(
      {action: 'safeClone', ...input},
      'คัดลอกแฟ้มงานเรียบร้อย (ล้างเลขที่หนังสือ วันที่ และไฟล์แนบเดิมแล้ว)',
    );
    if (next.createdId) setActiveFolderId(next.createdId);
  }

  async function handleImportPortable(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const res = await importPortableArchive(text);
      await reload();
      setNotice(`นำเข้าแฟ้ม "${res.folderName}" เรียบร้อยแล้ว`);
      setActiveFolderId(res.importedFolderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'นำเข้าไฟล์สำรองแฟ้มงานไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  if (activeFolder && payload) {
    return (
      <>
        <CaseFolderWorkspace
          initialFolder={activeFolder}
          parentFolder={activeParentFolder}
          childFolders={activeChildFolders}
          initialItemId={activeItemId}
          draftsById={payload.draftsById}
          availableCoreDrafts={payload.availableCoreDrafts}
          initialLinkedSummaries={payload.linkedSummariesByFolder[activeFolder.id] ?? {}}
          availableProcurement={payload.availableProcurement}
          availableCircularProcurement={payload.availableCircularProcurement ?? []}
          availableRequisitions={payload.availableRequisitions}
          availableAssetLoans={payload.availableAssetLoans}
          availableLegalDocs={payload.availableLegalDocs ?? []}
          driveConnected={payload.drive.connected}
          busy={busy}
          onBack={() => {
            setActiveFolderId(null);
            setActiveItemId(undefined);
            void reload();
          }}
          onOpenFolder={targetId => {
            setActiveFolderId(targetId);
            setActiveItemId(undefined);
          }}
          onCreateSubFolder={parentId => {
            setNewModalParentId(parentId);
            setShowNewModal(true);
          }}
          onReloadDomain={reload}
        onSaveFolder={async updated => {
          await runAction({action: 'upsertFolder', folder: updated});
        }}
        onRenameFolder={async (folderId, newTitle) => {
          await runAction(
            {action: 'renameFolder', folderId, title: newTitle},
            `เปลี่ยนชื่อแฟ้มเป็น "${newTitle}" เรียบร้อยแล้ว`,
          );
        }}
        onCreateCoreDoc={async (folderId, stageId, templateId: DocumentType) => {
          const next = await runAction({
            action: 'createCoreDocInFolder',
            folderId,
            stageId,
            templateId,
          });
          return {itemId: next.createdId, document: next.createdDocument};
        }}
        onCreateCircular={async (folderId, stageId, circularType) => {
          const next = await runAction(
            {
              action: 'createCircularInFolder',
              folderId,
              stageId,
              circularType,
            },
            'สร้างและผูกชุดเอกสาร ว 804 / ว 119 เข้าแฟ้มแล้ว',
          );
          return {itemId: next.createdId, circularCaseId: next.createdCircularCaseId};
        }}
        onCreateProcurement={async (folderId, stageId, procurementType) => {
          const typeLabel =
            procurementType === 'HIRE'
              ? 'จัดจ้าง'
              : procurementType === 'RENT'
                ? 'จัดเช่า'
                : 'จัดซื้อ';
          const next = await runAction(
            {
              action: 'createProcurementInFolder',
              folderId,
              stageId,
              procurementType,
            },
            `สร้างและผูกงาน${typeLabel}เข้าแฟ้มแล้ว`,
          );
          return {itemId: next.createdId, procurementCaseId: next.createdProcurementCaseId};
        }}
        onCloneCoreDoc={async input => {
          const next = await runAction(
            {
              action: 'cloneCoreDocToFolder',
              folderId: input.folderId,
              stageId: input.stageId,
              sourceDocumentId: input.sourceDocumentId,
              subject: input.subject,
              clearRegistration: input.clearRegistration,
              includeAttachments: input.includeAttachments ?? true,
              includeAppendixImages: input.includeAppendixImages ?? true,
              includeAppendixPages: input.includeAppendixPages ?? true,
              includeFloatingOverlays: input.includeFloatingOverlays ?? true,
              includeFloatingSignatures: input.includeFloatingSignatures ?? false,
            },
            `คัดลอกเอกสาร "${input.subject}" เข้าแฟ้มเรียบร้อยแล้ว`,
          );
          return {itemId: next.createdId, document: next.createdDocument};
        }}
        onAttachCoreDoc={async (folderId, stageId, documentId) => {
          const next = await runAction({
            action: 'attachCoreDoc',
            folderId,
            stageId,
            documentId,
          });
          return {itemId: next.createdId, document: next.createdDocument};
        }}
        onSaveBlueprint={async (folderId, input) => {
          if (typeof input === 'string') {
            await runAction({action: 'saveBlueprint', folderId, name: input, clearVariableValues: true});
          } else {
            await runAction({
              action: 'saveBlueprint',
              folderId,
              name: input.name,
              description: input.description,
              clearVariableValues: input.clearVariableValues,
              rules: input.rules,
              alsoApplyToFolder: input.alsoApplyToFolder,
            });
          }
        }}
        onSafeClone={async folderId => {
          await handleSafeClone({folderId});
        }}
        onImportedFolder={async newId => {
          await reload();
          setActiveFolderId(newId);
        }}
          onOpenDocument={onOpenDocument}
          onOpenCircularCase={onOpenCircularCase}
          onOpenProcurementCase={onOpenProcurementCase}
          onDirtyChange={onDirty}
        />
        {showNewModal && (
          <NewCaseFromBlueprintModal
            blueprints={blueprints}
            existingFolders={folders}
            initialParentFolderId={newModalParentId}
            busy={busy}
            onCreateBlank={handleCreateBlank}
            onCreateFromBlueprint={handleCreateFromBlueprint}
            onSafeClone={handleSafeClone}
            onClose={() => {
              setShowNewModal(false);
              setNewModalParentId(undefined);
            }}
          />
        )}
      </>
    );
  }

  if (loading && !payload) {
    return <WorkspaceLoading label="กำลังโหลดแฟ้มงานสารบรรณ…" />;
  }

  return (
    <section className="cf-shell" aria-label="แฟ้มงานสารบรรณ">
      <BackgroundActivityPill
        visible={busy}
        label="กำลังบันทึกและประมวลผลแฟ้มงาน…"
      />
      <div className="cf-actions" style={{justifyContent: 'flex-end', marginBottom: 10}}>
          <button
            type="button"
            className="cf-btn cf-btn-accent"
            onClick={() => setShowQuickWord(true)}
          >
            <FileText size={15} />
            ฟอร์ม Word เปล่า
          </button>

          <label className="cf-btn" style={{cursor: 'pointer'}}>
            <Upload size={15} />
            นำเข้าแฟ้ม
            <input
              type="file"
              accept=".json,application/json"
              style={{display: 'none'}}
              onChange={e => {
                void handleImportPortable(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            className="cf-btn"
            disabled={busy}
            onClick={() => void reload()}
            title="โหลดข้อมูลล่าสุด"
          >
            <RefreshCw size={15} />
          </button>

          <button
            type="button"
            className="cf-btn"
            disabled={loading || busy}
            onClick={() => setShowMirrorModal(true)}
            title="สำรองแฟ้มงานและแฟ้มย่อยทั้งหมดเป็นโฟลเดอร์ Word / PDF"
          >
            <FolderSync size={15} />
            สำรองเป็นโฟลเดอร์ (Word/PDF)
          </button>
          <button
            type="button"
            className="cf-btn cf-btn-primary"
            disabled={loading || busy}
            onClick={() => {
              setNewModalParentId(undefined);
              setShowNewModal(true);
            }}
          >
            <FolderPlus size={15} />
            + สร้างแฟ้มงานใหม่
          </button>
      </div>

      {notice && (
        <div className="cf-notice" role="status">
          <span>{notice}</span>
          <button type="button" className="cf-btn cf-btn-sm" onClick={() => setNotice('')}>
            ปิด
          </button>
        </div>
      )}
      {error && (
        <div className="cf-error" role="alert">
          <span>{error}</span>
          <button type="button" className="cf-btn cf-btn-sm" onClick={() => setError('')}>
            ปิด
          </button>
        </div>
      )}

      <div className="cf-filter-bar">
        <input
          type="search"
          aria-label="ค้นหาแฟ้มงาน"
          placeholder="ค้นหาชื่อโครงการ หมวดหมู่ หรือรายละเอียด..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{flex: 1, minWidth: 220}}
        />
        <select
          aria-label="กรองตามปีงบประมาณ"
          value={yearFilter}
          onChange={e => setYearFilter(e.target.value)}
        >
          <option value="ALL">ทุกปีงบประมาณ</option>
          {availableYears.map(y => (
            <option key={y} value={String(y)}>
              ปีงบประมาณ {y}
            </option>
          ))}
        </select>
        <select
          aria-label="กรองตามสถานะ"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="ALL">ทุกสถานะ</option>
          {(Object.keys(STATUS_LABELS) as CaseFolderStatus[]).map(st => (
            <option key={st} value={st}>
              {STATUS_LABELS[st]}
            </option>
          ))}
        </select>
        <span className="cf-pill cf-pill-slate">
          ทั้งหมด {filteredFolders.length} แฟ้ม · แม่แบบ {blueprints.length} รายการ
        </span>
      </div>

      {loading ? (
        <div className="cf-empty">กำลังโหลดแฟ้มงานสารบรรณ…</div>
      ) : filteredFolders.length === 0 ? (
        <div className="cf-empty">
          <FolderOpen size={36} style={{marginBottom: 8, color: '#64748b'}} />
          <h3>ยังไม่มีแฟ้มงานสารบรรณ</h3>
          <p>
            กดปุ่ม &ldquo;+ สร้างแฟ้มงานใหม่&rdquo; เพื่อเริ่มจัดทำโครงการ หรือกด &ldquo;สร้างฟอร์ม Word เปล่า&rdquo; เพื่อโหลดเอกสารให้เพื่อนร่วมงาน
          </p>
        </div>
      ) : (
        <div className="cf-table-card">
          <div className="cf-table-wrap">
            <table className="cf-table">
              <thead>
                <tr>
                  <th>ชื่อแฟ้มงาน / รายละเอียด</th>
                  <th>ปีงบประมาณ / หมวดหมู่</th>
                  <th>เอกสารในแฟ้ม</th>
                  <th>สถานะ</th>
                  <th className="cf-col-actions">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {orderedRows.map(({folder, depth, childCount, isCollapsed}) => {
                  const linkedCount = folder.items.filter(i => i.kind === 'LINKED_MODULE_REF').length;
                  const docCount = folder.items.filter(i => i.kind === 'CORE_DOCUMENT').length;
                  const extCount = folder.items.filter(i => i.kind === 'EXTERNAL_FILE_SLOT').length;
                  return (
                    <tr
                      key={folder.id}
                      data-folder-card-id={folder.id}
                      style={depth > 0 ? {background: 'rgba(241, 245, 249, 0.55)'} : undefined}
                    >
                      <td style={depth > 0 ? {paddingLeft: 40} : undefined}>
                        {renamingFolderId === folder.id ? (
                          <div className="cf-rename-inline">
                            <input
                              type="text"
                              aria-label="แก้ไขชื่อแฟ้ม"
                              maxLength={300}
                              value={renameDraft}
                              autoFocus
                              onChange={e => setRenameDraft(e.target.value)}
                              onKeyDown={async e => {
                                if (e.key === 'Enter') {
                                  const nextTitle = renameDraft.trim();
                                  if (!nextTitle) return;
                                  await runAction(
                                    {action: 'renameFolder', folderId: folder.id, title: nextTitle},
                                    `เปลี่ยนชื่อแฟ้มเป็น "${nextTitle}" เรียบร้อยแล้ว`,
                                  );
                                  setRenamingFolderId(null);
                                }
                                if (e.key === 'Escape') {
                                  setRenamingFolderId(null);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="cf-btn cf-btn-primary cf-btn-xs"
                              disabled={busy || !renameDraft.trim()}
                              onClick={async () => {
                                const nextTitle = renameDraft.trim();
                                if (!nextTitle) return;
                                await runAction(
                                  {action: 'renameFolder', folderId: folder.id, title: nextTitle},
                                  `เปลี่ยนชื่อแฟ้มเป็น "${nextTitle}" เรียบร้อยแล้ว`,
                                );
                                setRenamingFolderId(null);
                              }}
                            >
                              <Check size={13} />
                              บันทึก
                            </button>
                            <button
                              type="button"
                              className="cf-btn cf-btn-xs"
                              disabled={busy}
                              onClick={() => setRenamingFolderId(null)}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="cf-title-cell-wrap">
                            {depth === 0 && childCount > 0 ? (
                              <button
                                type="button"
                                className="cf-expand-btn"
                                aria-expanded={!isCollapsed}
                                aria-label={isCollapsed ? 'แสดงแฟ้มย่อย' : 'ซ่อนแฟ้มย่อย'}
                                title={isCollapsed ? 'คลิกเพื่อแสดงแฟ้มย่อย' : 'คลิกเพื่อย่อแฟ้มย่อย'}
                                onClick={() => toggleParentExpand(folder.id)}
                              >
                                {isCollapsed ? (
                                  <ChevronRight size={14} strokeWidth={2} />
                                ) : (
                                  <ChevronDown size={14} strokeWidth={2} />
                                )}
                              </button>
                            ) : depth === 0 ? (
                              <span className="cf-expand-spacer" aria-hidden="true" />
                            ) : null}
                            <button
                              type="button"
                              className="cf-title-btn"
                              onClick={() => setActiveFolderId(folder.id)}
                            >
                              <span className="cf-row-icon" aria-hidden="true">
                                {depth > 0 ? <CornerDownRight size={14} /> : <FolderOpen size={15} />}
                              </span>
                              <span className="cf-row-text">
                                <strong>
                                  {folder.title}
                                  {childCount > 0 && (
                                    <span
                                      className="cf-pill cf-pill-slate"
                                      style={{marginLeft: 8, fontSize: '0.72rem', fontWeight: 600}}
                                      onClick={e => {
                                        e.stopPropagation();
                                        toggleParentExpand(folder.id);
                                      }}
                                      title={isCollapsed ? 'คลิกเพื่อขยายแฟ้มย่อย' : 'คลิกเพื่อย่อแฟ้มย่อย'}
                                    >
                                      {childCount} แฟ้มย่อย
                                    </span>
                                  )}
                                </strong>
                                {folder.description && <small>{folder.description}</small>}
                              </span>
                            </button>
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="cf-cell-main">ปีงบ {folder.fiscalYearBE}</span>
                        <small className="cf-cell-sub">{folder.category}</small>
                      </td>
                      <td>
                        <span className="cf-cell-main">
                          {docCount} ฉบับ{extCount > 0 ? ` · แนบ ${extCount}` : ''}
                        </span>
                        {linkedCount > 0 && (
                          <small className="cf-cell-sub">เชื่อมโยง {linkedCount} รายการ</small>
                        )}
                      </td>
                      <td>
                        <span className="cf-pill cf-pill-blue">{STATUS_LABELS[folder.status]}</span>
                      </td>
                      <td className="cf-col-actions">
                        <div className="cf-row-actions">
                          <button
                            type="button"
                            className="cf-btn cf-btn-primary cf-btn-xs"
                            onClick={() => setActiveFolderId(folder.id)}
                          >
                            <FolderOpen size={13} />
                            เปิดแฟ้มงาน
                          </button>
                          {depth === 0 && (
                            <button
                              type="button"
                              className="cf-btn cf-btn-xs"
                              disabled={busy}
                              title="เพิ่มแฟ้มย่อยภายใต้โครงการนี้"
                              onClick={() => {
                                setNewModalParentId(folder.id);
                                setShowNewModal(true);
                              }}
                            >
                              <FolderPlus size={13} />
                              แฟ้มย่อย
                            </button>
                          )}
                          <button
                            type="button"
                            className="cf-btn cf-btn-xs"
                            disabled={busy}
                            title="เปลี่ยนชื่อแฟ้ม"
                            onClick={() => {
                              setRenamingFolderId(folder.id);
                              setRenameDraft(folder.title);
                            }}
                          >
                            <Pencil size={13} />
                            เปลี่ยนชื่อ
                          </button>
                          <button
                            type="button"
                            className="cf-btn cf-btn-xs"
                            disabled={busy}
                            title="คัดลอกแฟ้ม"
                            onClick={() => {
                              setNewModalParentId(undefined);
                              setNewModalMode('clone');
                              setNewModalCloneFolderId(folder.id);
                              setShowNewModal(true);
                            }}
                          >
                            <Copy size={13} />
                            คัดลอกแฟ้ม
                          </button>
                          <button
                            type="button"
                            className="cf-btn cf-btn-xs cf-btn-danger"
                            disabled={busy}
                            title="ลบแฟ้ม"
                            onClick={() => setDeleteFolderTarget({id: folder.id, title: folder.title})}
                          >
                            <Trash2 size={13} />
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showNewModal && (
        <NewCaseFromBlueprintModal
          blueprints={blueprints}
          existingFolders={folders}
          draftsById={payload?.draftsById}
          initialParentFolderId={newModalParentId}
          initialMode={newModalMode}
          initialCloneFolderId={newModalCloneFolderId}
          busy={busy}
          onCreateBlank={handleCreateBlank}
          onCreateFromBlueprint={handleCreateFromBlueprint}
          onSafeClone={handleSafeClone}
          onClose={() => {
            setShowNewModal(false);
            setNewModalParentId(undefined);
            setNewModalMode('blank');
            setNewModalCloneFolderId(undefined);
          }}
        />
      )}

      {showMirrorModal && <CaseFolderMirrorModal onClose={() => setShowMirrorModal(false)} />}
      {showQuickWord && (
        <QuickBlankWordModal
          onSuccess={msg => setNotice(msg)}
          onClose={() => setShowQuickWord(false)}
        />
      )}

      <SafeDeleteDialog
        open={Boolean(deleteFolderTarget)}
        title="ยืนยันการลบแฟ้มงาน"
        itemName={deleteFolderTarget?.title}
        description="การลบแฟ้มงานจะลบโครงสร้างแฟ้มออก (ร่างหนังสือในระบบยังคงอยู่)"
        busy={busy}
        onCancel={() => setDeleteFolderTarget(null)}
        onConfirm={async () => {
          if (!deleteFolderTarget) return;
          const targetId = deleteFolderTarget.id;
          setDeleteFolderTarget(null);
          await runAction({action: 'deleteFolder', folderId: targetId}, 'ลบแฟ้มงานแล้ว');
        }}
      />
    </section>
  );
}
