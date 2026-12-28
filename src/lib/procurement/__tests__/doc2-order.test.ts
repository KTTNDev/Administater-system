import {describe, expect, it} from 'vitest';
import {createDefaultCustomTable, findCustomTableTokens, serializeCustomTableToken} from '../../custom-table';
import {fixMayorTitleText, formatMayorTitle} from '../../mayor-title';
import {formatOfficialPosition, formatPersonPosition} from '../../official-position';
import {computeProcurementColWidths, documentHtml} from '../../render-document';
import {DOC1_REGULATION_PRESETS} from '../templates/docs/doc01-approve-principle';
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
    expect(d3.body).toContain('ตามรายละเอียดคุณลักษณะเฉพาะ (TOR) ที่แนบมาพร้อมนี้');
    expect(d3.appendixPages).toHaveLength(0);
    expect(d61.body).toContain('๒.๑');
    expect(d7.body).toContain('| ครุภัณฑ์คอมพิวเตอร์ จำนวน ๓ รายการ |');
    expect(d7.body).not.toContain('เครื่องคอมพิวเตอร์ All In One');
    expect(d8.body).toContain('เครื่องสำรองไฟฟ้า');
    expect(d13.body).not.toContain('โดยมีรายละเอียดดังนี้');
    expect(d13.body).not.toContain('รายการที่ ๑');
    expect(d13.body).toContain('๖๐,๔๐๐.๐๐');

    const tableCase = structuredClone(base);
    tableCase.itemDetailScope = 'ALL_ITEMS';
    tableCase.itemListStyle = 'TABLE';
    const tableDrafts = mapProcurementCaseToDrafts(tableCase, defaultAgency);
    const t1 = tableDrafts.find(d => d.docId === '1')!.draft;
    const t13 = tableDrafts.find(d => d.docId === '13')!.draft;
    expect(t1.body).toContain('| ลำดับ | รายการ | จำนวน | หน่วย | ราคา/หน่วย | เป็นเงิน (บาท) |');
    expect(t13.body).not.toContain('| ลำดับ | รายการ |');
    expect(t13.body).not.toContain('โดยมีรายละเอียดดังนี้');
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
    expect(d41.appendixPages[0]?.body).toContain('เครื่องคอมพิวเตอร์ All In One');
    expect(d41.appendixPages[0]?.body).toContain('หน่วยความจำหลัก (RAM)');
    expect(d61.body).toContain('รายละเอียดตามเอกสารแนบท้าย');
    expect(d61.appendixPages[0]?.body).toContain('เครื่องสำรองไฟฟ้า');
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

    const dummyAssets = {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''};
    const d3Html = documentHtml(d3, dummyAssets);
    expect(d3Html).toContain('spec-committee-signatures');
    expect(d3Html).toContain('นายประธาน กำหนดสเปก');
    expect(d3Html).toContain('นางกรรมการ สเปกสอง');
    expect(d3Html).toContain('นายกรรมการ สเปกสาม');
    expect(d3Html).toContain('นางเลขา สเปกสี่');
    expect(d3Html).toContain('กรรมการและเลขานุการ');
    expect(d3Html).toContain('หัวหน้าฝ่ายบริหาร');
    expect(d3Html).toContain('เจ้าพนักงานพัสดุ');

    const d41Html = documentHtml(d41, dummyAssets);
    expect(d41Html).toContain('tor-page-footer');
    expect(d41Html).toContain('นายประธาน กำหนดสเปก');
    expect(d41Html).toContain('นางเลขา สเปกสี่');
    expect(d41Html).not.toContain('หัวหน้าฝ่ายบริหาร');
    expect(d41Html).not.toContain('เจ้าพนักงานพัสดุ');
  });

  it('supports doc1Config extraFacts, regulations, W119 proposal, Core opinions, and Core attachment table token', () => {
    const customCase = fixture();
    const tableToken = serializeCustomTableToken(createDefaultCustomTable(3, 5));
    customCase.doc1Config = {
      factsIntro: 'ได้จัดโครงการพัฒนาศักยภาพเยาวชน ในวันที่ 12 - 13 ธันวาคม 2569 ณ บีทีซี สเปซ จึง',
      factsClosing: 'เพื่อเป็นค่าใช้จ่ายในการจัดโครงการดังกล่าวให้เป็นไปตามวัตถุประสงค์ต่อไป',
      extraFacts: 'ทั้งนี้ ได้รับอนุมัติโครงการเรียบร้อยแล้ว',
      regulations: [DOC1_REGULATION_PRESETS[0], DOC1_REGULATION_PRESETS[1], DOC1_REGULATION_PRESETS[2]],
      includeW119Proposal: true,
      showApprovalOpinions: true,
      enableAttachmentTable: true,
      attachmentTitle: 'รายละเอียดแนบท้ายค่าใช้จ่าย',
      attachmentSubtitle: 'โครงการส่งเสริมพัฒนาศักยภาพเด็กและเยาวชน',
      attachmentTableBody: tableToken,
      attachmentNote: 'หมายเหตุ : ทุกรายการสามารถถัวเฉลี่ยกันได้ตามความเป็นจริง',
    };

    const drafts = mapProcurementCaseToDrafts(customCase, defaultAgency);
    const d1 = drafts.find(d => d.docId === '1')!.draft;

    expect(d1.body).toContain(
      'เนื่องจาก กองสวัสดิการสังคม ได้จัดโครงการพัฒนาศักยภาพเยาวชน ในวันที่ ๑๒ - ๑๓ ธันวาคม ๒๕๖๙ ณ บีทีซี สเปซ จึง มีความจำเป็นต้องซื้อวัสดุสำนักงาน จำนวน ๒ รายการ เพื่อเป็นค่าใช้จ่ายในการจัดโครงการดังกล่าวให้เป็นไปตามวัตถุประสงค์ต่อไป ตามรายละเอียดที่แนบมาพร้อมนี้',
    );
    expect(d1.body).not.toContain('เพื่อใช้ในการปฏิบัติงานราชการภายในสำนักงานกองสวัสดิการสังคม');
    expect(d1.body).toContain('ทั้งนี้ ได้รับอนุมัติโครงการเรียบร้อยแล้ว');
    expect(d1.body).toContain('๑. ระเบียบกระทรวงการคลัง');
    expect(d1.body).toContain('๒. ระเบียบกระทรวงมหาดไทย');
    expect(d1.body).toContain('๓. หนังสือคณะกรรมการวินิจฉัย');
    expect(d1.body).toContain('กรณีใช้ระเบียบรายงานเกี่ยวกับค่าใช้จ่ายในการบริหารงานของหน่วยงานของรัฐ');

    // Attachment table is mapped to Core appendixPages (separate page after signatures & opinions)
    expect(d1.appendixPages).toHaveLength(1);
    expect(d1.appendixPages[0].title).toBe('รายละเอียดแนบท้ายค่าใช้จ่าย');
    expect(d1.appendixPages[0].body).toContain('หมายเหตุ : ทุกรายการสามารถถัวเฉลี่ยกันได้ตามความเป็นจริง');

    // Custom table JSON token must remain valid JSON (not corrupted by Thai digit conversion)
    const parsedTables = findCustomTableTokens(d1.appendixPages[0].body);
    expect(parsedTables).toHaveLength(1);
    expect(parsedTables[0].table.rows).toHaveLength(3);

    // Core opinions chain populated from signatories with official นายกเทศมนตรี title
    expect(d1.opinions).toHaveLength(3);
    expect(d1.opinions[0].title).toBe('ความเห็นของหัวหน้าเจ้าหน้าที่');
    expect(d1.opinions[1].title).toBe('ความเห็นของปลัดเทศบาล');
    expect(d1.opinions[2].title).toBe('ความเห็นของนายกเทศมนตรีตำบลฉลอง');

    // Verify end-to-end Core HTML rendering (A4 Preview / PDF / Word source)
    const html = documentHtml(d1, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(html).toContain('ความเห็นของหัวหน้าเจ้าหน้าที่');
    expect(html).toContain('ความเห็นของปลัดเทศบาล');
    expect(html).toContain('ความเห็นของนายกเทศมนตรีตำบลฉลอง');
    expect(html).toContain('class="appendix-page-start"');
    expect(html).toContain('รายละเอียดแนบท้ายค่าใช้จ่าย');
    expect(html).toContain('custom-table');
    expect(html).not.toContain('[[TABLE:');
    // Opinions appear BEFORE the appendix attachment page in HTML body
    expect(html.indexOf('ความเห็นของนายกเทศมนตรีตำบลฉลอง')).toBeLessThan(html.indexOf('<h1 class="appendix-page-start">'));
  });

  it('supports LUMP_SUM line items with direct total (no unit price) across calculations and documents', () => {
    const rentCase = fixture();
    rentCase.procurementType = 'RENT';
    rentCase.itemDetailScope = 'ALL_ITEMS';
    rentCase.itemListStyle = 'TABLE';
    rentCase.items = [
      {
        id: 'lump-1',
        description: 'คอมพิวเตอร์พร้อมอุปกรณ์',
        quantity: 3,
        unit: 'เครื่อง',
        unitPrice: 0,
        pricingMode: 'LUMP_SUM',
        lumpSumTotal: 60000,
      },
    ];

    const drafts = mapProcurementCaseToDrafts(rentCase, defaultAgency);
    const d1 = drafts.find(d => d.docId === '1')!.draft;
    const d10 = drafts.find(d => d.docId === '10')!.draft;

    expect(d1.body).toContain('๖๐,๐๐๐.๐๐');
    expect(d1.body).toContain('| - | ๖๐,๐๐๐.๐๐ |');
    expect(d10.body).toContain('๖๐,๐๐๐.๐๐');
    expect(d10.body).toContain('| ๓ | เครื่อง | ๒๐,๐๐๐.๐๐ | ๖๐,๐๐๐.๐๐ |');

    // Content-aware column widths shrink narrow columns (ลำดับ, จำนวน, หน่วย, ราคา/หน่วย = -) and expand รายการ
    const lumpWidths = computeProcurementColWidths(
      ['ลำดับ', 'รายการ', 'จำนวน', 'หน่วย', 'ราคา/หน่วย', 'เป็นเงิน (บาท)'],
      [['๑', 'คอมพิวเตอร์พร้อมอุปกรณ์ครบชุดสำหรับงานฝึกอบรม', '๓', 'เครื่อง', '-', '๖๐,๐๐๐.๐๐']],
    )!;
    expect(lumpWidths.reduce((a, b) => a + b, 0)).toBe(100);
    expect(lumpWidths[0]).toBeLessThanOrEqual(9); // ลำดับ (fits header on 1 line)
    expect(lumpWidths[4]).toBe(11); // ราคา/หน่วย is '-' so squeezed tight
    expect(lumpWidths[1]).toBeGreaterThanOrEqual(45); // รายการ gets generous width

    const torWidths = computeProcurementColWidths(
      ['ลำดับ', 'รายละเอียด', 'จำนวน', 'หน่วย'],
      [['๑', 'เช่าห้องอบรมและฝึกปฏิบัติทำ workshop จำนวน ๓ ห้อง', '๓', 'ห้อง']],
    )!;
    expect(torWidths.reduce((a, b) => a + b, 0)).toBe(100);
    expect(torWidths[1]).toBeGreaterThanOrEqual(72); // รายละเอียด gets ~74%
  });

  it('renders subItems as sub-rows under the same item number across tables and PO without changing itemCount', () => {
    const subCase = fixture();
    subCase.procurementType = 'RENT';
    subCase.itemDetailScope = 'ALL_ITEMS';
    subCase.itemListStyle = 'TABLE';
    subCase.items = [
      {
        id: 'band-1',
        description: 'เครื่องดนตรีพร้อมอุปกรณ์ ราคาเหมารวม 2 วัน',
        quantity: 2,
        unit: 'วัน',
        unitPrice: 30000,
        subItems: ['กลองชุด 2 ชุด', '  พร้อมฉาบและขาตั้งครบชุด', 'กีต้าร์ไฟฟ้า 1 ตัว', 'เบส 1 ตัว'],
      },
    ];

    const drafts = mapProcurementCaseToDrafts(subCase, defaultAgency);
    const d1 = drafts.find(d => d.docId === '1')!.draft;
    const d41 = drafts.find(d => d.docId === '4.1')!.draft;
    const d10 = drafts.find(d => d.docId === '10')!.draft;

    expect(d1.body).toContain('จำนวน ๑ รายการ');
    // With subItems present and itemsPlacement='AUTO', Doc 1 auto-attaches the table to appendixPages
    expect(d1.body).toContain('ตามรายละเอียดที่แนบมาพร้อมนี้');
    expect(d1.appendixPages[0]?.body).toContain(`|  | - กลองชุด ๒ ชุด<br>\u00A0\u00A0\u00A0\u00A0- พร้อมฉาบและขาตั้งครบชุด |  |  |  |  |`);
    expect(d1.appendixPages[0]?.body).toContain('|  | - กีต้าร์ไฟฟ้า ๑ ตัว |  |  |  |  |');

    // Explicit INLINE override puts the table directly in Doc 1 facts body
    const inlineSubCase = structuredClone(subCase);
    inlineSubCase.doc1Config = {itemsPlacement: 'INLINE'};
    const d1Inline = mapProcurementCaseToDrafts(inlineSubCase, defaultAgency).find(d => d.docId === '1')!.draft;
    expect(d1Inline.body).toContain(`|  | - กลองชุด ๒ ชุด<br>\u00A0\u00A0\u00A0\u00A0- พร้อมฉาบและขาตั้งครบชุด |  |  |  |  |`);
    expect(d1Inline.appendixPages).toHaveLength(0);
    expect(d41.body).toContain(`|  | - กลองชุด ๒ ชุด<br>\u00A0\u00A0\u00A0\u00A0- พร้อมฉาบและขาตั้งครบชุด |  |  |`);
    expect(d10.body).toContain('| ๑ | วัสดุสำนักงาน จำนวน ๑ รายการ | ๒ | วัน | ๓๐,๐๐๐.๐๐ | ๖๐,๐๐๐.๐๐ |');

    // Non-divisible shared qty/unit falls back to '-' for unit price
    const oddCase = structuredClone(subCase);
    oddCase.items = [
      {id: 'odd-1', description: 'ห้องอบรม', quantity: 3, unit: 'วัน', pricingMode: 'LUMP_SUM', unitPrice: 0, lumpSumTotal: 50000},
      {id: 'odd-2', description: 'ห้องประชุม', quantity: 3, unit: 'วัน', pricingMode: 'LUMP_SUM', unitPrice: 0, lumpSumTotal: 50000},
    ];
    const oddD10 = mapProcurementCaseToDrafts(oddCase, defaultAgency).find(d => d.docId === '10')!.draft;
    expect(oddD10.body).toContain('| ๓ | วัน | - | ๑๐๐,๐๐๐.๐๐ |');

    // Custom deliveryLocation overrides agency.deliveryAddressFull in Doc 4.1 (TOR) and Doc 10 (PO)
    oddCase.deliveryLocation = 'ณ สำนักงาน บริษัท บีทีซี สเปซ จำกัด เลขที่ 5/15 หมู่ 8 ต.ฉลอง';
    const customLocDrafts = mapProcurementCaseToDrafts(oddCase, defaultAgency);
    expect(customLocDrafts.find(d => d.docId === '4.1')!.draft.body).toContain('ณ สำนักงาน บริษัท บีทีซี สเปซ จำกัด เลขที่ ๕/๑๕ หมู่ ๘ ต.ฉลอง');
    expect(customLocDrafts.find(d => d.docId === '10')!.draft.body).toContain('สถานที่ส่งมอบ ณ สำนักงาน บริษัท บีทีซี สเปซ จำกัด เลขที่ ๕/๑๕ หมู่ ๘ ต.ฉลอง');

    // Per-document item display overrides: global COUNT_ONLY, Doc 1 = TABLE, Doc 2 = NUMBERED, Doc 13 = INHERIT (COUNT_ONLY)
    const perDocCase = fixture();
    perDocCase.itemDetailScope = 'COUNT_ONLY';
    perDocCase.itemListStyle = 'NUMBERED';
    perDocCase.docItemDisplayOverrides = {
      '1': 'ALL_ITEMS_TABLE',
      '2': 'ALL_ITEMS_NUMBERED',
    };
    const perDocDrafts = mapProcurementCaseToDrafts(perDocCase, defaultAgency);
    const pd1 = perDocDrafts.find(d => d.docId === '1')!.draft;
    const pd2 = perDocDrafts.find(d => d.docId === '2')!.draft;
    const pd13 = perDocDrafts.find(d => d.docId === '13')!.draft;
    expect(pd1.body).toContain('| ลำดับ | รายการ | จำนวน | หน่วย | ราคา/หน่วย | เป็นเงิน (บาท) |');
    expect(pd2.body).toContain('รายการที่ ๑');
    expect(pd13.body).not.toContain('รายการที่ ๑');
    expect(pd13.body).not.toContain('| ลำดับ | รายการ |');

    // Acting position normalization (ปฏิบัติราชการแทน & รักษาราชการแทน) always produces clean 2 lines
    expect(formatOfficialPosition('รองปลัดเทศบาล\nปฏิบัติราชการแทน\nปลัดเทศบาลตำบลฉลอง')).toBe('รองปลัดเทศบาล ปฏิบัติราชการแทน\nปลัดเทศบาลตำบลฉลอง');
    expect(formatOfficialPosition('รองปลัดเทศบาล ปฏิบัติราชการแทน ปลัดเทศบาลตำบลฉลอง')).toBe('รองปลัดเทศบาล ปฏิบัติราชการแทน\nปลัดเทศบาลตำบลฉลอง');
    expect(formatOfficialPosition('รองนายกเทศมนตรี\nรักษาราชการแทน\nนายกเทศมนตรีตำบลฉลอง')).toBe('รองนายกเทศมนตรี รักษาราชการแทน\nนายกเทศมนตรีตำบลฉลอง');
    expect(formatOfficialPosition('รองนายกเทศมนตรี\nนายกเทศมนตรีตำบลฉลอง')).toBe('รองนายกเทศมนตรี ปฏิบัติราชการแทน\nนายกเทศมนตรีตำบลฉลอง');
    expect(formatOfficialPosition('ผู้อำนวยการกองสวัสดิการสังคม\nเทศบาลตำบลฉลอง')).toBe('ผู้อำนวยการกองสวัสดิการสังคม\nเทศบาลตำบลฉลอง');
    expect(formatPersonPosition({position: 'รองปลัดเทศบาล', actingLine: 'ปฏิบัติราชการแทน', actingTarget: 'ปลัดเทศบาลตำบลฉลอง'})).toBe('รองปลัดเทศบาล ปฏิบัติราชการแทน\nปลัดเทศบาลตำบลฉลอง');
    expect(formatPersonPosition({position: 'รองนายกเทศมนตรี', actingLine: '', actingTarget: 'นายกเทศมนตรีตำบลฉลอง'})).toBe('รองนายกเทศมนตรี ปฏิบัติราชการแทน\nนายกเทศมนตรีตำบลฉลอง');
    expect(formatPersonPosition({position: 'ผู้อำนวยการกองสวัสดิการสังคม'})).toBe('ผู้อำนวยการกองสวัสดิการสังคม');

    // Order & Announcement render official-order-doc and issued-official classes
    const ordHtml = documentHtml(perDocDrafts.find(d => d.docId === '6.2')!.draft, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    const annHtml = documentHtml(perDocDrafts.find(d => d.docId === '8')!.draft, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(ordHtml).toContain('official-order-doc');
    expect(ordHtml).toContain('issued issued-official');
    expect(annHtml).toContain('official-order-doc');
    expect(annHtml).toContain('issued issued-official');

    // Doc 6.1 auto-attaches when subItems are present even with 1 main item
    const d61 = drafts.find(d => d.docId === '6.1')!.draft;
    expect(d61.body).toContain('รายละเอียดตามที่แนบ');
    expect(d61.appendixPages[0]?.body).toContain(`|  | - กลองชุด ๒ ชุด<br>\u00A0\u00A0\u00A0\u00A0- พร้อมฉาบและขาตั้งครบชุด |`);

    // Closing lead "จึงเรียนมาเพื่อ..." gets Before 6pt class (.closing-lead)
    const d1Html = documentHtml(d1, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(d1Html).toContain('closing-lead');
    expect(d1Html).toContain('.closing-lead{margin-top:6pt!important}');
  });

  it('excludes items table from Doc 2 ORDER by default and includes it only when includeItemsInOrder is enabled', () => {
    const orderCase = fixture();
    orderCase.itemDetailScope = 'ALL_ITEMS';
    orderCase.itemListStyle = 'TABLE';
    orderCase.docs.doc2_assignSpec = {runningNo: '42', date: '2026-11-13', docFormat: 'ORDER', yearBE: 2570};

    const orderDefault = mapProcurementCaseToDrafts(orderCase, defaultAgency).find(d => d.docId === '2')!.draft;
    expect(orderDefault.body).not.toContain('| ลำดับ |');

    orderCase.docs.doc2_assignSpec.includeItemsInOrder = true;
    const orderWithTable = mapProcurementCaseToDrafts(orderCase, defaultAgency).find(d => d.docId === '2')!.draft;
    expect(orderWithTable.body).toContain('| ลำดับ |');
  });

  it('generates Doc 11.1 with all 3 committee signers and inspection checklist cover from TOR table with in-system checkmarks and every-page committee signatures', () => {
    const c = fixture();
    c.inspectorMode = 'COMMITTEE_3';
    c.inspectors = [
      {fullName: 'นางสาวอมรรัตน์ บูรณะเจริญวิทย์', position: 'หัวหน้าฝ่ายสังคมสงเคราะห์', role: 'CHAIRPERSON'},
      {fullName: 'นางอรวรรณ สุขเลี้ยง', position: 'หัวหน้าฝ่ายพัฒนาชุมชน', role: 'MEMBER'},
      {fullName: 'นายปฐมพงษ์ ไกรสันติ', position: 'นักพัฒนาชุมชนปฏิบัติการ', role: 'MEMBER'},
    ];
    c.items[0].subItems = ['กลองชุด 2 ชุด', '  พร้อมฉาบและขาตั้ง'];
    c.inspectionResult.itemChecks = {'item-0': true, 'item-0-sub-0': false};

    const allDrafts = mapProcurementCaseToDrafts(c, defaultAgency);
    const d111 = allDrafts.find(d => d.docId === '11.1')!.draft;
    const d112 = allDrafts.find(d => d.docId === '11.2')!.draft;
    expect(d112.appendixPages).toHaveLength(0);
    expect(d111.signer).toContain('อมรรัตน์');
    expect(d111.proposers).toHaveLength(2);
    expect(d111.proposers[0].name).toContain('อรวรรณ');
    expect(d111.proposers[1].name).toContain('ปฐมพงษ์');
    expect(d111.appendixPages).toHaveLength(1);
    expect(d111.appendixPages[0].title).toContain('ใบปะหน้าตรวจรับพัสดุ');
    expect(d111.appendixPages[0].body).toContain('| ลำดับ | รายละเอียด | จำนวน | หน่วย | ผลการตรวจรับ |');
    expect(d111.appendixPages[0].body).toContain('☑ ครบถ้วน');
    expect(d111.appendixPages[0].body).toContain('☐ ไม่ครบ');

    const html = documentHtml(d111, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(html).toContain('procurement-insp-checklist');
    expect(html).toContain('procurement-inspection-checklist');
    expect(html).toContain('spec-committee-signatures');
    expect(html).toContain('tor-page-footer');
    expect(html).toContain('ประธานกรรมการ');

    c.inspectionResult.includeChecklistCover = false;
    const d111NoCover = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '11.1')!.draft;
    expect(d111NoCover.appendixPages).toHaveLength(0);
  });

  it('supports selectable authority opinion blocks on Doc 6.1 (รายงานขอซื้อ/ขอจ้าง) enabled by default', () => {
    const c = fixture();
    const d61Default = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '6.1')!.draft;
    expect(d61Default.opinions).toHaveLength(3);

    c.doc61Opinions = {enabled: false};
    const d61Disabled = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '6.1')!.draft;
    expect(d61Disabled.opinions).toHaveLength(0);

    c.doc61Opinions = {enabled: true, showDirector: true, showClerk: false, showMayor: true};
    const d61Enabled = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '6.1')!.draft;
    expect(d61Enabled.opinions).toHaveLength(2);
    expect(d61Enabled.opinions[0].title).toBe('ความเห็นของหัวหน้าเจ้าหน้าที่');
    expect(d61Enabled.opinions[1].title).toContain('นายกเทศมนตรี');

    const html = documentHtml(d61Enabled, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(html).toContain('opinion procurement-opinion');
    expect(html).toContain('ความเห็นของหัวหน้าเจ้าหน้าที่');
    expect(html).not.toContain('ความเห็นของปลัดเทศบาล');

    // pageFit preset keeps 16pt font and adjusts only regulation-safe bottom margin, spacing, and sign-space
    const fit1Draft = {...d61Enabled, pageFit: {preset: 'fit1' as const, lineHeight: 0.93, marginBottomMm: 10, signSpaceLh: 2.0, paragraphGapPt: 2}};
    const fit1Html = documentHtml(fit1Draft, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(fit1Html).toContain('font-size:16pt');
    expect(fit1Html).toContain('padding:25mm 20mm 10mm 30mm');
    expect(fit1Html).toContain('height:2lh!important');

    // Sub-item quantity, unit, unitPrice and total render in TOR 4-col, Checklist 5-col, and Priced 6-col tables
    c.itemDetailScope = 'ALL_ITEMS';
    c.itemListStyle = 'TABLE';
    c.items[0].subItems = ['กลองชุด', '  พร้อมฉาบ'];
    c.items[0].subItemDetails = [{quantity: 2, unit: 'ชุด', unitPrice: 15000, total: 30000}, null];
    const subDrafts = mapProcurementCaseToDrafts(c, defaultAgency);
    const d41Sub = subDrafts.find(d => d.docId === '4.1')!.draft;
    const d61Sub = subDrafts.find(d => d.docId === '6.1')!.draft;
    expect(d41Sub.body).toContain('|  | - กลองชุด<br>\u00A0\u00A0\u00A0\u00A0- พร้อมฉาบ | ๒ | ชุด |');
    expect(d61Sub.appendixPages[0]?.body).toContain('| ๒ | ชุด | ๑๕,๐๐๐.๐๐ | ๓๐,๐๐๐.๐๐ |');

    // Doc 11.2 includes vendor, project + division, clauses 1-3, disbursement amount, and e-GP/LAAS footnote after signatures
    c.docs.egpProjectNo = '69119312350';
    c.docs.laasContractNo = '691114315012';
    c.docs.inspectionControlNo = '6911A1445535';
    const d112Full = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '11.2')!.draft;
    expect(d112Full.body).toContain(`กับ ${c.vendor.shopName}`);
    expect(d112Full.body).toContain('สำหรับโครงการ');
    expect(d112Full.body).toContain('โดยวิธีเฉพาะเจาะจง');
    expect(d112Full.body).toContain('๑. ผลการตรวจรับ');
    expect(d112Full.body).toContain('๒. ค่าปรับ');
    expect(d112Full.body).toContain('๓. การเบิกจ่ายเงิน');
    expect(d112Full.body).toContain('เบิกจ่ายเงิน เป็นจำนวนเงินทั้งสิ้น');
    expect(d112Full.body).toContain('หมายเหตุ : เลขที่โครงการ ๖๙๑๑๙๓๑๒๓๕๐');
    const d112Html = documentHtml(d112Full, {regular: '', bold: '', garuda: '', routingStamp: '', copyMark: ''});
    expect(d112Html).toContain('inspection-footnote');
    expect(d112Html.indexOf('inspection-footnote')).toBeGreaterThan(d112Html.indexOf('inspection-signatures'));

    // Doc 4.1 renders custom torExtraConditions as 4.2.3, 4.2.4, ...
    c.torExtraConditions = [
      'พัสดุที่ส่งมอบต้องเป็นของใหม่ไม่เคยใช้งานมาก่อน',
      '4.2.4 ผู้ขายต้องรับประกันอะไหล่และค่าแรงตลอดอายุรับประกัน',
    ];
    const d41Extra = mapProcurementCaseToDrafts(c, defaultAgency).find(d => d.docId === '4.1')!.draft;
    expect(d41Extra.body).toContain('๔.๒.๓ พัสดุที่ส่งมอบต้องเป็นของใหม่ไม่เคยใช้งานมาก่อน');
    expect(d41Extra.body).toContain('๔.๒.๔ ผู้ขายต้องรับประกันอะไหล่และค่าแรงตลอดอายุรับประกัน');
    expect(d41Extra.body).not.toContain('๔.๒.๔ ๔.๒.๔');
  });
});
