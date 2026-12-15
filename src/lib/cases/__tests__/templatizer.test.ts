import {describe, expect, it} from 'vitest';
import {documentSchema, newDraft, type Draft, type SavedDraft} from '../../document';
import {
  cloneCaseFolderSafely,
  instantiateCaseFolderFromBlueprint,
  saveAsBlueprint,
} from '../blueprint';
import {resolveCaseText} from '../resolver';
import {detectTemplatizeCandidates} from '../templatizer';
import type {CaseFolder} from '../types';

function makeSavedDraft(id: string, overrides: Partial<SavedDraft>): SavedDraft {
  const base = documentSchema.parse({...newDraft(overrides.type ?? 'internal'), ...overrides});
  return {
    ...base,
    id,
    version: 1,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    driveFileId: null,
    syncedVersion: null,
    signedScanCount: 0,
    ...overrides,
  };
}

describe('Auto-Templatizer & Selective Blueprint Engine (Phase 1)', () => {
  function buildSampleCase() {
    const doc1 = makeSavedDraft('doc-approve', {
      type: 'internal',
      subject: 'ขออนุมัติโครงการพัฒนาศักยภาพเยาวชนตำบลฉลอง',
      number: 'ภก ๕๒๙๐๖/๑๕๑๕',
      date: '2026-11-27',
      facts:
        'ด้วยกองสวัสดิการสังคมจะจัดโครงการพัฒนาศักยภาพเยาวชนตำบลฉลอง ในวันที่ ๑๒ ธันวาคม ๒๕๖๙ วงเงิน ๑๐๓,๐๐๐.๐๐ บาท ประจำปีงบประมาณ ๒๕๗๐',
    });
    const doc2 = makeSavedDraft('doc-invite', {
      type: 'external',
      subject: 'ขอเชิญเข้าร่วมโครงการพัฒนาศักยภาพเยาวชนตำบลฉลอง',
      number: 'ภก ๕๒๙๐๖/๑๕๒๐',
      date: '2026-12-01',
      reference: 'บันทึกข้อความ ที่ ภก ๕๒๙๐๖/๑๕๑๕ ลงวันที่ ๒๗ พฤศจิกายน ๒๕๖๙',
      body: 'ตามที่เทศบาลตำบลฉลองได้อนุมัติตาม ภก 52906/1515 วงเงิน 103,000.00 บาท จัดงานวันที่ 12 ธันวาคม 2569',
    });
    const doc3 = makeSavedDraft('doc-report', {
      type: 'internal',
      subject: 'รายงานผลการดำเนินโครงการพัฒนาศักยภาพเยาวชนตำบลฉลอง',
      number: 'ภก ๕๒๙๐๖/๑๕๙๐',
      date: '2026-12-20',
      body: 'ผลการเบิกจ่าย 103,000.00 บาท ตาม ภก ๕๒๙๐๖/๑๕๑๕ เรียบร้อยแล้ว',
    });

    const folder: CaseFolder = {
      id: 'case-youth-2570',
      title: 'โครงการพัฒนาศักยภาพเยาวชนตำบลฉลอง',
      fiscalYearBE: 2570,
      category: 'โครงการ',
      status: 'COMPLETED',
      description: 'ชุดงานอบรมเยาวชน',
      variables: [],
      stages: [
        {id: 'st-1', title: 'ขั้นอนุมัติ', order: 0},
        {id: 'st-2', title: 'ขั้นดำเนินการและสรุปผล', order: 1},
      ],
      items: [
        {id: 'item-1', stageId: 'st-1', order: 0, kind: 'CORE_DOCUMENT', documentId: doc1.id, copies: 1},
        {id: 'item-2', stageId: 'st-2', order: 0, kind: 'CORE_DOCUMENT', documentId: doc2.id, copies: 1},
        {id: 'item-3', stageId: 'st-2', order: 1, kind: 'CORE_DOCUMENT', documentId: doc3.id, copies: 1},
      ],
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    };

    const draftsById = new Map<string, SavedDraft>([
      [doc1.id, doc1],
      [doc2.id, doc2],
      [doc3.id, doc3],
    ]);

    return {folder, draftsById, doc1, doc2, doc3};
  }

  it('detects folder title, cross-document book numbers (Arabic+Thai digits), money, dates, and fiscal year', () => {
    const {folder, draftsById} = buildSampleCase();
    const candidates = detectTemplatizeCandidates(folder, draftsById);

    const titleCand = candidates.find(c => c.kind === 'var' && c.findText === folder.title);
    expect(titleCand).toBeDefined();
    expect(titleCand?.matchedDocCount).toBe(3);

    // Cross-doc reference to doc1's number must match doc2 & doc3 (NOT doc1 itself)
    const refCand = candidates.find(c => c.kind === 'ref' && c.refItemId === 'item-1');
    expect(refCand).toBeDefined();
    expect(refCand?.replaceToken).toBe('{{ref:item-1:short}}');
    expect(refCand?.matchedDocCount).toBe(2);
    expect(refCand?.matchCount).toBe(3); // 2 times in doc2 (Thai + Arabic) + 1 time in doc3

    // Money 103,000.00 appears in all 3 docs (Thai + Arabic)
    const moneyCand = candidates.find(c => c.kind === 'var' && c.varKind === 'money');
    expect(moneyCand).toBeDefined();
    expect(moneyCand?.findText).toBe('103,000.00');
    expect(moneyCand?.matchedDocCount).toBe(3);

    // Thai date appears in doc1 (Thai digits) and doc2 (Arabic digits)
    const dateCand = candidates.find(c => c.kind === 'var' && c.findText.includes('ธันวาคม'));
    expect(dateCand).toBeDefined();
    expect(dateCand?.matchedDocCount).toBe(2);
  });

  it('templatizes drafts into Blueprint, selectively instantiates with extraDocs, remaps & persists {{ref:...}}', () => {
    const {folder, draftsById} = buildSampleCase();
    const candidates = detectTemplatizeCandidates(folder, draftsById);

    // Save Blueprint applying all enabled rules
    const bp = saveAsBlueprint(folder, draftsById, {
      title: 'แม่แบบโครงการพัฒนาเยาวชน',
      clearVariableValues: true,
      templatizeRules: candidates,
    });

    expect(bp.variables.length).toBeGreaterThanOrEqual(3);
    expect(bp.variables.every(v => v.value === '')).toBe(true);

    // Verify blueprint doc2 template replaced literal project title, money, and doc1 book number
    const bpItem2 = bp.items.find(i => i.id === 'item-2');
    expect(bpItem2?.kind).toBe('CORE_DOCUMENT');
    if (bpItem2?.kind === 'CORE_DOCUMENT') {
      expect(bpItem2.draftTemplate.subject).toContain('{{var.projectName}}');
      expect(bpItem2.draftTemplate.body).toContain('{{ref:item-1:short}}');
      expect(bpItem2.draftTemplate.body).toContain('{{var.budgetAmount}}');
      expect(bpItem2.draftTemplate.number).toBe('');
      expect(bpItem2.draftTemplate.date).toBe('');
    }

    // Instantiate ONLY item-1 and item-2 (skip item-3) + mix in 1 extra 'order' doc, with round-2 variables
    const store = new Map<string, SavedDraft>();
    let seq = 1;
    const createDraft = (d: Draft): SavedDraft => {
      const saved: SavedDraft = {
        ...d,
        id: `new-core-${seq++}`,
        version: 1,
        createdAt: '2027-01-10T00:00:00.000Z',
        updatedAt: '2027-01-10T00:00:00.000Z',
        driveFileId: null,
        syncedVersion: null,
        signedScanCount: 0,
      };
      store.set(saved.id, saved);
      return saved;
    };
    let updateCalls = 0;
    const updateDraft = (d: Draft, id: string, version: number): SavedDraft => {
      updateCalls++;
      const existing = store.get(id)!;
      const updated: SavedDraft = {...existing, ...d, id, version: version + 1};
      store.set(id, updated);
      return updated;
    };

    const result = instantiateCaseFolderFromBlueprint(bp, createDraft, {
      title: 'โครงการค่ายดนตรีเยาวชน 2571',
      fiscalYearBE: 2571,
      selectedItemIds: ['item-1', 'item-2'],
      variableValues: {
        projectName: 'โครงการค่ายดนตรีเยาวชน',
        budgetAmount: '250,000.00',
        activityDate: '15 มกราคม 2571',
      },
      extraDocs: [{templateId: 'order', subject: 'คำสั่งแต่งตั้งคณะกรรมการจัดค่าย', stageId: 'st-1'}],
      updateCoreDraft: updateDraft,
    });

    // 2 selected blueprint docs + 1 extra doc = 3 docs total (item-3 excluded)
    expect(result.createdDrafts).toHaveLength(3);
    expect(result.folder.items).toHaveLength(3);
    expect(updateCalls).toBeGreaterThanOrEqual(1);

    // Check doc2 in persisted store points to new doc1 ID (not 'item-1')
    const newDoc1 = store.get('new-core-1')!;
    const newDoc2 = store.get('new-core-2')!;
    const extraDoc = store.get('new-core-3')!;
    expect(extraDoc.type).toBe('order');
    expect(newDoc2.body).toContain(`{{ref:${newDoc1.id}:short}}`);
    expect(newDoc2.body).not.toContain('{{ref:item-1');

    // Simulate assigning official number to newDoc1, then resolve doc2 text
    store.set(newDoc1.id, {...newDoc1, number: 'ภก 52906/999', date: '2027-01-12'});
    const resolved = resolveCaseText(result.folder, newDoc2.body, store);
    expect(resolved.unresolvedVars).toEqual([]);
    expect(resolved.unresolvedRefs).toEqual([]);
    expect(resolved.text).toContain('ภก ๕๒๙๐๖/๙๙๙');
    expect(resolved.text).toContain('๒๕๐,๐๐๐.๐๐');
    expect(resolved.text).toContain('๑๕ มกราคม ๒๕๗๑');
  });

  it('cloneCaseFolderSafely supports selectedItemIds, variableValues, and updateCoreDraft', () => {
    const {folder, draftsById} = buildSampleCase();
    // Add a variable and a direct ref token
    const folderWithVar: CaseFolder = {
      ...folder,
      variables: [{key: 'projectName', label: 'ชื่อโครงการ', value: 'เดิม', kind: 'text'}],
    };
    const d2 = draftsById.get('doc-invite')!;
    draftsById.set('doc-invite', {...d2, reference: '{{ref:doc-approve:short}}'});

    const store = new Map<string, SavedDraft>();
    let seq = 1;
    const createDraft = (d: Draft): SavedDraft => {
      const saved: SavedDraft = {
        ...d,
        id: `clone-${seq++}`,
        version: 1,
        createdAt: '2027-01-10T00:00:00.000Z',
        updatedAt: '2027-01-10T00:00:00.000Z',
        driveFileId: null,
        syncedVersion: null,
        signedScanCount: 0,
      };
      store.set(saved.id, saved);
      return saved;
    };
    const updateDraft = (d: Draft, id: string, version: number): SavedDraft => {
      const updated: SavedDraft = {...store.get(id)!, ...d, id, version: version + 1};
      store.set(id, updated);
      return updated;
    };

    const cloned = cloneCaseFolderSafely(folderWithVar, draftsById, createDraft, {
      title: 'สำเนารอบ 2',
      selectedItemIds: ['item-1', 'item-2'],
      variableValues: {projectName: 'โครงการใหม่รอบ 2'},
      updateCoreDraft: updateDraft,
    });

    expect(cloned.createdDrafts).toHaveLength(2);
    expect(cloned.folder.variables[0]?.value).toBe('โครงการใหม่รอบ 2');
    expect(store.get('clone-2')?.reference).toBe('{{ref:clone-1:short}}');
  });
});
