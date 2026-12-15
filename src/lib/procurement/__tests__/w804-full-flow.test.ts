import {describe, expect, it} from 'vitest';
import {mapCircularCaseToCoreDrafts} from '../circulars/core-mapper';
import {CircularCaseInputSchema, computeCircularAmounts} from '../circulars/schema';
import {validateCircularCase} from '../circulars/validator';
import type {AgencyConfig} from '../types';

const SAMPLE_AGENCY: AgencyConfig = {
  municipalityName: 'เทศบาลตำบลฉลอง',
  officeTitle: 'สำนักงานเทศบาลตำบลฉลอง',
  divisionName: 'กองสวัสดิการสังคม',
  sectionName: 'งานธุรการ',
  subDepartmentFooter: 'งานธุรการ กองสวัสดิการสังคม',
  phoneDisplay: '0-7638-3775 ต่อ 27, 31',
  phoneShort: '0 7638 3775',
  fax: '0 7638 3776',
  externalAddressLine: 'สำนักงานเทศบาลตำบลฉลอง ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83130',
  deliveryAddressFull: 'กองสวัสดิการสังคม เทศบาลตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต',
  poAgencyAddress: 'ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต 83130',
  codes: {
    internalMemoPrefix: 'ภก 52906',
    externalLetterPrefix: 'ภก 52906',
    poPrefix: 'คช.',
  },
};

describe('W804 Full 7-Doc Advance Loan Flow (FIRST LIGHT BAND CAMP 2026)', () => {
  const caseInput = CircularCaseInputSchema.parse({
    id: 'test-first-light-w804',
    circularType: 'W804',
    actionKind: 'BUY',
    paymentMode: 'ADVANCE_LOAN',
    expenseItemCode: 'W804_04',
    title: 'วัสดุอุปกรณ์สำหรับใช้งานในพิธีเปิด โครงการส่งเสริมพัฒนาศักยภาพวงดนตรีเยาวชน สู่เวทีจริง FIRST LIGHT BAND CAMP 2026',
    purposeText:
      'โครงการส่งเสริมพัฒนาศักยภาพวงดนตรีเยาวชน สู่เวทีจริง FIRST LIGHT BAND CAMP 2026',
    projectFullName: 'โครงการส่งเสริมศักยภาพเด็กและเยาวชนตำบลฉลอง',
    eventScheduleText:
      'ในวันเสาร์ที่ 12 ธันวาคม และวันอาทิตย์ที่ 13 ธันวาคม 2569 ณ บีทีซี สเปซ หมู่ที่ 8 ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต',
    tableHeadingLabel: 'ค่าใช้จ่ายสำหรับพิธีเปิด',
    torObjectives: [
      'เพื่อให้เกียรติประธานในพิธีและแขกผู้มีเกียรติที่เข้าร่วมโครงการ ได้มีการประดับช่อดอกไม้ติดหน้าอก ตามจุดประสงค์ของโครงการ ครบถ้วนและเพียงพอสำหรับผู้มีเกียรติทุกท่าน',
      'เพื่อใช้ในการประดับตกแต่งสถานที่จัดงาน สำหรับโครงการ ให้เป็นไปด้วยความเรียบร้อยและสวยงาม',
    ],
    assignedOfficerName: 'นายปฐมพงษ์ ไกรสันติ',
    assignedOfficerPosition: 'นักพัฒนาชุมชนปฏิบัติการ',
    borrowerName: 'นางสาวอมรรัตน์ บูรณะเจริญวิทย์',
    borrowerPosition: 'หัวหน้าฝ่ายสังคมสงเคราะห์',
    budgetLine: {
      id: 'bl-youth-2570',
      fiscalYearBE: 2570,
      planName: 'แผนงานสังคมสงเคราะห์',
      workName: 'งานสวัสดิการสังคมและสังคมสงเคราะห์',
      categoryGroup: 'งบดำเนินการ ค่าใช้สอย',
      categoryType: 'ประเภทรายจ่ายเกี่ยวเนื่องกับการปฏิบัติราชการที่ไม่เข้าลักษณะรายจ่ายงบรายจ่ายอื่นๆ',
      allocatedAmount: 100000,
      transferInAmount: 350000,
      transferOutAmount: 0,
    },
    budgetSpentBefore: 278800,
    items: [
      {
        id: 'item-1',
        description: 'ค่าช่อดอกไม้ติดหน้าอกสำหรับประธานในพิธีและแขกผู้มีเกียรติ',
        quantity: 30,
        unit: 'ช่อ',
        unitPrice: 50,
      },
      {
        id: 'item-2',
        description: 'ดอกไม้ประดับตกแต่งสถานที่จัดงาน',
        quantity: 1,
        unit: 'ชุด',
        unitPrice: 1000,
      },
    ],
    vendor: {
      id: 'v-local',
      shopName: 'ร้านค้าในพื้นที่ตำบลฉลอง',
      contactPersonName: '',
      contactPersonTitle: 'ผู้จัดการ',
      businessTypeTag: 'ขายปลีก',
      address: 'ตำบลฉลอง อำเภอเมืองภูเก็ต จังหวัดภูเก็ต',
      phone: '',
      taxId: '',
      isVatRegistered: false,
      isSmeRegistered: false,
    },
    dates: {
      beforeApprovalNo: '1528',
      beforeApprovalDate: '2026-11-30',
      orderNo: '2409/2569',
      orderDate: '2026-11-30',
      purchaseReportNo: '1530',
      purchaseReportDate: '2026-12-01',
      loanRequestNo: '1563',
      loanRequestDate: '2026-12-04',
      loanContractNo: 'B00019/70',
      loanVoucherNo: 'ย.92/70',
      loanClearanceDays: 15,
      executionDate: '2026-12-12',
      receiptNo: '',
      receiptDate: '2026-12-12',
      afterReportNo: '',
      afterReportDate: '2026-12-14',
      disbursementNo: '',
      disbursementDate: '2026-12-14',
    },
    signatories: {
      procurementOfficer: {
        id: 'p-officer',
        fullName: 'นายกิตตินันท์ พลรบ',
        position: 'เจ้าพนักงานธุรการปฏิบัติงาน',
      },
      divisionDirector: {
        id: 'p-director',
        fullName: 'นางกุลวดี ส่งแสง',
        position: 'ผู้อำนวยการกองสวัสดิการสังคม',
      },
      municipalClerk: {
        id: 'p-clerk',
        fullName: 'นายชัยณิวัฒน์ สายสุวรรณ์',
        position: 'รองปลัดเทศบาล',
        actingLine: 'ปฏิบัติราชการแทน',
        actingTarget: 'ปลัดเทศบาลตำบลฉลอง',
      },
      mayor: {
        id: 'p-mayor',
        fullName: 'นายชัยรัตน์ ตันทวีวงศ์',
        position: 'รองนายกเทศมนตรี',
        actingLine: 'ปฏิบัติราชการแทน',
        actingTarget: 'นายกเทศมนตรีตำบลฉลอง',
      },
    },
    checkedEvidenceIds: [],
    attachments: [],
    note: '',
  });

  it('passes compliance validation and computes exact budget remaining (171,200 -> 168,700)', () => {
    const amounts = computeCircularAmounts(caseInput);
    expect(amounts.grandTotal).toBe(2500);
    expect(amounts.budgetAvailable).toBe(450000);
    expect(amounts.budgetRemainingBefore).toBe(171200);
    expect(amounts.budgetRemainingAfter).toBe(168700);

    const summary = validateCircularCase(caseInput);
    expect(summary.eligible).toBe(true);
    expect(summary.deadlines.workingDaysUsedForReport).toBe(1);
    expect(summary.activeChecklist.some(i => i.id === 'w804-ext-loan-voucher')).toBe(true);
    expect(summary.activeChecklist.some(i => i.id === 'w804-ext-loan-ap')).toBe(true);
    expect(summary.activeChecklist.some(i => i.id === 'w804-ext-loan-contract')).toBe(true);
  });

  it('generates all 7 Core drafts with separate buyer (assignedOfficer) and borrower', () => {
    const drafts = mapCircularCaseToCoreDrafts(caseInput, SAMPLE_AGENCY);
    expect(drafts.map(d => d.docId)).toEqual([
      'C804-1',
      'C804-ORDER',
      'C804-TOR',
      'C804-REQ',
      'C804-LOAN',
      'C804-2',
      'C804-3',
    ]);

    const byId = new Map(drafts.map(d => [d.docId, d.draft]));

    // Every internal memo must address นายกเทศมนตรีตำบลฉลอง (actingTarget), NOT รองนายกเทศมนตรี!
    for (const id of ['C804-1', 'C804-REQ', 'C804-LOAN', 'C804-2', 'C804-3'] as const) {
      expect(byId.get(id)?.recipient).toBe('นายกเทศมนตรีตำบลฉลอง');
    }

    // C804-1: Approval memo with 4-col table & 4 consideration items
    expect(byId.get('C804-1')?.number).toBe('ภก ๕๒๙๐๖/๑๕๒๘');
    expect(byId.get('C804-1')?.facts).toContain('[[TABLE:');
    expect(byId.get('C804-1')?.consideration).toContain('๔.อนุมัติมอบหมายให้ผู้รับผิดชอบจัดซื้อพัสดุตาม ว ๘๐๔');

    // C804-ORDER: Appointment order naming buyer
    expect(byId.get('C804-ORDER')?.type).toBe('order');
    expect(byId.get('C804-ORDER')?.number).toBe('๒๔๐๙/๒๕๖๙');
    expect(byId.get('C804-ORDER')?.body).toContain('นายปฐมพงษ์ ไกรสันติ');

    // C804-TOR: 5-section TOR signed by buyer
    expect(byId.get('C804-TOR')?.type).toBe('other');
    expect(byId.get('C804-TOR')?.signer).toBe('นายปฐมพงษ์ ไกรสันติ');
    expect(byId.get('C804-TOR')?.body).toContain('## ๕. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ');

    // C804-REQ: Purchase report citing buyer
    expect(byId.get('C804-REQ')?.number).toBe('ภก ๕๒๙๐๖/๑๕๓๐');
    expect(byId.get('C804-REQ')?.body).toContain('นายปฐมพงษ์ ไกรสันติ');

    // C804-LOAN: Advance loan memo citing BORROWER (distinct from buyer!) & signed by director
    expect(byId.get('C804-LOAN')?.number).toBe('ภก ๕๒๙๐๖/๑๕๖๓');
    expect(byId.get('C804-LOAN')?.facts).toContain('นางสาวอมรรัตน์ บูรณะเจริญวิทย์');
    expect(byId.get('C804-LOAN')?.signer).toBe('นางกุลวดี ส่งแสง');
    expect(byId.get('C804-LOAN')?.opinions).toEqual([]);

    // C804-2 (Step 3): Summary report signed by BUYER citing purchase report 1530 & using SAME table as C804-1!
    expect(byId.get('C804-2')?.background).toContain('ภก ๕๒๙๐๖/๑๕๓๐');
    expect(byId.get('C804-2')?.signer).toBe('นายปฐมพงษ์ ไกรสันติ');
    const c1Table = byId.get('C804-1')?.facts.match(/\[\[TABLE:[\s\S]+?\]\]/)?.[0];
    const c2Table = byId.get('C804-2')?.facts.match(/\[\[TABLE:[\s\S]+?\]\]/)?.[0];
    expect(c1Table).toBeTruthy();
    expect(c2Table).toBe(c1Table);

    // C804-LOAN & C804-3: Borderless budget ledger table tabbed in (widthPct: 84, align: right, bordered: false)
    expect(byId.get('C804-LOAN')?.background).toContain('"bordered":false');
    expect(byId.get('C804-LOAN')?.background).toContain('"widthPct":84');
    expect(byId.get('C804-3')?.background).toContain('"bordered":false');

    // C804-3 (Step 4): Loan clearance citing borrower & contract B00019/70, signed by director
    expect(byId.get('C804-3')?.facts).toContain('B๐๐๐๑๙/๗๐');
    expect(byId.get('C804-3')?.facts).toContain('นางสาวอมรรัตน์ บูรณะเจริญวิทย์');
    expect(byId.get('C804-3')?.signer).toBe('นางกุลวดี ส่งแสง');
  });
});
