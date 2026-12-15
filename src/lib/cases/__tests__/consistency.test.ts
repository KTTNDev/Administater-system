import {describe, expect, it} from 'vitest';
import {documentSchema, newDraft, type SavedDraft} from '../../document';
import {auditCaseConsistency} from '../consistency';
import type {CaseFolder} from '../types';

function makeDraft(id: string, overrides: Partial<SavedDraft>): SavedDraft {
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

describe('Offline Instant Case Consistency Guard (Phase 4)', () => {
  it('returns 100 score on a fully consistent folder and ignores Thai law & plan range years', () => {
    const doc1 = makeDraft('d1', {
      type: 'internal',
      subject: 'ขออนุมัติ{{var.projectName}}',
      number: 'ภก ๕๒๙๐๖/๑๐๐',
      date: '2026-11-15',
      facts:
        'ตาม พ.ร.บ.การจัดซื้อจัดจ้างฯ พ.ศ. ๒๕๖๐ ระเบียบกระทรวงการคลัง พ.ศ. 2560 และแผนพัฒนาท้องถิ่น (พ.ศ. 2566–2570) กองสวัสดิการสังคมขอจัดโครงการในเดือนธันวาคม ๒๕๖๙ วงเงิน {{var.budgetAmount}} บาท ประจำปีงบประมาณ ๒๕๗๐',
    });
    const doc2 = makeDraft('d2', {
      type: 'external',
      subject: 'ขอเชิญวิทยากร',
      number: 'ภก ๕๒๙๐๖/๑๐๕',
      date: '2026-11-20',
      reference: '{{ref:d1:full}}',
      body: 'อ้างถึง {{ref:d1:short}} วงเงิน {{var.budgetAmount}} บาท',
    });

    const folder: CaseFolder = {
      id: 'case-clean',
      title: 'โครงการอบรมปี 2570',
      fiscalYearBE: 2570,
      category: 'โครงการ',
      status: 'ACTIVE',
      description: '',
      variables: [
        {key: 'projectName', label: 'ชื่อโครงการ', value: 'โครงการอบรมเยาวชน', kind: 'text'},
        {key: 'budgetAmount', label: 'วงเงิน', value: '150,000.00', kind: 'money'},
      ],
      stages: [
        {id: 'st-1', title: 'ขั้นอนุมัติ', order: 0},
        {id: 'st-2', title: 'ขั้นดำเนินการ', order: 1},
      ],
      items: [
        {id: 'it-1', stageId: 'st-1', order: 0, kind: 'CORE_DOCUMENT', documentId: 'd1', copies: 1},
        {id: 'it-2', stageId: 'st-2', order: 0, kind: 'CORE_DOCUMENT', documentId: 'd2', copies: 1},
      ],
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    };

    const report = auditCaseConsistency(
      folder,
      new Map([
        ['d1', doc1],
        ['d2', doc2],
      ]),
    );

    expect(report.score).toBe(100);
    expect(report.issues).toEqual([]);
    expect(report.checkedDocCount).toBe(2);
  });

  it('catches unresolved vars, missing/unnumbered refs, stale leftover years, date inversions, and mismatched amounts', () => {
    const doc1 = makeDraft('d1', {
      type: 'internal',
      subject: 'ขออนุมัติโครงการ {{var.projectName}}',
      number: '', // unnumbered!
      date: '2026-12-15',
      facts: 'จัดโครงการประจำปีงบประมาณ ๒๕๖๗ วงเงิน 100,000.00 บาท', // stale year 2567 & wrong amount 100,000 vs 250,000
    });
    const doc2 = makeDraft('d2', {
      type: 'external',
      subject: 'หนังสือเชิญ',
      number: 'ภก ๕๒๙๐๖/๒๐๐',
      date: '2026-12-10', // earlier than doc1 (2026-12-15) -> chronology error!
      reference: '{{ref:d1:full}}',
      body: 'และอ้างถึง {{ref:deleted-doc-id:short}} ด้วย {{var.missingVar}}',
    });

    const folder: CaseFolder = {
      id: 'case-broken',
      title: 'โครงการปี 2570',
      fiscalYearBE: 2570,
      category: 'โครงการ',
      status: 'ACTIVE',
      description: '',
      variables: [
        {key: 'projectName', label: 'ชื่อโครงการ', value: '', kind: 'text'}, // blank!
        {key: 'budgetAmount', label: 'วงเงิน', value: '250,000.00', kind: 'money'},
      ],
      stages: [
        {id: 'st-1', title: 'ขั้นอนุมัติ', order: 0},
        {id: 'st-2', title: 'ขั้นดำเนินการ', order: 1},
      ],
      items: [
        {id: 'it-1', stageId: 'st-1', order: 0, kind: 'CORE_DOCUMENT', documentId: 'd1', copies: 1},
        {id: 'it-2', stageId: 'st-2', order: 0, kind: 'CORE_DOCUMENT', documentId: 'd2', copies: 1},
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const report = auditCaseConsistency(
      folder,
      new Map([
        ['d1', doc1],
        ['d2', doc2],
      ]),
    );

    const codes = new Set(report.issues.map(i => i.code));
    expect(codes.has('UNRESOLVED_VAR')).toBe(true);
    expect(codes.has('UNRESOLVED_REF')).toBe(true);
    expect(codes.has('REF_TARGET_UNNUMBERED')).toBe(true);
    expect(codes.has('STALE_YEAR')).toBe(true);
    expect(codes.has('DATE_CHRONOLOGY')).toBe(true);
    expect(codes.has('AMOUNT_MISMATCH')).toBe(true);
    expect(report.errorCount).toBeGreaterThanOrEqual(3);
    expect(report.score).toBeLessThan(60);
  });
});
