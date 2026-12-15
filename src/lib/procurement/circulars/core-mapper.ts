import {serializeCustomTableToken, type CustomTableCell} from '../../custom-table';
import {documentSchema, type Draft} from '../../document';
import {formatThaiDate, toThaiBahtText, toThaiDigits} from '../formatting';
import {AgencyConfigSchema} from '../schema';
import type {AgencyConfig, Person} from '../types';
import {
  ACTION_KIND_LABELS,
  CIRCULAR_DEFINITIONS,
  getRequiredCoreDocIds,
  type CircularCoreDocId,
  type CircularStage,
} from './regulations';
import {
  addWorkingDays,
  computeCircularAmounts,
  type CircularCaseInput,
} from './schema';

export interface MappedCircularDraft {
  docId: CircularCoreDocId;
  stage: CircularStage;
  title: string;
  draft: Draft;
}

const fmtMoney = (n: number) =>
  toThaiDigits(n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}));

const fmtQty = (n: number) =>
  toThaiDigits(Number.isInteger(n) ? String(n) : n.toFixed(2));

const safeDateThai = (iso: string) => (iso ? formatThaiDate(iso) : '........................');

const personPosition = (p: Person) =>
  [p.position, p.actingLine, p.actingTarget].filter(Boolean).join('\n');

const memoNumber = (prefix: string, runningNo: string) =>
  runningNo ? toThaiDigits(`${prefix}/${runningNo}`) : '';

const memoNumberRef = (prefix: string, runningNo: string) =>
  runningNo ? toThaiDigits(`${prefix}/${runningNo}`) : `${toThaiDigits(prefix)}/........`;

const fmtMoneyCompact = (n: number) =>
  toThaiDigits(
    Number.isInteger(n)
      ? n.toLocaleString('en-US')
      : n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}),
  );

const fmtMoneyDash = (n: number) =>
  Number.isInteger(n) ? `${toThaiDigits(n.toLocaleString('en-US'))}.-` : fmtMoney(n);

function buildW804SummaryTable(input: CircularCaseInput, grandTotal: number): string {
  const header: CustomTableCell[] = [
    {text: 'ที่', align: 'center', bold: true},
    {text: 'รายการ', align: 'center', bold: true},
    {text: 'จำนวน', align: 'center', bold: true},
    {text: 'หน่วย', align: 'center', bold: true},
    {text: 'ราคากลาง', align: 'center', bold: true},
    {text: 'จำนวนเงิน\nรวมเป็น(บาท)', align: 'center', bold: true},
  ];
  const rows: CustomTableCell[][] = input.items.map((item, idx) => {
    const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
    const desc = item.description.replace(/\r?\n/g, ' ').trim();
    return [
      {text: toThaiDigits(idx + 1), align: 'center'},
      {text: toThaiDigits(desc), align: 'left'},
      {text: fmtQty(item.quantity), align: 'center'},
      {text: toThaiDigits(item.unit), align: 'center'},
      {text: fmtMoneyCompact(item.unitPrice), align: 'center'},
      {text: fmtMoneyDash(lineTotal), align: 'center'},
    ];
  });
  rows.push([
    {text: `รวม (${toThaiBahtText(grandTotal)})`, align: 'center', bold: true, colSpan: 5},
    {text: '', hidden: true},
    {text: '', hidden: true},
    {text: '', hidden: true},
    {text: '', hidden: true},
    {text: fmtMoney(grandTotal), align: 'center', bold: true},
  ]);
  return serializeCustomTableToken({
    widthPct: 100,
    align: 'center',
    fontPt: 15,
    compact: true,
    bordered: true,
    headerRow: true,
    colWidths: [7, 37, 11, 13, 14, 18],
    rows: [header, ...rows],
  });
}

function buildItemsCustomTable(input: CircularCaseInput, grandTotal: number): string {
  const header: CustomTableCell[] = [
    {text: 'ลำดับ', align: 'center', bold: true},
    {text: 'รายการ', align: 'center', bold: true},
    {text: 'จำนวน', align: 'center', bold: true},
    {text: 'หน่วย', align: 'center', bold: true},
    {text: 'ราคาต่อหน่วย (บาท)', align: 'center', bold: true},
    {text: 'จำนวนเงิน (บาท)', align: 'center', bold: true},
  ];
  const rows: CustomTableCell[][] = input.items.map((item, idx) => {
    const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
    const desc = item.description.replace(/\r?\n/g, ' ').trim();
    return [
      {text: toThaiDigits(idx + 1), align: 'center'},
      {text: toThaiDigits(desc), align: 'left'},
      {text: fmtQty(item.quantity), align: 'center'},
      {text: toThaiDigits(item.unit), align: 'center'},
      {text: fmtMoney(item.unitPrice), align: 'right'},
      {text: fmtMoney(lineTotal), align: 'right'},
    ];
  });
  rows.push([
    {text: '', align: 'center'},
    {text: `รวมเป็นเงินทั้งสิ้น (${toThaiBahtText(grandTotal)})`, align: 'right', bold: true, colSpan: 4},
    {text: '', hidden: true},
    {text: '', hidden: true},
    {text: '', hidden: true},
    {text: fmtMoney(grandTotal), align: 'right', bold: true},
  ]);
  return serializeCustomTableToken({
    widthPct: 100,
    align: 'center',
    fontPt: 14,
    compact: true,
    bordered: true,
    headerRow: true,
    colWidths: [8, 38, 10, 10, 17, 17],
    rows: [header, ...rows],
  });
}

function buildBudgetLedgerCustomTable(
  input: CircularCaseInput,
  amounts: ReturnType<typeof computeCircularAmounts>,
): string {
  const optMoney = (n: number) => (n > 0 ? `${fmtMoney(n)} บาท` : '-');
  const rows: CustomTableCell[][] = [
    [
      {text: 'ตั้งไว้', align: 'left', bold: true},
      {text: `${fmtMoney(input.budgetLine.allocatedAmount)} บาท`, align: 'right'},
      {text: 'โอนเพิ่ม', align: 'left', bold: true},
      {text: optMoney(input.budgetLine.transferInAmount), align: 'right'},
    ],
    [
      {text: 'โอนลด', align: 'left', bold: true},
      {text: optMoney(input.budgetLine.transferOutAmount), align: 'right'},
      {text: 'รวมเป็นเงิน', align: 'left', bold: true},
      {text: `${fmtMoney(amounts.budgetAvailable)} บาท`, align: 'right', bold: true},
    ],
    [
      {text: 'เบิกจ่ายแล้ว', align: 'left', bold: true},
      {text: optMoney(input.budgetSpentBefore), align: 'right'},
      {text: 'คงเหลือ', align: 'left', bold: true},
      {text: `${fmtMoney(amounts.budgetRemainingBefore)} บาท`, align: 'right', bold: true},
    ],
  ];
  return serializeCustomTableToken({
    widthPct: 100,
    align: 'center',
    fontPt: 15,
    compact: true,
    bordered: true,
    headerRow: false,
    colWidths: [18, 32, 18, 32],
    rows,
  });
}

function buildReviewOpinions(input: CircularCaseInput, approvalPrompt = 'อนุมัติ / เห็นชอบ'): Draft['opinions'] {
  const {divisionDirector, municipalClerk, mayor} = input.signatories;
  return [
    {
      title: 'ความเห็นผู้อำนวยการกอง',
      comment: 'เห็นควรพิจารณาอนุมัติตามเสนอ',
      name: divisionDirector.fullName,
      position: personPosition(divisionDirector),
      showDate: true,
      lines: 1,
    },
    {
      title: 'ความเห็นปลัดเทศบาล',
      comment: 'เรียน นายกเทศมนตรีฯ เพื่อโปรดพิจารณาอนุมัติ',
      name: municipalClerk.fullName,
      position: personPosition(municipalClerk),
      showDate: true,
      lines: 1,
    },
    {
      title: 'คำสั่งนายกเทศมนตรี',
      comment: `☐ ${approvalPrompt}   ☐ ไม่อนุมัติ`,
      name: mayor.fullName,
      position: personPosition(mayor),
      showDate: true,
      lines: 1,
    },
  ];
}

function makeInternalMemo(
  input: CircularCaseInput,
  agency: AgencyConfig,
  opts: {
    docId: CircularCoreDocId;
    subject: string;
    runningNo: string;
    date: string;
    background: string;
    facts: string;
    legalBasis?: string;
    consideration?: string;
    proposal: string;
    signerName: string;
    signerPosition: string;
    opinions: Draft['opinions'];
    attachments?: string;
  },
): Draft {
  return documentSchema.parse({
    type: 'internal',
    subject: toThaiDigits(opts.subject),
    number: memoNumber(agency.codes.internalMemoPrefix, opts.runningNo),
    date: opts.date || '',
    circularSource: {caseId: input.id, docId: opts.docId},
    organization: agency.municipalityName,
    department: [agency.sectionName, agency.divisionName].filter(Boolean).join(' '),
    address: agency.externalAddressLine,
    phone: agency.phoneDisplay,
    salutation: 'เรียน',
    recipient: input.signatories.mayor.position || `นายก${agency.municipalityName}`,
    attachments: opts.attachments ? toThaiDigits(opts.attachments) : '',
    body: '',
    bodyMode: 'structured',
    sectionHeadings: true,
    background: opts.background.includes('[[TABLE:') ? opts.background : toThaiDigits(opts.background),
    facts: opts.facts,
    legalBasis: opts.legalBasis ? toThaiDigits(opts.legalBasis) : '',
    consideration: opts.consideration ? toThaiDigits(opts.consideration) : '',
    proposal: toThaiDigits(opts.proposal),
    numeralStyle: 'thai',
    firstPageTop: '15',
    signer: opts.signerName,
    position: opts.signerPosition,
    opinions: opts.opinions,
  });
}

export function mapCircularCaseToCoreDrafts(
  input: CircularCaseInput,
  rawAgency: AgencyConfig,
): MappedCircularDraft[] {
  const agency = AgencyConfigSchema.parse(rawAgency);
  const def = CIRCULAR_DEFINITIONS[input.circularType];
  const amounts = computeCircularAmounts(input);
  const requiredIds = getRequiredCoreDocIds(input.circularType, input.paymentMode);
  const officer = input.signatories.procurementOfficer;
  const assignedName = input.assignedOfficerName.trim() || officer.fullName;
  const assignedPos = input.assignedOfficerPosition.trim() || personPosition(officer);
  const tableToken = buildItemsCustomTable(input, amounts.grandTotal);
  const budgetDesc = `${input.budgetLine.planName} ${input.budgetLine.workName} ${input.budgetLine.categoryGroup} ประเภท${input.budgetLine.categoryType} ประจำปีงบประมาณ พ.ศ. ${toThaiDigits(input.budgetLine.fiscalYearBE)}`;
  const expenseMeta = def.items.find(i => i.code === input.expenseItemCode);
  const vendorName = input.vendor.shopName.trim() || 'ผู้ประกอบการที่มีอาชีพขายพัสดุและประกาศราคาสาธารณะทั่วไป';
  const receiptLabel = input.vendor.isVatRegistered ? 'ใบกำกับภาษีแบบเต็มรูป' : 'ใบเสร็จรับเงิน/ใบรับ';
  const receiptRef = input.dates.receiptNo.trim()
    ? `${receiptLabel} เลขที่ ${toThaiDigits(input.dates.receiptNo.trim())} ลงวันที่ ${safeDateThai(input.dates.receiptDate || input.dates.executionDate)}`
    : `${receiptLabel} ลงวันที่ ${safeDateThai(input.dates.receiptDate || input.dates.executionDate)}`;

  const actionVerb =
    input.actionKind === 'HIRE'
      ? 'จัดจ้าง'
      : input.actionKind === 'RENT'
        ? 'เช่า'
        : input.actionKind === 'DISBURSE_ONLY'
          ? 'ดำเนินการเบิกจ่าย'
          : 'จัดซื้อ';

  const mapped: MappedCircularDraft[] = [];

  for (const docId of requiredIds) {
    if (docId === 'C804-1') {
      const subject = `ขออนุมัติจัดซื้อ${input.title} โดยวิธีปฏิบัติตามหนังสือ ว 804 (วงเงินไม่เกิน 50,000 บาท) และมอบหมายผู้ดำเนินการ`;
      mapped.push({
        docId,
        stage: 'BEFORE',
        title: 'บันทึกขออนุมัติจัดซื้อและมอบหมายผู้ดำเนินการ (ว 804)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.beforeApprovalNo,
          date: input.dates.beforeApprovalDate,
          background: `ด้วย ${agency.divisionName} ${agency.municipalityName} มีความจำเป็นต้องจัดซื้อ${input.title} ${input.purposeText} เพื่อให้การปฏิบัติราชการเป็นไปด้วยความเรียบร้อยและทันต่อความต้องการใช้งาน`,
          facts: [
            tableToken,
            toThaiDigits(`เบิกจ่ายจากงบประมาณรายจ่าย ${budgetDesc} ยอดงบประมาณคงเหลือก่อนรายการนี้ ${fmtMoney(amounts.budgetRemainingBefore)} บาท คงเหลือหลังรายการนี้ ${fmtMoney(amounts.budgetRemainingAfter)} บาท โดยถือเอาวงเงินงบประมาณจำนวน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) เป็นราคากลาง`),
          ].join('\n\n'),
          legalBasis: `ตาม${def.officialRef} (${def.effectiveDateTh}) กำหนดให้การจัดซื้อครั้งหนึ่งวงเงินไม่เกิน 50,000 บาท ได้รับยกเว้นไม่ต้องปฏิบัติตามระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 22 วรรคหนึ่ง ข้อ 79 วรรคหนึ่ง และข้อ 175 (1) โดยให้จัดทำรายงานขอซื้อเสนอหัวหน้าหน่วยงานของรัฐอนุมัติก่อนดำเนินการ และถือว่าวงเงินงบประมาณเป็นราคากลาง`,
          consideration: `เห็นควรอนุมัติจัดซื้อ${input.title} ในวงเงินไม่เกิน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ตามแนวทางปฏิบัติหนังสือ ว 804 และมอบหมายให้ ${assignedName} ตำแหน่ง ${assignedPos} เป็นผู้ดำเนินการจัดซื้อจากผู้ประกอบการที่มีอาชีพขายพัสดุดังกล่าวและประกาศราคาสาธารณะทั่วไป พร้อมเป็นผู้ตรวจรับพัสดุด้วยตนเองโดยเขียนข้อความ "ได้รับมอบพัสดุไว้ครบถ้วนถูกต้องแล้ว" ลงในหลักฐานการชำระเงิน และรายงานสรุปผลภายใน 5 วันทำการนับถัดจากวันที่จัดซื้อ`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติและมอบหมายตามเสนอ',
          signerName: officer.fullName,
          signerPosition: personPosition(officer),
          opinions: buildReviewOpinions(input, 'อนุมัติและมอบหมายตามเสนอ'),
        }),
      });
    } else if (docId === 'C804-LOAN' || docId === 'C119T1-LOAN' || docId === 'C119T2-LOAN') {
      const dueLoanIso = input.dates.executionDate
        ? addWorkingDays(input.dates.executionDate, input.dates.loanClearanceDays || 15)
        : '';
      const subject = `ขออนุมัติยืมเงินทดรองราชการเพื่อ${actionVerb}${input.title} (${def.shortCode})`;
      mapped.push({
        docId,
        stage: 'BEFORE',
        title: `บันทึกขออนุมัติยืมเงินทดรองราชการ (${def.shortCode})`,
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.loanRequestNo,
          date: input.dates.loanRequestDate,
          background: `ตามที่ ${agency.divisionName} มีความจำเป็นต้อง${actionVerb}${input.title} ${input.purposeText} ภายใต้แนวทางปฏิบัติตาม${def.officialRef}`,
          facts: [
            tableToken,
            toThaiDigits(`ทั้งนี้ ขอเบิกยืมเงินงบประมาณจาก ${budgetDesc} เป็นจำนวนเงินทั้งสิ้น ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) โดยมี ${assignedName} ตำแหน่ง ${assignedPos} เป็นผู้ยืมเงิน${input.dates.loanContractNo ? ` (อ้างอิงเลขที่สัญญายืมเงิน ${input.dates.loanContractNo})` : ''}`),
          ].join('\n\n'),
          consideration: `เมื่อดำเนินการเสร็จสิ้นแล้ว ผู้ยืมจะรีบนำหลักฐานการจ่ายเงินที่ถูกต้องพร้อมเงินเหลือจ่าย (ถ้ามี) มาส่งใช้คืนเงินยืมภายใน ${toThaiDigits(input.dates.loanClearanceDays || 15)} วันทำการ${dueLoanIso ? ` (ไม่เกินวันที่ ${formatThaiDate(dueLoanIso)})` : ''}`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติยืมเงินทดรองราชการดังกล่าว',
          signerName: assignedName,
          signerPosition: assignedPos,
          opinions: buildReviewOpinions(input, 'อนุมัติให้ยืมเงินตามเสนอ'),
          attachments: '1. สัญญายืมเงิน จำนวน 1 ชุด\n2. บันทึกอนุมัติหลักการ/ขอซื้อ จำนวน 1 ชุด',
        }),
      });
    } else if (docId === 'C804-2') {
      const isLoan = input.paymentMode === 'ADVANCE_LOAN';
      const w804SummaryTable = buildW804SummaryTable(input, amounts.grandTotal);
      const subject = isLoan
        ? `รายงานสรุปผลการ${actionVerb} และส่งใช้เงินยืม`
        : `รายงานสรุปผลการ${actionVerb}`;
      const requestActionLabel =
        input.actionKind === 'HIRE'
          ? 'รายงานขอจ้าง'
          : input.actionKind === 'RENT'
            ? 'รายงานขอเช่า'
            : 'รายงานขอซื้อ';
      const purposeClause = input.purposeText.trim()
        ? input.purposeText.trim().startsWith('เพื่อ')
          ? input.purposeText.trim()
          : `เพื่อดำเนิน${input.purposeText.trim()}`
        : `เพื่อดำเนินการ${actionVerb}${input.title}`;
      mapped.push({
        docId,
        stage: 'AFTER',
        title: isLoan
          ? 'รายงานสรุปผลการจัดซื้อ และส่งใช้เงินยืม (ว 804)'
          : 'รายงานสรุปผลการจัดซื้อ ภายใน 5 วันทำการ (ว 804)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.afterReportNo,
          date: input.dates.afterReportDate,
          background: toThaiDigits(
            `ตามที่ได้รับมอบหมายให้ข้าพเจ้า ${assignedName} ตำแหน่ง ${assignedPos} ตามบันทึกข้อความ${agency.divisionName} ${agency.municipalityName} ที่ ${memoNumberRef(agency.codes.internalMemoPrefix, input.dates.beforeApprovalNo)} ลงวันที่ ${safeDateThai(input.dates.beforeApprovalDate)} เรื่อง ${requestActionLabel}${input.title} ตามนัยหนังสือ ที่ กค (กวจ) 0405.2/ว 804 เป็นผู้รับผิดชอบเพื่อไปดำเนินการในการ${actionVerb}พัสดุวงเงินไม่เกิน 50,000 บาท ตามหนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) 0405.2/ว 804 ลงวันที่ 12 พฤศจิกายน พ.ศ. 2568 ${purposeClause} ประจำปีงบประมาณ ${input.budgetLine.fiscalYearBE} ค่า${actionVerb}${input.title} จำนวน ${input.items.length} รายการ เป็นเงิน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) นั้น`,
          ),
          facts: [
            `บัดนี้ ข้าพเจ้าได้ดำเนินการ${actionVerb}พัสดุเสร็จสิ้นแล้ว จึงขอรายงานสรุปผลการ${actionVerb}ในครั้งนี้ ดังรายละเอียดดังต่อไปนี้`,
            w804SummaryTable,
          ].join('\n\n'),
          legalBasis: toThaiDigits(
            `หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) 0405.2/ว 804 ลงวันที่ 12 พฤศจิกายน พ.ศ. 2568 เรื่อง แนวทางปฏิบัติสำหรับหลักการ${actionVerb}วงเงินไม่เกิน 50,000 บาท`,
          ),
          consideration: [
            'จึงเรียนมาเพื่อโปรดพิจารณา',
            `๑. รับทราบรายงานสรุปผลการ${actionVerb}`,
            isLoan
              ? `๒. อนุมัติส่งใช้เงินยืมในการ${actionVerb}ครั้งนี้`
              : `๒. อนุมัติเบิกจ่ายเงินในการ${actionVerb}ครั้งนี้`,
          ].join('\n'),
          proposal: '',
          signerName: assignedName,
          signerPosition: assignedPos,
          opinions: [],
        }),
      });
    } else if (docId === 'C804-3') {
      const isLoan = input.paymentMode === 'ADVANCE_LOAN';
      const director = input.signatories.divisionDirector;
      const budgetLedgerTable = buildBudgetLedgerCustomTable(input, amounts);
      const subject = isLoan
        ? `ขออนุมัติส่งใช้คืนเงินยืมและเบิกจ่ายเงินค่าจัดซื้อ${input.title}`
        : `ขออนุมัติเบิกจ่ายเงินค่าจัดซื้อ${input.title}`;
      mapped.push({
        docId,
        stage: 'AFTER',
        title: isLoan ? 'บันทึกส่งใช้คืนเงินยืมและเบิกจ่ายเงิน (ว 804)' : 'บันทึกขออนุมัติเบิกจ่ายเงิน (ว 804)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.disbursementNo,
          date: input.dates.disbursementDate,
          background: [
            toThaiDigits(
              `ตามเทศบัญญัติงบประมาณรายจ่ายประจำปี พ.ศ. ${input.budgetLine.fiscalYearBE} ${agency.divisionName} ${input.budgetLine.planName} ${input.budgetLine.workName} ${input.budgetLine.categoryGroup} ประเภท${input.budgetLine.categoryType} ตั้งไว้ ${fmtMoney(amounts.budgetAvailable)} บาท (${toThaiBahtText(amounts.budgetAvailable)}) นั้น`,
            ),
            budgetLedgerTable,
          ].join('\n\n'),
          facts: toThaiDigits(
            isLoan
              ? `เห็นควรอนุมัติส่งใช้คืนเงินยืม${input.dates.loanContractNo ? ` ตามสัญญายืมเงินเลขที่ ${input.dates.loanContractNo}` : ''} และเบิกจ่ายค่าจัดซื้อ${input.title} จำนวน ${input.items.length} รายการ (ตามหนังสือ ว 804) ให้แก่ ${vendorName} เป็นเงิน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ตามระเบียบฯ ต่อไป`
              : `เห็นควรเบิกจ่ายค่าจัดซื้อ${input.title} จำนวน ${input.items.length} รายการ (ตามหนังสือ ว 804) ให้แก่ ${vendorName} เป็นเงิน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ตามระเบียบฯ ต่อไป`,
          ),
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ และโปรดลงนามในฎีกาที่แนบมาด้วยแล้ว',
          signerName: director.fullName,
          signerPosition: personPosition(director),
          opinions: [],
          attachments: `1. บันทึกขออนุมัติจัดซื้อ (ว 804) จำนวน 1 ชุด\n2. รายงานสรุปผลการจัดซื้อ (ว 804) จำนวน 1 ชุด\n3. ${receiptRef} พร้อมข้อความตรวจรับ จำนวน 1 ฉบับ`,
        }),
      });
    } else if (docId === 'C119T1-1') {
      const maxReportIso = input.dates.executionDate ? addWorkingDays(input.dates.executionDate, 5) : '';
      const subject = `รายงานขอความเห็นชอบการ${actionVerb}${input.title} ตามหนังสือ ว 119 (ตารางที่ 1)`;
      mapped.push({
        docId,
        stage: 'AFTER',
        title: 'รายงานขอความเห็นชอบ ภายใน 5 วันทำการ (ว 119 ตาราง 1)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.afterReportNo,
          date: input.dates.afterReportDate,
          background: `ด้วย ${agency.divisionName} ${agency.municipalityName} มีความจำเป็นต้อง${actionVerb}${input.title} ${input.purposeText} จึงได้ดำเนินการ${actionVerb}ไปก่อนเมื่อวันที่ ${safeDateThai(input.dates.executionDate)} จาก ${vendorName}${input.vendor.address ? ` ที่อยู่ ${input.vendor.address}` : ''}`,
          facts: [
            tableToken,
            toThaiDigits(`เบิกจ่ายจาก ${budgetDesc} ยอดงบประมาณคงเหลือก่อนรายการนี้ ${fmtMoney(amounts.budgetRemainingBefore)} บาท รวมเป็นเงินทั้งสิ้น ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) คงเหลือหลังรายการนี้ ${fmtMoney(amounts.budgetRemainingAfter)} บาท`),
          ].join('\n\n'),
          legalBasis: `เป็นรายการค่าใช้จ่ายในการบริหารงานตาม${def.officialRef} ลำดับที่ ${toThaiDigits(expenseMeta?.orderNo ?? 1)} (${expenseMeta?.label ?? 'ค่าใช้จ่ายในการบริหารงาน'}) วงเงินไม่เกิน 10,000 บาท เมื่อหัวหน้าหน่วยงานของรัฐให้ความเห็นชอบแล้ว ให้ถือว่ารายงานขอความเห็นชอบฉบับนี้เป็นหลักฐานการตรวจรับพัสดุโดยอนุโลม`,
          consideration: `เห็นควรให้ความเห็นชอบการ${actionVerb}${input.title} ดังกล่าวภายในกำหนด 5 วันทำการนับถัดจากวันดำเนินการ${maxReportIso ? ` (ครบกำหนดวันที่ ${formatThaiDate(maxReportIso)})` : ''}`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาให้ความเห็นชอบและอนุมัติตามเสนอ',
          signerName: assignedName,
          signerPosition: assignedPos,
          opinions: buildReviewOpinions(input, 'เห็นชอบและอนุมัติตามเสนอ'),
          attachments: `1. ${receiptRef} จำนวน 1 ฉบับ`,
        }),
      });
    } else if (docId === 'C119T1-2') {
      const isLoan = input.paymentMode === 'ADVANCE_LOAN';
      const subject = isLoan
        ? `ขออนุมัติส่งหลักฐานล้างเงินยืมและเบิกจ่ายค่า${input.title} (ว 119 ตาราง 1)`
        : `ขออนุมัติเบิกจ่ายเงินค่า${actionVerb}${input.title} ตามหนังสือ ว 119 (ตารางที่ 1)`;
      mapped.push({
        docId,
        stage: 'AFTER',
        title: isLoan ? 'บันทึกส่งใช้คืนเงินยืมและเบิกจ่ายเงิน (ว 119 ตาราง 1)' : 'บันทึกขออนุมัติเบิกจ่ายเงิน (ว 119 ตาราง 1)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.disbursementNo,
          date: input.dates.disbursementDate,
          background: `ตามที่ได้รับความเห็นชอบการ${actionVerb}${input.title} ตามบันทึกข้อความที่ ${memoNumberRef(agency.codes.internalMemoPrefix, input.dates.afterReportNo)} ลงวันที่ ${safeDateThai(input.dates.afterReportDate)} ซึ่งถือเป็นหลักฐานการตรวจรับพัสดุโดยอนุโลมตาม${def.officialRef} แล้วนั้น`,
          facts: [
            tableToken,
            toThaiDigits(`ขอเบิกจ่ายจาก ${budgetDesc} เป็นจำนวนเงินทั้งสิ้น ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ${isLoan ? `เพื่อส่งใช้คืนเงินยืมทดรองราชการ${input.dates.loanContractNo ? ` ตามสัญญายืมเงินเลขที่ ${input.dates.loanContractNo}` : ''}` : `จ่ายให้แก่ ${vendorName}`}`),
          ].join('\n\n'),
          consideration: `เห็นควรอนุมัติเบิกจ่ายเงินจำนวน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ตามหลักฐานที่แนบมาพร้อมนี้`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติเบิกจ่ายตามเสนอ',
          signerName: officer.fullName,
          signerPosition: personPosition(officer),
          opinions: buildReviewOpinions(input, 'อนุมัติเบิกจ่ายตามเสนอ'),
          attachments: `1. รายงานขอความเห็นชอบตามหนังสือ ว 119 ตารางที่ 1 (ใช้เป็นหลักฐานตรวจรับโดยอนุโลม) จำนวน 1 ชุด\n2. ${receiptRef} จำนวน 1 ฉบับ`,
        }),
      });
    } else if (docId === 'C119T2-1') {
      const subject = `ขออนุมัติดำเนินการและเบิกจ่ายค่าใช้จ่าย${input.title} (เข้าข่าย ว 119 ตารางที่ 2)`;
      mapped.push({
        docId,
        stage: 'BEFORE',
        title: 'บันทึกขออนุมัติดำเนินการและเบิกจ่ายค่าใช้จ่าย (ว 119 ตาราง 2)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.beforeApprovalNo,
          date: input.dates.beforeApprovalDate,
          background: `ด้วย ${agency.divisionName} ${agency.municipalityName} มีความประสงค์จะดำเนินการ${input.title} ${input.purposeText} กำหนดดำเนินการในวันที่ ${safeDateThai(input.dates.executionDate)}`,
          facts: [
            tableToken,
            toThaiDigits(`เบิกจ่ายจาก ${budgetDesc} ยอดงบประมาณคงเหลือก่อนรายการนี้ ${fmtMoney(amounts.budgetRemainingBefore)} บาท รวมเป็นเงินทั้งสิ้น ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) คงเหลือหลังรายการนี้ ${fmtMoney(amounts.budgetRemainingAfter)} บาท`),
          ].join('\n\n'),
          legalBasis: `รายการค่าใช้จ่ายดังกล่าวเป็น${expenseMeta?.label ?? 'ค่าใช้จ่ายตามระเบียบการเงิน'} ซึ่งเข้าข่ายตาม${def.officialRef} ที่กำหนดว่า "ไม่ถือเป็นการจัดซื้อจัดจ้างตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560" จึงไม่ต้องจัดทำรายงานขอซื้อหรือขอจ้างและไม่ต้องบันทึกในระบบ e-GP แต่ให้ดำเนินการเบิกจ่ายตามระเบียบการเงินการคลังที่เกี่ยวข้องโดยตรง`,
          consideration: `เห็นควรอนุมัติดำเนินการและอนุมัติเบิกจ่ายค่าใช้จ่ายตามรายการข้างต้น ในวงเงิน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)})`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติตามเสนอ',
          signerName: assignedName,
          signerPosition: assignedPos,
          opinions: buildReviewOpinions(input, 'อนุมัติตามเสนอ'),
        }),
      });
    } else if (docId === 'C119T2-2') {
      const isLoan = input.paymentMode === 'ADVANCE_LOAN';
      const subject = isLoan
        ? `ขออนุมัติส่งหลักฐานล้างเงินยืมและเบิกจ่ายค่าใช้จ่าย${input.title} (ว 119 ตาราง 2)`
        : `ขออนุมัติเบิกจ่ายเงินค่าใช้จ่าย${input.title} ตามระเบียบการเงิน (ว 119 ตาราง 2)`;
      mapped.push({
        docId,
        stage: 'AFTER',
        title: isLoan ? 'บันทึกส่งหลักฐานล้างเงินยืมและเบิกจ่าย (ว 119 ตาราง 2)' : 'บันทึกขออนุมัติเบิกจ่ายเงิน (ว 119 ตาราง 2)',
        draft: makeInternalMemo(input, agency, {
          docId,
          subject,
          runningNo: input.dates.disbursementNo,
          date: input.dates.disbursementDate,
          background: `ตามที่ได้รับอนุมัติดำเนินการและเบิกจ่ายค่าใช้จ่าย${input.title} ตามบันทึกข้อความที่ ${memoNumberRef(agency.codes.internalMemoPrefix, input.dates.beforeApprovalNo)} ลงวันที่ ${safeDateThai(input.dates.beforeApprovalDate)} ซึ่งเข้าข่าย${def.officialRef} (ไม่ถือเป็นการจัดซื้อจัดจ้างตาม พ.ร.บ.ฯ) และได้ดำเนินการเสร็จสิ้นแล้วเมื่อวันที่ ${safeDateThai(input.dates.executionDate)} นั้น`,
          facts: [
            tableToken,
            toThaiDigits(`ขอเบิกจ่ายจาก ${budgetDesc} เป็นจำนวนเงินทั้งสิ้น ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ${isLoan ? `เพื่อส่งใช้คืนเงินยืมทดรองราชการ${input.dates.loanContractNo ? ` ตามสัญญายืมเงินเลขที่ ${input.dates.loanContractNo}` : ''}` : `จ่ายให้แก่ ${vendorName}`}`),
          ].join('\n\n'),
          consideration: `เห็นควรอนุมัติเบิกจ่ายเงินจำนวน ${fmtMoney(amounts.grandTotal)} บาท (${toThaiBahtText(amounts.grandTotal)}) ตามหลักฐานการจ่ายที่แนบมาพร้อมนี้`,
          proposal: 'จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติเบิกจ่ายตามเสนอ',
          signerName: officer.fullName,
          signerPosition: personPosition(officer),
          opinions: buildReviewOpinions(input, 'อนุมัติเบิกจ่ายตามเสนอ'),
          attachments: `1. บันทึกอนุมัติดำเนินการ/โครงการ จำนวน 1 ชุด\n2. ${receiptRef} / ใบสำคัญรับเงินและหลักฐานประกอบตามระเบียบการเงิน จำนวน 1 ชุด`,
        }),
      });
    }
  }

  return mapped;
}

export function describeCircularActionVerb(input: CircularCaseInput): string {
  return ACTION_KIND_LABELS[input.actionKind];
}
