import {memo, paragraph as p, table, vatFooter, cluster, signatory, approvalBoxes, dateText, moneyText, text, type TemplateContext} from '../helpers';
import {toThaiBahtText} from '../../formatting';
export function buildDoc07(x: TemplateContext) {
  const {c, agency: a, terms: t} = x;
  const itemSummary = `${x.title} จำนวน ${x.count} รายการ`;
  const summary = table(['รายการพิจารณา', 'รายชื่อผู้ยื่นข้อเสนอ', 'ราคาที่เสนอ*', `ราคาที่ตกลง${t.shortVerb}*`], [[itemSummary, c.vendor.shopName, x.total, x.total]]);
  summary.footerRows = vatFooter(x, 4);
  summary.columnWidths = [35, 25, 20, 20];
  const leadTitle = x.title.startsWith(t.actionVerb) ? `ค่า${x.title}` : `ค่า${t.actionVerb}${x.title}`;
  const doc = memo(x, '7', `รายงานผลการพิจารณาและขออนุมัติสั่ง${t.shortVerb}`, [
    p(`ขอรายงานผลการพิจารณา${leadTitle} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง ดังนี้`), summary,
    p(`* ราคาที่เสนอ และราคาที่ตกลง${t.shortVerb} เป็นราคา${x.vatInclusionPhrase.replace('ซึ่ง', '')}`, undefined, false),
    p(`เกณฑ์การพิจารณาผลการยื่นข้อเสนอครั้งนี้ จะพิจารณาตัดสินโดยใช้หลักเกณฑ์ราคา ${a.municipalityName} พิจารณาแล้ว เห็นสมควร${t.action}จากผู้เสนอราคาดังกล่าว`, 'ผลการพิจารณา'),
    cluster([`จึงเรียนมาเพื่อโปรดพิจารณา หากเห็นชอบขอได้โปรดอนุมัติให้สั่ง${t.shortVerb}จากผู้เสนอราคาดังกล่าว`], [signatory(c.signatories.procurementOfficer)], approvalBoxes(x, 3, '7')),
  ]);
  if (c.negotiationRecord?.enabled) {
    const neg = c.negotiationRecord;
    const negDate = dateText(neg.negotiationDate || c.docs.doc7_evalReport.date || c.docs.doc6_1_purchaseRequest.date);
    const quoteDate = dateText(neg.quotationDate || c.docs.doc3_reportSpec.date || c.docs.doc6_1_purchaseRequest.date);
    const confirmMark = neg.outcome === 'CONFIRM_PRICE' ? '☑' : '☐';
    const reduceMark = neg.outcome === 'REDUCE_PRICE' ? '☑' : '☐';
    const reducedText = neg.outcome === 'REDUCE_PRICE' && neg.reducedPrice !== undefined && neg.reducedPrice > 0
      ? `${moneyText(neg.reducedPrice)} บาท (${toThaiBahtText(neg.reducedPrice)})`
      : '............................................ บาท';
    doc.pages.push({
      purpose: 'attachment',
      heading: [
        'บันทึกหลักฐานการต่อรองราคา',
        text(`วันที่ ${negDate}`),
      ],
      blocks: [
        p(`ตามที่ ${c.vendor.shopName} ได้ยื่นเอกสารเสนอราคา${leadTitle} จำนวน ${x.count} รายการ โดยวิธีเฉพาะเจาะจง ตามใบเสนอราคา ลงวันที่ ${quoteDate} เสนอราคาเป็นเงินทั้งสิ้น ${x.total} บาท (${x.amountWords}) นั้น`),
        p('เจ้าหน้าที่ได้ต่อรองราคากับผู้เสนอราคารายนี้แล้ว ปรากฏว่า'),
        p(`${confirmMark} ขอยืนยันราคาเดิม (${x.total} บาท)`, undefined, false),
        p(`${reduceMark} ยินยอมลดราคาลงเหลือจำนวน ${reducedText}`, undefined, false),
        p('ทั้งนี้ ข้อเสนออื่น ๆ ผู้เสนอราคายังคงให้ถือตามใบเสนอราคาที่กล่าวข้างต้น พร้อมกันนี้จึงให้ผู้เสนอราคาลงชื่อไว้เป็นหลักฐาน'),
        cluster([], [
          signatory({id: c.vendor.id, fullName: c.vendor.contactPersonName, position: c.vendor.contactPersonTitle}, 'ผู้เสนอราคา'),
          signatory(c.signatories.procurementOfficer, 'เจ้าหน้าที่'),
        ]),
      ],
    });
  }
  return doc;
}
