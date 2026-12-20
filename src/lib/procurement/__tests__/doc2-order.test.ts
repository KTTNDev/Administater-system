import {describe, expect, it} from 'vitest';
import {mapProcurementCaseToDrafts, syncProcurementDraft} from '../core/mapper';
import {defaultAgency} from '../presets/default-agency';
import {getBinderDocControl} from '../workspace/binder-control';
import {newCase, suggestNumbers} from '../workspace/model';
import {fixture} from './fixtures';

describe('Procurement Doc 2 (MEMO vs ORDER) and Spec Assignees', () => {
  it('keeps default doc 2 as MEMO (internal) for backward compatibility', () => {
    const base = fixture();
    const drafts = mapProcurementCaseToDrafts(base, defaultAgency);
    const doc2 = drafts.find(d => d.docId === '2')!.draft;
    const doc3 = drafts.find(d => d.docId === '3')!.draft;
    expect(doc2.type).toBe('internal');
    expect(doc2.number).toContain('/');
    expect(doc3.body).toContain('ตามบันทึกข้อความ');
  });

  it('renders doc 2 as official ORDER with custom spec assignees and updates doc 3 reference', () => {
    const base = fixture();
    const orderCase = structuredClone(base);
    orderCase.projectTitleShort = 'ครุภัณฑ์คอมพิวเตอร์';
    orderCase.docs.doc2_assignSpec = {
      runningNo: '42',
      date: '2026-11-13',
      docFormat: 'ORDER',
      yearBE: 2570,
    };
    orderCase.specAssignees = [
      {
        personId: 'it-1',
        fullName: 'นายกิตติศักดิ์ ไอที',
        position: 'นักวิชาการคอมพิวเตอร์ปฏิบัติการ',
        role: 'INSPECTOR',
      },
    ];

    const drafts = mapProcurementCaseToDrafts(orderCase, defaultAgency);
    const doc2 = drafts.find(d => d.docId === '2')!.draft;
    const doc3 = drafts.find(d => d.docId === '3')!.draft;

    expect(doc2.type).toBe('order');
    expect(doc2.number).toBe('42/2570');
    expect(doc2.subject).toContain('แต่งตั้งเจ้าหน้าที่กำหนดรายละเอียดคุณลักษณะเฉพาะและราคากลาง');
    expect(doc2.headerSubtitle).toContain('ครุภัณฑ์คอมพิวเตอร์');
    expect(doc2.body).toContain('นายกิตติศักดิ์ ไอที');
    expect(doc2.body).toContain('นักวิชาการคอมพิวเตอร์ปฏิบัติการ');
    expect(doc2.signer).toContain(orderCase.signatories.mayor.fullName);

    expect(doc3.body).toContain('ตามคำสั่ง');
    expect(doc3.body).toContain('๔๒/๒๕๗๐');
    expect(doc3.signer).toContain('นายกิตติศักดิ์ ไอที');

    // Syncing an existing MEMO draft into ORDER upgrades draft.type cleanly
    const memoDraft = mapProcurementCaseToDrafts(base, defaultAgency).find(d => d.docId === '2')!.draft;
    const synced = syncProcurementDraft(memoDraft, doc2);
    expect(synced.type).toBe('order');
    expect(synced.number).toBe('42/2570');
  });

  it('uses MUNICIPAL_ORDER track and binder control formatting when doc2 is ORDER', () => {
    const stored = newCase();
    stored.caseInput.docs.doc2_assignSpec = {
      runningNo: '',
      date: '2026-11-13',
      docFormat: 'ORDER',
      yearBE: 2570,
    };
    const suggested = suggestNumbers(stored.caseInput, [
      {track: 'MUNICIPAL_ORDER', yearBE: 2570, runningNo: '99'},
      {track: 'INTERNAL_MEMO', yearBE: 2570, runningNo: '500'},
    ]);
    expect(suggested.docs.doc2_assignSpec.runningNo).toBe('100');

    const ctrl = getBinderDocControl('2', suggested, defaultAgency, 'GENERATED');
    expect(ctrl.numberText).toBe('คำสั่ง 100/2570');
    expect(ctrl.status).toBe('COMPLETE');
  });
});
