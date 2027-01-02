'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileEdit,
  FileText,
  FolderOpen,
  FolderPlus,
  Info,
  Layers,
  Link2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {CaseAiAuditModal} from './modals/CaseAiAuditModal';
import {ConsistencyAuditModal} from './modals/ConsistencyAuditModal';
import {auditCaseConsistency} from '@/lib/cases/consistency';
import {CORE_DRAFT_SAVED} from '@/lib/core-draft-events';
import {useGlobalSyncStatus} from '@/lib/sync-status-store';
import {useSaveShortcut} from '@/lib/save-shortcut';
import {appConfirm} from '@/components/ui/AppDialogProvider';
import {ResizableSplitPane} from '@/components/ui/ResizableSplitPane';
import {WorkLockHistoryBar} from '@/components/ui/WorkLockHistoryBar';
import {WorkspaceTopbarPortal} from '@/components/ui/WorkspaceTopbarPortal';
import type {WorkLock} from '@/lib/work-lock-history';
import {statusLabels, type SavedDraft} from '@/lib/document';
import {template, type DocumentType} from '@/lib/templates';
import {validateCaseFolder} from '@/lib/cases/validator';
import type {
  CaseFolder,
  CaseFolderStatus,
  CaseItem,
  CaseValidationIssue,
  CoreDocumentItem,
  ExternalFileSlotItem,
  LinkedModuleSummary,
  LinkedModuleTarget,
} from '@/lib/cases/types';
import {
  createExternalSlotItem,
  createLinkedModuleItem,
  downloadCaseExport,
  fetchCasePreviewHtml,
  uploadCaseAttachmentFile,
  type AvailableAssetLoanLink,
  type AvailableCircularProcurementLink,
  type AvailableCoreDraftLink,
  type AvailableInventoryReqLink,
  type AvailableLegalLink,
  type AvailableProcurementLink,
} from './client-api';
import {CaseVariablesBar} from './roadmap/CaseVariablesBar';
import {RoadmapSidebar} from './roadmap/RoadmapSidebar';
import {LinkModuleModal} from './editor/LinkModuleModal';
import {ExportCaseModal} from './modals/ExportCaseModal';
import {CloneExistingDocModal} from './modals/CloneExistingDocModal';
import {
  SaveBlueprintTemplatizerModal,
  type SaveBlueprintWithRulesInput,
} from './modals/SaveBlueprintTemplatizerModal';

const PdfPreview = dynamic(
  () => import('@/components/pdf-preview').then(m => m.PdfPreview),
  {ssr: false},
);

interface Props {
  initialFolder: CaseFolder;
  parentFolder?: CaseFolder | null;
  childFolders?: CaseFolder[];
  initialItemId?: string;
  draftsById: Record<string, SavedDraft>;
  availableCoreDrafts: AvailableCoreDraftLink[];
  initialLinkedSummaries: Record<string, LinkedModuleSummary>;
  availableProcurement: AvailableProcurementLink[];
  availableCircularProcurement: AvailableCircularProcurementLink[];
  availableRequisitions: AvailableInventoryReqLink[];
  availableAssetLoans: AvailableAssetLoanLink[];
  availableLegalDocs: AvailableLegalLink[];
  driveConnected: boolean;
  busy: boolean;
  onBack: () => void;
  onOpenFolder?: (folderId: string) => void;
  onCreateSubFolder?: (parentFolderId: string) => void;
  onReloadDomain: () => Promise<void>;
  onSaveFolder: (folder: CaseFolder) => Promise<void>;
  onRenameFolder: (folderId: string, newTitle: string) => Promise<void>;
  onCreateCoreDoc: (
    folderId: string,
    stageId: string,
    templateId: DocumentType,
  ) => Promise<{itemId?: string; document?: SavedDraft}>;
  onCreateCircular: (
    folderId: string,
    stageId: string,
    circularType: 'W804' | 'W119_TABLE1' | 'W119_TABLE2',
  ) => Promise<{itemId?: string; circularCaseId?: string}>;
  onCreateProcurement: (
    folderId: string,
    stageId: string,
    procurementType: 'BUY' | 'HIRE' | 'RENT',
  ) => Promise<{itemId?: string; procurementCaseId?: string}>;
  onCloneCoreDoc: (input: {
    folderId: string;
    stageId: string;
    sourceDocumentId: string;
    subject: string;
    clearRegistration: boolean;
    includeAttachments?: boolean;
    includeAppendixImages?: boolean;
    includeAppendixPages?: boolean;
    includeFloatingOverlays?: boolean;
    includeFloatingSignatures?: boolean;
  }) => Promise<{itemId?: string; document?: SavedDraft}>;
  onAttachCoreDoc: (
    folderId: string,
    stageId: string,
    documentId: string,
  ) => Promise<{itemId?: string; document?: SavedDraft}>;
  onSaveBlueprint: (
    folderId: string,
    input: string | SaveBlueprintWithRulesInput,
  ) => Promise<void>;
  onSafeClone: (folderId: string) => Promise<void>;
  onImportedFolder: (newFolderId: string) => Promise<void>;
  onOpenDocument?: (draft: SavedDraft) => boolean | void;
  onOpenCircularCase?: (source: {
    caseId: string;
    returnToCaseFolder?: {folderId: string; folderTitle: string; itemId?: string};
  }) => void;
  onOpenProcurementCase?: (source: {
    caseId: string;
    returnToCaseFolder?: {folderId: string; folderTitle: string; itemId?: string};
  }) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function CaseFolderWorkspace({
  initialFolder,
  parentFolder,
  childFolders = [],
  initialItemId,
  draftsById: draftsByIdObj,
  availableCoreDrafts,
  initialLinkedSummaries,
  availableProcurement,
  availableCircularProcurement,
  availableRequisitions,
  availableAssetLoans,
  availableLegalDocs,
  driveConnected,
  busy,
  onBack,
  onOpenFolder,
  onCreateSubFolder,
  onReloadDomain,
  onSaveFolder,
  onRenameFolder,
  onCreateCoreDoc,
  onCreateCircular,
  onCreateProcurement,
  onCloneCoreDoc,
  onAttachCoreDoc,
  onSaveBlueprint,
  onSafeClone,
  onImportedFolder,
  onOpenDocument,
  onOpenCircularCase,
  onOpenProcurementCase,
  onDirtyChange,
}: Props) {
  const syncStatus = useGlobalSyncStatus();
  const [folder, setFolder] = useState<CaseFolder>(initialFolder);
  const [baseline, setBaseline] = useState<string>(() => JSON.stringify(initialFolder));
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    initialItemId && initialFolder.items.some(i => i.id === initialItemId)
      ? initialItemId
      : initialFolder.items[0]?.id ?? null,
  );
  const [linkedMapObj, setLinkedMapObj] = useState<Record<string, LinkedModuleSummary>>(
    initialLinkedSummaries,
  );
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewHeight, setPreviewHeight] = useState<number>(1123);
  const [previewPages, setPreviewPages] = useState<number>(0);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(80);
  const [saveBlueprintOpen, setSaveBlueprintOpen] = useState(false);
  const [highlightBlanks, setHighlightBlanks] = useState(true);
  const [showHintsPanel, setShowHintsPanel] = useState(false);
  const [showVarsBar, setShowVarsBar] = useState(false);
  const [showDocOptions, setShowDocOptions] = useState(false);
  const [showExtOptions, setShowExtOptions] = useState(false);
  const [serverIssues, setServerIssues] = useState<CaseValidationIssue[] | null>(null);
  const [linkModalStageId, setLinkModalStageId] = useState<string | null>(null);
  const [cloneModalStageId, setCloneModalStageId] = useState<string | null>(null);
  const [folderLock, setFolderLock] = useState<WorkLock | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialFolder.title);
  const [exportOpen, setExportOpen] = useState(false);
  const [aiAuditOpen, setAiAuditOpen] = useState(false);
  const [consistencyOpen, setConsistencyOpen] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const previewFrameRef = useRef<HTMLIFrameElement>(null);

  const prevFolderRef = useRef(initialFolder);
  const appliedInitialItemRef = useRef<string | undefined>(initialItemId);
  useEffect(() => {
    if (prevFolderRef.current.id !== initialFolder.id) {
      prevFolderRef.current = initialFolder;
      appliedInitialItemRef.current = initialItemId;
      setFolder(initialFolder);
      setBaseline(JSON.stringify(initialFolder));
      setSelectedItemId(
        initialItemId && initialFolder.items.some(i => i.id === initialItemId)
          ? initialItemId
          : initialFolder.items[0]?.id ?? null,
      );
    } else if (prevFolderRef.current.updatedAt !== initialFolder.updatedAt) {
      prevFolderRef.current = initialFolder;
      setFolder(initialFolder);
      setBaseline(JSON.stringify(initialFolder));
    }
    if (
      initialItemId &&
      initialItemId !== appliedInitialItemRef.current &&
      initialFolder.items.some(i => i.id === initialItemId)
    ) {
      appliedInitialItemRef.current = initialItemId;
      setSelectedItemId(initialItemId);
    }
    setLinkedMapObj(initialLinkedSummaries);
  }, [initialFolder, initialItemId, initialLinkedSummaries]);

  // Refresh domain automatically when returning from Core Editor or another tab
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void onReloadDomain();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === CORE_DRAFT_SAVED) refresh();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener(CORE_DRAFT_SAVED, refresh);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener(CORE_DRAFT_SAVED, refresh);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [onReloadDomain]);

  // Listen to Core documentHtml's `sarabun-preview` measurement postMessage
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== previewFrameRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.source !== 'sarabun-preview') return;
      if (Number.isFinite(data.height) && data.height > 0) setPreviewHeight(data.height);
      if (Number.isFinite(data.pages) && data.pages > 0) setPreviewPages(data.pages);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const dirty = useMemo(() => JSON.stringify(folder) !== baseline, [folder, baseline]);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const draftsById = useMemo(
    () => new Map<string, SavedDraft>(Object.entries(draftsByIdObj)),
    [draftsByIdObj],
  );

  const linkedSummaries = useMemo(
    () => new Map<string, LinkedModuleSummary>(Object.entries(linkedMapObj)),
    [linkedMapObj],
  );

  const selectedItem = useMemo(
    () => folder.items.find(i => i.id === selectedItemId) ?? folder.items[0] ?? null,
    [folder.items, selectedItemId],
  );

  const selectedDraft = useMemo(
    () =>
      selectedItem?.kind === 'CORE_DOCUMENT'
        ? draftsById.get(selectedItem.documentId) ?? null
        : null,
    [selectedItem, draftsById],
  );

  const localIssues = useMemo(
    () => validateCaseFolder(folder, {draftsById, linkedSummaries}),
    [folder, draftsById, linkedSummaries],
  );
  const validationIssues = serverIssues ?? localIssues;
  const consistencyReport = useMemo(
    () => auditCaseConsistency(folder, draftsById),
    [folder, draftsById],
  );

  // Core A4 Preview (debounced 200ms) — renders directly through Core `documentHtml`
  useEffect(() => {
    if (!selectedItem || selectedItem.kind !== 'CORE_DOCUMENT' || !selectedDraft) {
      setPreviewHtml('');
      setServerIssues(null);
      setPreviewPages(0);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setPreviewLoading(true);
      void fetchCasePreviewHtml({
        folder,
        itemId: selectedItem.id,
        highlightBlanks,
      })
        .then(res => {
          if (cancelled) return;
          setPreviewHtml(res.html);
          setServerIssues(res.validationIssues);
          if (res.linkedSummaries) {
            setLinkedMapObj(prev => ({...prev, ...res.linkedSummaries}));
          }
        })
        .catch(() => {
          // Keep previous preview visible
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [folder, selectedItem, selectedDraft, highlightBlanks]);

  const handleSave = useCallback(async () => {
    setError('');
    setNotice('');
    try {
      await onSaveFolder(folder);
      setBaseline(JSON.stringify(folder));
      setNotice('บันทึกแฟ้มงานสารบรรณเรียบร้อยแล้ว');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกแฟ้มงานไม่สำเร็จ');
    }
  }, [folder, onSaveFolder]);
  useSaveShortcut(() => {
    if (!busy && !syncStatus.syncing) void handleSave();
  }, true);

  const ensureSaved = useCallback(async () => {
    if (dirty) {
      await onSaveFolder(folder);
      setBaseline(JSON.stringify(folder));
    }
  }, [dirty, folder, onSaveFolder]);

  async function handleCreateCoreDoc(templateId: DocumentType, stageId: string) {
    setError('');
    setNotice('');
    try {
      await ensureSaved();
      const res = await onCreateCoreDoc(folder.id, stageId, templateId);
      if (res.itemId) setSelectedItemId(res.itemId);
      setNotice(`สร้างเอกสาร "${template(templateId).name}" ในระบบ Core แล้ว`);
      if (res.document && onOpenDocument) {
        onOpenDocument(res.document);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างเอกสารในระบบ Core ไม่สำเร็จ');
    }
  }

  async function handleAttachCoreDoc(documentId: string, stageId: string) {
    setError('');
    setNotice('');
    try {
      await ensureSaved();
      const res = await onAttachCoreDoc(folder.id, stageId, documentId);
      if (res.itemId) setSelectedItemId(res.itemId);
      setNotice('ผูกเอกสาร Core เข้าสู่ลายแทงแล้ว');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ผูกเอกสาร Core ไม่สำเร็จ');
    }
  }

  function handleAddExternalSlot(stageId: string) {
    const stageItems = folder.items.filter(i => i.stageId === stageId);
    const nextOrder = stageItems.reduce((m, i) => Math.max(m, i.order), -1) + 1;
    const created = createExternalSlotItem(stageId, nextOrder);
    setFolder(f => ({...f, items: [...f.items, created]}));
    setSelectedItemId(created.id);
  }

  async function handleCreateCircular(
    circularType: 'W804' | 'W119_TABLE1' | 'W119_TABLE2',
    stageId: string,
  ) {
    setError('');
    try {
      if (dirty) {
        await onSaveFolder(folder);
        setBaseline(JSON.stringify(folder));
        onDirtyChange?.(false);
      }
      const res = await onCreateCircular(folder.id, stageId, circularType);
      setLinkModalStageId(null);
      if (res.itemId) setSelectedItemId(res.itemId);
      if (res.circularCaseId && onOpenCircularCase) {
        onDirtyChange?.(false);
        const targetCaseId = res.circularCaseId;
        const targetItemId = res.itemId;
        window.setTimeout(() => {
          onOpenCircularCase({
            caseId: targetCaseId,
            returnToCaseFolder: {
              folderId: folder.id,
              folderTitle: folder.title,
              itemId: targetItemId,
            },
          });
        }, 0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างชุดเอกสาร ว 804 / ว 119 ไม่สำเร็จ');
    }
  }

  async function handleCreateProcurement(
    procurementType: 'BUY' | 'HIRE' | 'RENT',
    stageId: string,
  ) {
    setError('');
    try {
      if (dirty) {
        await onSaveFolder(folder);
        setBaseline(JSON.stringify(folder));
        onDirtyChange?.(false);
      }
      const res = await onCreateProcurement(folder.id, stageId, procurementType);
      setLinkModalStageId(null);
      if (res.itemId) setSelectedItemId(res.itemId);
      if (res.procurementCaseId && onOpenProcurementCase) {
        onDirtyChange?.(false);
        const targetCaseId = res.procurementCaseId;
        const targetItemId = res.itemId;
        window.setTimeout(() => {
          onOpenProcurementCase({
            caseId: targetCaseId,
            returnToCaseFolder: {
              folderId: folder.id,
              folderTitle: folder.title,
              itemId: targetItemId,
            },
          });
        }, 0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างงานจัดซื้อ / จัดจ้าง / จัดเช่าไม่สำเร็จ');
    }
  }

  async function handleOpenLinkedTarget(item: CaseItem) {
    if (item.kind !== 'LINKED_MODULE_REF') return;
    setError('');
    try {
      if (dirty) {
        await onSaveFolder(folder);
        setBaseline(JSON.stringify(folder));
        onDirtyChange?.(false);
      }
      if (item.targetModule === 'PROCUREMENT_CIRCULAR' && onOpenCircularCase) {
        window.setTimeout(() => {
          onOpenCircularCase({
            caseId: item.targetId,
            returnToCaseFolder: {
              folderId: folder.id,
              folderTitle: folder.title,
              itemId: item.id,
            },
          });
        }, 0);
      } else if (item.targetModule === 'PROCUREMENT' && onOpenProcurementCase) {
        window.setTimeout(() => {
          onOpenProcurementCase({
            caseId: item.targetId,
            returnToCaseFolder: {
              folderId: folder.id,
              folderTitle: folder.title,
              itemId: item.id,
            },
          });
        }, 0);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกแฟ้มก่อนเปิดงานไม่สำเร็จ');
    }
  }

  async function handleLinkModule(selection: {
    stageId: string;
    targetModule: LinkedModuleTarget;
    targetId: string;
    title: string;
    includePdfInBinder: boolean;
  }) {
    const stageItems = folder.items.filter(i => i.stageId === selection.stageId);
    const nextOrder = stageItems.reduce((m, i) => Math.max(m, i.order), -1) + 1;
    const created = createLinkedModuleItem({
      stageId: selection.stageId,
      order: nextOrder,
      targetModule: selection.targetModule,
      targetId: selection.targetId,
      title: selection.title,
      includePdfInBinder: selection.includePdfInBinder,
    });

    if (selection.targetModule === 'PROCUREMENT') {
      const p = availableProcurement.find(x => x.id === selection.targetId);
      if (p) {
        setLinkedMapObj(prev => ({
          ...prev,
          [created.id]: {
            itemId: created.id,
            targetModule: 'PROCUREMENT',
            targetId: p.id,
            found: true,
            title: p.title,
            referenceNo: p.poNumber,
            date: p.date,
            totalAmount: p.grandTotal,
            status: p.methodLabel,
            isIncomplete: false,
            incompleteReasons: [],
            pdfAvailable: true,
          },
        }));
      }
    } else if (selection.targetModule === 'PROCUREMENT_CIRCULAR') {
      const c = availableCircularProcurement.find(x => x.id === selection.targetId);
      if (c) {
        setLinkedMapObj(prev => ({
          ...prev,
          [created.id]: {
            itemId: created.id,
            targetModule: 'PROCUREMENT_CIRCULAR',
            targetId: c.id,
            found: true,
            title: c.title,
            referenceNo: c.shortCode,
            date: c.date,
            totalAmount: c.grandTotal,
            status: `${c.shortCode} · พร้อมใช้งาน`,
            isIncomplete: false,
            incompleteReasons: [],
            pdfAvailable: true,
          },
        }));
      }
    } else if (selection.targetModule === 'INVENTORY_REQUISITION') {
      const r = availableRequisitions.find(x => x.id === selection.targetId);
      if (r) {
        setLinkedMapObj(prev => ({
          ...prev,
          [created.id]: {
            itemId: created.id,
            targetModule: 'INVENTORY_REQUISITION',
            targetId: r.id,
            found: true,
            title: r.purpose,
            referenceNo: `${r.runningNo}/${r.fiscalYearBE}`,
            date: r.requestDate,
            totalAmount: r.totalValue,
            status: r.status,
            isIncomplete: false,
            incompleteReasons: [],
            pdfAvailable: true,
          },
        }));
      }
    } else if (selection.targetModule === 'INVENTORY_ASSET_LOAN') {
      const l = availableAssetLoans.find(x => x.id === selection.targetId);
      if (l) {
        setLinkedMapObj(prev => ({
          ...prev,
          [created.id]: {
            itemId: created.id,
            targetModule: 'INVENTORY_ASSET_LOAN',
            targetId: l.id,
            found: true,
            title: l.assetName,
            referenceNo: `${l.runningNo}/${l.fiscalYearBE}`,
            date: l.loanDate,
            status: l.status,
            isIncomplete: false,
            incompleteReasons: [],
            pdfAvailable: true,
          },
        }));
      }
    }

    const nextFolder = {...folder, items: [...folder.items, created]};
    setFolder(nextFolder);
    setSelectedItemId(created.id);
    setLinkModalStageId(null);
    try {
      await onSaveFolder(nextFolder);
      setBaseline(JSON.stringify(nextFolder));
      setNotice(`ผูก "${selection.title}" เข้าแฟ้มและบันทึกแล้ว`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกการผูกงานไม่สำเร็จ');
    }
  }

  function handleAddStage(title: string) {
    const nextOrder = folder.stages.reduce((m, s) => Math.max(m, s.order), -1) + 1;
    setFolder(f => ({
      ...f,
      stages: [...f.stages, {id: `stage-${crypto.randomUUID().slice(0, 8)}`, title, order: nextOrder}],
    }));
  }

  function handleMoveItem(itemId: string, direction: 'up' | 'down') {
    const target = folder.items.find(i => i.id === itemId);
    if (!target) return;
    const peers = folder.items
      .filter(i => i.stageId === target.stageId)
      .sort((a, b) => a.order - b.order);
    const idx = peers.findIndex(i => i.id === itemId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= peers.length) return;
    const reordered = [...peers];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    const orderById = new Map(reordered.map((it, i) => [it.id, i]));
    setFolder(f => ({
      ...f,
      items: f.items.map(it =>
        orderById.has(it.id) ? {...it, order: orderById.get(it.id)!} : it,
      ),
    }));
  }

  function handleDeleteItem(itemId: string) {
    setFolder(f => ({...f, items: f.items.filter(i => i.id !== itemId)}));
    if (selectedItemId === itemId) {
      const remaining = folder.items.filter(i => i.id !== itemId);
      setSelectedItemId(remaining[0]?.id ?? null);
    }
  }

  function handleUpdateItem(nextItem: CaseItem) {
    setFolder(f => ({
      ...f,
      items: f.items.map(i => (i.id === nextItem.id ? nextItem : i)),
    }));
  }

  async function handleUploadForSelected(file: File | undefined) {
    if (!file || !selectedItem) return;
    setUploadBusy(true);
    setError('');
    try {
      const saved = await uploadCaseAttachmentFile(file);
      if (selectedItem.kind === 'EXTERNAL_FILE_SLOT') {
        handleUpdateItem({
          ...selectedItem,
          attachmentId: saved.id,
          binderBehavior: saved.fileType === 'DOCX' ? 'PRINT_DIVIDER_CHECKLIST' : 'EMBED_UPLOADED_FILE',
        });
      } else if (selectedItem.kind === 'CORE_DOCUMENT') {
        handleUpdateItem({
          ...selectedItem,
          externalOverrideAttachmentId: saved.id,
          externalOverrideNote: `อัปโหลดฉบับแก้ไขภายนอก (${saved.originalName})`,
        });
      }
      setNotice(`อัปโหลดไฟล์ "${saved.originalName}" เข้าคลังแนบ Core แล้ว`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'อัปโหลดไฟล์ไม่สำเร็จ');
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleDownloadSingleWord(item: CoreDocumentItem) {
    setError('');
    try {
      const draft = draftsById.get(item.documentId);
      const res = await downloadCaseExport(
        '/api/cases/export/blank-word',
        {mode: 'single_doc', folder, itemId: item.id, highlightBlanks},
        `${draft?.subject || 'document'}.docx`,
      );
      setNotice(`ดาวน์โหลด ${res.fileName} เรียบร้อยแล้ว`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งออกไฟล์ Word ไม่สำเร็จ');
    }
  }

  async function handleDownloadRoadmap() {
    setError('');
    try {
      const res = await downloadCaseExport(
        '/api/cases/export/blank-word',
        {mode: 'roadmap', folder},
        `00_ลายแทง_${folder.title}.docx`,
      );
      setNotice(`ดาวน์โหลดใบลายแทง (${res.fileName}) แล้ว`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ดาวน์โหลดใบลายแทงไม่สำเร็จ');
    }
  }

  async function handleBlueprintClick() {
    setError('');
    try {
      await ensureSaved();
      setSaveBlueprintOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกแม่แบบไม่สำเร็จ');
    }
  }

  async function handleSaveRename() {
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setError('กรุณาระบุชื่อแฟ้ม');
      return;
    }
    if (trimmed === folder.title) {
      setEditingTitle(false);
      return;
    }
    setError('');
    try {
      if (dirty) await onSaveFolder({...folder, title: trimmed});
      await onRenameFolder(folder.id, trimmed);
      setFolder(f => ({...f, title: trimmed}));
      setEditingTitle(false);
      setNotice(`เปลี่ยนชื่อแฟ้มเป็น "${trimmed}" เรียบร้อยแล้ว`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เปลี่ยนชื่อแฟ้มไม่สำเร็จ');
    }
  }

  async function handleCloneCoreDoc(input: {
    sourceDocumentId: string;
    stageId: string;
    subject: string;
    clearRegistration: boolean;
    includeAttachments: boolean;
    includeAppendixImages: boolean;
    includeAppendixPages: boolean;
    includeFloatingOverlays: boolean;
    includeFloatingSignatures: boolean;
    openEditorAfter: boolean;
  }) {
    setError('');
    await ensureSaved();
    const res = await onCloneCoreDoc({
      folderId: folder.id,
      stageId: input.stageId,
      sourceDocumentId: input.sourceDocumentId,
      subject: input.subject,
      clearRegistration: input.clearRegistration,
      includeAttachments: input.includeAttachments,
      includeAppendixImages: input.includeAppendixImages,
      includeAppendixPages: input.includeAppendixPages,
      includeFloatingOverlays: input.includeFloatingOverlays,
      includeFloatingSignatures: input.includeFloatingSignatures,
    });
    if (res.itemId) setSelectedItemId(res.itemId);
    setNotice(`คัดลอกเอกสาร "${input.subject}" เข้าสู่แฟ้มนี้แล้ว`);
    if (input.openEditorAfter && res.document && onOpenDocument) {
      onOpenDocument(res.document);
    }
  }

  async function handleSafeCloneClick() {
    setError('');
    try {
      await ensureSaved();
      await onSafeClone(folder.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ทำ Safe Clone ไม่สำเร็จ');
    }
  }

  const errorCount = validationIssues.filter(i => i.severity === 'ERROR').length;
  const warnCount = validationIssues.filter(i => i.severity === 'WARNING').length;
  const isBusy = busy || uploadBusy;

  return (
    <div className="cf-shell cf-workspace-shell" data-case-folder-id={folder.id}>
      <WorkspaceTopbarPortal hideModuleTitle>
        <div style={{display: 'flex', alignItems: 'center', gap: 7, width: '100%', minWidth: 0}}>
          <div className="cf-compact-header-left" style={{flex: '1 1 0', minWidth: 0}}>
          <button
            type="button"
            className="cf-btn cf-btn-xs"
            onClick={async () => {
              if (dirty) {
                const ok = await appConfirm({
                  title: 'มีการแก้ไขที่ยังไม่ได้บันทึก',
                  itemName: folder.title,
                  description: 'คุณกำลังจะออกจากแฟ้มงานนี้โดยที่ยังไม่ได้กดบันทึกการเปลี่ยนแปลงล่าสุด',
                  warnings: [
                    'รายการเอกสาร ชื่อ หรือการตั้งค่าที่เพิ่งแก้ไขในแฟ้มนี้จะไม่ถูกบันทึก',
                    'หากต้องการเก็บการแก้ไขไว้ กรุณากด "ยกเลิก" แล้วกดปุ่ม "บันทึก" ที่มุมขวาบนก่อน',
                  ],
                  variant: 'warning',
                  confirmLabel: 'ออกโดยไม่บันทึก',
                  cancelLabel: 'กลับไปบันทึกก่อน',
                });
                if (!ok) return;
              }
              onBack();
            }}
            aria-label="กลับรายการแฟ้มงาน"
            title="กลับรายการแฟ้มงาน"
            style={{padding: '0 7px', flexShrink: 0}}
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
          </button>
          <div className="cf-compact-title-wrap">
            {editingTitle ? (
              <div className="cf-rename-inline">
                <input
                  type="text"
                  aria-label="แก้ไขชื่อแฟ้ม"
                  maxLength={300}
                  value={titleDraft}
                  autoFocus
                  onChange={e => setTitleDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') void handleSaveRename();
                    if (e.key === 'Escape') {
                      setTitleDraft(folder.title);
                      setEditingTitle(false);
                    }
                  }}
                />
                <button
                  type="button"
                  className="cf-btn cf-btn-primary cf-btn-xs"
                  disabled={isBusy}
                  onClick={() => void handleSaveRename()}
                  title="บันทึกชื่อแฟ้ม"
                >
                  <Check size={13} />
                  บันทึก
                </button>
                <button
                  type="button"
                  className="cf-btn cf-btn-xs"
                  disabled={isBusy}
                  onClick={() => {
                    setTitleDraft(folder.title);
                    setEditingTitle(false);
                  }}
                  title="ยกเลิก"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <div className="cf-title-display-row">
                <h1 title={folder.title}>{folder.title}</h1>
                <button
                  type="button"
                  className="cf-icon-edit-btn"
                  disabled={isBusy}
                  title="เปลี่ยนชื่อแฟ้ม"
                  aria-label="เปลี่ยนชื่อแฟ้ม"
                  onClick={() => {
                    setTitleDraft(folder.title);
                    setEditingTitle(true);
                  }}
                >
                  <Pencil size={13} />
                </button>
              </div>
            )}
            <span
              className="cf-compact-sub"
              title={`ปีงบ ${folder.fiscalYearBE} · ${folder.category} · ${dirty ? 'ยังไม่บันทึก' : 'บันทึกแล้ว'}`}
              style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}
            >
              {parentFolder && onOpenFolder ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      if (dirty) {
                        const ok = await appConfirm({
                          title: 'สลับไปยังแฟ้มหลักโดยไม่บันทึก?',
                          itemName: folder.title,
                          description: `คุณมีการแก้ไขที่ยังไม่บันทึกในแฟ้มย่อยนี้ หากสลับไปที่ "${parentFolder.title}" ตอนนี้ ข้อมูลที่ยังไม่บันทึกจะถูกยกเลิก`,
                          warnings: [
                            'การแก้ไขล่าสุดในแฟ้มย่อยนี้จะไม่ถูกบันทึก',
                            'แนะนำให้กด "บันทึก" ก่อนสลับไปยังแฟ้มหลัก',
                          ],
                          variant: 'warning',
                          confirmLabel: 'สลับโดยไม่บันทึก',
                          cancelLabel: 'อยู่หน้านี้ต่อ',
                        });
                        if (!ok) return;
                      }
                      onOpenFolder(parentFolder.id);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: '#0369a1',
                      cursor: 'pointer',
                      fontWeight: 600,
                      textDecoration: 'underline',
                    }}
                  >
                    {parentFolder.title}
                  </button>
                  {' / '}
                </>
              ) : null}
              ปีงบ {folder.fiscalYearBE} · {folder.category} · {dirty ? 'ยังไม่บันทึก' : 'บันทึกแล้ว'}
            </span>
          </div>
        </div>

        <div className="cf-compact-actions">
          {validationIssues.length > 0 && (
            <button
              type="button"
              className="cf-hint-toggle has-warn"
              aria-expanded={showHintsPanel}
              onClick={() => setShowHintsPanel(v => !v)}
              title="ดูผลการตรวจสอบ"
            >
              <AlertTriangle size={13} strokeWidth={1.75} />
              <span>{validationIssues.length}</span>
            </button>
          )}

          <select
            aria-label="สถานะแฟ้มงาน"
            value={folder.status}
            onChange={e => setFolder(f => ({...f, status: e.target.value as CaseFolderStatus}))}
            className="cf-compact-select"
            style={{maxWidth: 96}}
          >
            <option value="ACTIVE">ดำเนินการ</option>
            <option value="COMPLETED">เสร็จสิ้น</option>
            <option value="ARCHIVED">เก็บเข้าคลัง</option>
          </select>

          <button
            type="button"
            className="cf-btn cf-btn-xs"
            disabled={isBusy}
            onClick={() => setConsistencyOpen(true)}
            title="ตรวจความสอดคล้องทั้งแฟ้ม (ตัวแปร เลขอ้างอิง ปี พ.ศ. วันที่ ยอดเงิน)"
            style={{
              borderColor:
                consistencyReport.errorCount > 0
                  ? '#dc2626'
                  : consistencyReport.warningCount > 0
                    ? '#d97706'
                    : '#15803d',
              color:
                consistencyReport.errorCount > 0
                  ? '#b91c1c'
                  : consistencyReport.warningCount > 0
                    ? '#b45309'
                    : '#15803d',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              padding: '0 7px',
            }}
          >
            <ShieldCheck size={13} strokeWidth={1.75} />
            {consistencyReport.issues.length > 0 ? <span>{consistencyReport.issues.length}</span> : null}
          </button>

          <button
            type="button"
            className="cf-btn cf-btn-accent cf-btn-xs"
            disabled={isBusy}
            onClick={() => setExportOpen(true)}
            title="ส่งออก PDF / Word"
          >
            <Download size={13} strokeWidth={1.75} />
            ส่งออก
          </button>

          <WorkLockHistoryBar
            module="case_folder"
            entityId={folder.id}
            refreshKey={folder.updatedAt}
            onLockChange={setFolderLock}
            onRestored={() => window.location.reload()}
            compact
          />

          <button
            type="button"
            className="cf-btn cf-btn-primary cf-btn-xs"
            disabled={isBusy || syncStatus.syncing || Boolean(folderLock)}
            title={
              folderLock
                ? 'แฟ้มงานนี้ถูกล็อคอยู่ กดปลดล็อคก่อนบันทึก'
                : syncStatus.syncing
                  ? 'กำลังซิงก์โฟลเดอร์อยู่ รอซิงก์เสร็จก่อนบันทึก'
                  : 'บันทึกแฟ้มงาน (Ctrl+S)'
            }
            onClick={() => void handleSave()}
          >
            <Save size={13} strokeWidth={1.75} />
            {syncStatus.syncing ? 'รอซิงก์…' : busy ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>

          <details style={{position: 'relative'}}>
            <summary
              className="cf-btn cf-btn-xs"
              aria-label="เครื่องมือเพิ่มเติมของแฟ้ม"
              title="เครื่องมือเพิ่มเติม"
              style={{listStyle: 'none', padding: '0 7px'}}
            >
              <MoreHorizontal size={14} strokeWidth={1.75} />
            </summary>
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                right: 0,
                zIndex: 60,
                minWidth: 204,
                background: 'var(--t-surface, #FFFFFF)',
                border: '1px solid var(--t-border-strong, #CBD5E1)',
                borderRadius: 10,
                boxShadow: '0 10px 28px rgba(15, 23, 42, 0.14)',
                padding: 5,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <button
                type="button"
                className="cf-btn cf-btn-xs"
                style={{justifyContent: 'flex-start', border: 'none', background: showVarsBar ? 'var(--t-accent-soft-bg, #ECFDF5)' : 'transparent'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowVarsBar(v => !v);
                }}
              >
                <SlidersHorizontal size={13} strokeWidth={1.75} />
                <span>ตัวแปรแฟ้ม ({Object.keys(folder.variables || {}).length})</span>
              </button>
              <button
                type="button"
                className="cf-btn cf-btn-xs"
                style={{justifyContent: 'flex-start', border: 'none', background: showHintsPanel ? 'var(--t-accent-soft-bg, #ECFDF5)' : 'transparent'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setShowHintsPanel(v => !v);
                }}
              >
                <Info size={13} strokeWidth={1.75} />
                <span>{validationIssues.length > 0 ? `แจ้งเตือน (${validationIssues.length})` : 'คำแนะนำ / สถานะตรวจ'}</span>
              </button>
              <button
                type="button"
                className="cf-btn cf-btn-xs"
                disabled={isBusy}
                style={{justifyContent: 'flex-start', border: 'none', background: 'transparent', color: '#05386B'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  setAiAuditOpen(true);
                }}
              >
                <Sparkles size={13} strokeWidth={1.75} />
                <span>AI ตรวจทั้งแฟ้ม</span>
              </button>
              {!folder.parentFolderId && onCreateSubFolder && (
                <button
                  type="button"
                  className="cf-btn cf-btn-xs"
                  disabled={isBusy}
                  style={{justifyContent: 'flex-start', border: 'none', background: 'transparent'}}
                  onClick={e => {
                    e.currentTarget.closest('details')?.removeAttribute('open');
                    onCreateSubFolder(folder.id);
                  }}
                >
                  <FolderPlus size={13} strokeWidth={1.75} />
                  <span>เพิ่มแฟ้มย่อย</span>
                </button>
              )}
              <button
                type="button"
                className="cf-btn cf-btn-xs"
                disabled={isBusy}
                style={{justifyContent: 'flex-start', border: 'none', background: 'transparent'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  void handleBlueprintClick();
                }}
              >
                <Layers size={13} strokeWidth={1.75} />
                <span>บันทึกเป็นแม่แบบ</span>
              </button>
              <button
                type="button"
                className="cf-btn cf-btn-xs"
                disabled={isBusy}
                style={{justifyContent: 'flex-start', border: 'none', background: 'transparent'}}
                onClick={e => {
                  e.currentTarget.closest('details')?.removeAttribute('open');
                  void handleSafeCloneClick();
                }}
              >
                <Copy size={13} strokeWidth={1.75} />
                <span>คัดลอกแฟ้ม</span>
              </button>
            </div>
          </details>
        </div>
        </div>
      </WorkspaceTopbarPortal>

      {notice && (
        <div className="cf-notice cf-compact-banner" role="status">
          <span>{notice}</span>
          <button type="button" className="cf-btn cf-btn-xs" onClick={() => setNotice('')}>
            ปิด
          </button>
        </div>
      )}
      {error && (
        <div className="cf-error cf-compact-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="cf-btn cf-btn-xs" onClick={() => setError('')}>
            ปิด
          </button>
        </div>
      )}

      {/* Collapsible Validation & Hint Drawer (Hidden by default so preview stays huge) */}
      {showHintsPanel && (
        <div className="cf-validation-box cf-collapsible-hint" aria-label="ผลการตรวจสอบความถูกต้อง">
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
            <strong style={{fontSize: 12.5}}>
              {errorCount === 0 && warnCount === 0 ? (
                <>
                  <CheckCircle2 size={14} style={{display: 'inline', marginRight: 4, color: '#16a34a'}} />
                  ลำดับเลข วันที่ และอ้างอิงถูกต้องทั้งหมด
                </>
              ) : (
                <>
                  <AlertTriangle size={14} style={{display: 'inline', marginRight: 4, color: '#d97706'}} />
                  พบข้อควรตรวจสอบ {validationIssues.length} รายการ
                </>
              )}
            </strong>
            <button type="button" className="cf-btn cf-btn-xs" onClick={() => setShowHintsPanel(false)}>
              ย่อเก็บ
            </button>
          </div>
          {validationIssues.length > 0 && (
            <ul style={{margin: '5px 0 0', paddingLeft: 18, fontSize: 12}}>
              {validationIssues.slice(0, 8).map((iss, idx) => (
                <li
                  key={`${iss.code}-${iss.itemIds[0] ?? 'all'}-${idx}`}
                  style={{color: iss.severity === 'ERROR' ? '#b91c1c' : '#92400e'}}
                >
                  {iss.messageTh}
                </li>
              ))}
            </ul>
          )}
          <div className="cf-hint-tips">
            <span>คลิกรายการทางซ้ายเพื่อดูพรีวิว A4 ทางขวา · กด &ldquo;แก้ไขใน Editor&rdquo; เพื่อแก้ไขข้อความ/ลายเซ็น · เลื่อนสกอร์ลซ้าย-ขวาแยกอิสระ</span>
          </div>
        </div>
      )}

      {/* Collapsible Shared Case Variables */}
      {showVarsBar && (
        <CaseVariablesBar
          variables={folder.variables}
          onChange={nextVars => setFolder(f => ({...f, variables: nextVars}))}
        />
      )}

      {/* Sub-Folders Strip for Parent Project Folders */}
      {!folder.parentFolderId && childFolders.length > 0 && onOpenFolder && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            padding: '6px 10px',
            marginBottom: 8,
            background: '#F2F4F7',
            border: '1px solid #d5dde7',
            borderRadius: 8,
            fontSize: '0.82rem',
          }}
        >
          <span style={{fontWeight: 600, color: '#475569'}}>แฟ้มย่อยในโครงการ ({childFolders.length}):</span>
          {childFolders.map(child => (
            <button
              key={child.id}
              type="button"
              className="cf-btn cf-btn-xs"
              onClick={async () => {
                if (dirty) {
                  const ok = await appConfirm({
                    title: 'เปิดแฟ้มย่อยโดยไม่บันทึกแฟ้มหลัก?',
                    itemName: child.title,
                    description: 'คุณมีการแก้ไขที่ยังไม่บันทึกในแฟ้มปัจจุบัน หากเปิดแฟ้มย่อยตอนนี้ การแก้ไขที่ยังไม่บันทึกจะหายไป',
                    warnings: [
                      'การเปลี่ยนแปลงในแฟ้มหลักที่ยังไม่บันทึกจะไม่ถูกจัดเก็บ',
                      'กด "อยู่หน้านี้ต่อ" เพื่อบันทึกก่อนเปิดแฟ้มย่อย',
                    ],
                    variant: 'warning',
                    confirmLabel: 'เปิดแฟ้มย่อยเลย',
                    cancelLabel: 'อยู่หน้านี้ต่อ',
                  });
                  if (!ok) return;
                }
                onOpenFolder(child.id);
              }}
            >
              <FolderOpen size={12} />
              {child.title}
            </button>
          ))}
        </div>
      )}

      {/* Split 2-Pane Workspace with Independent Scrollbars: Left = Roadmap, Right = Large A4 Preview */}
      <ResizableSplitPane
        storageKey="sarabun-split:case-folder"
        defaultShare={24}
        minShare={16}
        maxShare={55}
        minLeftPx={220}
        minRightPx={360}
        fillHeight
        className="cf-workspace-split"
        ariaLabel="ปรับขนาดพื้นที่ลายแทงแฟ้มและพรีวิวเอกสาร"
        left={
        <div className="cf-roadmap-pane">
          <RoadmapSidebar
            folder={folder}
            draftsById={draftsById}
            availableCoreDrafts={availableCoreDrafts}
            selectedItemId={selectedItem?.id ?? null}
            linkedSummaries={linkedSummaries}
            onSelectItem={setSelectedItemId}
            onCreateCoreDoc={(tplId, stageId) => void handleCreateCoreDoc(tplId, stageId)}
            onCreateCircular={(type, stageId) => void handleCreateCircular(type, stageId)}
            onCreateProcurement={(type, stageId) => void handleCreateProcurement(type, stageId)}
            onOpenCloneDoc={stageId => setCloneModalStageId(stageId)}
            onAttachCoreDoc={(docId, stageId) => void handleAttachCoreDoc(docId, stageId)}
            onAddExternalSlot={handleAddExternalSlot}
            onOpenLinkModule={stageId => setLinkModalStageId(stageId)}
            onAddStage={handleAddStage}
            onMoveItem={handleMoveItem}
            onDeleteItem={handleDeleteItem}
            onDownloadRoadmap={() => void handleDownloadRoadmap()}
            busy={isBusy}
          />
        </div>
        }
        right={
        <section className="cf-panel cf-preview-pane" aria-label="รายละเอียดรายการและพรีวิว A4">
          {!selectedItem ? (
            <div className="cf-empty" style={{margin: 'auto'}}>
              <h3>เลือกหรือสร้างเอกสารทางซ้าย</h3>
              <p style={{fontSize: 12.5}}>คลิกรายการในลายแทงประจำแฟ้มเพื่อตรวจสอบพรีวิว A4</p>
            </div>
          ) : selectedItem.kind === 'CORE_DOCUMENT' ? (
            <>
              {/* Single Slim Document Toolbar */}
              <div className="cf-preview-toolbar">
                <div className="cf-preview-doc-info">
                  <FileText size={14} style={{color: '#05386B', flexShrink: 0}} />
                  <strong title={selectedDraft?.subject || ''}>
                    {selectedDraft ? selectedDraft.subject || template(selectedDraft.type).name : 'ไม่พบเอกสารในระบบ'}
                  </strong>
                  {selectedDraft && (
                    <span className="cf-preview-meta-pill">
                      {template(selectedDraft.type).name} · {selectedDraft.number || 'รอเลขที่'} · {statusLabels[selectedDraft.status]}
                    </span>
                  )}
                </div>

                <div className="cf-preview-toolbar-actions">
                  {selectedDraft && onOpenDocument && (
                    <button
                      type="button"
                      className="cf-btn cf-btn-primary cf-btn-xs"
                      disabled={isBusy}
                      onClick={() => onOpenDocument(selectedDraft)}
                    >
                      <FileEdit size={13} />
                      แก้ไขใน Editor
                      <ExternalLink size={11} />
                    </button>
                  )}
                  {selectedDraft && (
                    <button
                      type="button"
                      className="cf-btn cf-btn-xs"
                      disabled={isBusy}
                      onClick={() => void handleDownloadSingleWord(selectedItem)}
                    >
                      <Download size={13} />
                      .docx
                    </button>
                  )}
                  <button
                    type="button"
                    className={`cf-btn cf-btn-xs ${showDocOptions ? 'cf-btn-active' : ''}`}
                    aria-expanded={showDocOptions}
                    onClick={() => setShowDocOptions(v => !v)}
                    title="ตั้งค่าจำนวนชุดพิมพ์ / อัปโหลดฉบับแก้ไขภายนอก"
                  >
                    <SlidersHorizontal size={12} />
                    <span>ชุดพิมพ์ ({selectedItem.copies})</span>
                  </button>
                  <label className="cf-zoom-check" title="ไฮไลต์ช่องว่างที่ยังไม่กรอก">
                    <input
                      type="checkbox"
                      checked={highlightBlanks}
                      onChange={e => setHighlightBlanks(e.target.checked)}
                    />
                    <span>ช่องว่าง</span>
                  </label>
                  <select
                    aria-label="ขนาดพรีวิว A4"
                    value={previewZoom}
                    onChange={e => setPreviewZoom(Number(e.target.value))}
                    className="cf-compact-select"
                  >
                    <option value={60}>60%</option>
                    <option value={70}>70%</option>
                    <option value={80}>80%</option>
                    <option value={90}>90%</option>
                    <option value={100}>100%</option>
                  </select>
                  {previewPages > 0 && <span className="cf-page-count">{previewPages} หน้า</span>}
                  {previewLoading && <RefreshCw size={13} className="spin" />}
                </div>
              </div>

              {/* Collapsible Print Copies & External Override Drawer */}
              {showDocOptions && (
                <div className="cf-doc-options-drawer">
                  <div className="cf-form-grid">
                    <div className="cf-field">
                      <label htmlFor="cf-core-copies">จำนวนชุดที่ต้องพิมพ์</label>
                      <input
                        id="cf-core-copies"
                        type="number"
                        min={1}
                        max={10}
                        value={selectedItem.copies}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            copies: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                          })
                        }
                      />
                    </div>
                    <div className="cf-field">
                      <label htmlFor="cf-core-copynote">หมายเหตุชุดพิมพ์ / ฉบับแก้ไขภายนอก</label>
                      <input
                        id="cf-core-copynote"
                        value={selectedItem.externalOverrideNote ?? ''}
                        onChange={e =>
                          handleUpdateItem({...selectedItem, externalOverrideNote: e.target.value})
                        }
                        placeholder="เช่น ตัวจริง 1 ชุด + คู่ฉบับ 1 ชุด"
                      />
                    </div>
                  </div>
                  <div className="cf-doc-options-footer">
                    <span>
                      {selectedDraft ? <>รหัสอ้างอิง: <code>{`{{ref:${selectedDraft.id}:short}}`}</code> · </> : null}
                      {selectedItem.externalOverrideAttachmentId
                        ? `ใช้ไฟล์ภายนอกแทน: ${selectedItem.externalOverrideNote || selectedItem.externalOverrideAttachmentId}`
                        : 'ใช้ร่างจากระบบโดยตรง'}
                    </span>
                    <div style={{display: 'flex', gap: 6}}>
                      <label className="cf-btn cf-btn-xs" style={{cursor: 'pointer'}}>
                        <Upload size={12} />
                        อัปโหลดฉบับแก้ไขภายนอก
                        <input
                          type="file"
                          accept=".pdf,.docx,image/*"
                          style={{display: 'none'}}
                          disabled={isBusy}
                          onChange={e => {
                            void handleUploadForSelected(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {selectedItem.externalOverrideAttachmentId && (
                        <button
                          type="button"
                          className="cf-btn cf-btn-xs cf-btn-danger"
                          onClick={() =>
                            handleUpdateItem({
                              ...selectedItem,
                              externalOverrideAttachmentId: undefined,
                              externalOverrideNote: undefined,
                            })
                          }
                        >
                          กลับไปใช้ฉบับเดิม
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Full-Height Independently Scrollable A4 Preview Canvas */}
              {selectedDraft && (
                <div className="cf-preview-scroll-stage">
                  {previewHtml ? (
                    <div
                      style={{
                        width: Math.round(794 * (previewZoom / 100)),
                        height: Math.round(previewHeight * (previewZoom / 100)),
                        margin: '0 auto',
                        position: 'relative',
                        overflow: 'hidden',
                        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.14)',
                        borderRadius: 4,
                        background: '#FFFFFF',
                      }}
                    >
                      <iframe
                        ref={previewFrameRef}
                        title="พรีวิวเอกสาร A4 (Core)"
                        srcDoc={previewHtml}
                        style={{
                          width: 794,
                          height: previewHeight,
                          border: 'none',
                          transform: `scale(${previewZoom / 100})`,
                          transformOrigin: 'top left',
                          background: 'transparent',
                        }}
                      />
                    </div>
                  ) : (
                    <div className="cf-empty">กำลังสร้างพรีวิว A4…</div>
                  )}
                </div>
              )}
            </>
          ) : selectedItem.kind === 'EXTERNAL_FILE_SLOT' ? (
            <>
              <div className="cf-preview-toolbar">
                <div className="cf-preview-doc-info">
                  <Paperclip size={14} style={{color: '#05386B', flexShrink: 0}} />
                  <strong title={selectedItem.title}>{selectedItem.title}</strong>
                  <span className="cf-preview-meta-pill">
                    เอกสารภายนอก
                    {selectedItem.externalDocNo ? ` · ${selectedItem.externalDocNo}` : ''}
                    {selectedItem.attachmentId ? ' · แนบไฟล์แล้ว' : ' · ยังไม่แนบไฟล์'}
                  </span>
                </div>

                <div className="cf-preview-toolbar-actions">
                  <label className="cf-btn cf-btn-primary cf-btn-xs" style={{cursor: 'pointer'}}>
                    <Upload size={12} />
                    {selectedItem.attachmentId ? 'เปลี่ยนไฟล์' : 'อัปโหลดไฟล์'}
                    <input
                      type="file"
                      accept=".pdf,.docx,image/*"
                      style={{display: 'none'}}
                      disabled={isBusy}
                      onChange={e => {
                        void handleUploadForSelected(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {selectedItem.attachmentId && (
                    <>
                      <a
                        href={`/api/attachments/${selectedItem.attachmentId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="cf-btn cf-btn-xs"
                        style={{textDecoration: 'none'}}
                      >
                        <ExternalLink size={12} />
                        เปิดเต็มจอ
                      </a>
                      <a
                        href={`/api/attachments/${selectedItem.attachmentId}?original=1`}
                        className="cf-btn cf-btn-xs"
                        style={{textDecoration: 'none'}}
                      >
                        <Download size={12} />
                        ต้นฉบับ
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    className={`cf-btn cf-btn-xs ${showExtOptions || !selectedItem.attachmentId ? 'cf-btn-active' : ''}`}
                    aria-expanded={showExtOptions || !selectedItem.attachmentId}
                    onClick={() => setShowExtOptions(v => !v)}
                    title="แก้ไขรายละเอียดช่องเอกสาร"
                  >
                    <SlidersHorizontal size={12} />
                    <span>ตั้งค่า</span>
                  </button>
                  {selectedItem.attachmentId && (
                    <select
                      aria-label="ขนาดพรีวิว PDF"
                      value={previewZoom}
                      onChange={e => setPreviewZoom(Number(e.target.value))}
                      className="cf-compact-select"
                    >
                      <option value={60}>60%</option>
                      <option value={70}>70%</option>
                      <option value={80}>80%</option>
                      <option value={90}>90%</option>
                      <option value={100}>100%</option>
                    </select>
                  )}
                </div>
              </div>

              {(showExtOptions || !selectedItem.attachmentId) && (
                <div className="cf-doc-options-drawer">
                  <div className="cf-form-grid">
                    <div className="cf-field cf-wide">
                      <label htmlFor="cf-ext-title">ชื่อรายการเอกสารแนบ</label>
                      <input
                        id="cf-ext-title"
                        value={selectedItem.title}
                        onChange={e =>
                          handleUpdateItem({...selectedItem, title: e.target.value} as ExternalFileSlotItem)
                        }
                      />
                    </div>
                    <div className="cf-field">
                      <label htmlFor="cf-ext-no">เลขที่เอกสาร (ถ้ามี)</label>
                      <input
                        id="cf-ext-no"
                        value={selectedItem.externalDocNo ?? ''}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            externalDocNo: e.target.value,
                          } as ExternalFileSlotItem)
                        }
                      />
                    </div>
                    <div className="cf-field">
                      <label htmlFor="cf-ext-date">ลงวันที่ (ค.ศ. YYYY-MM-DD)</label>
                      <input
                        id="cf-ext-date"
                        type="date"
                        value={selectedItem.externalDate ?? ''}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            externalDate: e.target.value,
                          } as ExternalFileSlotItem)
                        }
                      />
                    </div>
                    <div className="cf-field">
                      <label htmlFor="cf-ext-behavior">รูปแบบการรวมเล่ม PDF</label>
                      <select
                        id="cf-ext-behavior"
                        value={selectedItem.binderBehavior}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            binderBehavior: e.target.value as ExternalFileSlotItem['binderBehavior'],
                          } as ExternalFileSlotItem)
                        }
                      >
                        <option value="PRINT_DIVIDER_CHECKLIST">พิมพ์แผ่นคั่นสี (สำหรับแทรกเอกสารตัวจริง)</option>
                        <option value="EMBED_UPLOADED_FILE">รวมไฟล์ที่อัปโหลดเข้าเล่ม PDF</option>
                      </select>
                    </div>
                    <div className="cf-field">
                      <label htmlFor="cf-ext-copies">จำนวนชุด</label>
                      <input
                        id="cf-ext-copies"
                        type="number"
                        min={1}
                        max={10}
                        value={selectedItem.copies}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            copies: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                          } as ExternalFileSlotItem)
                        }
                      />
                    </div>
                    <div className="cf-field cf-wide">
                      <label htmlFor="cf-ext-stamp">หมายเหตุเตือนบนแผ่นคั่น</label>
                      <input
                        id="cf-ext-stamp"
                        value={selectedItem.stampReminderNote ?? ''}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            stampReminderNote: e.target.value,
                          } as ExternalFileSlotItem)
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="cf-preview-scroll-stage">
                {selectedItem.attachmentId ? (
                  <div
                    style={{
                      width: Math.round(794 * (previewZoom / 100)),
                      maxWidth: '100%',
                      margin: '0 auto',
                    }}
                  >
                    <PdfPreview
                      key={selectedItem.attachmentId}
                      url={`/api/attachments/${selectedItem.attachmentId}`}
                      title={selectedItem.title}
                    />
                  </div>
                ) : (
                  <div className="cf-empty" style={{margin: 'auto'}}>
                    <Paperclip size={28} style={{marginBottom: 8, color: '#64748b'}} />
                    <h3>ยังไม่ได้แนบไฟล์ในรายการนี้</h3>
                    <p style={{fontSize: 12.5}}>กดปุ่ม &ldquo;อัปโหลดไฟล์&rdquo; ด้านบนเพื่อแนบ PDF หรือรูปภาพสำหรับพรีวิวและรวมเล่ม</p>
                  </div>
                )}
              </div>
            </>
          ) : (() => {
            const summary = linkedSummaries.get(selectedItem.id);
            const isLegal = selectedItem.targetModule === 'LEGAL_DOCUMENT';
            const legalPdfUrl = isLegal ? `/api/legal/${selectedItem.targetId}?inline=1` : '';
            return (
              <>
                <div className="cf-preview-toolbar">
                  <div className="cf-preview-doc-info">
                    {isLegal ? (
                      <BookOpen size={14} style={{color: '#05386B', flexShrink: 0}} />
                    ) : (
                      <Link2 size={14} style={{color: '#7c3aed', flexShrink: 0}} />
                    )}
                    <strong title={summary?.title || selectedItem.title || ''}>
                      {summary?.title || selectedItem.title}
                    </strong>
                    <span className="cf-preview-meta-pill">
                      {summary?.referenceNo || (isLegal ? 'คลังกฎหมาย' : 'งานเชื่อมโยง')}
                      {summary?.date ? ` · ${summary.date}` : ''}
                    </span>
                  </div>

                  <div className="cf-preview-toolbar-actions">
                    {selectedItem.targetModule === 'PROCUREMENT_CIRCULAR' && onOpenCircularCase && (
                      <button
                        type="button"
                        className="cf-btn cf-btn-primary cf-btn-xs"
                        disabled={isBusy}
                        onClick={() => void handleOpenLinkedTarget(selectedItem)}
                      >
                        <ExternalLink size={12} strokeWidth={1.75} />
                        เปิดฟอร์ม ว 804 / ว 119
                      </button>
                    )}
                    {selectedItem.targetModule === 'PROCUREMENT' && onOpenProcurementCase && (
                      <button
                        type="button"
                        className="cf-btn cf-btn-primary cf-btn-xs"
                        disabled={isBusy}
                        onClick={() => void handleOpenLinkedTarget(selectedItem)}
                      >
                        <ExternalLink size={12} strokeWidth={1.75} />
                        เปิดงานจัดซื้อจัดจ้าง
                      </button>
                    )}
                    <label className="cf-zoom-check" title="รวมไฟล์ PDF ของรายการนี้เข้าเล่มพิมพ์อัตโนมัติ">
                      <input
                        type="checkbox"
                        checked={selectedItem.includePdfInBinder}
                        onChange={e =>
                          handleUpdateItem({
                            ...selectedItem,
                            includePdfInBinder: e.target.checked,
                          })
                        }
                      />
                      <span>รวมเข้าเล่ม PDF</span>
                    </label>
                    {isLegal && summary?.pdfAvailable !== false && (
                      <>
                        <a
                          href={legalPdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="cf-btn cf-btn-primary cf-btn-xs"
                          style={{textDecoration: 'none'}}
                        >
                          <ExternalLink size={12} />
                          เปิดเต็มจอ
                        </a>
                        <select
                          aria-label="ขนาดพรีวิว PDF"
                          value={previewZoom}
                          onChange={e => setPreviewZoom(Number(e.target.value))}
                          className="cf-compact-select"
                        >
                          <option value={60}>60%</option>
                          <option value={70}>70%</option>
                          <option value={80}>80%</option>
                          <option value={90}>90%</option>
                          <option value={100}>100%</option>
                        </select>
                      </>
                    )}
                  </div>
                </div>

                {isLegal ? (
                  <div className="cf-preview-scroll-stage">
                    {summary?.pdfAvailable !== false ? (
                      <div
                        style={{
                          width: Math.round(794 * (previewZoom / 100)),
                          maxWidth: '100%',
                          margin: '0 auto',
                        }}
                      >
                        <PdfPreview
                          key={selectedItem.targetId}
                          url={legalPdfUrl}
                          title={summary?.title || selectedItem.title || 'ระเบียบกฎหมาย'}
                        />
                      </div>
                    ) : (
                      <div className="cf-empty" style={{margin: 'auto'}}>
                        <BookOpen size={28} style={{marginBottom: 8, color: '#64748b'}} />
                        <h3>ระเบียบรายการนี้ยังไม่มีไฟล์ PDF ในคลังกฎหมาย</h3>
                        <p style={{fontSize: 12.5}}>สามารถเพิ่มไฟล์ PDF ที่เมนูคลังกฎหมายเพื่อให้แสดงพรีวิวและรวมเล่มได้ทันที</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="cf-preview-scroll-stage" style={{padding: 16}}>
                    <div style={{display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 680}}>
                      <div
                        style={{
                          background: '#faf5ff',
                          border: '1px solid #d8b4fe',
                          borderRadius: 10,
                          padding: 12,
                          fontSize: '0.86rem',
                        }}
                      >
                        <div>
                          <strong>ชื่อรายการ:</strong> {summary?.title || selectedItem.title}
                        </div>
                        <div>
                          <strong>เลขที่อ้างอิง:</strong> {summary?.referenceNo || '-'} · <strong>วันที่:</strong>{' '}
                          {summary?.date || '-'}
                        </div>
                        {summary?.totalAmount !== undefined && (
                          <div style={{fontVariantNumeric: 'tabular-nums'}}>
                            <strong>วงเงินรวม:</strong>{' '}
                            {summary.totalAmount.toLocaleString('en-US', {minimumFractionDigits: 2})} บาท
                          </div>
                        )}
                        <div>
                          <strong>สถานะ:</strong> {summary?.status || 'ยังไม่พบข้อมูล'}
                        </div>
                      </div>

                      {selectedItem.targetModule === 'PROCUREMENT_CIRCULAR' && onOpenCircularCase && (
                        <div>
                          <button
                            type="button"
                            className="cf-btn cf-btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleOpenLinkedTarget(selectedItem)}
                          >
                            <ExternalLink size={15} strokeWidth={1.75} />
                            เปิดแก้ไขในฟอร์ม ว 804 / ว 119
                          </button>
                        </div>
                      )}

                      {selectedItem.targetModule === 'PROCUREMENT' && onOpenProcurementCase && (
                        <div>
                          <button
                            type="button"
                            className="cf-btn cf-btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleOpenLinkedTarget(selectedItem)}
                          >
                            <ExternalLink size={15} strokeWidth={1.75} />
                            เปิดแก้ไขในระบบจัดซื้อจัดจ้าง
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </section>
        }
      />

      {cloneModalStageId && (
        <CloneExistingDocModal
          stages={folder.stages}
          defaultStageId={cloneModalStageId}
          availableDrafts={availableCoreDrafts}
          busy={isBusy}
          onClone={handleCloneCoreDoc}
          onClose={() => setCloneModalStageId(null)}
        />
      )}

      {linkModalStageId && (
        <LinkModuleModal
          stages={folder.stages}
          initialStageId={linkModalStageId}
          availableProcurement={availableProcurement}
          availableCircularProcurement={availableCircularProcurement}
          availableRequisitions={availableRequisitions}
          availableAssetLoans={availableAssetLoans}
          availableLegalDocs={availableLegalDocs}
          alreadyLinkedTargets={
            new Set(
              folder.items
                .filter(i => i.kind === 'LINKED_MODULE_REF')
                .map(i => `${i.targetModule}:${i.targetId}`),
            )
          }
          onCreateCircular={(stageId, circularType) =>
            void handleCreateCircular(circularType, stageId)
          }
          onCreateProcurement={(stageId, procurementType) =>
            void handleCreateProcurement(procurementType, stageId)
          }
          onLink={selection => void handleLinkModule(selection)}
          onClose={() => setLinkModalStageId(null)}
        />
      )}

      {exportOpen && (
        <ExportCaseModal
          folder={folder}
          driveConnected={driveConnected}
          onImported={async newId => {
            setExportOpen(false);
            await onImportedFolder(newId);
          }}
          onNotice={setNotice}
          onClose={() => setExportOpen(false)}
        />
      )}

      {aiAuditOpen && (
        <CaseAiAuditModal
          folderId={folder.id}
          folderTitle={folder.title}
          onClose={() => setAiAuditOpen(false)}
          onJumpToItem={itemId => setSelectedItemId(itemId)}
          onOpenCoreDocument={
            onOpenDocument
              ? docId => {
                  const found = draftsById.get(docId);
                  if (found) onOpenDocument(found);
                }
              : undefined
          }
        />
      )}

      {consistencyOpen && (
        <ConsistencyAuditModal
          folderTitle={folder.title}
          report={consistencyReport}
          onJumpToItem={itemId => setSelectedItemId(itemId)}
          onOpenVariables={() => setShowVarsBar(true)}
          onOpenCoreDocument={
            onOpenDocument
              ? docId => {
                  const found = draftsById.get(docId);
                  if (found) onOpenDocument(found);
                }
              : undefined
          }
          onClose={() => setConsistencyOpen(false)}
        />
      )}

      {saveBlueprintOpen && (
        <SaveBlueprintTemplatizerModal
          folder={folder}
          draftsById={draftsById}
          busy={isBusy}
          onSave={async input => {
            await onSaveBlueprint(folder.id, input);
            setNotice(
              `บันทึกแม่แบบ “${input.name}” เรียบร้อยแล้ว (${input.rules.filter(r => r.enabled).length} ตัวแปรเชื่อมโยง)`,
            );
          }}
          onClose={() => setSaveBlueprintOpen(false)}
        />
      )}
    </div>
  );
}
