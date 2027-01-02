import {formatMayorTitle} from '../../mayor-title';
import {formatPersonPosition} from '../../official-position';
import {toThaiOfficialText, toThaiDigits, toThaiBahtText, formatThaiDate, formatThaiSignatureDate} from '../formatting';
import {formatDocumentNumbers} from '../numbering';
import type {AgencyConfig, ComputedProcurementCase, Person} from '../types';
import type {ApprovalBox, DocumentBlock, DocumentFamily, GeneratedDocId, ParagraphBlock, RenderedDocumentSpec, SignatureBlock, SignatureCluster, TableBlock, TemplateOptions} from './ir';
import {prefersSinglePage, SARABUN_RULES} from './sarabun-rules';

export const text = (value: string | number) => toThaiOfficialText(String(value));
export const moneyText = (amount: number) => toThaiDigits(amount.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}));
export const dateText = (iso?: string) => iso ? formatThaiDate(iso) : '................';
export const paragraph = (value: string, heading?: string, indent = true): ParagraphBlock => ({kind: 'paragraph', text: text(value), ...(heading ? {heading: text(heading)} : {}), indent});
export const table = (columns: string[], rows: string[][], bordered = true): TableBlock => ({kind: 'table', columns: columns.map(text), rows: rows.map(row => row.map(value => ({text: text(value)}))), footerRows: [], bordered, repeatHeader: true, continuationCaption: 'ตารางรายการ (ต่อ)'});
export function signatory(person: Person, label = '', date?: string, showSignatureLine = true): SignatureBlock {
  const lines = formatPersonPosition(person).split('\n').filter(Boolean).map(text);
  return {kind: 'signature', name: text(person.fullName), lines, label: text(label), ...(date ? {date: formatThaiSignatureDate(date)} : {}), showSignatureLine};
}
export function formatCouncilSessionPhrase(bl: ComputedProcurementCase['budgetLine']): string {
  if (bl.councilSessionKind || bl.councilSessionNo) {
    const kindLabel = bl.councilSessionKind === 'EXTRAORDINARY' ? 'สมัยวิสามัญ' : 'สมัยสามัญ';
    const sessionNo = bl.councilSessionNo ? ` สมัยที่ ${bl.councilSessionNo}` : '';
    const meetingNo = bl.councilMeetingNo ? ` ครั้งที่ ${bl.councilMeetingNo}` : '';
    const yearBE =
      bl.councilSessionYearBE ??
      (bl.councilMeetingDate ? Number(bl.councilMeetingDate.slice(0, 4)) + 543 : bl.fiscalYearBE);
    return `${kindLabel}${sessionNo}${meetingNo} ประจำปี พ.ศ. ${yearBE}`;
  }
  return bl.councilSessionText?.trim().replace(/^เมื่อคราวประชุม\s*/, '') ?? '';
}

export function buildBudgetTexts(
  bl: ComputedProcurementCase['budgetLine'],
  agency: Pick<AgencyConfig, 'municipalityName' | 'divisionName'>,
  totals: {totalBudget: number; budgetRemainingBefore: number; itemCount: number},
): {budgetBasis: string; budgetNarrative: string} {
  const sourceType = bl.sourceType ?? 'ANNUAL_BUDGET';
  const projPart = bl.projectItemName?.trim()
    ? ` รายการ${bl.projectItemName.trim().replace(/^รายการ\s*/, '')}`
    : '';
  const sessionPhrase = formatCouncilSessionPhrase(bl);
  const sessionPart = sessionPhrase ? ` เมื่อคราวประชุม${sessionPhrase}` : '';
  const datePart = bl.councilMeetingDate ? ` ในวันที่ ${formatThaiDate(bl.councilMeetingDate)}` : '';
  const groupPart = bl.categoryGroup.startsWith('หมวด') ? bl.categoryGroup : `หมวด${bl.categoryGroup}`;
  const countPart = totals.itemCount > 0 ? ` จำนวน ${toThaiDigits(totals.itemCount)} รายการ` : '';

  let budgetBasisRaw: string;
  let budgetNarrative: string;

  if (sourceType === 'COUNCIL_ACCUMULATED') {
    const accDatePart = bl.councilMeetingDate ? ` วันที่ ${formatThaiDate(bl.councilMeetingDate)}` : '';
    budgetBasisRaw = `ที่ประชุมสภา${agency.municipalityName}${sessionPart}${accDatePart} มีมติให้จ่ายเงินสะสม ประจำปี ${bl.fiscalYearBE} ${agency.divisionName} ${bl.planName} ${bl.workName} ${groupPart} ประเภท${bl.categoryType}${projPart}${projPart ? '' : countPart} งบประมาณตั้งไว้ ${moneyText(totals.totalBudget)} บาท`;
    budgetNarrative = `ตาม${text(budgetBasisRaw)} (${toThaiBahtText(totals.totalBudget)}) คงเหลือ ${moneyText(totals.budgetRemainingBefore)} บาท (${toThaiBahtText(totals.budgetRemainingBefore)}) นั้น`;
  } else if (
    sourceType === 'COUNCIL_NEW_ITEM' ||
    sourceType === 'COUNCIL_TRANSFER_IN' ||
    sourceType === 'COUNCIL_TRANSFER_OUT' ||
    sourceType === 'COUNCIL_TRANSFER'
  ) {
    const resolutionAction =
      sourceType === 'COUNCIL_NEW_ITEM'
        ? 'มีมติให้โอนเงินงบประมาณเพื่อตั้งจ่ายเป็นรายการใหม่'
        : sourceType === 'COUNCIL_TRANSFER_IN'
          ? 'มีมติให้โอนเพิ่มเงินงบประมาณรายจ่าย'
          : sourceType === 'COUNCIL_TRANSFER_OUT'
            ? 'มีมติให้โอนลดและเปลี่ยนแปลงงบประมาณรายจ่าย'
            : 'มีมติอนุมัติโอนเงินงบประมาณรายจ่าย';
    budgetBasisRaw = `ที่ประชุมสภา${agency.municipalityName}${sessionPart}${datePart} ${resolutionAction} ${agency.divisionName} ${bl.planName} ${bl.workName} ${bl.categoryGroup} ประเภท${bl.categoryType}${projPart}${countPart} เป็นเงินทั้งสิ้น ${moneyText(totals.totalBudget)} บาท`;
    budgetNarrative = `ตาม${text(budgetBasisRaw)} (${toThaiBahtText(totals.totalBudget)}) นั้น`;
  } else if (sourceType === 'EXEC_TRANSFER') {
    const refPart = bl.budgetRefNo?.trim() ? ` ที่ ${bl.budgetRefNo.trim()}` : '';
    const execDatePart = bl.councilMeetingDate ? ` ลงวันที่ ${formatThaiDate(bl.councilMeetingDate)}` : '';
    budgetBasisRaw = `บันทึกอนุมัติโอนเงินงบประมาณรายจ่าย ประจำปีงบประมาณ พ.ศ. ${bl.fiscalYearBE}${refPart}${execDatePart} ${agency.divisionName} ${bl.planName} ${bl.workName} ${bl.categoryGroup} ประเภท${bl.categoryType}${projPart}${countPart} เป็นเงินทั้งสิ้น ${moneyText(totals.totalBudget)} บาท`;
    budgetNarrative = `ตาม${text(budgetBasisRaw)} (${toThaiBahtText(totals.totalBudget)}) คงเหลือ ${moneyText(totals.budgetRemainingBefore)} บาท (${toThaiBahtText(totals.budgetRemainingBefore)}) นั้น`;
  } else if (sourceType === 'SUPPLEMENTARY_BUDGET') {
    const editionPart = bl.budgetRefNo?.trim() ? ` (ฉบับที่ ${bl.budgetRefNo.trim()})` : '';
    budgetBasisRaw = `เทศบัญญัติงบประมาณรายจ่ายเพิ่มเติม${editionPart} ประจำปีงบประมาณ พ.ศ. ${bl.fiscalYearBE} ${agency.divisionName} ${bl.planName} ${bl.workName} ${bl.categoryGroup} ประเภท${bl.categoryType}${projPart}${countPart} ตั้งไว้ ${moneyText(totals.totalBudget)} บาท`;
    budgetNarrative = `ตาม${text(budgetBasisRaw)} (${toThaiBahtText(totals.totalBudget)}) นั้น`;
  } else if (sourceType === 'CUSTOM' && bl.customBudgetBasis?.trim()) {
    const rawCustom = bl.customBudgetBasis.trim();
    budgetBasisRaw = rawCustom.replace(/^ตาม\s*/, '').replace(/\s*นั้น$/, '');
    budgetNarrative = rawCustom.startsWith('ตาม') ? text(rawCustom) : `ตาม${text(budgetBasisRaw)} นั้น`;
  } else {
    budgetBasisRaw = `เทศบัญญัติงบประมาณรายจ่ายประจำปี พ.ศ. ${bl.fiscalYearBE} ${agency.divisionName} ${bl.planName} ${bl.workName} ${bl.categoryGroup} ประเภท${bl.categoryType}${projPart} ตั้งไว้ ${moneyText(totals.totalBudget)} บาท`;
    budgetNarrative = `ตาม${text(budgetBasisRaw)} (${toThaiBahtText(totals.totalBudget)}) นั้น`;
  }

  return {budgetBasis: text(budgetBasisRaw), budgetNarrative};
}

export function context(c: ComputedProcurementCase, agency: AgencyConfig, options: TemplateOptions = {}) {
  const numbers = formatDocumentNumbers(c.docs, agency);
  const {budgetBasis, budgetNarrative} = buildBudgetTexts(c.budgetLine, agency, {
    totalBudget: c.totalBudget,
    budgetRemainingBefore: c.budgetRemainingBefore,
    itemCount: c.itemCount,
  });
  return {
    c, agency, options, numbers,
    terms: {...c.terms, shortVerb: c.terms.actionVerb, penaltyBaseLabel: c.procurementType === 'BUY' ? 'พัสดุ' : c.procurementType === 'RENT' ? 'ค่าเช่า' : 'งานจ้าง'},
    title: text(c.projectTitle),
    actionTitle: text(c.projectTitle.startsWith(c.terms.actionVerb) ? c.projectTitle : `${c.terms.actionVerb}${c.projectTitle}`),
    count: toThaiDigits(c.itemCount), total: moneyText(c.grandTotal),
    amountWords: c.amountInWords,
    inspectorTitle: c.inspectorMode === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ',
    poNumber: text(numbers.doc10_purchaseOrder || `${agency.codes.poPrefix} ........`),
    deliveryLocation: text(c.deliveryLocation?.trim() || agency.deliveryAddressFull),
    budgetBasis,
    budgetNarrative,
    vatInclusionPhrase: c.vendor.isVatRegistered ? 'ซึ่งรวมภาษีมูลค่าเพิ่มและภาษีอื่น ค่าขนส่ง ค่าจดทะเบียน และค่าใช้จ่ายอื่น ๆ ทั้งปวงไว้ด้วยแล้ว' : 'ซึ่งรวมภาษีอื่น ค่าขนส่ง ค่าจดทะเบียน และค่าใช้จ่ายอื่น ๆ ทั้งปวงไว้ด้วยแล้ว (ผู้ประกอบการไม่ได้จดทะเบียนภาษีมูลค่าเพิ่ม)',
  };
}
export type TemplateContext = ReturnType<typeof context>;

export function inspectorSignatures(x: TemplateContext) {
  return x.c.inspectors.map((member, i) => signatory({id: member.personId ?? String(i), ...member}, member.role === 'CHAIRPERSON' ? 'ประธานกรรมการ' : member.role === 'MEMBER' ? 'กรรมการ' : 'ผู้ตรวจรับพัสดุ'));
}
export function inspectorList(x: TemplateContext): ParagraphBlock[] {
  return x.c.inspectors.map((member, i) => paragraph(`${toThaiDigits(i + 1)}. ${member.fullName} ตำแหน่ง ${member.position} เป็น${member.role === 'CHAIRPERSON' ? 'ประธานกรรมการ' : member.role === 'MEMBER' ? 'กรรมการ' : 'ผู้ตรวจรับพัสดุ'}`, undefined, false));
}
export function approvalBoxes(x: TemplateContext, tiers: 2 | 3, doc: GeneratedDocId): ApprovalBox[] {
  const {signatories: s} = x.c;
  const clerk: ApprovalBox = {heading: text(`เรียน ${formatMayorTitle(x.agency.municipalityName)}`), comments: [doc === '1' || doc === '2' ? '- เพื่อโปรดพิจารณาอนุมัติ' : '- เพื่อโปรดพิจารณา'], signature: signatory(s.municipalClerk)};
  const mayor: ApprovalBox = {heading: 'อนุมัติ', comments: [], signature: signatory(s.mayor)};
  return tiers === 2 ? [clerk, mayor] : [{heading: text(`เรียน ปลัด${x.agency.municipalityName}`), comments: [doc === '1' ? '- เพื่อโปรดพิจารณาอนุมัติ' : '- เพื่อโปรดทราบ/พิจารณา', '- เห็นควรอนุมัติ'], signature: signatory(s.divisionDirector)}, clerk, mayor];
}
export const cluster = (closing: string[], signatures: SignatureBlock[], approvals: ApprovalBox[] = [], approvalLayout: 'grid' | 'vertical' = 'grid'): SignatureCluster => ({kind: 'signature-cluster', closing: closing.map(text), signatures, approvals: approvals.map(box => ({...box, heading: text(box.heading), comments: box.comments.map(text)})), approvalLayout, keepWithPrevious: true});

const memoKeys = {'1': 'doc1_approvePrinciple', '2': 'doc2_assignSpec', '3': 'doc3_reportSpec', '6.1': 'doc6_1_purchaseRequest', '7': 'doc7_evalReport', '11.1': 'doc11_1_inspectionReport', '12': 'doc12_finalSummary', '13': 'doc13_disbursement'} as const;
export function documentModel(x: TemplateContext, id: GeneratedDocId, family: DocumentFamily, title: string, blocks: DocumentBlock[]): RenderedDocumentSpec {
  const key = family === 'MEMO' ? memoKeys[id as keyof typeof memoKeys] : undefined;
  const entry = key ? x.c.docs[key] : undefined;
  // A final paragraph carries the measured two-line keep contract; do not glue the whole body to the signature.
  const lastParagraph = [...blocks].reverse().find((b): b is ParagraphBlock => b.kind === 'paragraph');
  if (lastParagraph) lastParagraph.keepTrailingLines = 2;
  const subject = text(title);
  const number = key ? text(x.numbers[key] || `${x.agency.codes.internalMemoPrefix}/........`) : undefined;
  return {
    docId: id, family, title: subject, copies: ['6.2', '8', '9'].includes(id) ? 3 : ['10', '11.2'].includes(id) ? 2 : 1,
    header: family === 'MEMO' ? {lines: ['บันทึกข้อความ'], department: text(id === '11.1' ? `${x.inspectorTitle} ${x.agency.municipalityName}` : `${x.agency.sectionName} ${x.agency.divisionName} ${x.agency.municipalityName} โทร. ${x.agency.phoneDisplay}`), number, date: dateText(entry?.date), subject, recipient: text(formatMayorTitle(x.agency.municipalityName))} : {lines: [subject]},
    pages: [{purpose: 'body', blocks}], footerLines: [], routingStrip: null,
    continuationNote: text(`ใบต่อ${family === 'MEMO' ? 'บันทึกข้อความ' : 'เอกสาร'} เรื่อง ${subject}${number ? ` ที่ ${number}` : ''}${entry?.date ? ` ลงวันที่ ${dateText(entry.date)}` : ''}`),
    layout: {density: x.options.density ?? 'normal', singlePagePreferred: prefersSinglePage(id), keepTrailingBodyLines: 2},
  };
}
export const memo = (x: TemplateContext, id: keyof typeof memoKeys, subject: string, blocks: DocumentBlock[]) => documentModel(x, id, 'MEMO', subject, blocks);
export function routingStrip(x: TemplateContext): RenderedDocumentSpec['routingStrip'] {
  return x.options.showRoutingStrip === false ? null : {visibility: x.options.routingStripCopies ?? 'FIRST_COPY', lines: ['รองนายกเทศมนตรี', 'ปลัดเทศบาล', 'รองปลัดเทศบาล', `ผอ.${x.agency.divisionName}`, 'หัวหน้าฝ่าย', 'หัวหน้างาน', 'จนท./ร่าง/พิมพ์/ทาน'].map(v => text(`........ ${v}`))};
}
export function needsAttachment(x: TemplateContext) {
  if (x.c.itemDisplayMode === 'INLINE') return false;
  if (x.c.itemDisplayMode === 'ATTACHED') return true;
  const subCount = x.c.items.reduce((n, i) => n + (i.subItems?.filter(s => s.trim()).length ?? 0), 0);
  const totalChars = x.c.items.reduce(
    (n, i) => n + [...i.description].length + (i.subItems ?? []).reduce((m, s) => m + [...s].length, 0),
    0,
  );
  return (
    x.c.items.length > SARABUN_RULES.attachment.maxInlineItems ||
    subCount > 0 ||
    totalChars > SARABUN_RULES.attachment.maxInlineDescriptionChars
  );
}
const hasSubPrefix = (s: string) => /^(?:[-•–—]|[๐-๙0-9]+[.)]|\([๐-๙0-9]+\))/.test(s);
export const formatSubItemLine = (raw: string) => {
  const isNested = /^\s{2,}|\t/.test(raw);
  const clean = raw.trim();
  if (!clean) return '';
  if (isNested) {
    const body = clean.replace(/^[-•–—]\s*/, '');
    return `\u00A0\u00A0\u00A0\u00A0- ${body}`;
  }
  return hasSubPrefix(clean) ? clean : `- ${clean}`;
};
export interface GroupedSubItemRow {
  text: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  total?: number;
}
export function groupSubItemsWithMeta(
  subItems?: string[],
  subItemDetails?: Array<{quantity?: number; unit?: string; unitPrice?: number; total?: number} | null>,
): GroupedSubItemRow[] {
  const grouped: GroupedSubItemRow[] = [];
  for (let idx = 0; idx < (subItems?.length ?? 0); idx++) {
    const raw = subItems![idx];
    const isNested = /^\s{2,}|\t/.test(raw);
    const formatted = formatSubItemLine(raw);
    if (!formatted) continue;
    const meta = subItemDetails?.[idx] ?? null;
    const qty = meta?.quantity && meta.quantity > 0 ? meta.quantity : undefined;
    const unit = meta?.unit?.trim() || undefined;
    const unitPrice = meta?.unitPrice !== undefined && meta.unitPrice > 0 ? meta.unitPrice : undefined;
    const total = meta?.total !== undefined && meta.total > 0
      ? meta.total
      : qty && unitPrice
        ? qty * unitPrice
        : undefined;
    if (isNested && grouped.length > 0) {
      const extras: string[] = [];
      if (qty) extras.push(`จำนวน ${toThaiDigits(qty)}${unit ? ` ${unit}` : ''}`);
      else if (unit) extras.push(unit);
      if (total) extras.push(`เป็นเงิน ${moneyText(total)} บาท`);
      else if (unitPrice) extras.push(`ราคา ${moneyText(unitPrice)} บาท`);
      grouped[grouped.length - 1].text += `\n${formatted}${extras.length ? ` (${extras.join(' ')})` : ''}`;
    } else {
      grouped.push({text: formatted, quantity: qty, unit, unitPrice, total});
    }
  }
  return grouped;
}
export function groupSubItemsForTable(subItems?: string[]): string[] {
  return groupSubItemsWithMeta(subItems).map(r => r.text);
}
export function hasDurationItems(items: ReadonlyArray<{durationQty?: number}>): boolean {
  return items.some(item => Boolean(item.durationQty && item.durationQty > 0));
}
export function formatItemQtyWithUnit(item: {quantity: number; unit: string}): string {
  return `${toThaiDigits(item.quantity)} ${item.unit}`.trim();
}
export function formatItemDurationCell(item: {durationQty?: number; durationUnit?: string}): string {
  return item.durationQty && item.durationQty > 0
    ? `${toThaiDigits(item.durationQty)} ${item.durationUnit?.trim() || 'วัน'}`
    : '-';
}
export function formatItemQtyPhrase(item: {quantity: number; unit: string; durationQty?: number; durationUnit?: string}): string {
  return item.durationQty && item.durationQty > 0
    ? `จำนวน ${toThaiDigits(item.quantity)} ${item.unit} ระยะเวลา ${toThaiDigits(item.durationQty)} ${item.durationUnit?.trim() || 'วัน'}`
    : `จำนวน ${toThaiDigits(item.quantity)} ${item.unit}`;
}
export const itemsTable = (x: TemplateContext) => {
  const twoDim = hasDurationItems(x.c.items);
  return {
    ...table(
      twoDim ? ['ลำดับ', 'รายละเอียด', 'จำนวน', 'ระยะเวลา'] : ['ลำดับ', 'รายละเอียด', 'จำนวน', 'หน่วย'],
      x.c.items.flatMap((item, i) => [
        twoDim
          ? [toThaiDigits(i + 1), item.description, formatItemQtyWithUnit(item), formatItemDurationCell(item)]
          : [toThaiDigits(i + 1), item.description, toThaiDigits(item.quantity), item.unit],
        ...groupSubItemsWithMeta(item.subItems, item.subItemDetails).map(sub => [
          '',
          sub.text,
          sub.quantity ? (twoDim ? `${toThaiDigits(sub.quantity)}${sub.unit ? ` ${sub.unit}` : ''}` : toThaiDigits(sub.quantity)) : '',
          twoDim ? '' : (sub.unit ?? ''),
        ]),
      ]),
    ),
    columnWidths: [8, 62, 15, 15],
  };
};
export const itemsInspectionChecklistTable = (x: TemplateContext) => {
  const defaultChecked = x.c.inspectionResult.isCorrect && x.c.inspectionResult.isComplete;
  const checks = x.c.inspectionResult.itemChecks ?? {};
  const statusMark = (key: string) => ((checks[key] ?? defaultChecked) ? '☑ ครบถ้วน' : '☐ ไม่ครบ');
  const twoDim = hasDurationItems(x.c.items);
  return {
    ...table(
      twoDim ? ['ลำดับ', 'รายละเอียด', 'จำนวน', 'ระยะเวลา', 'ผลการตรวจรับ'] : ['ลำดับ', 'รายละเอียด', 'จำนวน', 'หน่วย', 'ผลการตรวจรับ'],
      x.c.items.flatMap((item, i) => [
        twoDim
          ? [toThaiDigits(i + 1), item.description, formatItemQtyWithUnit(item), formatItemDurationCell(item), statusMark(`item-${i}`)]
          : [toThaiDigits(i + 1), item.description, toThaiDigits(item.quantity), item.unit, statusMark(`item-${i}`)],
        ...groupSubItemsWithMeta(item.subItems, item.subItemDetails).map((sub, j) => [
          '',
          sub.text,
          sub.quantity ? (twoDim ? `${toThaiDigits(sub.quantity)}${sub.unit ? ` ${sub.unit}` : ''}` : toThaiDigits(sub.quantity)) : '',
          twoDim ? '' : (sub.unit ?? ''),
          statusMark(`item-${i}-sub-${j}`),
        ]),
      ]),
    ),
    columnWidths: [7, 57, 11, 11, 14],
    bordered: true,
  };
};
export function itemsPricedTable(x: TemplateContext): TableBlock {
  const twoDim = hasDurationItems(x.c.items);
  const t = table(
    twoDim
      ? ['ลำดับ', 'รายการ', 'จำนวน', 'ระยะเวลา', 'ราคา/หน่วย', 'เป็นเงิน (บาท)']
      : ['ลำดับ', 'รายการ', 'จำนวน', 'หน่วย', 'ราคา/หน่วย', 'เป็นเงิน (บาท)'],
    x.c.items.flatMap((item, i) => [
      [
        toThaiDigits(i + 1),
        item.description,
        twoDim ? formatItemQtyWithUnit(item) : toThaiDigits(item.quantity),
        twoDim ? formatItemDurationCell(item) : item.unit,
        item.pricingMode === 'LUMP_SUM' ? '-' : moneyText(item.unitPrice),
        moneyText(x.c.lineTotals[i] ?? (item.pricingMode === 'LUMP_SUM' ? (item.lumpSumTotal ?? 0) : item.quantity * (item.durationQty && item.durationQty > 0 ? item.durationQty : 1) * item.unitPrice)),
      ],
      ...groupSubItemsWithMeta(item.subItems, item.subItemDetails).map(sub => [
        '',
        sub.text,
        sub.quantity ? toThaiDigits(sub.quantity) : '',
        sub.unit ?? '',
        sub.unitPrice ? moneyText(sub.unitPrice) : '',
        sub.total ? moneyText(sub.total) : '',
      ]),
    ]),
  );
  t.columnWidths = [8, 40, 10, 10, 15, 17];
  t.footerRows = [
    [
      {text: text(`รวมเป็นเงินทั้งสิ้น (${x.amountWords})`), colspan: 5, align: 'right', bold: true},
      {text: x.total, align: 'right', bold: true},
    ],
  ];
  return t;
}
export type PerDocItemDisplayId = '1' | '2' | '3' | '6.1' | '8' | '13';
export function resolveDocItemDisplay(
  x: TemplateContext,
  docId?: PerDocItemDisplayId,
): {scope: 'COUNT_ONLY' | 'ALL_ITEMS'; style: 'NUMBERED' | 'TABLE'} {
  const ov = docId ? x.c.docItemDisplayOverrides?.[docId] : undefined;
  if (ov === 'COUNT_ONLY') return {scope: 'COUNT_ONLY', style: x.c.itemListStyle};
  if (ov === 'ALL_ITEMS_NUMBERED') return {scope: 'ALL_ITEMS', style: 'NUMBERED'};
  if (ov === 'ALL_ITEMS_TABLE') return {scope: 'ALL_ITEMS', style: 'TABLE'};
  return {scope: x.c.itemDetailScope, style: x.c.itemListStyle};
}
export function itemsDetailBlocks(
  x: TemplateContext,
  options: {includeTotal?: boolean; prefixStyle?: 'ITEM_LABEL' | 'DECIMAL_2'; docId?: PerDocItemDisplayId} = {},
): DocumentBlock[] {
  const {scope, style} = resolveDocItemDisplay(x, options.docId);
  if (scope !== 'ALL_ITEMS') return [];
  if (style === 'TABLE') return [itemsPricedTable(x)];
  const rows: DocumentBlock[] = x.c.items.flatMap((item, i) => {
    const lineTotal = moneyText(x.c.lineTotals[i] ?? (item.pricingMode === 'LUMP_SUM' ? (item.lumpSumTotal ?? 0) : item.quantity * (item.durationQty && item.durationQty > 0 ? item.durationQty : 1) * item.unitPrice));
    const prefix =
      options.prefixStyle === 'DECIMAL_2'
        ? `๒.${toThaiDigits(i + 1)}`
        : `**รายการที่ ${toThaiDigits(i + 1)}**`;
    const subLines = (item.subItems ?? []).map((raw, idx) => {
      const formatted = formatSubItemLine(raw);
      if (!formatted) return '';
      const meta = item.subItemDetails?.[idx] ?? null;
      const qty = meta?.quantity && meta.quantity > 0 ? meta.quantity : undefined;
      const unit = meta?.unit?.trim() || undefined;
      const unitPrice = meta?.unitPrice !== undefined && meta.unitPrice > 0 ? meta.unitPrice : undefined;
      const total = meta?.total !== undefined && meta.total > 0 ? meta.total : qty && unitPrice ? qty * unitPrice : undefined;
      const parts: string[] = [];
      if (qty) parts.push(`จำนวน ${toThaiDigits(qty)}${unit ? ` ${unit}` : ''}`);
      else if (unit) parts.push(unit);
      if (total) parts.push(`เป็นเงิน ${moneyText(total)} บาท`);
      else if (unitPrice) parts.push(`ราคา ${moneyText(unitPrice)} บาท`);
      return parts.length ? `${formatted} ${parts.join(' ')}` : formatted;
    }).filter(Boolean);
    return [
      paragraph(
        `${prefix} ${item.description} ${formatItemQtyPhrase(item)} เป็นเงิน ${lineTotal} บาท`,
        undefined,
        false,
      ),
      ...subLines.map(sub => paragraph(`   ${sub}`, undefined, false)),
    ];
  });
  if (options.includeTotal) {
    rows.push(paragraph(`รวมเป็นเงินทั้งสิ้น ${x.total} บาท (${x.amountWords})`, undefined, false));
  }
  return rows;
}
export function hasSpecAttachment(x: TemplateContext): boolean {
  const mode = x.c.specAttachment?.mode;
  return mode === 'CREATE_DOC' || mode === 'UPLOAD_FILE';
}
export function specAttachmentTitle(x: TemplateContext): string {
  const custom = x.c.specAttachment?.title?.trim();
  if (custom) return custom;
  return x.c.procurementType === 'HIRE'
    ? 'รายละเอียดขอบเขตของงานจ้างแนบท้าย'
    : x.c.procurementType === 'RENT'
      ? 'รายละเอียดเงื่อนไขและรายการเช่าแนบท้าย'
      : 'รายละเอียดคุณลักษณะเฉพาะแนบท้าย';
}
export function specAttachmentBlocks(x: TemplateContext): DocumentBlock[] {
  const sa = x.c.specAttachment;
  if (!sa || sa.mode !== 'CREATE_DOC') return [];
  const valid = (sa.sections ?? []).filter(sec => sec.heading.trim() || sec.details.trim());
  const blocks: DocumentBlock[] = [];
  for (const [idx, sec] of valid.entries()) {
    const headingText = sec.heading.trim()
      ? sec.heading.trim()
      : `ข้อ ${toThaiDigits(idx + 1)}`;
    blocks.push(paragraph(`**${headingText}**`, undefined, false));
    const lines = sec.details
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      blocks.push(paragraph(line, undefined, false));
    }
  }
  return blocks;
}
export const law21 = () => [paragraph('๑. พระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐', 'ข้อระเบียบและกฎหมาย'), paragraph('๒. ระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. ๒๕๖๐ ข้อ ๒๑')];
export function vatFooter(x: TemplateContext, columns: number): TableBlock['footerRows'] {
  const row = (label: string, value: number, bold = false) => [{text: label, colspan: columns - 1, align: 'right' as const, bold}, {text: moneyText(value), align: 'right' as const, bold}];
  return [...(x.c.vendor.isVatRegistered ? [row(x.c.procurementType === 'HIRE' ? 'รวมมูลค่างานจ้าง' : x.c.procurementType === 'RENT' ? 'รวมมูลค่าเช่า' : 'รวมมูลค่าสินค้า', x.c.subtotalExclVat), row('ภาษีมูลค่าเพิ่ม ๗%', x.c.vatAmount)] : []), row('รวมเป็นเงินทั้งสิ้น', x.c.grandTotal, true)];
}
