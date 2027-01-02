import {toThaiDigits} from '../../formatting';
import {documentModel, paragraph as p, table, groupSubItemsForTable, hasDurationItems, formatItemQtyWithUnit, formatItemDurationCell, vatFooter, hasSpecAttachment, specAttachmentTitle, cluster, signatory, dateText, moneyText, text, type TemplateContext} from '../helpers';
export function buildDoc10(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const first = c.items[0];
  const sharedUnit = first?.unit.trim() ?? '';
  const allSameQtyUnit =
    c.items.length > 0 &&
    first.quantity > 0 &&
    !first.durationQty &&
    sharedUnit !== '' &&
    c.items.every(item => !item.durationQty && item.quantity === first.quantity && item.unit.trim() === sharedUnit);
  const totalSatang = Math.round(c.grandTotal * 100);
  const twoDim = hasDurationItems(c.items);
  const summaryRow: string[] = allSameQtyUnit
    ? [
        '๑',
        `${x.title} จำนวน ${x.count} รายการ`,
        String(first.quantity),
        sharedUnit,
        totalSatang % first.quantity === 0 ? moneyText(totalSatang / first.quantity / 100) : '-',
        x.total,
      ]
    : c.items.length === 1 && first.durationQty && first.durationQty > 0
      ? [
          '๑',
          first.description,
          formatItemQtyWithUnit(first),
          formatItemDurationCell(first),
          first.pricingMode === 'LUMP_SUM' ? '-' : moneyText(first.unitPrice),
          x.total,
        ]
      : ['๑', `${x.title} จำนวน ${x.count} รายการ`, '๑', twoDim ? '-' : 'โครงการ', x.total, x.total];

  const rows = x.options.poTableMode === 'ITEMIZED'
    ? c.items.flatMap((item, i) => [
        [
          String(i + 1),
          item.description,
          twoDim ? formatItemQtyWithUnit(item) : String(item.quantity),
          twoDim ? formatItemDurationCell(item) : item.unit,
          item.pricingMode === 'LUMP_SUM' ? '-' : moneyText(item.unitPrice),
          moneyText(c.lineTotals[i]),
        ],
        ...groupSubItemsForTable(item.subItems).map(sub => ['', sub, '', '', '', '']),
      ])
    : [summaryRow];
  const items = table(
    twoDim
      ? ['ลำดับ', 'รายการ', 'จำนวน', 'ระยะเวลา', 'ราคาต่อหน่วย (บาท)', 'จำนวนเงิน (บาท)']
      : ['ลำดับ', 'รายการ', 'จำนวน', 'หน่วย', 'ราคาต่อหน่วย (บาท)', 'จำนวนเงิน (บาท)'],
    rows,
  );
  items.footerRows = [[{text: `(${x.amountWords})`, colspan: 6}], ...vatFooter(x, 6)];
  items.columnWidths = [7, 39, 10, 10, 17, 17];
  const doc = documentModel(x, '10', 'PURCHASE_ORDER', t.orderDocTitle, [
    {kind: 'metadata', columns: [
      [`${t.counterpartyLabel} ${c.vendor.shopName}`, `ที่อยู่ ${c.vendor.address}`, `โทรศัพท์ ${c.vendor.phone}`, `เลขประจำตัวผู้เสียภาษี ${c.vendor.taxId}`].map(text),
      [`${t.orderDocTitle} เลขที่ ${x.poNumber}`, `วันที่ ${dateText(c.docs.doc10_purchaseOrder.date)}`, `ส่วนราชการ ${a.municipalityName}`, `ที่อยู่ ${a.poAgencyAddress}`, `โทรศัพท์ ${a.phoneShort}`].map(text),
    ]}, items,
    p(`๑. กำหนดส่งมอบภายใน ${c.deliveryDays} วัน นับถัดจากวันลงนามใน${t.orderDocTitle}`, 'เงื่อนไข'),
    p(`๒. สถานที่ส่งมอบ ${x.deliveryLocation}`),
    p(`๓. ระยะเวลารับประกัน ${c.warrantyText?.trim() ? c.warrantyText.trim() : c.warrantyYears === null ? '- ปี' : `${c.warrantyYears} ปี`}`),
    p(`๔. สงวนสิทธิ์ค่าปรับกรณีส่งมอบเกินกำหนด โดยคิดค่าปรับเป็นรายวันในอัตราร้อยละ ${c.penaltyRatePercent.toFixed(2)} ของราคา${t.penaltyBaseLabel}ที่ยังไม่ได้รับมอบ แต่จะต้องไม่ต่ำกว่าวันละ ${moneyText(c.minPenaltyPerDay)} บาท`),
    p(`๕. ส่วนราชการสงวนสิทธิ์ที่จะไม่รับมอบถ้าปรากฏว่า${t.deliveryObject}นั้นมีลักษณะไม่ตรงตามรายการที่ระบุไว้ใน${t.orderDocTitle}`),
    p('๖. การประเมินผลการปฏิบัติงานของผู้ประกอบการ หน่วยงานของรัฐสามารถนำผลการปฏิบัติงานแล้วเสร็จตามสัญญาหรือข้อตกลงไปใช้ในการประเมินผลการปฏิบัติงานของผู้ประกอบการตามหลักเกณฑ์ที่กำหนด'),
    p(`๑. การติดอากรแสตมป์ให้เป็นไปตามประมวลกฎหมายรัษฎากร หากต้องการให้${t.orderDocTitle}มีผลตามกฎหมาย`, 'หมายเหตุ'),
    p(`๒. ${t.orderDocTitle} เลขที่ ${x.poNumber} ${t.actionVerb}${x.title} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง`),
    ...(hasSpecAttachment(x) ? [p(`๓. รายละเอียดคุณลักษณะเฉพาะและขอบเขตของงานเป็นไปตามเอกสารแนบท้าย (${specAttachmentTitle(x)})`)] : []),
    cluster([], [
      signatory(c.signatories.divisionDirector, t.orderingPartyLabel, c.docs.doc10_purchaseOrder.date),
      signatory({id: c.vendor.id, fullName: c.vendor.contactPersonName, position: c.vendor.contactPersonTitle}, `ผู้รับ${t.orderDocTitle}`, c.docs.doc10_purchaseOrder.date),
    ]),
  ]);
  if (c.poAttachment?.enabled) {
    const poa = c.poAttachment;
    const attachTitle = poa.title?.trim() || `รายละเอียดแนบท้าย${t.orderDocTitle}`;
    const clauses = (poa.clauses ?? []).map(line => line.trim()).filter(Boolean);
    const detailLines = (poa.specificDetails ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    doc.pages.push({
      purpose: 'attachment',
      heading: [
        text(attachTitle),
        text(`${t.actionVerb}${x.title} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง`),
        text(`แนบท้าย${t.orderDocTitle} เลขที่ ${x.poNumber} ลงวันที่ ${dateText(c.docs.doc10_purchaseOrder.date)}`),
      ],
      blocks: [
        p(`ข้อ ๑. ${t.buyerLabel}ตกลง${t.shortVerb}และ${t.counterpartyLabel}ตกลงรับ${t.shortVerb}ดำเนินการ${t.actionVerb}${x.title} จำนวน ${x.count} รายการ เป็นเงินทั้งสิ้น ${x.total} บาท (${x.amountWords}) ตามรายละเอียดดังนี้`, 'รายละเอียดทั่วไป'),
        ...detailLines.map(line => p(line, undefined, false)),
        ...clauses.map((clause, idx) => {
          const hasNum = /^(?:[๑-๙\d]+\.[๑-๙\d]+|[๑-๙\d]+\.)\s*/.test(clause);
          return p(hasNum ? clause : `๑.${toThaiDigits(idx + 1)} ${clause}`, undefined, false);
        }),
        cluster([], [
          signatory(c.signatories.divisionDirector, t.orderingPartyLabel),
          signatory({id: c.vendor.id, fullName: c.vendor.contactPersonName, position: c.vendor.contactPersonTitle}, `ผู้รับ${t.orderDocTitle}`),
        ]),
      ],
    });
  }
  return doc;
}
