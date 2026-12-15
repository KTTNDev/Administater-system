import {documentSchema, newDraft, type Draft, type SavedDraft} from '../document';
import {template, type DocumentType} from '../templates';
import {CaseBlueprintSchema, CaseFolderSchema} from './schema';
import {applyTemplatizeRulesToDraft, mergeVariablesFromRules, type TemplatizeRule} from './templatizer';
import type {CaseBlueprint, CaseBlueprintItem, CaseFolder, CaseItem} from './types';

function scrubCoreDraftForReuse(
  draft: Draft | SavedDraft,
  targetSource?: {caseId: string; itemId: string; stageId?: string; folderName?: string},
): Draft {
  const {
    id: _id,
    version: _ver,
    createdAt: _c,
    updatedAt: _u,
    driveFileId: _df,
    syncedVersion: _sv,
    signedScanCount: _sc,
    ...rest
  } = draft as SavedDraft;

  return documentSchema.parse({
    ...structuredClone(rest),
    number: '',
    date: '',
    status: 'draft',
    attachmentFiles: [],
    appendixImages: [],
    caseFolderSource: targetSource,
  });
}

function remapRefTokens(draft: Draft, docIdMap: ReadonlyMap<string, string>): Draft {
  if (!docIdMap.size) return draft;
  const replace = (s: string) => {
    if (!s || !s.includes('{{ref:')) return s;
    return s.replace(/\{\{\s*ref:([^:}\s]+)(:(full|short))?\s*\}\}/g, (full, id: string, suffix?: string) => {
      const mapped = docIdMap.get(id);
      return mapped ? `{{ref:${mapped}${suffix ?? ''}}}` : full;
    });
  };
  return {
    ...draft,
    subject: replace(draft.subject),
    headerSubtitle: replace(draft.headerSubtitle),
    reference: replace(draft.reference),
    attachments: replace(draft.attachments),
    body: replace(draft.body),
    background: replace(draft.background),
    facts: replace(draft.facts),
    legalBasis: replace(draft.legalBasis),
    consideration: replace(draft.consideration),
    proposal: replace(draft.proposal),
    closing: replace(draft.closing),
    opinions: draft.opinions.map(o => ({...o, comment: replace(o.comment)})),
    appendixPages: draft.appendixPages.map(p => ({...p, body: replace(p.body)})),
  };
}

/**
 * Saves a CaseFolder as a reusable Core-Native Blueprint.
 * Every CORE_DOCUMENT stores a scrubbed Core `Draft` template (numbers/dates/scans wiped).
 */
export function saveAsBlueprint(
  folder: CaseFolder,
  draftsById: ReadonlyMap<string, SavedDraft | Draft>,
  options: {
    title?: string;
    description?: string;
    clearVariableValues?: boolean;
    templatizeRules?: readonly TemplatizeRule[];
  } = {},
): CaseBlueprint {
  const now = new Date().toISOString();
  const clearVars = options.clearVariableValues ?? true;
  const rules = options.templatizeRules ?? [];
  const items: CaseBlueprintItem[] = [];

  // Map old Core documentId -> stable blueprint itemId so {{ref:oldDocId:...}} becomes {{ref:itemId:...}}
  const docIdToItemId = new Map<string, string>();
  for (const item of folder.items) {
    if (item.kind === 'CORE_DOCUMENT') {
      docIdToItemId.set(item.documentId, item.id);
    }
  }

  for (const item of folder.items) {
    if (item.kind === 'CORE_DOCUMENT') {
      const sourceDraft = draftsById.get(item.documentId);
      if (!sourceDraft) continue;
      let templateDraft = scrubCoreDraftForReuse(sourceDraft);
      if (rules.length > 0) {
        templateDraft = applyTemplatizeRulesToDraft(templateDraft, rules, item.id);
      }
      templateDraft = remapRefTokens(templateDraft, docIdToItemId);
      items.push({
        kind: 'CORE_DOCUMENT',
        id: item.id,
        stageId: item.stageId,
        order: item.order,
        copies: item.copies,
        draftTemplate: templateDraft,
      });
    } else if (item.kind === 'EXTERNAL_FILE_SLOT') {
      items.push({
        ...structuredClone(item),
        externalDocNo: '',
        externalDate: '',
        attachmentId: undefined,
        binderBehavior: 'PRINT_DIVIDER_CHECKLIST',
      });
    } else {
      items.push({
        ...structuredClone(item),
        targetId: 'PENDING_LINK',
      });
    }
  }

  const variables = mergeVariablesFromRules(folder.variables, rules, clearVars);

  return CaseBlueprintSchema.parse({
    id: globalThis.crypto.randomUUID(),
    title: (options.title?.trim() || `${folder.title} (แม่แบบ)`).slice(0, 300),
    category: folder.category,
    description: options.description ?? folder.description,
    stages: structuredClone(folder.stages),
    variables,
    items,
    createdAt: now,
    updatedAt: now,
  });
}

export type CreateCoreDraftFn = (draft: Draft) => SavedDraft;
export type UpdateCoreDraftFn = (draft: Draft, id: string, version: number) => SavedDraft;

/**
 * Safe Clone for Core-Native CaseFolders:
 * - Duplicates stages, variables, and folder structure under a fresh folder ID.
 * - For every CORE_DOCUMENT item, creates a fresh Core `SavedDraft` via `createCoreDraft`
 *   with `number`, `date`, `signed_scans`, attachments, and `externalOverrideAttachmentId` wiped clean!
 * - Rewrites any `{{ref:<oldDocId>:...}}` tokens in the cloned drafts to point to the newly created Core `SavedDraft` IDs!
 */
export function cloneCaseFolderSafely(
  source: CaseFolder,
  draftsById: ReadonlyMap<string, SavedDraft | Draft>,
  createCoreDraft: CreateCoreDraftFn,
  options: {
    title?: string;
    fiscalYearBE?: number;
    clearVariableValues?: boolean;
    selectedItemIds?: readonly string[];
    variableValues?: Record<string, string>;
    updateCoreDraft?: UpdateCoreDraftFn;
  } = {},
): {folder: CaseFolder; createdDrafts: SavedDraft[]} {
  const now = new Date().toISOString();
  const newFolderId = globalThis.crypto.randomUUID();
  const newTitle = (options.title?.trim() || `${source.title} (สำเนา)`).slice(0, 300);
  const clearVars = options.clearVariableValues ?? false;

  // Pass 1: allocate fresh Core drafts & map old documentId -> new documentId
  const oldToNewDocId = new Map<string, string>();
  const pendingDrafts: Array<{
    oldItemId: string;
    oldDocId: string;
    newItemId: string;
    stageId: string;
    order: number;
    copies: number;
    scrubbed: Draft;
  }> = [];

  const selectedSet =
    options.selectedItemIds && options.selectedItemIds.length > 0
      ? new Set(options.selectedItemIds)
      : null;

  for (const item of source.items) {
    if (selectedSet && !selectedSet.has(item.id)) continue;
    if (item.kind === 'CORE_DOCUMENT') {
      const orig = draftsById.get(item.documentId);
      if (!orig) continue;
      const newItemId = `item-${globalThis.crypto.randomUUID().slice(0, 8)}`;
      const scrubbed = scrubCoreDraftForReuse(orig, {
        caseId: newFolderId,
        itemId: newItemId,
        stageId: item.stageId,
        folderName: newTitle,
      });
      pendingDrafts.push({
        oldItemId: item.id,
        oldDocId: item.documentId,
        newItemId,
        stageId: item.stageId,
        order: item.order,
        copies: item.copies,
        scrubbed,
      });
    }
  }

  // Create fresh drafts first to get their real Core IDs (two-pass if @ref exists, or remap via update)
  const createdDrafts: SavedDraft[] = [];
  const newItems: CaseItem[] = [];

  for (const p of pendingDrafts) {
    const saved = createCoreDraft(p.scrubbed);
    oldToNewDocId.set(p.oldDocId, saved.id);
    oldToNewDocId.set(p.oldItemId, saved.id);
    createdDrafts.push(saved);
    newItems.push({
      kind: 'CORE_DOCUMENT',
      id: p.newItemId,
      stageId: p.stageId,
      order: p.order,
      documentId: saved.id,
      copies: p.copies,
    });
  }

  // Remap @ref tokens inside created drafts (and persist when updateCoreDraft is provided)
  for (let i = 0; i < createdDrafts.length; i++) {
    const before = createdDrafts[i]!;
    const remapped = remapRefTokens(before, oldToNewDocId);
    if (JSON.stringify(remapped) !== JSON.stringify(before)) {
      createdDrafts[i] = options.updateCoreDraft
        ? options.updateCoreDraft(remapped, before.id, before.version)
        : {...before, ...remapped};
    }
  }

  for (const item of source.items) {
    if (selectedSet && !selectedSet.has(item.id)) continue;
    if (item.kind === 'EXTERNAL_FILE_SLOT') {
      newItems.push({
        ...structuredClone(item),
        id: `slot-${globalThis.crypto.randomUUID().slice(0, 8)}`,
        externalDocNo: '',
        externalDate: '',
        attachmentId: undefined,
        binderBehavior: 'PRINT_DIVIDER_CHECKLIST',
      });
    } else if (item.kind === 'LINKED_MODULE_REF') {
      newItems.push({
        ...structuredClone(item),
        id: `link-${globalThis.crypto.randomUUID().slice(0, 8)}`,
        targetId: 'PENDING_LINK',
      });
    }
  }

  const folder = CaseFolderSchema.parse({
    id: newFolderId,
    title: newTitle,
    fiscalYearBE: options.fiscalYearBE ?? source.fiscalYearBE,
    status: 'ACTIVE',
    category: source.category,
    description: source.description,
    stages: structuredClone(source.stages),
    variables: source.variables.map(v => ({
      ...structuredClone(v),
      value:
        options.variableValues && v.key in options.variableValues
          ? options.variableValues[v.key]!
          : clearVars
            ? ''
            : v.value,
    })),
    items: newItems,
    blueprintSourceId: source.blueprintSourceId,
    createdAt: now,
    updatedAt: now,
  });

  return {folder, createdDrafts};
}

/**
 * Instantiates a fresh Core-Native CaseFolder from a saved Blueprint,
 * creating fresh Core `SavedDraft`s for every document template in the blueprint.
 */
export function instantiateCaseFolderFromBlueprint(
  blueprint: CaseBlueprint,
  createCoreDraft: CreateCoreDraftFn,
  options: {
    title?: string;
    fiscalYearBE?: number;
    selectedItemIds?: readonly string[];
    variableValues?: Record<string, string>;
    extraDocs?: ReadonlyArray<{templateId: DocumentType; subject: string; stageId?: string}>;
    orgDefaults?: {
      name?: string;
      department?: string;
      address?: string;
      phone?: string;
      signerName?: string;
      signerPosition?: string;
    };
    updateCoreDraft?: UpdateCoreDraftFn;
  } = {},
): {folder: CaseFolder; createdDrafts: SavedDraft[]} {
  const now = new Date().toISOString();
  const newFolderId = globalThis.crypto.randomUUID();
  const newTitle = (
    options.title?.trim() || blueprint.title.replace(/\s*\(แม่แบบ\)\s*$/, '')
  ).slice(0, 300);
  const defaultFy = new Date().getFullYear() + 543 + (new Date().getMonth() >= 9 ? 1 : 0);
  const selectedSet =
    options.selectedItemIds && options.selectedItemIds.length > 0
      ? new Set(options.selectedItemIds)
      : null;

  const createdDrafts: SavedDraft[] = [];
  const items: CaseItem[] = [];
  const oldToNewDocId = new Map<string, string>();

  for (const bpItem of blueprint.items) {
    if (selectedSet && !selectedSet.has(bpItem.id)) continue;
    if (bpItem.kind === 'CORE_DOCUMENT') {
      const newItemId = `item-${globalThis.crypto.randomUUID().slice(0, 8)}`;
      const draft = scrubCoreDraftForReuse(bpItem.draftTemplate, {
        caseId: newFolderId,
        itemId: newItemId,
        stageId: bpItem.stageId,
        folderName: newTitle,
      });
      const saved = createCoreDraft(draft);
      oldToNewDocId.set(bpItem.id, saved.id);
      createdDrafts.push(saved);
      items.push({
        kind: 'CORE_DOCUMENT',
        id: newItemId,
        stageId: bpItem.stageId,
        order: bpItem.order,
        documentId: saved.id,
        copies: bpItem.copies,
      });
    } else if (bpItem.kind === 'EXTERNAL_FILE_SLOT') {
      items.push({
        ...structuredClone(bpItem),
        id: `slot-${globalThis.crypto.randomUUID().slice(0, 8)}`,
        attachmentId: undefined,
        binderBehavior: 'PRINT_DIVIDER_CHECKLIST',
      });
    } else {
      items.push({
        ...structuredClone(bpItem),
        id: `link-${globalThis.crypto.randomUUID().slice(0, 8)}`,
        targetId: 'PENDING_LINK',
      });
    }
  }

  // Mix in any extra Core documents requested for this specific round
  if (options.extraDocs && options.extraDocs.length > 0) {
    const defaultStageId = blueprint.stages[0]?.id ?? 'stage-1';
    const org = options.orgDefaults;
    for (const extra of options.extraDocs) {
      const targetStage = extra.stageId && blueprint.stages.some(s => s.id === extra.stageId)
        ? extra.stageId
        : defaultStageId;
      const newItemId = `item-${globalThis.crypto.randomUUID().slice(0, 8)}`;
      const base = newDraft(extra.templateId);
      const subject = extra.subject.trim() || `${template(extra.templateId).name} (${newTitle})`;
      const draft = documentSchema.parse({
        ...base,
        type: extra.templateId,
        subject,
        organization: org?.name || base.organization,
        department: org?.department || base.department,
        address: org?.address || base.address,
        phone: org?.phone || base.phone,
        signer: org?.signerName || base.signer,
        position: org?.signerPosition || base.position,
        caseFolderSource: {
          caseId: newFolderId,
          itemId: newItemId,
          stageId: targetStage,
          folderName: newTitle,
          docLabel: subject,
        },
      });
      const saved = createCoreDraft(draft);
      createdDrafts.push(saved);
      items.push({
        kind: 'CORE_DOCUMENT',
        id: newItemId,
        stageId: targetStage,
        order: items.filter(i => i.stageId === targetStage).length,
        documentId: saved.id,
        copies: 1,
      });
    }
  }

  // Remap cross-document {{ref:bpItemId:...}} tokens to the newly created Core draft IDs
  for (let i = 0; i < createdDrafts.length; i++) {
    const before = createdDrafts[i]!;
    const remapped = remapRefTokens(before, oldToNewDocId);
    if (JSON.stringify(remapped) !== JSON.stringify(before)) {
      createdDrafts[i] = options.updateCoreDraft
        ? options.updateCoreDraft(remapped, before.id, before.version)
        : {...before, ...remapped};
    }
  }

  const folder = CaseFolderSchema.parse({
    id: newFolderId,
    title: newTitle,
    fiscalYearBE: options.fiscalYearBE ?? defaultFy,
    status: 'ACTIVE',
    category: blueprint.category,
    description: blueprint.description,
    stages: structuredClone(blueprint.stages),
    variables: blueprint.variables.map(v => ({
      ...structuredClone(v),
      value:
        options.variableValues && v.key in options.variableValues
          ? options.variableValues[v.key]!
          : v.value,
    })),
    items,
    blueprintSourceId: blueprint.id,
    createdAt: now,
    updatedAt: now,
  });

  return {folder, createdDrafts};
}
