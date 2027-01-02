'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSync,
  LayoutGrid,
  Link2,
  List,
  MoreHorizontal,
  Paperclip,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {SavedDraft} from '@/lib/document';
import {template, type DocumentType} from '@/lib/templates';
import type {CaseFolder, CaseFolderStatus} from '@/lib/cases/types';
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
import {WorkspaceTopbarPortal} from '../ui/WorkspaceTopbarPortal';
import './cases-workspace.css';
import './cases-explorer.css';

const STATUS_LABELS: Record<CaseFolderStatus, string> = {
  ACTIVE: 'กำลังดำเนินการ',
  COMPLETED: 'เสร็จสิ้น',
  ARCHIVED: 'เก็บเข้าคลัง',
};

type ViewMode = 'grid' | 'list';
type SortMode = 'updated' | 'title' | 'items';

function statusClass(status: CaseFolderStatus) {
  return status === 'COMPLETED' ? 'is-completed' : status === 'ARCHIVED' ? 'is-archived' : 'is-active';
}

function formatShortUpdated(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('th-TH-u-nu-latn', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    });
  } catch {
    return '';
  }
}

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
  const [browseParentId, setBrowseParentId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === 'undefined') return 'grid';
    return window.localStorage.getItem('sarabun:cases-view-mode') === 'list' ? 'list' : 'grid';
  });
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [showNewModal, setShowNewModal] = useState(false);
  const [showMirrorModal, setShowMirrorModal] = useState(false);
  const [newModalParentId, setNewModalParentId] = useState<string | undefined>(undefined);
  const [newModalMode, setNewModalMode] = useState<'blank' | 'blueprint' | 'clone'>('blank');
  const [newModalCloneFolderId, setNewModalCloneFolderId] = useState<string | undefined>(undefined);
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

  useEffect(() => {
    try {
      window.localStorage.setItem('sarabun:cases-view-mode', viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  // Close open card overflow menus when clicking outside
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      document.querySelectorAll('.cfe-card-menu[open], .cfe-topbar-more[open]').forEach(el => {
        if (!el.contains(e.target as Node)) el.removeAttribute('open');
      });
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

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
  const draftsById = payload?.draftsById ?? {};
  const linkedByFolder = payload?.linkedSummariesByFolder ?? {};

  function describeCaseItem(folderId: string, item: CaseFolder['items'][number]) {
    if (item.kind === 'CORE_DOCUMENT') {
      const draft = draftsById[item.documentId];
      const typeName = draft ? template(draft.type).name : 'ร่างหนังสือ';
      return {
        title: draft?.subject?.trim() || typeName,
        sub: [typeName, draft?.number].filter(Boolean).join(' · '),
      };
    }
    if (item.kind === 'LINKED_MODULE_REF') {
      const summary = linkedByFolder[folderId]?.[item.id];
      return {
        title: summary?.title || item.title || 'เอกสารเชื่อมโยงโมดูล',
        sub: summary?.referenceNo ? `เชื่อมโยง · ${summary.referenceNo}` : 'เอกสารเชื่อมโยงโมดูล',
      };
    }
    return {
      title: item.title || 'ไฟล์แนบภายนอก',
      sub: item.externalDocNo ? `ไฟล์แนบ · ${item.externalDocNo}` : 'ไฟล์แนบภายนอก',
    };
  }

  const foldersById = useMemo(() => new Map(folders.map(f => [f.id, f])), [folders]);

  const childrenMap = useMemo(() => {
    const map = new Map<string, CaseFolder[]>();
    for (const f of folders) {
      if (f.parentFolderId && foldersById.has(f.parentFolderId) && f.parentFolderId !== f.id) {
        const list = map.get(f.parentFolderId) ?? [];
        list.push(f);
        map.set(f.parentFolderId, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.title.localeCompare(b.title, 'th'));
    }
    return map;
  }, [folders, foldersById]);

  const availableYears = useMemo(
    () => Array.from(new Set(folders.map(f => f.fiscalYearBE))).sort((a, b) => b - a),
    [folders],
  );

  const parentFoldersWithChildren = useMemo(
    () =>
      folders
        .filter(f => !f.parentFolderId && (childrenMap.get(f.id)?.length ?? 0) > 0)
        .sort((a, b) => b.fiscalYearBE - a.fiscalYearBE || a.title.localeCompare(b.title, 'th')),
    [folders, childrenMap],
  );

  const browseParent = browseParentId ? foldersById.get(browseParentId) ?? null : null;

  const visibleFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    let base: CaseFolder[];
    if (browseParent) {
      base = childrenMap.get(browseParent.id) ?? [];
    } else if (q) {
      // Searching searches across both root & sub-folders
      base = folders;
    } else {
      // Explorer root shows top-level folders (sub-folders appear inside their parent)
      base = folders.filter(f => !f.parentFolderId || !foldersById.has(f.parentFolderId));
    }
    const filtered = base
      .filter(f => (browseParent || yearFilter === 'ALL' ? true : String(f.fiscalYearBE) === yearFilter))
      .filter(f => (browseParent || statusFilter === 'ALL' ? true : f.status === statusFilter))
      .filter(f =>
        !q
          ? true
          : [f.title, f.category, f.description, String(f.fiscalYearBE)]
              .join(' ')
              .toLowerCase()
              .includes(q),
      );
    return [...filtered].sort((a, b) => {
      if (sortMode === 'title') return a.title.localeCompare(b.title, 'th');
      if (sortMode === 'items') return b.items.length - a.items.length || b.updatedAt.localeCompare(a.updatedAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [folders, foldersById, childrenMap, browseParent, yearFilter, statusFilter, search, sortMode]);

  const selectedFolder = useMemo(() => {
    if (selectedFolderId && foldersById.has(selectedFolderId)) {
      return foldersById.get(selectedFolderId)!;
    }
    return browseParent ?? visibleFolders[0] ?? null;
  }, [selectedFolderId, foldersById, browseParent, visibleFolders]);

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

  async function submitInlineRename(folderId: string) {
    const nextTitle = renameDraft.trim();
    if (!nextTitle) return;
    await runAction(
      {action: 'renameFolder', folderId, title: nextTitle},
      `เปลี่ยนชื่อแฟ้มเป็น "${nextTitle}" เรียบร้อยแล้ว`,
    );
    setRenamingFolderId(null);
  }

  function renderFolderMenu(folder: CaseFolder, childCount: number) {
    const isRoot = !folder.parentFolderId || !foldersById.has(folder.parentFolderId);
    return (
      <details
        className="cfe-card-menu"
        onClick={e => e.stopPropagation()}
        onDoubleClick={e => e.stopPropagation()}
      >
        <summary aria-label={`จัดการแฟ้ม ${folder.title}`} title="จัดการแฟ้ม">
          <MoreHorizontal size={15} strokeWidth={1.75} />
        </summary>
        <div className="cfe-card-menu-pop">
          <button
            type="button"
            onClick={e => {
              e.currentTarget.closest('details')?.removeAttribute('open');
              setActiveFolderId(folder.id);
              setActiveItemId(undefined);
            }}
          >
            <FolderOpen size={13.5} strokeWidth={1.75} />
            <span>เปิดแฟ้มงาน</span>
          </button>
          {childCount > 0 && (
            <button
              type="button"
              onClick={e => {
                e.currentTarget.closest('details')?.removeAttribute('open');
                setBrowseParentId(folder.id);
                setSelectedFolderId(folder.id);
              }}
            >
              <Folder size={13.5} strokeWidth={1.75} />
              <span>ดูโฟลเดอร์ย่อย ({childCount})</span>
            </button>
          )}
          {isRoot && (
            <button
              type="button"
              disabled={busy}
              onClick={e => {
                e.currentTarget.closest('details')?.removeAttribute('open');
                setNewModalParentId(folder.id);
                setNewModalMode('blank');
                setShowNewModal(true);
              }}
            >
              <FolderPlus size={13.5} strokeWidth={1.75} />
              <span>เพิ่มแฟ้มย่อย</span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={e => {
              e.currentTarget.closest('details')?.removeAttribute('open');
              setRenamingFolderId(folder.id);
              setRenameDraft(folder.title);
            }}
          >
            <Pencil size={13.5} strokeWidth={1.75} />
            <span>เปลี่ยนชื่อ</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={e => {
              e.currentTarget.closest('details')?.removeAttribute('open');
              setNewModalParentId(undefined);
              setNewModalMode('clone');
              setNewModalCloneFolderId(folder.id);
              setShowNewModal(true);
            }}
          >
            <Copy size={13.5} strokeWidth={1.75} />
            <span>คัดลอกแฟ้ม</span>
          </button>
          <button
            type="button"
            className="is-danger"
            disabled={busy}
            onClick={e => {
              e.currentTarget.closest('details')?.removeAttribute('open');
              setDeleteFolderTarget({id: folder.id, title: folder.title});
            }}
          >
            <Trash2 size={13.5} strokeWidth={1.75} />
            <span>ลบแฟ้ม</span>
          </button>
        </div>
      </details>
    );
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

  const rootFolderCount = folders.filter(f => !f.parentFolderId || !foldersById.has(f.parentFolderId)).length;
  const selectedChildren = selectedFolder ? childrenMap.get(selectedFolder.id) ?? [] : [];

  return (
    <section className="cfe-root" aria-label="แฟ้มงานสารบรรณแบบโฟลเดอร์">
      <BackgroundActivityPill visible={busy} label="กำลังบันทึกและประมวลผลแฟ้มงาน…" />

      {/* Dynamic Topbar: Breadcrumb Path + View Switcher + Actions */}
      <WorkspaceTopbarPortal hideModuleTitle>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: '100%', minWidth: 0}}>
          <div role="navigation" className="cfe-breadcrumb" aria-label="เส้นทางโฟลเดอร์">
            <button
              type="button"
              className={`cfe-crumb-btn${!browseParent && yearFilter === 'ALL' ? ' is-current' : ''}`}
              onClick={() => {
                setBrowseParentId(null);
                setYearFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              <FolderOpen size={14} strokeWidth={1.75} />
              <span>แฟ้มงานสารบรรณ</span>
            </button>
            {yearFilter !== 'ALL' && !browseParent && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} style={{opacity: 0.5, flexShrink: 0}} />
                <button
                  type="button"
                  className="cfe-crumb-btn is-current"
                  onClick={() => setBrowseParentId(null)}
                >
                  ปีงบ {yearFilter}
                </button>
              </>
            )}
            {browseParent && (
              <>
                <ChevronRight size={13} strokeWidth={1.75} style={{opacity: 0.5, flexShrink: 0}} />
                <button
                  type="button"
                  className="cfe-crumb-btn is-current"
                  title={browseParent.title}
                >
                  {browseParent.title}
                </button>
              </>
            )}
          </div>

          <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0}}>
            <button
              type="button"
              className="topbar-compact-btn is-primary"
              disabled={loading || busy}
              onClick={() => {
                setNewModalParentId(browseParent?.id);
                setNewModalMode('blank');
                setShowNewModal(true);
              }}
            >
              <FolderPlus size={13.5} strokeWidth={1.75} />
              <span>{browseParent ? 'เพิ่มแฟ้มย่อย' : 'สร้างแฟ้ม'}</span>
            </button>

            <div
              role="group"
              aria-label="สลับมุมมองโฟลเดอร์"
              style={{
                display: 'inline-flex',
                border: '1px solid var(--t-border-strong, #CBD5E1)',
                borderRadius: 7,
                overflow: 'hidden',
                background: 'var(--t-surface, #FFFFFF)',
              }}
            >
              <button
                type="button"
                aria-label="มุมมองการ์ดโฟลเดอร์"
                aria-pressed={viewMode === 'grid'}
                title="มุมมองโฟลเดอร์ (Grid)"
                onClick={() => setViewMode('grid')}
                style={{
                  border: 'none',
                  height: 28,
                  padding: '0 7px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  background: viewMode === 'grid' ? 'var(--t-accent-soft-bg, #E2F3EC)' : 'transparent',
                  color: viewMode === 'grid' ? 'var(--t-accent-strong, #0B5E42)' : 'var(--t-muted, #64748B)',
                }}
              >
                <LayoutGrid size={13.5} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                aria-label="มุมมองรายการ"
                aria-pressed={viewMode === 'list'}
                title="มุมมองรายการ (List)"
                onClick={() => setViewMode('list')}
                style={{
                  border: 'none',
                  borderLeft: '1px solid var(--t-border, #E2E8F0)',
                  height: 28,
                  padding: '0 7px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  background: viewMode === 'list' ? 'var(--t-accent-soft-bg, #E2F3EC)' : 'transparent',
                  color: viewMode === 'list' ? 'var(--t-accent-strong, #0B5E42)' : 'var(--t-muted, #64748B)',
                }}
              >
                <List size={13.5} strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              className="topbar-compact-btn"
              aria-label="เปิด/ปิดแผงรายละเอียดด้านขวา"
              aria-pressed={inspectorOpen}
              title={inspectorOpen ? 'ซ่อนแผงรายละเอียด' : 'แสดงแผงรายละเอียด'}
              onClick={() => setInspectorOpen(v => !v)}
              style={{
                padding: '4px 7px',
                ...(inspectorOpen
                  ? {background: 'var(--t-accent-soft-bg, #E2F3EC)', borderColor: 'var(--t-accent-soft-border, #A7DFC8)', color: 'var(--t-accent-strong, #0B5E42)'}
                  : {}),
              }}
            >
              <PanelRight size={14} strokeWidth={1.75} />
            </button>

            <details className="cfe-topbar-more" style={{position: 'relative', display: 'inline-flex', alignItems: 'center'}}>
              <summary
                className="topbar-compact-btn"
                aria-label="เครื่องมือเพิ่มเติมแฟ้มงาน"
                title="เครื่องมือเพิ่มเติม"
                style={{listStyle: 'none', cursor: 'pointer', padding: '0 7px', height: 30, display: 'inline-flex', alignItems: 'center'}}
              >
                <MoreHorizontal size={14} strokeWidth={1.75} />
              </summary>
              <div className="cfe-card-menu-pop" style={{minWidth: 210, top: 'calc(100% + 6px)'}}>
                <button
                  type="button"
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    setShowQuickWord(true);
                  }}
                >
                  <FileText size={13.5} strokeWidth={1.75} />
                  <span>สร้างฟอร์ม Word เปล่า</span>
                </button>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    width: '100%',
                    padding: '6px 8px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                    color: 'var(--t-ink, #1E293B)',
                  }}
                >
                  <Upload size={13.5} strokeWidth={1.75} />
                  <span>นำเข้าแฟ้ม (.json)</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{display: 'none'}}
                    onChange={e => {
                      e.currentTarget.closest('details')?.removeAttribute('open');
                      void handleImportPortable(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={loading || busy}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    setShowMirrorModal(true);
                  }}
                >
                  <FolderSync size={13.5} strokeWidth={1.75} />
                  <span>สำรองเป็นโฟลเดอร์ (Word/PDF)</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    void reload();
                  }}
                >
                  <RefreshCw size={13.5} strokeWidth={1.75} />
                  <span>โหลดข้อมูลล่าสุด</span>
                </button>
              </div>
            </details>
          </div>
        </div>
      </WorkspaceTopbarPortal>

      {(notice || error) && (
        <div className="cfe-banner-stack">
          {notice && (
            <div className="cf-notice" role="status" style={{padding: '6px 10px', fontSize: 12}}>
              <span>{notice}</span>
              <button type="button" className="cf-btn cf-btn-xs" onClick={() => setNotice('')}>
                ปิด
              </button>
            </div>
          )}
          {error && (
            <div className="cf-error" role="alert" style={{padding: '6px 10px', fontSize: 12}}>
              <span>{error}</span>
              <button type="button" className="cf-btn cf-btn-xs" onClick={() => setError('')}>
                ปิด
              </button>
            </div>
          )}
        </div>
      )}

      <div className="cfe-body">
        {/* Left Drive / Explorer Tree Rail */}
        <aside className="cfe-rail" aria-label="หมวดหมู่และโครงสร้างโฟลเดอร์">
          <div className="cfe-rail-group">
            <button
              type="button"
              className={`cfe-rail-item${!browseParent && yearFilter === 'ALL' && statusFilter === 'ALL' ? ' is-active' : ''}`}
              onClick={() => {
                setBrowseParentId(null);
                setYearFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              <span className="cfe-rail-item-left">
                <FolderOpen size={14} strokeWidth={1.75} />
                <span className="cfe-rail-item-label">แฟ้มทั้งหมด</span>
              </span>
              <span className="cfe-rail-count">{rootFolderCount}</span>
            </button>
          </div>

          {availableYears.length > 0 && (
            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">ปีงบประมาณ</div>
              {availableYears.map(y => {
                const count = folders.filter(f => (!f.parentFolderId || !foldersById.has(f.parentFolderId)) && f.fiscalYearBE === y).length;
                const active = !browseParent && yearFilter === String(y);
                return (
                  <button
                    key={y}
                    type="button"
                    className={`cfe-rail-item${active ? ' is-active' : ''}`}
                    onClick={() => {
                      setBrowseParentId(null);
                      setYearFilter(active ? 'ALL' : String(y));
                    }}
                  >
                    <span className="cfe-rail-item-left">
                      <Calendar size={13.5} strokeWidth={1.75} />
                      <span className="cfe-rail-item-label">ปีงบ {y}</span>
                    </span>
                    <span className="cfe-rail-count">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="cfe-rail-group">
            <div className="cfe-rail-heading">สถานะ</div>
            {(Object.keys(STATUS_LABELS) as CaseFolderStatus[]).map(st => {
              const count = folders.filter(f => (!f.parentFolderId || !foldersById.has(f.parentFolderId)) && f.status === st).length;
              const active = !browseParent && statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  className={`cfe-rail-item${active ? ' is-active' : ''}`}
                  onClick={() => {
                    setBrowseParentId(null);
                    setStatusFilter(active ? 'ALL' : st);
                  }}
                >
                  <span className="cfe-rail-item-left">
                    <span className={`cfe-status-dot ${statusClass(st)}`} />
                    <span className="cfe-rail-item-label">{STATUS_LABELS[st]}</span>
                  </span>
                  <span className="cfe-rail-count">{count}</span>
                </button>
              );
            })}
          </div>

          {parentFoldersWithChildren.length > 0 && (
            <div className="cfe-rail-group">
              <div className="cfe-rail-heading">โครงการที่มีแฟ้มย่อย</div>
              {parentFoldersWithChildren.map(pf => {
                const subCount = childrenMap.get(pf.id)?.length ?? 0;
                const active = browseParentId === pf.id;
                return (
                  <button
                    key={pf.id}
                    type="button"
                    className={`cfe-rail-item${active ? ' is-active' : ''}`}
                    title={pf.title}
                    onClick={() => {
                      setBrowseParentId(pf.id);
                      setSelectedFolderId(pf.id);
                    }}
                  >
                    <span className="cfe-rail-item-left">
                      <Folder size={13.5} strokeWidth={1.75} />
                      <span className="cfe-rail-item-label">{pf.title}</span>
                    </span>
                    <span className="cfe-rail-count">{subCount}</span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Center Drive Canvas */}
        <div className="cfe-main">
          <div className="cfe-toolbar">
            <div className="cfe-search-wrap">
              <Search size={13.5} strokeWidth={1.75} className="cfe-search-icon" />
              <input
                type="search"
                className="cfe-search-input"
                aria-label="ค้นหาแฟ้มงาน"
                placeholder="ค้นหาชื่อโครงการ หมวดหมู่ หรือรายละเอียด..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <div className="cfe-toolbar-meta">
              <select
                aria-label="เรียงลำดับแฟ้มงาน"
                className="cfe-sort-select"
                value={sortMode}
                onChange={e => setSortMode(e.target.value as SortMode)}
              >
                <option value="updated">แก้ไขล่าสุด</option>
                <option value="title">ชื่อ ก–ฮ</option>
                <option value="items">จำนวนเอกสารมากสุด</option>
              </select>
              <span className="cfe-count-pill">
                {visibleFolders.length} โฟลเดอร์ · แม่แบบ {blueprints.length}
              </span>
            </div>
          </div>

          <div className="cfe-canvas">
            {/* When drilled into a parent folder, show quick open strip + its own files */}
            {browseParent && (
              <div className="cfe-parent-strip">
                <div style={{display: 'flex', alignItems: 'center', gap: 9, minWidth: 0}}>
                  <div className={`cfe-folder-icon-wrap ${statusClass(browseParent.status)}`}>
                    <FolderOpen size={18} strokeWidth={1.75} />
                  </div>
                  <div style={{minWidth: 0}}>
                    <strong style={{fontSize: 13.5, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                      {browseParent.title}
                    </strong>
                    <span style={{fontSize: 11.5, color: 'var(--t-muted, #64748B)', fontVariantNumeric: 'tabular-nums'}}>
                      ปีงบ {browseParent.fiscalYearBE} · {browseParent.category} · {browseParent.items.length} เอกสาร · {visibleFolders.length} แฟ้มย่อย
                    </span>
                  </div>
                </div>
                <div style={{display: 'inline-flex', alignItems: 'center', gap: 6}}>
                  <button
                    type="button"
                    className="cf-btn cf-btn-primary cf-btn-xs"
                    onClick={() => {
                      setActiveFolderId(browseParent.id);
                      setActiveItemId(undefined);
                    }}
                  >
                    <FolderOpen size={13} strokeWidth={1.75} />
                    เปิดจัดการเอกสารแฟ้มหลัก
                  </button>
                </div>
              </div>
            )}

            {visibleFolders.length === 0 ? (
              <div className="cf-empty" style={{margin: 'auto', maxWidth: 420}}>
                <FolderOpen size={36} strokeWidth={1.5} style={{marginBottom: 8, color: '#64748B'}} />
                <h3 style={{margin: '0 0 6px', fontSize: 14.5}}>
                  {search.trim() ? 'ไม่พบโฟลเดอร์ที่ตรงกับคำค้น' : browseParent ? 'ยังไม่มีแฟ้มย่อยในโครงการนี้' : 'ยังไม่มีแฟ้มงานสารบรรณ'}
                </h3>
                <p style={{margin: 0, fontSize: 12, color: 'var(--t-muted, #64748B)'}}>
                  กดปุ่ม &ldquo;{browseParent ? 'เพิ่มแฟ้มย่อย' : 'สร้างแฟ้ม'}&rdquo; ด้านบนเพื่อเริ่มจัดทำแฟ้มงานใหม่
                </p>
              </div>
            ) : (
              <div>
                <div className="cfe-section-label">
                  <Folder size={12.5} strokeWidth={1.75} />
                  <span>{browseParent ? `โฟลเดอร์ย่อย (${visibleFolders.length})` : `โฟลเดอร์งาน (${visibleFolders.length})`}</span>
                </div>

                {viewMode === 'grid' ? (
                  <div className="cfe-grid">
                    {visibleFolders.map(folder => {
                      const childCount = childrenMap.get(folder.id)?.length ?? 0;
                      const docCount = folder.items.filter(i => i.kind === 'CORE_DOCUMENT').length;
                      const linkedCount = folder.items.filter(i => i.kind === 'LINKED_MODULE_REF').length;
                      const extCount = folder.items.filter(i => i.kind === 'EXTERNAL_FILE_SLOT').length;
                      const totalItems = folder.items.length;
                      const isSelected = selectedFolder?.id === folder.id;

                      return (
                        <article
                          key={folder.id}
                          data-folder-card-id={folder.id}
                          className={`cfe-folder-card${isSelected ? ' is-selected' : ''}`}
                          onClick={() => setSelectedFolderId(folder.id)}
                          onDoubleClick={() => {
                            setActiveFolderId(folder.id);
                            setActiveItemId(undefined);
                          }}
                        >
                          <div className="cfe-folder-card-head">
                            <div className={`cfe-folder-icon-wrap ${statusClass(folder.status)}`}>
                              <Folder size={18} strokeWidth={1.75} />
                            </div>
                            {renderFolderMenu(folder, childCount)}
                          </div>

                          {renamingFolderId === folder.id ? (
                            <div className="cf-rename-inline" onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                aria-label="แก้ไขชื่อแฟ้ม"
                                maxLength={300}
                                value={renameDraft}
                                autoFocus
                                onChange={e => setRenameDraft(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') void submitInlineRename(folder.id);
                                  if (e.key === 'Escape') setRenamingFolderId(null);
                                }}
                              />
                              <button
                                type="button"
                                className="cf-btn cf-btn-primary cf-btn-xs"
                                disabled={busy || !renameDraft.trim()}
                                onClick={() => void submitInlineRename(folder.id)}
                              >
                                <Check size={12} />
                              </button>
                              <button
                                type="button"
                                className="cf-btn cf-btn-xs"
                                disabled={busy}
                                onClick={() => setRenamingFolderId(null)}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ) : (
                            <div className="cfe-folder-title" title={folder.title}>
                              {folder.title}
                            </div>
                          )}

                          <div className="cfe-folder-meta">
                            <span>ปีงบ {folder.fiscalYearBE}</span>
                            <span>·</span>
                            <span style={{overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{folder.category}</span>
                          </div>

                          <div className="cfe-folder-foot">
                            <span style={{display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--t-muted, #475569)', fontVariantNumeric: 'tabular-nums'}}>
                              <span className={`cfe-status-dot ${statusClass(folder.status)}`} />
                              <span>
                                {totalItems === 0
                                  ? 'แฟ้มว่าง'
                                  : `${docCount > 0 ? `${docCount} ฉบับ` : ''}${linkedCount > 0 ? `${docCount > 0 ? ' · ' : ''}${linkedCount} เชื่อม` : ''}${extCount > 0 ? `${docCount > 0 || linkedCount > 0 ? ' · ' : ''}${extCount} แนบ` : ''}`}
                              </span>
                            </span>

                            {childCount > 0 ? (
                              <button
                                type="button"
                                className="cfe-sub-chip"
                                title="คลิกเพื่อเปิดดูโฟลเดอร์ย่อย"
                                onClick={e => {
                                  e.stopPropagation();
                                  setBrowseParentId(folder.id);
                                  setSelectedFolderId(folder.id);
                                }}
                              >
                                <span>{childCount} แฟ้มย่อย</span>
                                <ChevronRight size={11} strokeWidth={2} />
                              </button>
                            ) : (
                              <span style={{fontSize: 10.5, color: 'var(--t-muted, #94A3B8)', fontVariantNumeric: 'tabular-nums'}}>
                                {formatShortUpdated(folder.updatedAt)}
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="cfe-list" role="list">
                    <div className="cfe-list-row cfe-list-head">
                      <span>ชื่อโฟลเดอร์</span>
                      <span className="cfe-list-col-year">ปีงบ / หมวด</span>
                      <span>เอกสาร</span>
                      <span>สถานะ</span>
                      <span />
                    </div>
                    {visibleFolders.map(folder => {
                      const childCount = childrenMap.get(folder.id)?.length ?? 0;
                      const isSelected = selectedFolder?.id === folder.id;
                      return (
                        <div
                          key={folder.id}
                          role="listitem"
                          data-folder-card-id={folder.id}
                          className={`cfe-list-row${isSelected ? ' is-selected' : ''}`}
                          onClick={() => setSelectedFolderId(folder.id)}
                          onDoubleClick={() => {
                            setActiveFolderId(folder.id);
                            setActiveItemId(undefined);
                          }}
                        >
                          <div style={{display: 'flex', alignItems: 'center', gap: 9, minWidth: 0}}>
                            <div className={`cfe-folder-icon-wrap ${statusClass(folder.status)}`} style={{width: 28, height: 28, borderRadius: 7}}>
                              <Folder size={15} strokeWidth={1.75} />
                            </div>
                            <div style={{minWidth: 0, flex: '1 1 0'}}>
                              <div style={{display: 'flex', alignItems: 'center', gap: 6, minWidth: 0}}>
                                <strong style={{fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                                  {folder.title}
                                </strong>
                                {childCount > 0 && (
                                  <button
                                    type="button"
                                    className="cfe-sub-chip"
                                    onClick={e => {
                                      e.stopPropagation();
                                      setBrowseParentId(folder.id);
                                      setSelectedFolderId(folder.id);
                                    }}
                                  >
                                    {childCount} แฟ้มย่อย ›
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="cfe-list-col-year" style={{fontSize: 11.5, color: 'var(--t-muted, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'}}>
                            {folder.fiscalYearBE} · {folder.category}
                          </div>
                          <div style={{fontSize: 11.5, color: 'var(--t-ink, #1E293B)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>
                            {folder.items.length} รายการ
                          </div>
                          <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--t-muted, #475569)', whiteSpace: 'nowrap'}}>
                            <span className={`cfe-status-dot ${statusClass(folder.status)}`} />
                            <span>{STATUS_LABELS[folder.status]}</span>
                          </div>
                          {renderFolderMenu(folder, childCount)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* When drilled into a parent folder, also show its documents as clickable Drive files below sub-folders */}
            {browseParent && browseParent.items.length > 0 && (
              <div>
                <div className="cfe-section-label">
                  <FileText size={12.5} strokeWidth={1.75} />
                  <span>เอกสารในแฟ้มหลัก ({browseParent.items.length})</span>
                </div>
                <div className="cfe-grid">
                  {browseParent.items.map(item => {
                    const {title, sub: subtitle} = describeCaseItem(browseParent.id, item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="cfe-folder-card"
                        style={{textAlign: 'left'}}
                        onClick={() => {
                          setActiveFolderId(browseParent.id);
                          setActiveItemId(item.id);
                        }}
                      >
                        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                          <div style={{width: 30, height: 30, borderRadius: 8, background: '#EFF6FF', color: '#05386B', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
                            {item.kind === 'LINKED_MODULE_REF' ? (
                              <Link2 size={15} strokeWidth={1.75} />
                            ) : item.kind === 'EXTERNAL_FILE_SLOT' ? (
                              <Paperclip size={15} strokeWidth={1.75} />
                            ) : (
                              <FileText size={15} strokeWidth={1.75} />
                            )}
                          </div>
                          <span style={{fontSize: 11, fontWeight: 600, color: 'var(--t-muted, #64748B)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                            {subtitle}
                          </span>
                        </div>
                        <div className="cfe-folder-title" style={{fontSize: 12.5}}>
                          {title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Quick-Peek Inspector Pane (like Google Drive Details / Explorer Preview) */}
        {inspectorOpen && selectedFolder && (
          <aside className="cfe-inspector" aria-label="รายละเอียดโฟลเดอร์ที่เลือก">
            <div className="cfe-insp-head">
              <div style={{display: 'flex', alignItems: 'flex-start', gap: 9, minWidth: 0}}>
                <div className={`cfe-folder-icon-wrap ${statusClass(selectedFolder.status)}`}>
                  <FolderOpen size={18} strokeWidth={1.75} />
                </div>
                <div style={{minWidth: 0}}>
                  <strong style={{fontSize: 13.5, lineHeight: 1.35, display: 'block', wordBreak: 'break-word'}}>
                    {selectedFolder.title}
                  </strong>
                  <span style={{fontSize: 11, color: 'var(--t-muted, #64748B)', fontVariantNumeric: 'tabular-nums'}}>
                    ปีงบ {selectedFolder.fiscalYearBE} · {selectedFolder.category}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิดแผงรายละเอียด"
                onClick={() => setInspectorOpen(false)}
                style={{border: 'none', background: 'transparent', color: 'var(--t-muted, #64748B)', cursor: 'pointer', padding: 3, minHeight: 0}}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{display: 'flex', gap: 6}}>
              <button
                type="button"
                className="cf-btn cf-btn-primary cf-btn-xs"
                style={{flex: 1, justifyContent: 'center'}}
                onClick={() => {
                  setActiveFolderId(selectedFolder.id);
                  setActiveItemId(undefined);
                }}
              >
                <FolderOpen size={13} strokeWidth={1.75} />
                เปิดแฟ้มงาน
              </button>
              {(!selectedFolder.parentFolderId || !foldersById.has(selectedFolder.parentFolderId)) && (
                <button
                  type="button"
                  className="cf-btn cf-btn-xs"
                  disabled={busy}
                  title="เพิ่มแฟ้มย่อย"
                  onClick={() => {
                    setNewModalParentId(selectedFolder.id);
                    setNewModalMode('blank');
                    setShowNewModal(true);
                  }}
                >
                  <FolderPlus size={13} strokeWidth={1.75} />
                  แฟ้มย่อย
                </button>
              )}
            </div>

            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: '8px 9px', borderRadius: 8, background: 'var(--t-input-focus-bg, #FFFFFF)', border: '1px solid var(--t-border, #DCE3EC)', fontSize: 11.5}}>
              <div>
                <div style={{fontSize: 10.5, color: 'var(--t-muted, #64748B)'}}>สถานะ</div>
                <div style={{display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, marginTop: 2}}>
                  <span className={`cfe-status-dot ${statusClass(selectedFolder.status)}`} />
                  <span>{STATUS_LABELS[selectedFolder.status]}</span>
                </div>
              </div>
              <div>
                <div style={{fontSize: 10.5, color: 'var(--t-muted, #64748B)'}}>อัปเดตล่าสุด</div>
                <div style={{fontWeight: 600, marginTop: 2, fontVariantNumeric: 'tabular-nums'}}>
                  {formatShortUpdated(selectedFolder.updatedAt)}
                </div>
              </div>
            </div>

            {selectedFolder.description && (
              <p style={{margin: 0, fontSize: 11.5, color: 'var(--t-muted, #475569)', lineHeight: 1.5}}>
                {selectedFolder.description}
              </p>
            )}

            {selectedChildren.length > 0 && (
              <div>
                <div className="cfe-section-label">
                  <Folder size={12} strokeWidth={1.75} />
                  <span>โฟลเดอร์ย่อย ({selectedChildren.length})</span>
                </div>
                <div className="cfe-insp-doc-list">
                  {selectedChildren.map(child => (
                    <button
                      key={child.id}
                      type="button"
                      className="cfe-insp-doc-item"
                      onClick={() => {
                        setActiveFolderId(child.id);
                        setActiveItemId(undefined);
                      }}
                    >
                      <Folder size={14} strokeWidth={1.75} color="#15803D" style={{flexShrink: 0, marginTop: 1}} />
                      <div style={{minWidth: 0, flex: 1}}>
                        <div style={{fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                          {child.title}
                        </div>
                        <div style={{fontSize: 10.5, color: 'var(--t-muted, #64748B)', fontVariantNumeric: 'tabular-nums'}}>
                          {child.items.length} รายการ
                        </div>
                      </div>
                      <ArrowUpRight size={13} strokeWidth={1.75} style={{opacity: 0.55, flexShrink: 0, marginTop: 2}} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="cfe-section-label">
                <FileText size={12} strokeWidth={1.75} />
                <span>เอกสารในแฟ้ม ({selectedFolder.items.length})</span>
              </div>
              {selectedFolder.items.length === 0 ? (
                <div style={{fontSize: 11.5, color: 'var(--t-muted, #64748B)', padding: '8px 0'}}>
                  ยังไม่มีเอกสารในแฟ้มนี้ — กด &ldquo;เปิดแฟ้มงาน&rdquo; เพื่อเริ่มเพิ่มเอกสาร
                </div>
              ) : (
                <div className="cfe-insp-doc-list">
                  {selectedFolder.items.map(item => {
                    const {title, sub} = describeCaseItem(selectedFolder.id, item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="cfe-insp-doc-item"
                        onClick={() => {
                          setActiveFolderId(selectedFolder.id);
                          setActiveItemId(item.id);
                        }}
                      >
                        {item.kind === 'LINKED_MODULE_REF' ? (
                          <FileSpreadsheet size={13.5} strokeWidth={1.75} color="#0369A1" style={{flexShrink: 0, marginTop: 2}} />
                        ) : item.kind === 'EXTERNAL_FILE_SLOT' ? (
                          <Paperclip size={13.5} strokeWidth={1.75} color="#64748B" style={{flexShrink: 0, marginTop: 2}} />
                        ) : (
                          <FileText size={13.5} strokeWidth={1.75} color="#05386B" style={{flexShrink: 0, marginTop: 2}} />
                        )}
                        <div style={{minWidth: 0, flex: 1}}>
                          <div style={{fontSize: 11.5, fontWeight: 600, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'}}>
                            {title}
                          </div>
                          <div style={{fontSize: 10.5, color: 'var(--t-muted, #64748B)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                            {sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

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
          if (selectedFolderId === targetId) setSelectedFolderId(null);
          if (browseParentId === targetId) setBrowseParentId(null);
          await runAction({action: 'deleteFolder', folderId: targetId}, 'ลบแฟ้มงานแล้ว');
        }}
      />
    </section>
  );
}
