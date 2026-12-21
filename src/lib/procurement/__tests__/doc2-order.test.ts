import {describe, expect, it} from 'vitest';
import {fixMayorTitleText, formatMayorTitle} from '../../mayor-title';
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

  it('supports ALL_ITEMS with NUMBERED and TABLE styles across doc1, doc2, doc3, doc6.1, doc7, doc8, doc13', () => {
    const base = fixture();
    base.projectTitleShort = 'ครุภัณฑ์คอมพิวเตอร์';
    base.items = [
      {id: '1', description: 'เครื่องคอมพิวเตอร์ All In One', quantity: 2, unit: 'เครื่อง', unitPrice: 20000},
      {id: '2', description: 'เครื่องสำรองไฟฟ้า 1 kVA', quantity: 2, unit: 'เครื่อง', unitPrice: 5700},
      {id: '3', description: 'โปรแกรมสำนักงาน', quantity: 2, unit: 'ชุด', unitPrice: 4500},
    ];

    const numberedCase = structuredClone(base);
    numberedCase.itemDetailScope = 'ALL_ITEMS';
    numberedCase.itemListStyle = 'NUMBERED';
    const numberedDrafts = mapProcurementCaseToDrafts(numberedCase, defaultAgency);
    const d1 = numberedDrafts.find(d => d.docId === '1')!.draft;
    const d2 = numberedDrafts.find(d => d.docId === '2')!.draft;
    const d3 = numberedDrafts.find(d => d.docId === '3')!.draft;
    const d61 = numberedDrafts.find(d => d.docId === '6.1')!.draft;
    const d7 = numberedDrafts.find(d => d.docId === '7')!.draft;
    const d8 = numberedDrafts.find(d => d.docId === '8')!.draft;
    const d13 = numberedDrafts.find(d => d.docId === '13')!.draft;

    expect(d1.body).toContain('รายการที่ ๑');
    expect(d1.body).toContain('เครื่องคอมพิวเตอร์ All In One');
    expect(d1.body).toContain('๔๐,๐๐๐.๐๐');
    expect(d2.body).toContain('รายการที่ ๒');
    expect(d3.body).toContain('รายการที่ ๓');
    expect(d61.body).toContain('๒.๑');
    expect(d7.body).toContain('เครื่องคอมพิวเตอร์ All In One');
    expect(d8.body).toContain('เครื่องสำรองไฟฟ้า');
    expect(d13.body).toContain('รายการที่ ๑');
    expect(d13.body).toContain('๖๐,๔๐๐.๐๐');

    const tableCase = structuredClone(base);
    tableCase.itemDetailScope = 'ALL_ITEMS';
    tableCase.itemListStyle = 'TABLE';
    const tableDrafts = mapProcurementCaseToDrafts(tableCase, defaultAgency);
    const t1 = tableDrafts.find(d => d.docId === '1')!.draft;
    const t13 = tableDrafts.find(d => d.docId === '13')!.draft;
    expect(t1.body).toContain('| ลำดับ | รายการ | จำนวน | หน่วย | ราคา/หน่วย | เป็นเงิน (บาท) |');
    expect(t13.body).toContain('| ลำดับ | รายการ | จำนวน | หน่วย | ราคา/หน่วย | เป็นเงิน (บาท) |');
  });

  it('formats COUNCIL_ACCUMULATED and CUSTOM budget sources across doc1, doc2, doc6.1, doc13', () => {
    const base = fixture();
    const councilCase = structuredClone(base);
    councilCase.budgetSpentBefore = 0;
    councilCase.budgetLine = {
      ...councilCase.budgetLine,
      fiscalYearBE: 2566,
      sourceType: 'COUNCIL_ACCUMULATED',
      councilSessionText: 'สมัยสามัญสมัยที่ 4 ประจำปี 2565',
      councilMeetingDate: '2022-11-24',
      planName: 'แผนงานอุตสาหกรรมและโยธา',
      workName: 'งานก่อสร้าง',
      categoryGroup: 'ค่าที่ดินและสิ่งก่อสร้าง',
      categoryType: 'ค่าก่อสร้างสิ่งสาธารณูปการ',
      projectItemName: 'โครงการก่อสร้างถนน ค.ส.ล. ซอยกิ่งหัวพรุ 3 หมู่ที่ 1',
      allocatedAmount: 367000,
      transferInAmount: 0,
      transferOutAmount: 0,
    };

    const drafts = mapProcurementCaseToDrafts(councilCase, defaultAgency);
    const d1 = drafts.find(d => d.docId === '1')!.draft;
    const d61 = drafts.find(d => d.docId === '6.1')!.draft;
    const d13 = drafts.find(d => d.docId === '13')!.draft;

    expect(d1.body).toContain('ตามที่ประชุมสภา');
    expect(d1.body).toContain('สมัยสามัญสมัยที่ ๔ ประจำปี ๒๕๖๕');
    expect(d1.body).toContain('๒๔ พฤศจิกายน ๒๕๖๕');
    expect(d1.body).toContain('มีมติให้จ่ายเงินสะสม ประจำปี ๒๕๖๖');
    expect(d1.body).toContain('รายการโครงการก่อสร้างถนน ค.ส.ล. ซอยกิ่งหัวพรุ ๓ หมู่ที่ ๑');
    expect(d1.body).toContain('๓๖๗,๐๐๐.๐๐ บาท (สามแสนหกหมื่นเจ็ดพันบาทถ้วน)');
    expect(d61.body).toContain('มีมติให้จ่ายเงินสะสม');
    expect(d13.body).toContain('มีมติให้จ่ายเงินสะสม');

    const customCase = structuredClone(base);
    customCase.budgetLine.sourceType = 'CUSTOM';
    customCase.budgetLine.customBudgetBasis = 'ตามหนังสือกรมส่งเสริมการปกครองท้องถิ่น แจ้งจัดสรรเงินอุดหนุนเฉพาะกิจ ประจำปีงบประมาณ พ.ศ. 2570';
    const customD1 = mapProcurementCaseToDrafts(customCase, defaultAgency).find(d => d.docId === '1')!.draft;
    expect(customD1.body).toContain('เงินอุดหนุนเฉพาะกิจ');
    expect(customD1.body).not.toContain('ตามตาม');

    // Structured council session: COUNCIL_NEW_ITEM with 3 items & 72,000 baht
    const newItemCase = structuredClone(base);
    newItemCase.items = [
      {id: 'c1', description: 'คอมพิวเตอร์ All In One', quantity: 2, unit: 'เครื่อง', unitPrice: 24000},
      {id: 'c2', description: 'UPS 1 kVA', quantity: 2, unit: 'เครื่อง', unitPrice: 6000},
      {id: 'c3', description: 'เครื่องพิมพ์', quantity: 1, unit: 'เครื่อง', unitPrice: 12000},
    ];
    newItemCase.budgetLine = {
      ...newItemCase.budgetLine,
      fiscalYearBE: 2569,
      sourceType: 'COUNCIL_NEW_ITEM',
      councilSessionKind: 'ORDINARY',
      councilSessionNo: 4,
      councilSessionYearBE: 2569,
      councilMeetingDate: '2026-11-26',
      planName: 'แผนงานสร้างความเข้มแข็งของชุมชน',
      workName: 'งานส่งเสริมและสนับสนุนความเข้มแข็งชุมชน',
      categoryGroup: 'ค่าครุภัณฑ์',
      categoryType: 'ครุภัณฑ์คอมพิวเตอร์หรืออิเล็กทรอนิกส์',
      allocatedAmount: 72000,
      transferInAmount: 0,
      transferOutAmount: 0,
    };
    const newItemD1 = mapProcurementCaseToDrafts(newItemCase, defaultAgency).find(d => d.docId === '1')!.draft;
    expect(newItemD1.body).toContain('สมัยสามัญ สมัยที่ ๔ ประจำปี พ.ศ. ๒๕๖๙');
    expect(newItemD1.body).toContain('ในวันที่ ๒๖ พฤศจิกายน ๒๕๖๙');
    expect(newItemD1.body).toContain('มีมติให้โอนเงินงบประมาณเพื่อตั้งจ่ายเป็นรายการใหม่');
    expect(newItemD1.body).toContain('จำนวน ๓ รายการ');
    expect(newItemD1.body).toContain('เป็นเงินทั้งสิ้น ๗๒,๐๐๐.๐๐ บาท (เจ็ดหมื่นสองพันบาทถ้วน)');

    // Extraordinary session + transfer-in
    const extraCase = structuredClone(newItemCase);
    extraCase.budgetLine.sourceType = 'COUNCIL_TRANSFER_IN';
    extraCase.budgetLine.councilSessionKind = 'EXTRAORDINARY';
    extraCase.budgetLine.councilSessionNo = 2;
    const extraD1 = mapProcurementCaseToDrafts(extraCase, defaultAgency).find(d => d.docId === '1')!.draft;
    expect(extraD1.body).toContain('สมัยวิสามัญ สมัยที่ ๒ ประจำปี พ.ศ. ๒๕๖๙');
    expect(extraD1.body).toContain('มีมติให้โอนเพิ่มเงินงบประมาณรายจ่าย');
  });

  it('supports specAttachment CREATE_DOC and UPLOAD_FILE modes across doc4.1, doc6.1, and doc10', () => {
    const base = fixture();
    const createDocCase = structuredClone(base);
    createDocCase.specAttachment = {
      mode: 'CREATE_DOC',
      title: 'รายละเอียดคุณลักษณะเฉพาะครุภัณฑ์คอมพิวเตอร์แนบท้าย',
      sections: [
        {
          id: 's1',
          heading: '1. เครื่องคอมพิวเตอร์ All In One จำนวน 2 เครื่อง',
          details: '- หน่วยประมวลผล (CPU) ไม่น้อยกว่า 4 Core 8 Thread\n- หน่วยความจำหลัก (RAM) ไม่น้อยกว่า 8 GB DDR4',
        },
        {
          id: 's2',
          heading: '2. เครื่องสำรองไฟฟ้า 1 kVA จำนวน 2 เครื่อง',
          details: '- กำลังไฟฟ้าด้านนอกไม่น้อยกว่า 1 kVA (600 Watts)\n- สำรองไฟได้ไม่น้อยกว่า 15 นาที',
        },
      ],
    };

    const drafts = mapProcurementCaseToDrafts(createDocCase, defaultAgency);
    const d41 = drafts.find(d => d.docId === '4.1')!.draft;
    const d61 = drafts.find(d => d.docId === '6.1')!.draft;
    const d10 = drafts.find(d => d.docId === '10')!.draft;

    expect(d41.body).toContain('รายละเอียดตามเอกสารแนบท้าย');
    expect(d41.body).toContain('เครื่องคอมพิวเตอร์ All In One');
    expect(d41.body).toContain('หน่วยความจำหลัก (RAM)');
    expect(d61.body).toContain('รายละเอียดตามเอกสารแนบท้าย');
    expect(d61.body).toContain('เครื่องสำรองไฟฟ้า');
    expect(d10.body).toContain('เป็นไปตามเอกสารแนบท้าย');

    const uploadCase = structuredClone(base);
    uploadCase.specAttachment = {
      mode: 'UPLOAD_FILE',
      title: 'แบบรูปรายการและเงื่อนไขการเช่าแนบท้าย',
      sections: [],
    };
    const uploadD61 = mapProcurementCaseToDrafts(uploadCase, defaultAgency).find(d => d.docId === '6.1')!.draft;
    expect(uploadD61.body).toContain('รายละเอียดตามเอกสารแนบท้าย (แบบรูปรายการและเงื่อนไขการเช่าแนบท้าย)');
  });

  it('formats mayor/deputy-mayor titles as เทศมนตรี (never เทศบาล) across all generated drafts', () => {
    expect(formatMayorTitle('เทศบาลตำบลฉลอง')).toBe('นายกเทศมนตรีตำบลฉลอง');
    expect(formatMayorTitle('เทศบาลเมืองป่าตอง')).toBe('นายกเทศมนตรีเมืองป่าตอง');
    expect(formatMayorTitle('เทศบาลนครภูเก็ต')).toBe('นายกเทศมนตรีนครภูเก็ต');
    expect(formatMayorTitle('องค์การบริหารส่วนตำบลไม้ขาว')).toBe('นายกองค์การบริหารส่วนตำบลไม้ขาว');
    expect(formatMayorTitle('นายกเทศบาลตำบลฉลอง')).toBe('นายกเทศมนตรีตำบลฉลอง');
    expect(formatMayorTitle('รองนายกเทศบาลตำบลฉลอง')).toBe('รองนายกเทศมนตรีตำบลฉลอง');
    expect(fixMayorTitleText('เรียน นายกเทศบาลตำบลฉลอง ผ่าน รองนายกเทศบาลตำบลฉลอง')).toBe(
      'เรียน นายกเทศมนตรีตำบลฉลอง ผ่าน รองนายกเทศมนตรีตำบลฉลอง'
    );

    const drafts = mapProcurementCaseToDrafts(fixture(), defaultAgency);
    const d1 = drafts.find(d => d.docId === '1')!.draft;
    expect(d1.recipient).toBe('นายกเทศมนตรีตำบลฉลอง');
    for (const {draft} of drafts) {
      const serialized = JSON.stringify(draft);
      expect(serialized).not.toContain('นายกเทศบาล');
      expect(serialized).not.toContain('รองนายกเทศบาล');
    }
  });

  it('renders all 3+ TOR committee signatures on doc3 and doc4.1 when specAssignees has 3 or 4 members', () => {
    const over100k = fixture();
    over100k.items = [{id: 'big', description: 'ระบบคอมพิวเตอร์แม่ข่าย', quantity: 1, unit: 'ชุด', unitPrice: 120000}];
    over100k.inspectorMode = 'COMMITTEE_3';
    over100k.inspectors = [
      {fullName: 'นายตรวจ หนึ่ง', position: 'หัวหน้าฝ่าย', role: 'CHAIRPERSON'},
      {fullName: 'นางตรวจ สอง', position: 'นักวิชาการ', role: 'MEMBER'},
      {fullName: 'นายตรวจ สาม', position: 'เจ้าพนักงาน', role: 'MEMBER'},
    ];
    over100k.specAssignees = [
      {fullName: 'นายประธาน กำหนดสเปก', position: 'หัวหน้าฝ่ายบริหาร', role: 'CHAIRPERSON'},
      {fullName: 'นางกรรมการ สเปกสอง', position: 'นักวิชาการคอมพิวเตอร์', role: 'MEMBER'},
      {fullName: 'นายกรรมการ สเปกสาม', position: 'นายช่างไฟฟ้า', role: 'MEMBER'},
      {fullName: 'นางเลขา สเปกสี่', position: 'เจ้าพนักงานพัสดุ', role: 'MEMBER'},
    ];

    const drafts = mapProcurementCaseToDrafts(over100k, defaultAgency);
    const d3 = drafts.find(d => d.docId === '3')!.draft;
    const d41 = drafts.find(d => d.docId === '4.1')!.draft;

    expect(d3.body).toContain('บัดนี้คณะกรรมการได้จัดทำรายละเอียดคุณลักษณะเฉพาะ');
    expect(d3.signer).toContain('นายประธาน กำหนดสเปก');
    expect(d3.proposers).toHaveLength(3);
    expect(d3.proposers[2].name).toContain('นางเลขา สเปกสี่');
    expect(d3.proposers[2].position).toContain('กรรมการและเลขานุการ');

    expect(d41.signer).toContain('นายประธาน กำหนดสเปก');
    expect(d41.proposers).toHaveLength(3);
    expect(d41.proposers.map(p => p.name)).toEqual([
      'นางกรรมการ สเปกสอง',
      'นายกรรมการ สเปกสาม',
      'นางเลขา สเปกสี่',
    ]);
  });
});
